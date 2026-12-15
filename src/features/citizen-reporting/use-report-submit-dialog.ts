import { useNavigate } from '@tanstack/react-router';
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
  buildReportInput,
  buildSensorInput,
  resolveReportPin,
} from './report-submit-model.ts';

export function useReportSubmitDialog() {
  const navigate = useNavigate();
  const activeCityId = useAtlasStore((state) => state.activeCityId);
  const selectedTractId = useAtlasStore((state) => state.selectedTractId);
  const draftPinCoords = useAtlasStore((state) => state.draftPinCoords);
  const closeReportDialog = useAtlasStore((state) => state.closeReportDialog);
  const setReportDialogTab = useAtlasStore((state) => state.setReportDialogTab);
  const setPickPinOnMapMode = useAtlasStore((state) => state.setPickPinOnMapMode);
  const setDraftPinCoords = useAtlasStore((state) => state.setDraftPinCoords);
  const showToast = useAtlasStore((state) => state.showToast);
  const { data: tracts = [] } = useTractsQuery(activeCityId);
  const createReport = useCreateReportMutation(activeCityId);
  const createSensor = useCreateSensorMutation(activeCityId);

  const [tractId, setTractId] = useState('');
  const [severity, setSeverity] = useState<ReportSeverity>('high');
  const [surfaceContext, setSurfaceContext] =
    useState<SurfaceContext>('transit_stop');
  const [ambientEstimateC, setAmbientEstimateC] = useState('42.5');
  const [reporterRole, setReporterRole] = useState<ReporterRole>('resident');
  const [description, setDescription] = useState('');
  const [sensorLabel, setSensorLabel] = useState('');
  const [sensorType, setSensorType] = useState<SensorType>('community_iot');
  const [sensorTempC, setSensorTempC] = useState('41.2');
  const [humidityPct, setHumidityPct] = useState('22');
  const [installedBy, setInstalledBy] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (tracts.length === 0) return;
    const preferred = tracts.find((tract) => tract.id === selectedTractId) ?? tracts[0];
    setTractId((current) =>
      tracts.some((tract) => tract.id === current) ? current : preferred.id,
    );
  }, [tracts, selectedTractId]);

  const activeTract = tracts.find((tract) => tract.id === tractId) ?? tracts[0];
  const [resolvedLng, resolvedLat] = resolveReportPin(draftPinCoords, activeTract);

  const handlePickFromMap = () => {
    setPickPinOnMapMode(true);
    void navigate({ to: '/explorer' });
  };

  const handleTractChange = (value: string) => {
    setTractId(value);
    setDraftPinCoords(null);
  };

  const handleTabChange = (value: string) => {
    setFormError(null);
    setReportDialogTab(value as 'report' | 'sensor');
  };

  const handleSubmitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!activeTract) return;
    const parsed = CreateReportInputSchema.safeParse(
      buildReportInput({
        cityId: activeCityId,
        tract: activeTract,
        pin: [resolvedLng, resolvedLat],
        severity,
        surfaceContext,
        ambientEstimateC,
        description,
        reporterRole,
      }),
    );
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
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save heat report');
    }
  };

  const handleSubmitSensor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!activeTract) return;
    const parsed = CreateSensorInputSchema.safeParse(
      buildSensorInput({
        cityId: activeCityId,
        tract: activeTract,
        pin: [resolvedLng, resolvedLat],
        label: sensorLabel,
        sensorType,
        sensorTempC,
        humidityPct,
        installedBy,
      }),
    );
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
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to register sensor node');
    }
  };

  return {
    closeReportDialog,
    formError,
    handlePickFromMap,
    handleSubmitReport,
    handleSubmitSensor,
    handleTabChange,
    handleTractChange,
    humidityPct,
    installedBy,
    resolvedLat,
    resolvedLng,
    sensorLabel,
    sensorTempC,
    sensorType,
    setAmbientEstimateC,
    setDescription,
    setHumidityPct,
    setInstalledBy,
    setReporterRole,
    setSensorLabel,
    setSensorTempC,
    setSensorType,
    setSeverity,
    setSurfaceContext,
    severity,
    surfaceContext,
    ambientEstimateC,
    reporterRole,
    description,
    tractId,
    tractOptions: tracts.map((tract) => ({
      value: tract.id,
      label: `${tract.name} (${tract.district})`,
    })),
    reportPending: createReport.isPending,
    sensorPending: createSensor.isPending,
  };
}
