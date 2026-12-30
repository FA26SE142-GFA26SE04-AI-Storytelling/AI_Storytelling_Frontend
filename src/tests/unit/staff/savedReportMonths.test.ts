import { describe, expect, it } from 'vitest';
import { buildReportYears, periodLabel, previousMonthReport, type ReportYear } from '@/app/features/staff/savedReportMonths';

const report = (id: number, periodStart: string, periodEnd: string, isFinalized = true) =>
  ({ id, periodStart: `${periodStart}T00:00:00Z`, periodEnd: `${periodEnd}T00:00:00Z`, isFinalized });
const NOW = new Date(2027, 0, 5);

const outline = (years: ReportYear<ReturnType<typeof report>>[]) =>
  years.map(({ year, rows }) => [year, rows.map((row) => (row.report ? `#${row.report.id} ${row.label}` : `thiếu ${row.label}`))]);

describe('danh sách tháng của báo cáo đã lưu', () => {
  it('chèn tháng thiếu, nhóm theo năm, mới nhất trước, đến hết tháng hiện tại', () => {
    const years = buildReportYears([
      report(3, '2026-12-01', '2026-12-31'),
      report(2, '2026-11-01', '2026-11-30'),
      report(1, '2026-09-01', '2026-09-30'),
    ], NOW);
    expect(outline(years)).toEqual([
      [2027, ['thiếu Tháng 1/2027']],
      [2026, ['#3 Tháng 12/2026', '#2 Tháng 11/2026', 'thiếu Tháng 10/2026', '#1 Tháng 9/2026']],
    ]);
  });

  it('tháng thiếu mang đúng ngày đầu và ngày cuối để tạo báo cáo', () => {
    const [{ rows }] = buildReportYears([], new Date(2028, 1, 10));
    expect(rows.map(({ start, end }) => [start, end])).toEqual([['2028-02-01', '2028-02-29'], ['2028-01-01', '2028-01-31']]);
  });

  it('chưa có báo cáo nào thì hiện tháng này và tháng trước, kể cả qua năm', () => {
    expect(outline(buildReportYears([], NOW))).toEqual([[2027, ['thiếu Tháng 1/2027']], [2026, ['thiếu Tháng 12/2026']]]);
  });

  it('báo cáo kỳ lẻ có dòng riêng và tháng bị chồng không hiện là thiếu', () => {
    const years = buildReportYears([report(4, '2026-12-01', '2026-12-15')], new Date(2026, 11, 30));
    expect(outline(years)).toEqual([[2026, ['#4 1/12/2026 – 15/12/2026']]]);
  });
});

describe('tháng liền trước để so sánh', () => {
  const december = report(3, '2026-12-01', '2026-12-31');
  const november = report(2, '2026-11-01', '2026-11-30');
  const september = report(1, '2026-09-01', '2026-09-30');

  it('không lấy tháng khác thay cho tháng bị thiếu', () => {
    expect(previousMonthReport([december, november, september], november)).toEqual({ label: 'tháng 10/2026', report: null });
    expect(previousMonthReport([december, november, september], december)).toEqual({ label: 'tháng 11/2026', report: november });
  });

  it('tháng 1 so với tháng 12 năm trước', () => {
    const january = report(5, '2027-01-01', '2027-01-31');
    expect(previousMonthReport([january, december], january)?.report).toBe(december);
  });

  it('không so báo cáo chưa chốt, kỳ lẻ, hoặc với tháng trước chưa chốt', () => {
    expect(previousMonthReport([november], { ...december, isFinalized: false })).toBeNull();
    expect(previousMonthReport([november], report(6, '2026-12-01', '2026-12-15'))).toBeNull();
    expect(previousMonthReport([{ ...november, isFinalized: false }], december)?.report).toBeNull();
  });
});

it('nhãn kỳ: trọn tháng ghi tháng, còn lại ghi khoảng ngày', () => {
  expect(periodLabel(report(1, '2026-02-01', '2026-02-28'))).toBe('Tháng 2/2026');
  expect(periodLabel(report(1, '2026-11-01', '2026-12-31'))).toBe('1/11/2026 – 31/12/2026');
});
