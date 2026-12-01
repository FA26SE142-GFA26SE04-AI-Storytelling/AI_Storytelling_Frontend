'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import {
  bucketCount,
  MAX_BUCKETS,
  presetRange,
  rangeError,
  STAT_PRESET_LABEL,
  type StatPreset,
  type StatRange,
} from '@/app/lib/statPeriods';
import type { StatGroupBy } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/StatsFilterBar.css';

export type StatsFilterValue = { range: StatRange; groupBy: StatGroupBy | 'auto'; compare: boolean };

const presets = Object.keys(STAT_PRESET_LABEL) as StatPreset[];
const groupOptions = [
  { value: 'auto', label: 'Tự động' },
  { value: 'day', label: 'Ngày' },
  { value: 'week', label: 'Tuần' },
  { value: 'month', label: 'Tháng' },
] as const;
const tooManyBuckets = 'Quá nhiều điểm cho khoảng thời gian này';

function exceedsBucketLimit(range: StatRange, groupBy: StatsFilterValue['groupBy']) {
  return groupBy !== 'auto' && bucketCount(range.from, range.to, groupBy) > MAX_BUCKETS;
}

function navigatePresets(event: KeyboardEvent<HTMLButtonElement>, index: number) {
  const { key, currentTarget } = event;
  let next: number;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      next = (index + presets.length - 1) % presets.length;
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      next = (index + 1) % presets.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = presets.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const button = currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next];
  button?.focus();
  button?.click();
}

export default function StatsFilterBar({
  value,
  onChange,
}: {
  value: StatsFilterValue;
  onChange: (next: StatsFilterValue) => void;
}) {
  const errorId = useId();
  const { range, groupBy, compare } = value;
  const rangeKey = `${range.preset}:${range.from}:${range.to}`;
  const [draft, setDraft] = useState<{ source: string; range: StatRange } | null>(null);
  const displayedRange = draft?.source === rangeKey ? draft.range : range;
  const custom = displayedRange.preset === 'custom';
  const missingDate = !displayedRange.from || !displayedRange.to;
  const error = custom
    ? missingDate ? 'Vui lòng chọn ngày bắt đầu và ngày kết thúc.' : rangeError(displayedRange.from, displayedRange.to)
    : null;

  function selectRange(next: StatRange) {
    if (!next.from || !next.to || rangeError(next.from, next.to)) {
      setDraft({ source: rangeKey, range: next });
      return;
    }

    setDraft(null);
    onChange({ range: next, groupBy: exceedsBucketLimit(next, groupBy) ? 'auto' : groupBy, compare });
  }

  return (
    <div className="stats-filter-bar">
      <div className="stats-filter-presets" role="radiogroup" aria-label="Lọc theo thời gian">
        {presets.map((preset, index) => {
          const selected = displayedRange.preset === preset;
          return (
            <button
              key={preset}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              className={selected ? 'btn btn-p' : 'btn btn-s'}
              onKeyDown={(event) => navigatePresets(event, index)}
              onClick={() => {
                if (selected) return;
                selectRange(preset === 'custom' ? { ...range, preset } : presetRange(preset));
              }}
            >
              {STAT_PRESET_LABEL[preset]}
            </button>
          );
        })}
      </div>
      <div className="stats-filter-options">
        {custom && (
          <div className="stats-filter-custom">
            <div className="stats-filter-dates">
              {([
                ['from', 'Từ', 'Từ ngày'],
                ['to', 'Đến', 'Đến ngày'],
              ] as const).map(([field, label, ariaLabel]) => (
                <label key={field}>
                  {label}
                  <input
                    type="date"
                    className="inp"
                    aria-label={ariaLabel}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={displayedRange[field]}
                    onChange={(event) => selectRange({ ...displayedRange, [field]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            {error && <span id={errorId} role="alert" className="notice warn" data-inline-notice>{error}</span>}
          </div>
        )}
        <div className="stats-filter-grouping" role="group" aria-label="Xem theo">
          <span aria-hidden="true">Xem theo</span>
          <div className="seg">
            {groupOptions.map(({ value: option, label }) => {
              const overLimit = exceedsBucketLimit(displayedRange, option);
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={groupBy === option}
                  className={groupBy === option ? 'on' : undefined}
                  disabled={Boolean(error) || overLimit}
                  title={overLimit ? tooManyBuckets : undefined}
                  onClick={() => {
                    if (!error && !overLimit && groupBy !== option) onChange({ ...value, groupBy: option });
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="stats-filter-compare">
          <input
            type="checkbox"
            aria-label="So với kỳ trước"
            checked={compare}
            disabled={Boolean(error)}
            onChange={(event) => {
              if (!error) onChange({ ...value, compare: event.target.checked });
            }}
          />
          So với kỳ trước
        </label>
      </div>
    </div>
  );
}
