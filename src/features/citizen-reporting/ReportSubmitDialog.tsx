import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { AppDialog, AppSelect, RadixTabs } from '../../shared/ui/primitives.tsx';
import { ReportDialogLocationBar } from './ReportDialogControls.tsx';
import { ReportDialogForm, SensorDialogForm } from './ReportDialogForms.tsx';
import { useReportSubmitDialog } from './use-report-submit-dialog.ts';

export function ReportSubmitDialog() {
  const reportDialogOpen = useAtlasStore((state) => state.reportDialogOpen);
  const reportDialogTab = useAtlasStore((state) => state.reportDialogTab);
  const dialog = useReportSubmitDialog();

  return (
    <AppDialog
      open={reportDialogOpen}
      onOpenChange={(open) => {
        if (!open) dialog.closeReportDialog();
      }}
      title="Contribute Civic Heat Telemetry"
      description="Log street-level heat distress observations or register a community microclimate sensor."
    >
      <RadixTabs.Root value={reportDialogTab} onValueChange={dialog.handleTabChange}>
        <RadixTabs.List className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
          <RadixTabs.Trigger value="report" className="cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs">
            Log Heat Report
          </RadixTabs.Trigger>
          <RadixTabs.Trigger value="sensor" className="cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-xs">
            Register Sensor Node
          </RadixTabs.Trigger>
        </RadixTabs.List>

        <ReportDialogLocationBar
          latitude={dialog.resolvedLat}
          longitude={dialog.resolvedLng}
          onPickFromMap={dialog.handlePickFromMap}
        />

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Neighborhood Tract
          </label>
          <AppSelect
            ariaLabel="Select neighborhood tract"
            value={dialog.tractId}
            onValueChange={dialog.handleTractChange}
            options={dialog.tractOptions}
          />
        </div>

        {dialog.formError && (
          <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {dialog.formError}
          </div>
        )}

        <RadixTabs.Content value="report" className="mt-4">
          <ReportDialogForm
            severity={dialog.severity}
            surfaceContext={dialog.surfaceContext}
            ambientEstimateC={dialog.ambientEstimateC}
            reporterRole={dialog.reporterRole}
            description={dialog.description}
            onSeverityChange={dialog.setSeverity}
            onSurfaceContextChange={dialog.setSurfaceContext}
            onAmbientEstimateChange={dialog.setAmbientEstimateC}
            onReporterRoleChange={dialog.setReporterRole}
            onDescriptionChange={dialog.setDescription}
            onSubmit={dialog.handleSubmitReport}
            pending={dialog.reportPending}
            onCancel={dialog.closeReportDialog}
          />
        </RadixTabs.Content>

        <RadixTabs.Content value="sensor" className="mt-4">
          <SensorDialogForm
            sensorLabel={dialog.sensorLabel}
            sensorType={dialog.sensorType}
            sensorTempC={dialog.sensorTempC}
            humidityPct={dialog.humidityPct}
            installedBy={dialog.installedBy}
            onSensorLabelChange={dialog.setSensorLabel}
            onSensorTypeChange={dialog.setSensorType}
            onSensorTempChange={dialog.setSensorTempC}
            onHumidityChange={dialog.setHumidityPct}
            onInstalledByChange={dialog.setInstalledBy}
            onSubmit={dialog.handleSubmitSensor}
            pending={dialog.sensorPending}
            onCancel={dialog.closeReportDialog}
          />
        </RadixTabs.Content>
      </RadixTabs.Root>
    </AppDialog>
  );
}
