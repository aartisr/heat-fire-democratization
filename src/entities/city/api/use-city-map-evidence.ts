import type { FeatureCollection, Geometry } from 'geojson';
import { useEffect, useState } from 'react';
import { cityMapAssetUrls } from '../model/city-data-catalog.ts';
import type { CityId } from '../../../shared/schemas/heat.ts';

export interface CityMapEvidence {
  boundary?: Geometry;
  tracts: FeatureCollection;
  landsat: FeatureCollection;
  ecostress: FeatureCollection;
  thermalComparison: FeatureCollection;
  isLoading: boolean;
  failedAssets: string[];
}

const EMPTY_FEATURES: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_EVIDENCE: CityMapEvidence = {
  tracts: EMPTY_FEATURES,
  landsat: EMPTY_FEATURES,
  ecostress: EMPTY_FEATURES,
  thermalComparison: EMPTY_FEATURES,
  isLoading: true,
  failedAssets: [],
};

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Asset request failed: ${response.status}`);
  return response.json();
}

function asFeatureCollection(payload: unknown): FeatureCollection {
  return payload && typeof payload === 'object' &&
    (payload as { type?: unknown }).type === 'FeatureCollection'
    ? payload as FeatureCollection
    : EMPTY_FEATURES;
}

function asBoundary(payload: unknown): Geometry | undefined {
  const geometry = (payload as { features?: Array<{ geometry?: Geometry }> } | null)
    ?.features?.[0]?.geometry;
  return geometry;
}

/** Loads all map evidence as one cancellable, city-scoped resource. */
export function useCityMapEvidence(cityId: CityId): CityMapEvidence {
  const [evidence, setEvidence] = useState<CityMapEvidence>(EMPTY_EVIDENCE);

  useEffect(() => {
    const controller = new AbortController();
    const urls = cityMapAssetUrls(cityId);
    setEvidence({ ...EMPTY_EVIDENCE, isLoading: true });

    const entries = Object.entries(urls) as Array<[keyof typeof urls, string]>;
    void Promise.allSettled(entries.map(([, url]) => fetchJson(url, controller.signal)))
      .then((results) => {
        if (controller.signal.aborted) return;
        const failedAssets: string[] = [];
        const payloads = new Map<keyof typeof urls, unknown>();
        results.forEach((result, index) => {
          const [asset] = entries[index];
          if (result.status === 'fulfilled') payloads.set(asset, result.value);
          else failedAssets.push(asset);
        });
        setEvidence({
          boundary: asBoundary(payloads.get('boundary')),
          tracts: asFeatureCollection(payloads.get('tracts')),
          landsat: asFeatureCollection(payloads.get('landsat')),
          ecostress: asFeatureCollection(payloads.get('ecostress')),
          thermalComparison: asFeatureCollection(payloads.get('thermalComparison')),
          isLoading: false,
          failedAssets,
        });
      });

    return () => controller.abort();
  }, [cityId]);

  return evidence;
}
