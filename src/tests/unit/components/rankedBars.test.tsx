import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RankedBars, { rankRows } from '@/app/components/stats/RankedBars';

function breakdown(values: number[]) {
  return values.map((value, index) => ({ key: String(index), label: `Mục ${index + 1}`, value, share: null }));
}

describe('RankedBars', () => {
  it('sorts by value and reserves the final row for the combined remainder', () => {
    const rows = rankRows(breakdown([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 8);
    expect(rows.map((row) => row.value)).toEqual([10, 9, 8, 7, 6, 5, 4, 6]);
    expect(rows[7]).toEqual({ key: 'other', label: 'Khác', value: 6, sharePct: 6 / 55 * 100 });
  });

  it('renders the input order when sorting is disabled', () => {
    const html = renderToStaticMarkup(<RankedBars rows={breakdown([1, 7, 3])} format={String} sort={false} />);
    expect([...html.matchAll(/<span>(Mục \d)<\/span>/g)].map((match) => match[1]))
      .toEqual(['Mục 1', 'Mục 2', 'Mục 3']);
  });

  it('uses zero shares when the total is zero', () => {
    expect(rankRows(breakdown([0, 0])).map((row) => row.sharePct)).toEqual([0, 0]);
  });

  it('RankedBars_allZero_showsEmpty', () => {
    const html = renderToStaticMarkup(<RankedBars rows={breakdown([0, 0])} format={String} />);
    expect(html).toContain('Chưa có dữ liệu');
  });
});
