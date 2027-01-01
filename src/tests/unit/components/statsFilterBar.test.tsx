import { Children, isValidElement, type ComponentProps, type ReactNode } from 'react';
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
  className?: string;
  title?: string;
  type?: string;
  popover?: string;
  popoverTarget?: string;
  id?: string;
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

function setup(
  groupBy: StatsFilterValue['groupBy'] = 'auto',
  props: Partial<ComponentProps<typeof StatsFilterBar>> = {},
) {
  let value: StatsFilterValue = {
    range: { preset: 'thisMonth', from: '2026-12-01', to: '2026-12-01' },
    groupBy,
  };
  const onChange = vi.fn((next: StatsFilterValue) => { value = next; });
  const render = () => {
    host.cursor = 0;
    return StatsFilterBar({ value, onChange, meta: null, ...props });
  };
  const control = (label: string) => {
    const props = find(render(), (entry) => Children.toArray(entry.children).includes(label) || entry['aria-label'] === label);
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

  it('keeps grouping and preset labels on one line', () => {
    const css = readFileSync(new URL('../../../app/styles/components/stats/StatsFilterBar.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.stats-filter-grouping\s*\{[^}]*white-space:\s*nowrap/);
    expect(css).toMatch(/\.stats-filter-presets\s*\{[^}]*overflow-x:\s*auto[^}]*white-space:\s*nowrap/);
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

  it('singleRow_noCompareCheckbox', () => {
    const { render } = setup();
    const row = find(render(), (props) => props.className === 'stats-filter-row');
    expect(find(row?.children, (props) => props.role === 'radiogroup')).toBeDefined();
    expect(find(row?.children, (props) => props['aria-label'] === 'Xem theo')).toBeDefined();
    expect(find(render(), (props) => props.type === 'checkbox')).toBeUndefined();
  });

  it('filterButton_showsCount and targets a light-dismiss popover', () => {
    const clear = vi.fn();
    const { control, render } = setup('auto', {
      filters: <span>Trạng thái</span>,
      activeFilterCount: 2,
      onClearFilters: clear,
    });
    const trigger = control('Lọc (2)');
    const popover = find(render(), (props) => props.popover === 'auto');
    expect(trigger.popoverTarget).toBeTruthy();
    expect(popover?.id).toBe(trigger.popoverTarget);
    expect(find(popover?.children, (props) => props.children === 'Trạng thái')).toBeDefined();
    control('Xoá lọc').onClick!();
    expect(clear).toHaveBeenCalledOnce();
  });

  it('filterButton_hiddenWithoutFilters', () => {
    const { render } = setup();
    expect(find(render(), (props) => Boolean(props.popoverTarget))).toBeUndefined();
  });

  it('allPreset_disabledWithoutMeta', () => {
    const { control, onChange } = setup();
    expect(control('Toàn thời gian')).toMatchObject({ disabled: true, title: 'Chưa lấy được mốc dữ liệu' });
    control('7 ngày').onClick!();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('allPreset_click_setsAllTimeRange limited to 730 days before today', () => {
    const { control, onChange } = setup('day', { meta: { dataStartDate: '2020-01-01', today: '2026-12-02' } });
    control('Toàn thời gian').onClick!();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      range: { preset: 'all', from: '2024-12-02', to: '2026-12-02' },
      groupBy: 'auto',
    });
  });

  it('changes grouping through the select', () => {
    const { render, onChange } = setup();
    const select = find(render(), (props) => props['aria-label'] === 'Xem theo');
    expect(select?.onChange).toBeTypeOf('function');
    select!.onChange!({ target: { value: 'week' } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ groupBy: 'week' }));
  });
});

it('lets presets fill the first row on narrow screens', () => {
  const css = readFileSync(new URL('../../../app/styles/components/stats/StatsFilterBar.css', import.meta.url), 'utf8');
  const mobile = css.split('@media (width < 768px)')[1]?.split('@media')[0] ?? '';
  expect(mobile).toMatch(/\.stats-filter-row\s*\{[^}]*flex-wrap:\s*wrap/);
  expect(mobile).toMatch(/\.stats-filter-presets\s*\{[^}]*flex:\s*0 0 100%/);
  expect(css).toMatch(/\.stats-filter-presets\s*\{[^}]*overflow-x:\s*auto/);
});

it('chọn Tháng trước lấy trọn tháng liền trước', () => {
  const { control, onChange } = setup();
  control('Tháng trước').onClick!();
  expect(onChange).toHaveBeenCalledWith({
    range: { preset: 'lastMonth', from: '2026-11-01', to: '2026-11-30' }, groupBy: 'auto',
  });
});
