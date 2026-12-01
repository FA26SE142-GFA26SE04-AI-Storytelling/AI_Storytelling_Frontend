import { isValidElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StatsFilterBar, { type StatsFilterValue } from '@/app/components/stats/StatsFilterBar';

const host = vi.hoisted(() => ({
  cursor: 0,
  slots: [] as { value: unknown }[],
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useId: () => 'stats-filter',
  useState<T>(initial: T) {
    const index = host.cursor++;
    const slot = (host.slots[index] ??= { value: initial });
    return [slot.value as T, (next: T) => { slot.value = next; }] as const;
  },
}));

type ElementProps = {
  children?: ReactNode;
  'aria-label'?: string;
  role?: string;
  disabled?: boolean;
  onClick?: () => void;
  onChange?: (event: { target: { value?: string; checked?: boolean } }) => void;
};

function find(node: ReactNode, match: (props: ElementProps) => boolean): ElementProps | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const result = find(child, match);
      if (result) return result;
    }
  }
  if (isValidElement<ElementProps>(node)) {
    if (match(node.props)) return node.props;
    return find(node.props.children, match);
  }
}

function setup(groupBy: StatsFilterValue['groupBy'] = 'auto') {
  let value: StatsFilterValue = {
    range: { preset: 'thisMonth', from: '2026-12-01', to: '2026-12-01' },
    groupBy,
    compare: false,
  };
  const onChange = vi.fn((next: StatsFilterValue) => { value = next; });
  const render = () => {
    host.cursor = 0;
    return StatsFilterBar({ value, onChange });
  };
  const control = (label: string) => {
    const props = find(render(), (entry) => entry.children === label || entry['aria-label'] === label);
    if (!props) throw new Error(`Không tìm thấy ${label}`);
    return props;
  };
  return { render, control, onChange };
}

beforeEach(() => {
  host.slots.length = 0;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 1, 12));
});

afterEach(() => vi.useRealTimers());

describe('StatsFilterBar', () => {
  it('uses the primary button only for the checked preset', () => {
    const { control } = setup();
    const appearance = (label: string) => {
      const props = control(label) as ElementProps & { className: string; 'aria-checked': boolean };
      return [props.className, props['aria-checked']];
    };
    expect(appearance('Tháng này')).toEqual(['btn btn-p', true]);
    expect(appearance('Năm nay')).toEqual(['btn btn-s', false]);

    control('Năm nay').onClick!();

    expect(appearance('Năm nay')).toEqual(['btn btn-p', true]);
    expect(appearance('Tháng này')).toEqual(['btn btn-s', false]);
  });

  it('keeps grouping button labels on one line', () => {
    const css = readFileSync(new URL('../../../app/styles/components/stats/StatsFilterBar.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.stats-filter-grouping\s+\.seg\s+button\s*\{[^}]*white-space:\s*nowrap/);
  });

  it('disables daily grouping after selecting the current year', () => {
    const { control } = setup();

    control('Năm nay').onClick!();

    expect(control('Ngày').disabled).toBe(true);
  });

  it('resets daily grouping to auto when selecting a long range', () => {
    const { control, onChange } = setup('day');

    control('Năm nay').onClick!();

    expect(onChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ groupBy: 'auto' }));
  });

  it.each([
    ['Đến ngày', '2026-11-30', 'Ngày kết thúc phải sau ngày bắt đầu.'],
    ['Từ ngày', '2023-12-01', 'Khoảng thời gian tối đa là 2 năm.'],
  ])('shows an inline error for an invalid custom date in %s', (label, value, message) => {
    const { control, onChange, render } = setup();
    control('Tùy chọn').onClick!();
    onChange.mockClear();

    control(label).onChange!({ target: { value } });

    expect(find(render(), (props) => props.role === 'alert' && props.children === message)).toBeDefined();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('enables comparison', () => {
    const { control, onChange } = setup();

    control('So với kỳ trước').onChange!({ target: { checked: true } });

    expect(onChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ compare: true }));
  });
});
