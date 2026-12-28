import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RevenueCumulativeChart, { cumulativeLayout } from '@/app/components/stats/RevenueCumulativeChart';

const days = (length: number, sales: Record<number, [number, number]>, from = Date.UTC(2026, 10, 29)) =>
  Array.from({ length }, (_, i) => {
    const day = new Date(from + i * 86_400_000).toISOString().slice(0, 10);
    const [value, paidTransactions] = sales[i] ?? [0, 0];
    return { bucketStart: day, bucketEnd: day, value: value * 1000, paidTransactions };
  });
/** Tiền từng ngày trên taletale.site ngày 28/12/2026: 9 trên 30 ngày có giao dịch. */
const sparse = days(30, {
  0: [49, 1], 1: [148, 2], 2: [99, 1], 6: [198, 2], 9: [198, 2], 13: [198, 2], 14: [198, 2], 17: [99, 1], 26: [405, 1],
});
const today = '2026-12-28';
const previous = days(30, { 5: [99, 1], 20: [198, 2] }, Date.UTC(2026, 9, 30));
const layoutOf = (width: number, points = sparse, before: typeof sparse | null = null, now = today) =>
  cumulativeLayout(width, points, before, 'day', now);

describe('cumulativeLayout', () => {
  it('cộng dồn tới đúng tổng doanh thu, mỗi ngày có tiền một chấm', () => {
    const { totals, total, steps } = layoutOf(1000);
    expect(total).toBe(1_592_000);
    expect(totals.slice(0, 4)).toEqual([49_000, 197_000, 296_000, 296_000]);
    expect(steps).toHaveLength(9);
  });

  it('màn rộng ghi đủ số tiền của từng ngày', () => {
    expect(layoutOf(1000).steps.map(({ label }) => label?.text))
      .toEqual(['+49k', '+148k', '+99k', '+198k', '+198k', '+198k', '+198k', '+99k', '+405k']);
  });

  it.each([300, 375, 760, 1200])('ở %ipx nhãn không chồng nhau và nằm trong khung', (width) => {
    const dense = days(30, Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, [50 + i * 7, 1]])));
    for (const points of [sparse, dense]) {
      const { steps, left, right, step } = layoutOf(width, points);
      expect(left + points.length * step).toBeCloseTo(right);
      const boxes = steps.flatMap(({ label }) => {
        if (!label) return [];
        const size = label.text.length * 7.5;
        const x1 = label.anchor === 'end' ? label.x - size : label.x;
        return [{ x1, x2: x1 + size, y1: label.y - 11, y2: label.y + 3 }];
      });
      boxes.forEach((a, i) => {
        expect(a.x1).toBeGreaterThanOrEqual(0);
        expect(a.x2).toBeLessThanOrEqual(width);
        for (const b of boxes.slice(i + 1)) {
          expect(a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2).toBe(false);
        }
      });
    }
  });

  it('đường kỳ này dừng ở hôm nay khi kỳ còn ngày chưa tới', () => {
    const layout = layoutOf(1000, sparse, null, '2026-12-05');
    expect(layout.reached).toBe(7);
    expect(layout.total).toBe(494_000);
    expect(layout.endX).toBeLessThan(layout.right);
  });

  it('ngày API trả kèm giờ vẫn tính cả giao dịch hôm nay', () => {
    const fromApi = sparse.map((point, i) => ({
      ...point,
      bucketStart: `${point.bucketStart}T00:00:00`,
      bucketEnd: `${point.bucketEnd}T00:00:00`,
      ...(i === 29 && { value: 19_000, paidTransactions: 1 }),
    }));
    const layout = layoutOf(1000, fromApi);
    expect(layout.total).toBe(1_611_000);
    expect(layout.steps.at(-1)?.label?.text).toBe('+19k');
    expect(layoutOf(1000, fromApi, null, '2026-12-27').reached).toBe(29);
  });

  it('kỳ trước dài hơn hoặc ngắn hơn vẫn giữ đúng tổng', () => {
    expect(layoutOf(1000, sparse.slice(0, 10), previous).previousTotal).toBe(297_000);
    expect(layoutOf(1000, sparse, previous.slice(0, 10)).previousTotal).toBe(99_000);
  });

  it('kỳ không có tiền vẫn vẽ được', () => {
    const { line, steps } = layoutOf(760, days(7, {}));
    expect(line).not.toContain('NaN');
    expect(steps).toEqual([]);
  });
});

