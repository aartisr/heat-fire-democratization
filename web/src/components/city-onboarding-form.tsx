import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { onboardCity } from "../lib/api";
import { EMPTY_BOUNDARY_PREVIEW, inspectBoundaryGeojson } from "../lib/boundary-upload";
import { isCityBundled } from "../lib/city-readiness";
import type { CityOnboardingInput, CityProfile } from "../lib/types";

function emptyInput(): CityOnboardingInput {
  return {
    cityId: null,
    name: "",
    region: "",
    population: "",
    boundarySource: "upload",
    boundaryPath: "",
    boundaryFileName: null,
    boundaryGeojsonText: null,
    notes: "",
    jurisdictionId: null,
    jurisdictionType: null,
  };
}

type Props = {
  cities: CityProfile[];
  selectedCityId: string | null;
  onCitySelected: (cityId: string | null) => void;
  onSaved: (cityId: string) => void;
};

export function CityOnboardingForm({ cities, selectedCityId, onCitySelected, onSaved }: Props) {
  const queryClient = useQueryClient();
  const [formValue, setFormValue] = useState<CityOnboardingInput>(emptyInput);
  const [uploadPreview, setUploadPreview] = useState(EMPTY_BOUNDARY_PREVIEW);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const selectedCity = useMemo(() => cities.find((city) => city.id === selectedCityId) ?? null, [cities, selectedCityId]);
  const jurisdictionOptions = selectedCity?.onboarding?.jurisdictionOptions ?? [];
  const jurisdictionRequired = selectedCity?.onboarding?.jurisdictionRequired === true;

  useEffect(() => {
    if (!selectedCity) return;
    setFormValue({
      ...emptyInput(),
      cityId: selectedCity.id,
      name: selectedCity.name,
      region: selectedCity.region,
      population: selectedCity.population === "Not registered" ? "" : selectedCity.population,
      boundarySource: isCityBundled(selectedCity) ? "catalog" : "upload",
      notes: isCityBundled(selectedCity)
        ? `${selectedCity.name} already has a registered repository boundary.`
        : `${selectedCity.name} onboarding: local evidence remains unavailable until each contract gate passes.`,
    });
    setUploadPreview(EMPTY_BOUNDARY_PREVIEW);
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [selectedCity]);

  const canSubmit = Boolean(formValue.name.trim())
    && (!jurisdictionRequired || Boolean(formValue.jurisdictionId && formValue.jurisdictionType))
    && (formValue.boundarySource === "catalog" || Boolean(formValue.boundaryGeojsonText && !uploadPreview.error));

  return (
    <article className="panel-card premium-section-card">
      <div className="eyebrow">Shared onboarding contract</div>
      <h2>Register identity, scope, and boundary</h2>
      <p className="muted">Choose the legal study scope first. A validated boundary unlocks orientation only; thermal and derived evidence remain separate gates.</p>
      <form
        id="city-onboarding-form"
        className="form-grid"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSubmit) {
            setErrorMessage(jurisdictionRequired && !formValue.jurisdictionId
              ? "Choose the legal study jurisdiction before continuing."
              : uploadPreview.error ?? "Choose a valid boundary GeoJSON before continuing.");
            return;
          }
          setIsSaving(true);
          setErrorMessage(null);
          setSuccessMessage(null);
          try {
            const result = await onboardCity(formValue);
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["cities"] }),
              queryClient.invalidateQueries({ queryKey: ["city-onboarding-contract", result.city.id] }),
            ]);
            setSuccessMessage(`${result.city.name} scope and boundary were saved. Evidence gates remain unchanged until their own data passes validation.`);
            onSaved(result.city.id);
          } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : "The city could not be saved.");
          } finally {
            setIsSaving(false);
          }
        }}
      >
        <label className="full-span">
          City starter
          <select
            value={selectedCityId ?? ""}
            onChange={(event) => {
              const cityId = event.target.value || null;
              onCitySelected(cityId);
              if (!cityId) {
                setFormValue(emptyInput());
                setUploadPreview(EMPTY_BOUNDARY_PREVIEW);
              }
            }}
          >
            <option value="">Another city</option>
            {cities.map((city) => <option key={city.id} value={city.id}>{city.name} · {isCityBundled(city) ? "registered" : "needs local data"}</option>)}
          </select>
        </label>

        <label>
          City name
          <input required value={formValue.name} onChange={(event) => setFormValue((value) => ({ ...value, name: event.target.value, cityId: selectedCityId }))} />
        </label>
        <label>
          Region
          <input value={formValue.region} onChange={(event) => setFormValue((value) => ({ ...value, region: event.target.value }))} />
        </label>
        <label>
          Population <span className="muted">(optional)</span>
          <input value={formValue.population} onChange={(event) => setFormValue((value) => ({ ...value, population: event.target.value }))} />
        </label>
        <label>
          Boundary source
          <select
            value={formValue.boundarySource}
            onChange={(event) => setFormValue((value) => ({ ...value, boundarySource: event.target.value as "upload" | "catalog" }))}
          >
            <option value="upload">Upload validated GeoJSON</option>
            {selectedCity && isCityBundled(selectedCity) ? <option value="catalog">Use registered repository boundary</option> : null}
          </select>
        </label>

        {jurisdictionRequired ? (
          <div className="full-span city-pipeline-callout">
            <label>
              Legal study jurisdiction
              <select
                required
                value={formValue.jurisdictionId ?? ""}
                onChange={(event) => {
                  const option = jurisdictionOptions.find((candidate) => candidate.id === event.target.value);
                  setFormValue((value) => ({ ...value, jurisdictionId: option?.id ?? null, jurisdictionType: option?.type ?? null }));
                }}
              >
                <option value="">Choose one legal geography</option>
                {jurisdictionOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
            <p>{selectedCity?.onboarding?.scopeNotice}</p>
            {formValue.jurisdictionId ? <p className="muted">{jurisdictionOptions.find((option) => option.id === formValue.jurisdictionId)?.description}</p> : null}
          </div>
        ) : null}

        {formValue.boundarySource === "upload" ? (
          <label className="full-span">
            Boundary GeoJSON
            <input
              type="file"
              accept=".geojson,.json,application/geo+json,application/json"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) {
                  setUploadPreview(EMPTY_BOUNDARY_PREVIEW);
                  setFormValue((value) => ({ ...value, boundaryFileName: null, boundaryGeojsonText: null }));
                  return;
                }
                const text = await file.text();
                const preview = inspectBoundaryGeojson(file.name, text, selectedCity?.expectedBounds);
                setUploadPreview(preview);
                setFormValue((value) => ({
                  ...value,
                  boundaryFileName: file.name,
                  boundaryGeojsonText: preview.error ? null : text,
                }));
              }}
            />
            {!uploadPreview.fileName ? <span className="muted">Polygon or MultiPolygon GeoJSON, up to 8 MB.</span> : uploadPreview.error ? (
              <span className="full-span-error">{uploadPreview.error}</span>
            ) : (
              <span className="muted">Validated {uploadPreview.featureCount} feature{uploadPreview.featureCount === 1 ? "" : "s"}; extent {uploadPreview.bounds?.map((value) => value.toFixed(4)).join(", ")}.</span>
            )}
          </label>
        ) : <p className="full-span muted">The versioned repository boundary will be used. No duplicate upload is required.</p>}

        <label className="full-span">
          Scope and provenance notes
          <textarea value={formValue.notes} onChange={(event) => setFormValue((value) => ({ ...value, notes: event.target.value }))} rows={3} placeholder="Source authority, dataset or notification version, intended study scope, and known exclusions." />
        </label>
        <div className="full-span">
          <button className="button-link" type="submit" disabled={!canSubmit || isSaving}>{isSaving ? "Validating and saving…" : "Validate and save boundary"}</button>
        </div>
        {errorMessage ? <p className="full-span full-span-error" role="alert">{errorMessage}</p> : null}
        {successMessage ? <p className="full-span city-pipeline-callout is-ready" role="status">{successMessage}</p> : null}
      </form>
    </article>
  );
}
