import { lastMonths, toIsoDay } from "@/app/lib/monthPeriods";

type ReportSpan = { periodStart: string; periodEnd: string };

/** Một dòng trong danh sách: báo cáo đã có, hoặc tháng chưa có báo cáo (`report` là null). Ngày dạng yyyy-MM-dd. */
export type ReportRow<T> = { key: string; label: string; start: string; end: string; report: T | null };
export type ReportYear<T> = { year: number; rows: ReportRow<T>[] };

// Lấy phần ngày của chuỗi backend trả, không đổi múi giờ.
const day = (iso: string) => iso.slice(0, 10);
const partsOf = (iso: string) => day(iso).split("-").map(Number) as [number, number, number];

function isWholeMonth({ periodStart, periodEnd }: ReportSpan): boolean {
  const [y, m, d] = partsOf(periodStart);
  return d === 1 && day(periodEnd) === toIsoDay(new Date(y, m, 0));
}

/** "Tháng 12/2026" khi kỳ đúng trọn một tháng, còn lại "1/12/2026 – 15/12/2026". */
export function periodLabel(span: ReportSpan): string {
  const [y, m, d] = partsOf(span.periodStart);
  if (isWholeMonth(span)) return `Tháng ${m}/${y}`;
  const [endY, endM, endD] = partsOf(span.periodEnd);
  return `${d}/${m}/${y} – ${endD}/${endM}/${endY}`;
}

/** Báo cáo trong danh sách chồng lên kỳ [start, end] (ngày yyyy-MM-dd, tính cả hai đầu), giống điều kiện chặn trùng kỳ của backend. */
export function findOverlappingReport<T extends ReportSpan>(items: T[], start: string, end: string): T | null {
  return items.find((item) => day(item.periodStart) <= end && day(item.periodEnd) >= start) ?? null;
}

/**
 * Mọi báo cáo và mọi tháng còn thiếu, từ báo cáo cũ nhất đến tháng hiện tại, nhóm theo năm, mới nhất trước.
 * Chưa có báo cáo nào thì chỉ có tháng này và tháng trước.
 */
export function buildReportYears<T extends ReportSpan>(reports: T[], now: Date = new Date()): ReportYear<T>[] {
  const oldest = reports.map((r) => day(r.periodStart)).sort()[0];
  let monthCount = 2;
  if (oldest) {
    const [y, m] = partsOf(oldest);
    monthCount = Math.max(0, (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m + 1);
  }

  const rows: ReportRow<T>[] = [
    ...reports.map((report) => ({
      key: `${day(report.periodStart)}_${day(report.periodEnd)}`, label: periodLabel(report),
      start: day(report.periodStart), end: day(report.periodEnd), report,
    })),
    ...lastMonths(monthCount, now)
      .filter(({ start, end }) => !findOverlappingReport(reports, start, end))
      .map(({ key, start, end }) => ({ key, label: periodLabel({ periodStart: start, periodEnd: end }), start, end, report: null })),
  ].sort((a, b) => b.start.localeCompare(a.start));

  const years: ReportYear<T>[] = [];
  for (const row of rows) {
    const year = Number(row.start.slice(0, 4));
    const last = years.at(-1);
    if (last?.year === year) last.rows.push(row);
    else years.push({ year, rows: [row] });
  }
  return years;
}

/**
 * Tháng dương lịch liền trước để so sánh; `report` là null khi tháng đó chưa có báo cáo đã chốt.
 * Trả null khi báo cáo đang xem không so được: chưa chốt hoặc không trọn tháng.
 */
export function previousMonthReport<T extends ReportSpan & { isFinalized: boolean }>(
  reports: T[], current: T,
): { label: string; report: T | null } | null {
  if (!current.isFinalized || !isWholeMonth(current)) return null;
  const [y, m] = partsOf(current.periodStart);
  const start = toIsoDay(new Date(y, m - 2, 1));
  const end = toIsoDay(new Date(y, m - 1, 0));
  return {
    label: periodLabel({ periodStart: start, periodEnd: end }).toLowerCase(),
    report: reports.find((r) => r.isFinalized && day(r.periodStart) === start && day(r.periodEnd) === end) ?? null,
  };
}
