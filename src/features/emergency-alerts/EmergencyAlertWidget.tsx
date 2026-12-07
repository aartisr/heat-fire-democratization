import { ChevronDown, ChevronUp, Flame, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';

export interface EmergencyAlertItem {
  id: string;
  type: 'heat_warning' | 'fire_hazard' | 'wildfire' | 'sensor_alert';
  title: string;
  description: string;
  severity: 'extreme' | 'high' | 'moderate';
  timestamp: string;
  tractName?: string;
  lat?: number;
  lng?: number;
  sourceLabel?: string;
  isScenario?: boolean;
}

function AlertCard({
  alert,
  compact = false,
  onDismiss,
}: {
  alert: EmergencyAlertItem;
  compact?: boolean;
  onDismiss: (id: string) => void;
}) {
  const isExtreme = alert.severity === 'extreme';

  return (
    <div
      className={`pointer-events-auto relative flex items-start gap-2.5 rounded-lg border shadow-md backdrop-blur-md ${
        compact ? 'p-3' : 'gap-3 p-4 shadow-lg'
      } ${
        isExtreme
          ? 'border-red-300/80 bg-red-950/95 text-white shadow-red-950/15'
          : 'border-amber-300/80 bg-amber-950/95 text-white shadow-amber-950/15'
      }`}
    >
      <div
        className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full ${
          compact ? 'h-7 w-7' : 'h-8 w-8'
        } ${isExtreme ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'}`}
      >
        {alert.type === 'fire_hazard' || alert.type === 'wildfire' ? (
          <Flame className="h-4 w-4" />
        ) : (
          <ShieldAlert className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wide font-mono text-red-200">
            {alert.type === 'wildfire'
              ? 'Wildfire scenario'
              : alert.type === 'fire_hazard'
                ? 'Fire hazard'
                : 'Heat warning'}
          </span>
          {!compact && (
            <span className="text-[10px] font-mono text-slate-300">
              {alert.isScenario ? 'Scenario' : 'Live'}
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate text-xs font-semibold leading-tight text-white">
          {alert.title}
        </div>
        <p className={`mt-1 text-[11px] leading-snug text-slate-200 ${compact ? 'line-clamp-1' : 'line-clamp-3'}`}>
          {alert.description}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onDismiss(alert.id)}
        aria-label={`Dismiss ${alert.title}`}
        className="cursor-pointer rounded p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function EmergencyAlertWidget() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const [alerts, setAlerts] = useState<EmergencyAlertItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState(false);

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

  const highestSeverity = activeAlerts.some((alert) => alert.severity === 'extreme')
    ? 'Extreme'
    : activeAlerts.some((alert) => alert.severity === 'high')
      ? 'High'
      : 'Moderate';

  return (
    <div
      role="region"
      aria-label="Active emergency heat and fire warnings"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 flex w-auto max-w-sm flex-col gap-2.5 pointer-events-none sm:bottom-6 sm:left-auto sm:right-6 sm:w-full"
    >
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className={`pointer-events-auto inline-flex items-center justify-between gap-3 rounded-full border px-3.5 py-2 text-xs font-medium shadow-md backdrop-blur-md sm:rounded-lg sm:px-4 sm:py-2.5 ${
          highestSeverity === 'Extreme'
            ? 'border-red-300 bg-red-950/95 text-white'
            : 'border-amber-300 bg-amber-950/95 text-white'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${highestSeverity === 'Extreme' ? 'bg-red-300' : 'bg-amber-300'}`} />
          <span className="truncate">
            Alert center · {activeAlerts.length} active {highestSeverity.toLowerCase()} alert{activeAlerts.length === 1 ? '' : 's'}
          </span>
        </span>
        {expanded ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronUp className="h-4 w-4 shrink-0" />}
      </button>

      {expanded && (
        <div className="pointer-events-auto flex max-h-[45dvh] flex-col gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-950/95 p-2 shadow-xl sm:max-h-[min(60vh,520px)]">
          <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold text-white">
            <span>Active alerts</span>
            <button type="button" onClick={() => setExpanded(false)} className="rounded p-1 text-slate-400 hover:text-white" aria-label="Collapse alerts">
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
          {activeAlerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} compact onDismiss={handleDismiss} />
          ))}
        </div>
      )}

    </div>
  );
}
