import { z } from 'zod';

export const EmergencyAlertItemSchema = z.object({
  id: z.string(),
  type: z.enum(['heat_warning', 'fire_hazard', 'wildfire', 'sensor_alert']),
  title: z.string(),
  description: z.string(),
  severity: z.enum(['extreme', 'high', 'moderate']),
  timestamp: z.string(),
  tractName: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  sourceLabel: z.string().optional(),
  isScenario: z.boolean().optional(),
});
export type EmergencyAlertItem = z.infer<typeof EmergencyAlertItemSchema>;
