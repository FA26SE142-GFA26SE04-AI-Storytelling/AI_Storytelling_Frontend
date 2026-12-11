"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Send } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { count, money } from "@/app/components/stats/statFormat";
import { fmtDay } from "@/app/features/staff/ui";
import { showToast } from "@/app/lib/toast";
import { staffService } from "@/app/services/staffService";
import type { AdminBusinessReportDto } from "@/app/types/backendContracts";
import type { AdminCreatorStatistics } from "@/app/types/creatorAdmin";
import { CreatorStatsTable } from "./admin-statistics/CreatorStatsTable";
import { AccountFacts, RevenueFacts } from "./admin-statistics/FinanceFacts";

/** Thống kê Creator đã chụp lúc tạo báo cáo (5e); hợp đồng sinh từ backend cũ chưa có trường này. */
type ReportWithCreators = AdminBusinessReportDto & { creators?: AdminCreatorStatistics | null };

export default function AdminReportDetailDialog({ reportId, onClose, onPublish }: {
  reportId: number;
  onClose: () => void;
  /** Có thì báo cáo chưa công bố hiện nút Công bố; hàm tự xác nhận, gọi API và đóng popup. */
  onPublish?: (report: AdminBusinessReportDto) => Promise<void>;
}) {
  const [report, setReport] = useState<ReportWithCreators | null>(null);
  const [publishing, setPublishing] = useState(false);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    let active = true;
    void staffService.getReport(reportId).then((r) => {
      if (!active) return;
      if (r.success && r.data) {
        setReport(r.data);
      } else {
        showToast(r.message || "Không tải được báo cáo.", "err");
        close();
      }
    });
    return () => { active = false; };
  }, [reportId]);

  const publish = async () => {
    if (!report || !onPublish) return;
    setPublishing(true);
    try { await onPublish(report); } finally { setPublishing(false); }
  };

  const title = report ? `Báo cáo kỳ ${fmtDay(report.periodStart)} – ${fmtDay(report.periodEnd)}` : "Báo cáo kỳ …";

  return (
    <Dialog title={title} onClose={onClose} wide>
      {!report ? (
        <p className="sub">Đang tải…</p>
      ) : (
        <>
          <div className="st-grid">
            <div className="st-kpi"><small>Truyện được tạo</small><b>{count(report.storiesGenerated)}</b></div>
            <div className="st-kpi"><small>Truyện được duyệt</small><b>{count(report.storiesApproved)}</b></div>
            <div className="st-kpi"><small>Bị từ chối / chặn</small><b>{count(report.storiesRejected)}</b></div>
            <div className="st-kpi"><small>Lượt đọc hoàn thành</small><b>{count(report.readingSessionsCompleted)}</b></div>
          </div>

          <h4 className="sec-h" style={{ marginTop: 16 }}>Doanh thu</h4>
          {!report.revenue ? (
            <div className="notice" data-inline-notice>Báo cáo cũ chưa có số liệu doanh thu.</div>
          ) : (
            <RevenueFacts revenue={report.revenue} totals />
          )}

          <h4 className="sec-h" style={{ marginTop: 16 }}>Tài khoản</h4>
          {!report.accounts ? (
            <div className="notice" data-inline-notice>Báo cáo cũ chưa có số liệu tài khoản.</div>
          ) : (
            <AccountFacts accounts={report.accounts} />
          )}
          <h4 className="sec-h" style={{ marginTop: 16 }}>Nhà sáng tạo</h4>
          {!report.creators ? (
            <div className="notice" data-inline-notice>Báo cáo cũ chưa có số liệu nhà sáng tạo.</div>
          ) : (
            <>
              <div className="st-grid">
                <div className="st-kpi"><small>Nhà sáng tạo đang hoạt động</small><b>{count(report.creators.activeCreators)}</b></div>
                <div className="st-kpi"><small>Nhà sáng tạo đối tác</small><b>{count(report.creators.partnerCreators)}</b></div>
                <div className="st-kpi"><small>Truyện tạo trong kỳ</small><b>{count(report.creators.storiesCreated)}</b></div>
                <div className="st-kpi"><small>Thu nhập dự kiến</small><b>{money(report.creators.estimatedEarningsVnd)}</b></div>
              </div>
              <CreatorStatsTable stats={report.creators} />
            </>
          )}
          {onPublish && report.status !== "Published" && (
            <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
              <button type="button" className="btn btn-ok" disabled={publishing} onClick={() => void publish()}>
                <Send className="ic" />Công bố
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
