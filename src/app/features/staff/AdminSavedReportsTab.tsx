"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { money } from "@/app/components/stats/statFormat";
import { Page } from "@/app/features/staff/ui";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { staffService } from "@/app/services/staffService";
import type { AdminBusinessReportDto } from "@/app/types/backendContracts";
import AdminReportDetail, { ReportStatusPill, reportState } from "./AdminReportDetail";
import { buildReportYears, periodLabel, previousMonthReport, type ReportRow } from "./savedReportMonths";

export { findOverlappingReport } from "./savedReportMonths";

/** Mức tối đa của API: đủ hơn 8 năm báo cáo tháng nên trang không cần phân trang. */
const PAGE_SIZE = 100;

/** Báo cáo đã lưu: danh sách tháng bên trái (tháng thiếu có nút Tạo), chi tiết báo cáo đang chọn bên phải. */
export function AdminSavedReports() {
  const [reports, setReports] = useState<AdminBusinessReportDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadReports = useCallback(async () => {
    const r = await staffService.listReports(1, PAGE_SIZE);
    if (r.success && r.data) {
      setReports(r.data.items);
      setError(null);
    } else {
      setError(r.message || "Không tải được danh sách báo cáo.");
    }
  }, []);
  useEffect(() => { void loadReports(); }, [loadReports]);

  const years = useMemo(() => buildReportYears(reports ?? []), [reports]);
  const selected = reports?.find((r) => r.id === selectedId) ?? reports?.[0] ?? null;

  const create = async (row: ReportRow<AdminBusinessReportDto>) => {
    setCreating(row.key);
    const r = await staffService.generateReport(row.start, row.end);
    if (r.success && r.data) {
      showToast(r.data.isFinalized
        ? `Đã tạo báo cáo ${row.label.toLowerCase()}.`
        : `Đã tạo báo cáo ${row.label.toLowerCase()}. Số liệu còn tạm tính và sẽ tự chốt.`);
      setSelectedId(r.data.id);
      await loadReports();
    } else if (r.status === 409) {
      // Người khác vừa tạo báo cáo của tháng này: tải lại để hiện báo cáo đó.
      showToast(r.message || "Tháng này đã có báo cáo.", "warn");
      await loadReports();
    } else {
      showToast(r.message || "Không tạo được báo cáo.", "err");
    }
    setCreating(null);
  };

  const publish = async (report: AdminBusinessReportDto) => {
    if (!(await confirmDialog(`Công bố báo cáo ${periodLabel(report).toLowerCase()}? Báo cáo sẽ được đánh dấu là bản chính thức và không thể hoàn tác.`))) return;
    const r = await staffService.publishReport(report);
    if (r.success) {
      showToast("Đã công bố báo cáo.");
      await loadReports();
    } else if (r.status === 409) {
      // Chưa đủ điều kiện hoặc đã công bố từ trước: chặn có chủ đích, không phải lỗi.
      showToast(r.message || "Báo cáo này chưa công bố được.", "warn");
      await loadReports();
    } else {
      showToast(r.message || "Không công bố được.", "err");
    }
  };

  if (error) {
    return (
      <Page title="Báo cáo đã lưu">
        <div className="st-card sr-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn-g" onClick={() => void loadReports()}>Thử lại</button>
        </div>
      </Page>
    );
  }
  if (!reports) return <Page title="Báo cáo đã lưu"><p className="empty-line">Đang tải…</p></Page>;

  return (
    <Page title="Báo cáo đã lưu">
      <div className="sr-layout">
        <nav className="st-card sr-list" aria-label="Các tháng báo cáo">
          {years.map(({ year, rows }, i) => (
            <details key={year} open={i === 0 || rows.some((row) => row.report && row.report.id === selected?.id)}>
              <summary>{year}<ChevronDown className="ic" aria-hidden /></summary>
              <ul>
                {rows.map((row) => (
                  <li key={row.key}>
                    {row.report
                      ? <ReportItem row={row} report={row.report} on={row.report.id === selected?.id} onSelect={setSelectedId} />
                      : (
                        <div className="sr-item missing">
                          <b>{row.label}</b>
                          <button type="button" className="btn btn-s" disabled={creating !== null}
                            aria-label={`Tạo báo cáo ${row.label.toLowerCase()}`} onClick={() => void create(row)}>
                            <Plus className="ic" />{creating === row.key ? "Đang tạo…" : "Tạo"}
                          </button>
                          <small>Chưa có báo cáo</small>
                        </div>
                      )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </nav>

        {selected
          ? <AdminReportDetail key={selected.id} report={selected} previous={previousMonthReport(reports, selected)} onPublish={publish} />
          : <p className="empty-line">Chưa có báo cáo nào. Chọn một tháng và bấm Tạo.</p>}
      </div>
    </Page>
  );
}

function ReportItem({ row, report, on, onSelect }: {
  row: ReportRow<AdminBusinessReportDto>; report: AdminBusinessReportDto; on: boolean; onSelect: (id: number) => void;
}) {
  return (
    <button type="button" className={`sr-item${on ? " on" : ""}`} aria-pressed={on} onClick={() => onSelect(report.id)}>
      <b>{row.label}</b>
      <span className="sr-item-rev">{report.revenue ? money(report.revenue.totalRevenueVnd) : "—"}</span>
      {reportState(report) !== "published" && <ReportStatusPill report={report} />}
    </button>
  );
}
