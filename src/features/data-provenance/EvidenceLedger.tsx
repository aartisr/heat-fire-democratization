import { CheckCircle2, CircleDashed, Database, ShieldCheck } from 'lucide-react';
import { getCityEvidenceMetadata } from '../../entities/city/model/city-data-catalog.ts';
import type { CityId } from '../../shared/schemas/heat.ts';

export function EvidenceLedger({ cityId }: { cityId: CityId }) {
  const metadata = getCityEvidenceMetadata(cityId);
  const tractDetail = metadata
    ? `${metadata.tractCount.toLocaleString()} official Census tracts`
    : 'Coverage metadata not yet registered';
  const landsatDetail = metadata?.landsatCoverage ?? 'Coverage metadata unavailable';
  const ecostressDetail = metadata?.ecostressCoverage ?? 'Coverage metadata unavailable';
  const rows = [
    {
      label: 'City boundary',
      detail: 'Census TIGERweb · 2026 vintage',
      status: 'Verified',
      verified: true,
    },
    {
      label: 'Tract geometry',
      detail: tractDetail,
      status: metadata ? 'Verified' : 'Unavailable',
      verified: Boolean(metadata),
    },
    {
      label: 'Equity screening',
      detail: 'ACS 2018–22 · 2024 Planning Database',
      status: 'Screening',
      verified: true,
    },
    {
      label: 'Heat & canopy',
      detail: landsatDetail,
      status: metadata ? 'Landsat' : 'Unavailable',
      verified: Boolean(metadata),
    },
    {
      label: 'ECOSTRESS',
      detail: ecostressDetail,
      status: metadata ? 'Independent comparison' : 'Unavailable',
      verified: Boolean(metadata),
    },
  ];

  return (
    <section
      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
      aria-labelledby="evidence-ledger-heading"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
        <h2 id="evidence-ledger-heading" className="text-xs font-semibold text-slate-900">
          Evidence ledger
        </h2>
        <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
          Auditable
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-4 text-slate-600">
        Every map layer is labeled by provenance and confidence.
      </p>
      <div className="mt-3 space-y-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start gap-2">
            {row.verified ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-800">{row.label}</span>
                <span className={`text-[10px] font-medium ${row.verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {row.status}
                </span>
              </div>
              <div className="text-[10px] leading-4 text-slate-500">{row.detail}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200 pt-2 text-[10px] text-slate-500">
        <Database className="h-3 w-3" aria-hidden="true" />
        No unsupported values are presented as measured facts.
      </div>
    </section>
  );
}