describe('RevenueCumulativeChart', () => {
  const html = renderToStaticMarkup(<RevenueCumulativeChart points={sparse} previous={previous} groupBy="day" today={today} />);

  it('ghi tổng ở cuối đường và có chú giải', () => {
    for (const text of ['1.592.000 đ', 'Doanh thu cộng dồn từ đầu kỳ', 'Kỳ trước']) expect(html).toContain(text);
    expect(html).not.toContain('gộp theo tuần');
  });

  it('từng mốc đọc được tiền trong ngày, cộng dồn và kỳ trước', () => {
    expect(html).toContain('05/12/2026: +198.000 đ · 2 giao dịch · cộng dồn 494.000 đ · kỳ trước 99.000 đ');
    expect(html).toContain('28/12/2026: không có giao dịch · cộng dồn 1.592.000 đ · kỳ trước 297.000 đ · chưa hết ngày');
  });

  it('không so sánh thì không có đường kỳ trước', () => {
    expect(renderToStaticMarkup(<RevenueCumulativeChart points={sparse} groupBy="day" today={today} />)).not.toContain('kỳ trước');
  });
});

describe('lợi nhuận: có ngày âm vì trừ quỹ tác giả', () => {
  /** Quỹ 1.026 đ mỗi ngày, trừ vào doanh thu của ngày đó. */
  const toProfit = (points: typeof sparse) => points.map((point) => ({ ...point, value: point.value - 1026, fund: 1026 }));
  const profit = toProfit(sparse);

  it('chỉ chấm ngày có giao dịch, ngày không bán không có nhãn', () => {
    expect(layoutOf(1000, profit).steps).toHaveLength(9);
  });

  it('điểm cuối lấy đúng số trên thẻ dù cộng từng ngày lệch vài đồng', () => {
    const { totals, total, previousTotal } = cumulativeLayout(1000, profit, toProfit(previous), 'day', today, { total: 1_561_238, previousTotal: 266_230 });
    expect(total).toBe(1_561_238);
    expect(totals.at(-1)).toBe(1_561_238);
    expect(previousTotal).toBe(266_230);
  });

  it('âm rất nhỏ thì không thêm vạch âm, âm nhiều thì có', () => {
    expect(Math.min(...layoutOf(1000, profit, toProfit(previous)).ticks)).toBe(0);
    const loss = cumulativeLayout(1000, toProfit(days(30, {})), null, 'day', today);
    expect(Math.min(...loss.ticks)).toBeLessThanOrEqual(loss.total);
    expect(loss.yAt(loss.total)).toBeGreaterThan(loss.yAt(0));
    expect(loss.line).not.toContain('NaN');
  });

  it('dòng chi tiết nói rõ phần trừ quỹ', () => {
    const html = renderToStaticMarkup(<RevenueCumulativeChart name="Lợi nhuận" points={profit} groupBy="day" today={today} />);
    expect(html).toContain('Lợi nhuận cộng dồn từ đầu kỳ');
    expect(html).toContain('05/12/2026: +196.974 đ (doanh thu 198.000 đ, trừ quỹ tác giả 1.026 đ) · 2 giao dịch · cộng dồn');
    expect(html).toContain('27/12/2026: không có giao dịch, trừ quỹ tác giả 1.026 đ · cộng dồn');
  });
});

it('không có số giao dịch thì vẫn đánh dấu ngày có tiền và không ghi "không có giao dịch"', () => {
  const points = sparse.map(({ bucketStart, bucketEnd, value }) => ({ bucketStart, bucketEnd, value }));
  const html = renderToStaticMarkup(<RevenueCumulativeChart points={points} groupBy="day" today={today} />);
  expect(cumulativeLayout(1000, points, null, 'day', today).steps).toHaveLength(9);
  expect(html).toContain('05/12/2026: +198.000 đ · cộng dồn 494.000 đ');
  expect(html).toContain('06/12/2026: không có doanh thu · cộng dồn 494.000 đ');
  expect(html).not.toContain('giao dịch');
});
