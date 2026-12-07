import { useNavigate } from '@tanstack/react-router';
import { MapPin, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useCitiesQuery,
  useReportsQuery,
  useSensorsQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import {
  formatRelativeTime,
  formatTemp,
  severityLabel,
  severityTextClass,
  surfaceContextLabel,
} from '../shared/lib/format.ts';
import type { ReportSeverity } from '../shared/schemas/heat.ts';

export function ReportsPage() {
  const navigate = useNavigate();
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const openReportDialog = useAtlasStore((s) => s.openReportDialog);
  const selectTract = useAtlasStore((s) => s.selectTract);

  const [severityFilter, setSeverityFilter] = useState<'all' | ReportSeverity>(
    'all',
  );
  const [sensorFilter, setSensorFilter] = useState<
    'all' | 'community_iot' | 'municipal_station'
  >('all');

  const { data: cities = [] } = useCitiesQuery();
  const { data: reports = [], isLoading: reportsLoading } =
    useReportsQuery(activeCityId);
  const { data: sensors = [], isLoading: sensorsLoading } =
    useSensorsQuery(activeCityId);

  const filteredReports = useMemo(
    () =>
      reports.filter((r) =>
        severityFilter === 'all' ? true : r.severity === severityFilter,
      ),
    [reports, severityFilter],
  );

  const filteredSensors = useMemo(
    () =>
      sensors.filter((s) =>
        sensorFilter === 'all' ? true : s.sensorType === sensorFilter,
      ),
    [sensors, sensorFilter],
  );

  const handleInspectOnMap = (tractId: string) => {
    selectTract(tractId);
    void navigate({ to: '/explorer' });
  };

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col bg-slate-50 md:min-h-[calc(100dvh-3.5rem)]">
      <CityToolbar cities={cities} showExtrusionToggle={false} />

      <div className="mx-auto w-full max-w-[1440px] space-y-5 p-4 sm:space-y-6 sm:p-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Citizen Heat Reports & Sensor Registry
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Community-verified microclimate observations and local IoT sensor
            nodes stored in DuckDB.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Citizen Heat Observations
                </h2>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
                  {filteredReports.length} logged observations
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5">
                  {(['all', 'extreme', 'high', 'moderate'] as const).map(
                    (sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setSeverityFilter(sev)}
                        className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                          severityFilter === sev
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sev}
                      </button>
                    ),
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openReportDialog('report')}
                  className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Report</span>
                </button>
              </div>
            </div>

            {reportsLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded bg-slate-100"
                  />
                ))}
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No reports match this severity filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredReports.map((report) => (
                  <article key={report.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {report.neighborhood}
                        </h3>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className={`text-xs ${severityTextClass(report.severity)}`}>
                          {severityLabel(report.severity)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs text-slate-500">
                          {surfaceContextLabel(report.surfaceContext)}
                        </span>
                      </div>

                      <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {formatTemp(report.ambientEstimateC, temperatureUnit)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      {report.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="capitalize">
                          {report.reporterRole.replace('_', ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(report.reportedAt)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInspectOnMap(report.tractId)}
                        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-medium text-blue-700 hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>View Tract on Map</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Community Sensor Registry
                </h2>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
                  {filteredSensors.length} deployed nodes
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'community_iot', label: 'IoT' },
                      { id: 'municipal_station', label: 'City' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSensorFilter(opt.id)}
                      className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        sensorFilter === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => openReportDialog('sensor')}
                  className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Node</span>
                </button>
              </div>
            </div>

            {sensorsLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 animate-pulse rounded bg-slate-100"
                  />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredSensors.map((sensor) => (
                  <div key={sensor.id} className="px-5 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {sensor.label}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {sensor.installedBy} ·{' '}
                          {sensor.sensorType === 'community_iot'
                            ? 'Community LoRaWAN'
                            : 'Municipal Station'}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                          {formatTemp(sensor.currentTempC, temperatureUnit)}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-500">
                          {sensor.humidityPct}% RH
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span
                        className={
                          sensor.status === 'active'
                            ? 'text-teal-700 font-medium'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {sensor.status === 'active'
                          ? 'Active Telemetry'
                          : 'Calibration Maintenance'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleInspectOnMap(sensor.tractId)}
                        className="cursor-pointer font-mono tabular-nums text-[11px] text-blue-700 hover:underline"
                      >
                        {sensor.lat.toFixed(3)}, {sensor.lng.toFixed(3)}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
