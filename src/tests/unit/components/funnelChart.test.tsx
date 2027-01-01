import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import FunnelChart, { funnelRows } from '@/app/components/stats/FunnelChart';

function steps(values: number[]) {
  return values.map((value, index) => ({ key: String(index), label: `Bước ${index + 1}`, value }));
}

describe('funnelRows', () => {
  it('computes each share of the first step and each transition', () => {
    const rows = funnelRows(steps([100, 60, 30]));
    expect(rows.map((row) => row.ofFirst)).toEqual(['100,0 %', '60,0 %', '30,0 %']);
    expect(rows.map((row) => row.stepRate)).toEqual([null, '60,0 %', '50,0 %']);
    expect(rows.map((row) => row.widthPct)).toEqual([100, 60, 30]);
  });

  it('shows unavailable rates and zero-width bars when the first step is zero', () => {
    const rows = funnelRows(steps([0, 60, 30]));
    expect(rows.map((row) => row.widthPct)).toEqual([0, 0, 0]);
    expect(rows.map((row) => row.ofFirst)).toEqual(['—', '—', '—']);
    expect(rows.map((row) => row.stepRate)).toEqual([null, '—', '—']);
  });

  it('omits a transition above 100% and keeps a transition at 100%', () => {
    const rows = funnelRows(steps([10, 4, 5, 5]));
    expect(rows.map((row) => row.stepRate)).toEqual([null, '40,0 %', null, '100,0 %']);
    expect(rows[2].ofFirst).toBe('50,0 %');
  });

  it('shows an unavailable transition after a zero middle step', () => {
    expect(funnelRows(steps([100, 0, 30]))[2].stepRate).toBe('—');
  });
});

it('vẫn có dòng nối khi bước sau lớn hơn bước trước', () => {
  const html = renderToStaticMarkup(<FunnelChart steps={steps([13, 4, 4, 5])} title="Hành trình" />);
  expect(html.match(/funnel-chart-transition/g)).toHaveLength(3);
  expect(html).toContain('Nhiều hơn bước trước');
});
