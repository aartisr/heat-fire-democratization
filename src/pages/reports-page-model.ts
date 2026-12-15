import type { CitizenReport, ReportSeverity, SensorNode } from '../shared/schemas/heat.ts';

export type ReportSeverityFilter = 'all' | ReportSeverity;
export type SensorTypeFilter = 'all' | 'community_iot' | 'municipal_station';

export function filterReports(reports: CitizenReport[], severity: ReportSeverityFilter): CitizenReport[] {
  return severity === 'all' ? reports : reports.filter((report) => report.severity === severity);
}

export function filterSensors(sensors: SensorNode[], sensorType: SensorTypeFilter): SensorNode[] {
  return sensorType === 'all' ? sensors : sensors.filter((sensor) => sensor.sensorType === sensorType);
}
