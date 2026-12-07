import { useNavigate } from '@tanstack/react-router';
import { Crosshair } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import {
  useCreateReportMutation,
  useCreateSensorMutation,
  useTractsQuery,
} from '../../entities/tract/api/use-city-queries.ts';
import {
  CreateReportInputSchema,
  CreateSensorInputSchema,
  type ReportSeverity,
  type ReporterRole,
  type SensorType,
  type SurfaceContext,
} from '../../shared/schemas/heat.ts';
import {
  AppDialog,
  AppSelect,
  RadixTabs,
} from '../../shared/ui/primitives.tsx';

export function ReportSubmitDialog() {
  const navigate = useNavigate();
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const reportDialogOpen = useAtlasStore((s) => s.reportDialogOpen);
  const reportDialogTab = useAtlasStore((s) => s.reportDialogTab);
  const draftPinCoords = useAtlasStore((s) => s.draftPinCoords);
  const closeReportDialog = useAtlasStore((s) => s.closeReportDialog);
  const setReportDialogTab = useAtlasStore((s) => s.setReportDialogTab);
  const setPickPinOnMapMode = useAtlasStore((s) => s.setPickPinOnMapMode);
  const setDraftPinCoords = useAtlasStore((s) => s.setDraftPinCoords);
  const showToast = useAtlasStore((s) => s.showToast);

  const { data: tracts = [] } = useTractsQuery(activeCityId);
  const createReport = useCreateReportMutation(activeCityId);
  const createSensor = useCreateSensorMutation(activeCityId);

  const [tractId, setTractId] = useState<string>('');
  const [severity, setSeverity] = useState<ReportSeverity>('high');
  const [surfaceContext, setSurfaceContext] =
    useState<SurfaceContext>('transit_stop');
  const [ambientEstimateC, setAmbientEstimateC] = useState<string>('42.5');
  const [reporterRole, setReporterRole] = useState<ReporterRole>('resident');
  const [description, setDescription] = useState<string>('');

  const [sensorLabel, setSensorLabel] = useState<string>('');
  const [sensorType, setSensorType] = useState<SensorType>('community_iot');
  const [sensorTempC, setSensorTempC] = useState<string>('41.2');
  const [humidityPct, setHumidityPct] = useState<string>('22');
  const [installedBy, setInstalledBy] = useState<string>('');

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (tracts.length > 0) {
      const preferred =
        tracts.find((t) => t.id === selectedTractId) ?? tracts[0];
      setTractId((prev) =>
        tracts.some((t) => t.id === prev) ? prev : preferred.id,
      );
    }
  }, [tracts, selectedTractId]);

  const activeTract = tracts.find((t) => t.id === tractId) ?? tracts[0];
  const resolvedLng = draftPinCoords?.[0] ?? activeTract?.centroid[0] ?? -112.074;
  const resolvedLat = draftPinCoords?.[1] ?? activeTract?.centroid[1] ?? 33.448;

  const handlePickFromMap = () => {
    setPickPinOnMapMode(true);
    void navigate({ to: '/explorer' });
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeTract) return;

    const parsed = CreateReportInputSchema.safeParse({
      cityId: activeCityId,
      tractId: activeTract.id,
      neighborhood: activeTract.name,
      lat: Number(resolvedLat.toFixed(5)),
      lng: Number(resolvedLng.toFixed(5)),
      severity,
      surfaceContext,
      ambientEstimateC: Number(ambientEstimateC),
      description,
      reporterRole,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid report fields');
      return;
    }

    try {
      await createReport.mutateAsync(parsed.data);
      setDescription('');
      setDraftPinCoords(null);
      closeReportDialog();
      showToast(`Heat observation logged for ${activeTract.name}`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save heat report',
      );
    }
  };

  const handleSubmitSensor = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeTract) return;

    const parsed = CreateSensorInputSchema.safeParse({
      cityId: activeCityId,
      tractId: activeTract.id,
      label: sensorLabel,
      sensorType,
      lat: Number(resolvedLat.toFixed(5)),
      lng: Number(resolvedLng.toFixed(5)),
      currentTempC: Number(sensorTempC),
      humidityPct: Number(humidityPct),
      installedBy,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid sensor fields');
      return;
    }

    try {
      await createSensor.mutateAsync(parsed.data);
      setSensorLabel('');
      setInstalledBy('');
      setDraftPinCoords(null);
      closeReportDialog();
      showToast(`Sensor node "${parsed.data.label}" registered`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to register sensor node',
      );
    }
  };

  const tractOptions = tracts.map((t) => ({
    value: t.id,
    label: `${t.name} (${t.district})`,
  }));

  return (
    <AppDialog
      open={reportDialogOpen}
      onOpenChange={(open) => {
        if (!open) closeReportDialog();
      }}
      title="Contribute Civic Heat Telemetry"
      description="Log street-level heat distress observations or register a community microclimate sensor."
    >
      <RadixTabs.Root
        value={reportDialogTab}
        onValueChange={(val) => {
          setFormError(null);
          setReportDialogTab(val as 'report' | 'sensor');
        }}
      >
        <RadixTabs.List className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          <RadixTabs.Trigger
            value="report"
            className="cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs"
          >
            Log Heat Report
          </RadixTabs.Trigger>
          <RadixTabs.Trigger
            value="sensor"
            className="cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs"
          >
            Register Sensor Node
          </RadixTabs.Trigger>
        </RadixTabs.List>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <div className="font-mono tabular-nums text-slate-700">
            Pin: {resolvedLat.toFixed(4)}, {resolvedLng.toFixed(4)}
          </div>
          <button
            type="button"
            onClick={handlePickFromMap}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            <Crosshair className="h-3.5 w-3.5 text-blue-700" />
            <span>Pick on Map</span>
          </button>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Neighborhood Tract
          </label>
          <AppSelect
            ariaLabel="Select neighborhood tract"
            value={tractId}
            onValueChange={(val) => {
              setTractId(val);
              setDraftPinCoords(null);
            }}
            options={tractOptions}
          />
        </div>

        {formError && (
          <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {formError}
          </div>
        )}

        <RadixTabs.Content value="report" className="mt-4">
          <form onSubmit={handleSubmitReport} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Severity
                </label>
                <AppSelect
                  ariaLabel="Heat severity"
                  value={severity}
                  onValueChange={(val) => setSeverity(val as ReportSeverity)}
                  options={[
                    { value: 'moderate', label: 'Moderate Heat' },
                    { value: 'high', label: 'High Heat' },
                    { value: 'extreme', label: 'Extreme Heat' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Surface Context
                </label>
                <AppSelect
                  ariaLabel="Surface context"
                  value={surfaceContext}
                  onValueChange={(val) =>
                    setSurfaceContext(val as SurfaceContext)
                  }
                  options={[
                    { value: 'transit_stop', label: 'Unshaded Transit Stop' },
                    { value: 'asphalt', label: 'Exposed Asphalt' },
                    {
                      value: 'apartment_no_ac',
                      label: 'Housing Cooling Deficit',
                    },
                    { value: 'park_deficit', label: 'Park / Shade Deficit' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ambient-est-input"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Ambient Estimate (°C)
                </label>
                <input
                  id="ambient-est-input"
                  type="number"
                  step="0.1"
                  min={20}
                  max={58}
                  value={ambientEstimateC}
                  onChange={(e) => setAmbientEstimateC(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Observer Role
                </label>
                <AppSelect
                  ariaLabel="Reporter role"
                  value={reporterRole}
                  onValueChange={(val) => setReporterRole(val as ReporterRole)}
                  options={[
                    { value: 'resident', label: 'Resident' },
                    { value: 'community_org', label: 'Community Organization' },
                    { value: 'researcher', label: 'Field Researcher' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="report-description"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Field Observation
              </label>
              <textarea
                id="report-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe shade availability, pavement glare, or cooling access issues..."
                className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={closeReportDialog}
                className="w-full cursor-pointer whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createReport.isPending}
                className="w-full cursor-pointer whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 sm:w-auto"
              >
                {createReport.isPending ? 'Saving...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </RadixTabs.Content>

        <RadixTabs.Content value="sensor" className="mt-4">
          <form onSubmit={handleSubmitSensor} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sensor-label"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Sensor Node Name
                </label>
                <input
                  id="sensor-label"
                  type="text"
                  value={sensorLabel}
                  onChange={(e) => setSensorLabel(e.target.value)}
                  placeholder="e.g. Oak St Shade Post"
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Network Type
                </label>
                <AppSelect
                  ariaLabel="Sensor network type"
                  value={sensorType}
                  onValueChange={(val) => setSensorType(val as SensorType)}
                  options={[
                    { value: 'community_iot', label: 'Community IoT (LoRaWAN)' },
                    {
                      value: 'municipal_station',
                      label: 'Municipal Weather Station',
                    },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sensor-temp"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Current Reading (°C)
                </label>
                <input
                  id="sensor-temp"
                  type="number"
                  step="0.1"
                  min={0}
                  max={60}
                  value={sensorTempC}
                  onChange={(e) => setSensorTempC(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="sensor-humidity"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Relative Humidity (%)
                </label>
                <input
                  id="sensor-humidity"
                  type="number"
                  step="1"
                  min={5}
                  max={100}
                  value={humidityPct}
                  onChange={(e) => setHumidityPct(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sensor-steward"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Steward / Organization
              </label>
              <input
                id="sensor-steward"
                type="text"
                value={installedBy}
                onChange={(e) => setInstalledBy(e.target.value)}
                placeholder="e.g. Barrio Shade Collective"
                className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={closeReportDialog}
                className="w-full cursor-pointer whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createSensor.isPending}
                className="w-full cursor-pointer whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 sm:w-auto"
              >
                {createSensor.isPending ? 'Registering...' : 'Register Sensor'}
              </button>
            </div>
          </form>
        </RadixTabs.Content>
      </RadixTabs.Root>
    </AppDialog>
  );
}
