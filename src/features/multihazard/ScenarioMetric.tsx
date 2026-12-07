import type { LucideIcon } from 'lucide-react';

export function ScenarioMetric({
  label,
  value,
  icon: Icon,
  tone = 'text-slate-950',
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
      <div className="mt-2 text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${tone}`}>
        {value}
      </div>
    </div>
  );
}
