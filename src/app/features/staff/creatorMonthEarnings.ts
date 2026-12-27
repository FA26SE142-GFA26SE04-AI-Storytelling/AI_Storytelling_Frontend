import { presetRange } from "@/app/lib/statPeriods";
import { adminStatisticsService } from "@/app/services/adminStatisticsService";
import type { AdminCreatorStatisticsRow } from "@/app/types/creatorAdmin";

/** Quyền xem thống kê (tab Nhà sáng tạo của trang Thống kê) và quyền chi trả, dùng để ẩn phần thu nhập tương ứng. */
export const STATS_PERMISSION = "report.business.view";
export const PAYOUT_PERMISSION = "creator.payout.manage";
export const AUDIT_PERMISSION = "audit.view";
export const TIER_PERMISSION = "creator.tier.manage";

export type MonthEarnings = ReadonlyMap<number, AdminCreatorStatisticsRow>;
export type MonthEarningsResult = { rows: MonthEarnings | null; forbidden: boolean; message: string };

export const indexByCreator = (rows: AdminCreatorStatisticsRow[]): MonthEarnings => new Map(rows.map((r) => [r.creatorUserId, r]));

/**
 * Thu nhập tháng này của các Creator qua MỘT lần gọi thống kê, ghép theo creatorUserId.
 * shortcut: API không lọc theo danh sách id, chỉ theo tên/tài khoản (search) và trạng thái; lấy tối đa 100 người thu nhập cao nhất
 * (giới hạn pageSize của Backend), người ngoài top hiện "—"; nâng cấp khi Backend có lọc theo danh sách id.
 */
export async function loadMonthEarnings(
  q: { search?: string; statuses?: string[] }, signal?: AbortSignal,
): Promise<MonthEarningsResult> {
  const { from, to } = presetRange("thisMonth");
  const r = await adminStatisticsService.getCreators({
    from, to, compare: false, search: q.search || undefined, statuses: q.statuses,
    sortBy: "EstimatedEarnings", sortDir: "Desc", pageIndex: 1, pageSize: 100,
  }, signal);
  if (!r.success || !r.data) return { rows: null, forbidden: r.status === 403, message: r.message };
  return { rows: indexByCreator(r.data.creators.items), forbidden: false, message: "" };
}
