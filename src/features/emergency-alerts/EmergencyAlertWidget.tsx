import { Flame, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';

export interface EmergencyAlertItem {
  id: string;
  type: 'heat_warning' | 'fire_hazard' | 'sensor_alert';
  title: string;
  description: string;
  severity: 'extreme' | 'high' | 'moderate';
  timestamp: string;
  tractName?: string;
}

export function EmergencyAlertWidget() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const [alerts, setAlerts] = useState<EmergencyAlertItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const fetchAlerts = async () => {
      try {
        const res = await fetch(`/api/cities/${activeCityId}/alerts`);
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { alerts: EmergencyAlertItem[] };
        if (!cancelled && json.alerts) {
          setAlerts(json.alerts);
        }
      } catch {
        // Ignore network hiccups during background polling
      }
    };

    void fetchAlerts();
    const interval = setInterval(fetchAlerts, 20000); // Poll every 20s

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeCityId]);

  const activeAlerts = alerts.filter((a) => !dismissedIds.has(a.id));

  if (activeAlerts.length === 0) return null;

  const handleDismiss = (id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <div
      role="region"
      aria-label="Active emergency heat and fire warnings"
      className="fixed bottom-3 left-3 right-3 z-50 flex w-auto max-w-sm flex-col gap-2.5 pointer-events-none sm:bottom-6 sm:left-auto sm:right-6 sm:w-full"
    >
      {activeAlerts.map((alert) => {
        const isExtreme = alert.severity === 'extreme';
        return (
          <div
            key={alert.id}
            className={`pointer-events-auto relative flex items-start gap-3 rounded-lg border p-4 shadow-xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
              isExtreme
                ? 'border-red-300 bg-red-950/95 text-white shadow-red-950/20'
                : 'border-amber-300 bg-amber-950/95 text-white shadow-amber-950/20'
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isExtreme
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-amber-600 text-white'
              }`}
            >
              {alert.type === 'fire_hazard' ? (
                <Flame className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wide uppercase font-mono text-red-200">
                  {alert.type === 'fire_hazard' ? 'Fire Hazard' : 'Heat Warning'}
                </span>
                <span className="text-[10px] font-mono text-slate-300">
                  Live Feed
                </span>
              </div>
              <div className="mt-0.5 text-xs font-semibold leading-tight text-white">
                {alert.title}
              </div>
              <p className="mt-1 text-[11px] text-slate-200 leading-snug">
                {alert.description}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleDismiss(alert.id)}
              aria-label="Dismiss alert"
              className="cursor-pointer text-slate-300 hover:text-white transition-colors p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
