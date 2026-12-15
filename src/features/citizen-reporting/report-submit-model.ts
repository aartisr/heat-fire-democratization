import type {
  CreateReportInput,
  CreateSensorInput,
  NeighborhoodTract,
  ReportSeverity,
  ReporterRole,
  SensorType,
  SurfaceContext,
} from '../../shared/schemas/heat.ts';

export function resolveReportPin(
  draftPinCoords: [number, number] | null | undefined,
  tract: NeighborhoodTract | undefined,
): [number, number] {
  return [
    draftPinCoords?.[0] ?? tract?.centroid[0] ?? -112.074,
    draftPinCoords?.[1] ?? tract?.centroid[1] ?? 33.448,
  ];
}

export function buildReportInput(args: {
  cityId: string;
  tract: NeighborhoodTract;
  pin: [number, number];
  severity: ReportSeverity;
  surfaceContext: SurfaceContext;
  ambientEstimateC: string;
  description: string;
  reporterRole: ReporterRole;
}): Omit<CreateReportInput, 'cityId' | 'tractId' | 'neighborhood'> & Pick<CreateReportInput, 'cityId' | 'tractId' | 'neighborhood'> {
  return {
    cityId: args.cityId,
    tractId: args.tract.id,
    neighborhood: args.tract.name,
    lat: Number(args.pin[1].toFixed(5)),
    lng: Number(args.pin[0].toFixed(5)),
    severity: args.severity,
    surfaceContext: args.surfaceContext,
    ambientEstimateC: Number(args.ambientEstimateC),
    description: args.description,
    reporterRole: args.reporterRole,
  };
}

export function buildSensorInput(args: {
  cityId: string;
  tract: NeighborhoodTract;
  pin: [number, number];
  label: string;
  sensorType: SensorType;
  sensorTempC: string;
  humidityPct: string;
  installedBy: string;
}): CreateSensorInput {
  return {
    cityId: args.cityId,
    tractId: args.tract.id,
    label: args.label,
    sensorType: args.sensorType,
    lat: Number(args.pin[1].toFixed(5)),
    lng: Number(args.pin[0].toFixed(5)),
    currentTempC: Number(args.sensorTempC),
    humidityPct: Number(args.humidityPct),
    installedBy: args.installedBy,
  };
}
