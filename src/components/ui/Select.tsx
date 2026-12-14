import { Icon } from '@/components/ui/Icon';

export type SelectOption = string | { value: string; label: string };

export function Select({
  value,
  onChange,
  options,
  label,
  id,
  disabled = false,
  className = '',
  selectClassName = '',
}: {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<SelectOption>;
  label: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
}) {
  return (
    <div className={`relative ${className}`.trim()}>
      <select
        id={id}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`ui-select ${selectClassName}`.trim()}
      >
        {options.map((option) => {
          const item =
            typeof option === 'string' ? { value: option, label: option } : option;
          return (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          );
        })}
      </select>
      <Icon
        name="down"
        className="pointer-events-none absolute right-3 top-3.5 h-4! w-4! text-text-secondary"
      />
    </div>
  );
}
