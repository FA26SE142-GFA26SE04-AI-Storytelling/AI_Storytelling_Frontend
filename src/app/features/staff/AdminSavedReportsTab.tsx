"use client";

import { useCallback, useEffect, useState } from "react";
import { FilePlus2 } from "lucide-react";
import Pager from "@/app/components/Pager";
import PeriodPicker from "@/app/components/stats/PeriodPicker";
import { money } from "@/app/components/stats/statFormat";
import { Page } from "@/app/features/staff/ui";
import { confirmDialog } from "@/app/lib/confirm";
import { defaultPeriod } from "@/app/lib/monthPeriods";
import { useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import { staffService } from "@/app/services/staffService";
import type { AdminBusinessReportDto, PagedResult } from "@/app/types/backendContracts";
import AdminReportDetail, { ReportStatusPill, periodLabel } from "./AdminReportDetail";

/** Báo cáo trong danh sách chồng lên kỳ [start, end] (ngày yyyy-MM-dd, tính cả hai đầu), giống điều kiện chặn trùng kỳ của backend. */
export function findOverlappingReport<T extends Pick<AdminBusinessReportDto, "periodStart" | "periodEnd">>(items: T[], start: string, end: string): T | null {
  return items.find((item) => item.periodStart.slice(0, 10) <= end && item.periodEnd.slice(0, 10) >= start) ?? null;
}

/** Báo cáo đã lưu: chọn kỳ và tổng hợp ở thanh trên, danh sách kỳ bên trái, chi tiết kỳ đang chọn bên phải. */
export function AdminSavedReports() {
  const [period, setPeriod] = useState(defaultPeriod);
  const [reports, setReports] = useState<PagedResult<AdminBusinessReportDto> | null>(null);
  const [pageIndex, setPageIndex] = useState(1);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const listRef = useRiseIn<HTMLUListElement>("li", [reports?.pageIndex ?? 0, reports?.items.length ?? 0], { delay: 30, distance: 8 });

  const loadReports = useCallback(async () => {
    const r = await staffService.listReports(pageIndex);
    if (r.success) setReports(r.data);
    else showToast(r.message || "Không tải được danh sách báo cáo.", "err");
  }, [pageIndex]);
  useEffect(() => { void loadReports(); }, [loadReports]);

  const items = reports?.items ?? [];
  const index = Math.max(0, items.findIndex((i) => i.id === selectedId));
  const selected = items[index] ?? null;

  const generate = async () => {
    // Backend không cho hai báo cáo chồng kỳ: nếu đã thấy báo cáo đó trong danh sách thì mở luôn, khỏi gọi API.
    const existing = findOverlappingReport(items, period.start, period.end);
    if (existing) {
      setSelectedId(existing.id);
      showToast(`Kỳ này đã có báo cáo (${periodLabel(existing)}), đang mở báo cáo đó.`, "info");
      return;
    }
    setBusy(true);
    const r = await staffService.generateReport(period.start, period.end);
    setBusy(false);
    if (r.success && r.data) {
      showToast(r.data.isFinalized === false
        ? "Đã tạo báo cáo tạm tính. Số liệu sẽ tự chốt khi kỳ kết thúc."
        : "Đã tổng hợp báo cáo kỳ này.");
      setSelectedId(r.data.id);
      if (pageIndex === 1) await loadReports(); else setPageIndex(1);
    } else if (r.status === 409) {
      // Báo cáo trùng kỳ nằm ở trang khác của danh sách: đây là chặn có chủ đích, không phải lỗi.
      showToast(r.message || "Kỳ này đã có báo cáo.", "warn");
    } else {
      showToast(r.message || "Không tổng hợp được báo cáo.", "err");
    }
  };

  const publish = async (report: AdminBusinessReportDto) => {
    if (!(await confirmDialog("Công bố báo cáo kỳ này? Báo cáo đã công bố sẽ hiện cho quản trị viên."))) return;
    const r = await staffService.publishReport(report);
    if (r.success) {
      showToast("Đã công bố báo cáo.");
      await loadReports();
    } else if (r.status === 409) {
      // Kỳ chưa kết thúc hoặc đã công bố từ trước: chặn có chủ đích, không phải lỗi.
      showToast(r.message || "Báo cáo này chưa công bố được.", "warn");
    } else {
      showToast(r.message || "Không công bố được.", "err");
    }
  };

  return (
    <Page title="Báo cáo đã lưu">
      <div className="sr-toolbar">
        <PeriodPicker value={period} onChange={setPeriod} dropdown />
        <button type="button" className="btn btn-p" disabled={busy} onClick={() => void generate()} title="Tổng hợp báo cáo cho kỳ đang chọn">
          <FilePlus2 className="ic" />Tổng hợp
        </button>
      </div>

      <div className="sr-layout">
        <aside className="st-card sr-list">
          <h3 className="sec-h">Các kỳ báo cáo</h3>
          {items.length === 0 ? (
            <p className="empty-line">{reports ? "Chưa có báo cáo nào." : "Đang tải…"}</p>
          ) : (
            <ul ref={listRef}>
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`sr-item${item.id === selected?.id ? " on" : ""}`}
                    aria-pressed={item.id === selected?.id} onClick={() => setSelectedId(item.id)}>
                    <b>{periodLabel(item)}</b>
                    <ReportStatusPill report={item} />
                    {item.revenue && <span className="sr-item-rev">{money(item.revenue.totalRevenueVnd)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {reports && reports.totalPages > 1 && (
            <Pager page={reports.pageIndex} totalPages={reports.totalPages} hasPrev={reports.hasPreviousPage} hasNext={reports.hasNextPage} onPage={setPageIndex} />
          )}
        </aside>

        {selected && <AdminReportDetail key={`${selected.id}-${selected.status}`} reportId={selected.id} previous={items[index + 1] ?? null} onPublish={publish} />}
      </div>
    </Page>
  );
}
