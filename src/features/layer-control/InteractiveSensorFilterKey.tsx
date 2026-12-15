import type {
  InteractiveMapSensorFilterOption,
  SensorTypeFilter,
} from './interactive-map-legend-model.ts';

export function InteractiveSensorFilterKey({
  options,
  selected,
  onSelect,
}: {
  options: InteractiveMapSensorFilterOption[];
  selected: SensorTypeFilter;
  onSelect: (value: SensorTypeFilter) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelect(option.id)}
            className={`cursor-pointer whitespace-nowrap rounded px-1.5 py-1 font-medium transition-colors ${
              selected === option.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 text-[11px] text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-white bg-blue-700 shadow-2xs" />
          <span>Community IoT</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-white bg-slate-900 shadow-2xs" />
          <span>Municipal</span>
        </span>
      </div>
    </>
  );
}
