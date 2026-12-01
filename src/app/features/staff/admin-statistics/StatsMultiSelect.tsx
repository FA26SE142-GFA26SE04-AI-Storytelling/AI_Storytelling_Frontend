import { ChevronDown } from 'lucide-react';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export default function StatsMultiSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <details className="admin-stats-multi" onKeyDown={(event) => {
      if (event.key === 'Escape' && event.currentTarget.open) {
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary className="btn btn-s">
        {label}{value.length > 0 && ` (${value.length})`}
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="admin-stats-options" role="group" aria-label={label}>
        {options.length === 0 && <p className="sub">Chưa có lựa chọn.</p>}
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="checkbox"
              checked={value.includes(option.value)}
              onChange={(event) => onChange(event.target.checked
                ? [...value, option.value]
                : value.filter((selected) => selected !== option.value))}
            />
            {option.label}
          </label>
        ))}
      </div>
    </details>
  );
}
