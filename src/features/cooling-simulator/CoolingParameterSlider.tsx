import { AppSlider } from '../../shared/ui/primitives.tsx';

interface CoolingParameterSliderProps {
  label: string;
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueClassName?: string;
  valuePrefix?: string;
  valueSuffix?: string;
  onValueChange: (value: number) => void;
}

export function CoolingParameterSlider({
  label,
  ariaLabel,
  value,
  min,
  max,
  step,
  valueClassName = 'text-blue-700',
  valuePrefix = '',
  valueSuffix = '%',
  onValueChange,
}: CoolingParameterSliderProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-800">{label}</span>
        <span className={`font-mono tabular-nums font-semibold ${valueClassName}`}>
          {valuePrefix}{value}{valueSuffix}
        </span>
      </div>
      <AppSlider
        ariaLabel={ariaLabel}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={onValueChange}
      />
    </div>
  );
}
