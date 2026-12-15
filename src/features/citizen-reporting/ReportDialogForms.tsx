import type {
  ReportSeverity,
  ReporterRole,
  SensorType,
  SurfaceContext,
} from '../../shared/schemas/heat.ts';
import type { FormEvent } from 'react';
import { AppSelect } from '../../shared/ui/primitives.tsx';
import { ReportDialogSubmitActions } from './ReportDialogControls.tsx';

const inputClassName =
  'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none';
const numericInputClassName = `${inputClassName} font-mono tabular-nums`;
const labelClassName = 'mb-1.5 block text-xs font-medium text-slate-700';

export function ReportDialogForm({
  severity,
  surfaceContext,
  ambientEstimateC,
  reporterRole,
  description,
  onSeverityChange,
  onSurfaceContextChange,
  onAmbientEstimateChange,
  onReporterRoleChange,
  onDescriptionChange,
  onSubmit,
  pending,
  onCancel,
}: {
  severity: ReportSeverity;
  surfaceContext: SurfaceContext;
  ambientEstimateC: string;
  reporterRole: ReporterRole;
  description: string;
  onSeverityChange: (value: ReportSeverity) => void;
  onSurfaceContextChange: (value: SurfaceContext) => void;
  onAmbientEstimateChange: (value: string) => void;
  onReporterRoleChange: (value: ReporterRole) => void;
  onDescriptionChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClassName}>Severity</label>
          <AppSelect
            ariaLabel="Heat severity"
            value={severity}
            onValueChange={(value) => onSeverityChange(value as ReportSeverity)}
            options={[
              { value: 'moderate', label: 'Moderate Heat' },
              { value: 'high', label: 'High Heat' },
              { value: 'extreme', label: 'Extreme Heat' },
            ]}
          />
        </div>
        <div>
          <label className={labelClassName}>Surface Context</label>
          <AppSelect
            ariaLabel="Surface context"
            value={surfaceContext}
            onValueChange={(value) =>
              onSurfaceContextChange(value as SurfaceContext)
            }
            options={[
              { value: 'transit_stop', label: 'Unshaded Transit Stop' },
              { value: 'asphalt', label: 'Exposed Asphalt' },
              { value: 'apartment_no_ac', label: 'Housing Cooling Deficit' },
              { value: 'park_deficit', label: 'Park / Shade Deficit' },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ambient-est-input" className={labelClassName}>
            Ambient Estimate (°C)
          </label>
          <input
            id="ambient-est-input"
            type="number"
            step="0.1"
            min={20}
            max={58}
            value={ambientEstimateC}
            onChange={(event) => onAmbientEstimateChange(event.target.value)}
            className={numericInputClassName}
          />
        </div>
        <div>
          <label className={labelClassName}>Observer Role</label>
          <AppSelect
            ariaLabel="Reporter role"
            value={reporterRole}
            onValueChange={(value) => onReporterRoleChange(value as ReporterRole)}
            options={[
              { value: 'resident', label: 'Resident' },
              { value: 'community_org', label: 'Community Organization' },
              { value: 'researcher', label: 'Field Researcher' },
            ]}
          />
        </div>
      </div>

      <div>
        <label htmlFor="report-description" className={labelClassName}>
          Field Observation
        </label>
        <textarea
          id="report-description"
          rows={3}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          placeholder="Describe shade availability, pavement glare, or cooling access issues..."
          className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
        />
      </div>

      <ReportDialogSubmitActions
        pending={pending}
        pendingLabel="Saving..."
        submitLabel="Submit Report"
        onCancel={onCancel}
      />
    </form>
  );
}

export function SensorDialogForm({
  sensorLabel,
  sensorType,
  sensorTempC,
  humidityPct,
  installedBy,
  onSensorLabelChange,
  onSensorTypeChange,
  onSensorTempChange,
  onHumidityChange,
  onInstalledByChange,
  onSubmit,
  pending,
  onCancel,
}: {
  sensorLabel: string;
  sensorType: SensorType;
  sensorTempC: string;
  humidityPct: string;
  installedBy: string;
  onSensorLabelChange: (value: string) => void;
  onSensorTypeChange: (value: SensorType) => void;
  onSensorTempChange: (value: string) => void;
  onHumidityChange: (value: string) => void;
  onInstalledByChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sensor-label" className={labelClassName}>
            Sensor Node Name
          </label>
          <input
            id="sensor-label"
            type="text"
            value={sensorLabel}
            onChange={(event) => onSensorLabelChange(event.target.value)}
            placeholder="e.g. Oak St Shade Post"
            className={inputClassName}
          />
        </div>
        <div>
          <label className={labelClassName}>Network Type</label>
          <AppSelect
            ariaLabel="Sensor network type"
            value={sensorType}
            onValueChange={(value) => onSensorTypeChange(value as SensorType)}
            options={[
              { value: 'community_iot', label: 'Community IoT (LoRaWAN)' },
              { value: 'municipal_station', label: 'Municipal Weather Station' },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sensor-temp" className={labelClassName}>
            Current Reading (°C)
          </label>
          <input
            id="sensor-temp"
            type="number"
            step="0.1"
            min={0}
            max={60}
            value={sensorTempC}
            onChange={(event) => onSensorTempChange(event.target.value)}
            className={numericInputClassName}
          />
        </div>
        <div>
          <label htmlFor="sensor-humidity" className={labelClassName}>
            Relative Humidity (%)
          </label>
          <input
            id="sensor-humidity"
            type="number"
            step="1"
            min={5}
            max={100}
            value={humidityPct}
            onChange={(event) => onHumidityChange(event.target.value)}
            className={numericInputClassName}
          />
        </div>
      </div>

      <div>
        <label htmlFor="sensor-steward" className={labelClassName}>
          Steward / Organization
        </label>
        <input
          id="sensor-steward"
          type="text"
          value={installedBy}
          onChange={(event) => onInstalledByChange(event.target.value)}
          placeholder="e.g. Barrio Shade Collective"
          className={inputClassName}
        />
      </div>

      <ReportDialogSubmitActions
        pending={pending}
        pendingLabel="Registering..."
        submitLabel="Register Sensor"
        onCancel={onCancel}
      />
    </form>
  );
}
