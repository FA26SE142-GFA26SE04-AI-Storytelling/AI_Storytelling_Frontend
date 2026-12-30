'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  allTimeRange,
  bucketCount,
  MAX_BUCKETS,
  presetRange,
  rangeError,
  STAT_PRESET_LABEL,
  type StatPreset,
  type StatRange,
} from '@/app/lib/statPeriods';
import type { StatGroupBy, StatsMeta } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/StatsFilterBar.css';

export type StatsFilterValue = { range: StatRange; groupBy: StatGroupBy | 'auto' };

const presets = ['last7', 'last30', 'thisMonth', 'lastMonth', 'thisQuarter', 'thisYear', 'all', 'custom'] as const satisfies readonly StatPreset[];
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

function navigatePresets(event: KeyboardEvent<HTMLButtonElement>) {
  const { key, currentTarget } = event;
  const buttons = Array.from(currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
  const current = buttons.indexOf(currentTarget);
  if (current < 0) return;
  let next: number;
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      next = (current + buttons.length - 1) % buttons.length;
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      next = (current + 1) % buttons.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = buttons.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const button = buttons[next];
  button?.focus();
  button?.click();
}

export default function StatsFilterBar({
  value,
  onChange,
  meta,
  filters,
  activeFilterCount = 0,
  onClearFilters,
}: {
  value: StatsFilterValue;
  onChange: (next: StatsFilterValue) => void;
  meta: StatsMeta | null;
  filters?: ReactNode;
  activeFilterCount?: number;
  onClearFilters?: () => void;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const popoverId = `${id}-filters`;
  const { range, groupBy } = value;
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
    onChange({ range: next, groupBy: exceedsBucketLimit(next, groupBy) ? 'auto' : groupBy });
  }

  const hasFilters = filters !== null && filters !== undefined && filters !== false;
  const canFocusSelected = presets.some((preset) => preset === displayedRange.preset && (preset !== 'all' || meta));

  return (
    <div className="stats-filter-bar">
      <div className="stats-filter-row">
        <div className="stats-filter-presets" role="radiogroup" aria-label="Lọc theo thời gian">
          {presets.map((preset) => {
            const selected = displayedRange.preset === preset;
            const unavailable = preset === 'all' && !meta;
            return (
              <button
                key={preset}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={!unavailable && (selected || (!canFocusSelected && preset === 'last7')) ? 0 : -1}
                className={selected ? 'btn btn-p' : 'btn btn-s'}
                disabled={unavailable}
                title={unavailable ? 'Chưa lấy được mốc dữ liệu' : undefined}
                onKeyDown={navigatePresets}
                onClick={() => {
                  if (selected || unavailable) return;
                  if (preset === 'all') {
                    if (meta) selectRange(allTimeRange(meta));
                  } else {
                    selectRange(preset === 'custom' ? { ...range, preset } : presetRange(preset));
                  }
                }}
              >
                {STAT_PRESET_LABEL[preset]}
              </button>
            );
          })}
        </div>
        <label className="stats-filter-grouping">
          Xem theo
          <select
            className="inp"
            aria-label="Xem theo"
            value={groupBy}
            disabled={Boolean(error)}
            onChange={(event) => {
              const option = groupOptions.find(({ value }) => value === event.target.value)?.value;
              if (option && option !== groupBy && !error && !exceedsBucketLimit(displayedRange, option)) {
                onChange({ ...value, groupBy: option });
              }
            }}
          >
            {groupOptions.map(({ value: option, label }) => {
              const overLimit = exceedsBucketLimit(displayedRange, option);
              return <option key={option} value={option} disabled={overLimit} title={overLimit ? tooManyBuckets : undefined}>{label}</option>;
            })}
          </select>
        </label>
        {hasFilters && (
          <>
            <button type="button" className="btn btn-s stats-filter-trigger" popoverTarget={popoverId}>
              {activeFilterCount > 0 ? `Lọc (${activeFilterCount})` : 'Lọc'}
              <ChevronDown size={14} aria-hidden="true" />
            </button>
            <div className="stats-filter-popover" id={popoverId} popover="auto" role="region" aria-label="Bộ lọc">
              {filters}
              <button type="button" className="btn btn-g" onClick={onClearFilters} disabled={!onClearFilters}>Xoá lọc</button>
            </div>
          </>
        )}
      </div>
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
    </div>
  );
}
