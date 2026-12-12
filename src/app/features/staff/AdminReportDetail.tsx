"use client";

import { useEffect, useState } from "react";
import { Baby, CircleCheck, Coins, Send, UserPlus, Users } from "lucide-react";
import KpiCard from "@/app/components/stats/KpiCard";
import StatCard from "@/app/components/stats/StatCard";
import { count, money } from "@/app/components/stats/statFormat";
import { useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import { staffService } from "@/app/services/staffService";
import type { AdminBusinessReportDto } from "@/app/types/backendContracts";
import type { AdminCreatorStatistics } from "@/app/types/creatorAdmin";
import { CreatorStatsTable } from "./admin-statistics/CreatorStatsTable";
import { metric } from "./creator-statistics/creatorStatsPeriods";
import { fmt, fmtDay } from "./ui";

/** Thống kê Creator đã chụp lúc tạo báo cáo (5e); hợp đồng sinh từ backend cũ chưa có trường này. */
type ReportWithCreators = AdminBusinessReportDto & { creators?: AdminCreatorStatistics | null };

/** Tạm tính: kỳ chưa kết thúc, số liệu tính lại mỗi lần xem. Bản nháp: đã chốt, chưa công bố. */
export type ReportState = "provisional" | "draft" | "published";

export function reportState(r: Pick<AdminBusinessReportDto, "status" | "isFinalized">): ReportState {
  if (r.status === "Published") return "published";
  return r.isFinalized ? "draft" : "provisional";
}

const REPORT_STATE: Record<ReportState, [string, string]> = {
  provisional: ["wait", "Tạm tính"],
  draft: ["draft", "Bản nháp"],
  published: ["ok", "Đã công bố"],
};

export function ReportStatusPill({ report }: { report: Pick<AdminBusinessReportDto, "status" | "isFinalized"> }) {
  const [tone, label] = REPORT_STATE[reportState(report)];
  return <span className={`pill ${tone}`}>{label}</span>;
}

/** Thời điểm của số liệu: tạm tính thì "tính đến", đã chốt thì "chốt". */
export function reportAsOfText(r: Pick<AdminBusinessReportDto, "isFinalized" | "dataAsOf">): string {
  return r.isFinalized ? `chốt ${fmt(r.dataAsOf)}` : `số liệu tính đến ${fmt(r.dataAsOf)}`;
}

/** "Tháng 12/2026" khi kỳ đúng trọn một tháng, còn lại "1/12/2026 – 15/12/2026". */
export function periodLabel({ periodStart, periodEnd }: { periodStart: string; periodEnd: string }) {
  const s = new Date(periodStart);
  const e = new Date(periodEnd);
  const wholeMonth = s.getDate() === 1 && s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
    && new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate() === e.getDate();
  return wholeMonth ? `Tháng ${s.getMonth() + 1}/${s.getFullYear()}` : `${fmtDay(periodStart)} – ${fmtDay(periodEnd)}`;
}

/** Chi tiết một báo cáo đã lưu, hiện ngay trên trang; chỉ giữ các số người quản trị cần đọc, so với kỳ liền trước. */
export default function AdminReportDetail({ reportId, previous, onPublish }: {
  reportId: number;
  /** Báo cáo kỳ liền trước trong danh sách; không có thì không hiện so sánh. */
  previous: AdminBusinessReportDto | null;
  onPublish: (report: AdminBusinessReportDto) => Promise<void>;
}) {
  const [report, setReport] = useState<ReportWithCreators | null>(null);
  const [publishing, setPublishing] = useState(false);
  const rootRef = useRiseIn<HTMLElement>(".kpi-card, .sr-group", [report?.id ?? 0], { delay: 35, distance: 10 });

  useEffect(() => {
    let active = true;
    void staffService.getReport(reportId).then((r) => {
      if (!active) return;
      if (r.success && r.data) setReport(r.data);
      else showToast(r.message || "Không tải được báo cáo.", "err");
    });
    return () => { active = false; };
  }, [reportId]);

  if (!report) return <section className="st-card sr-detail"><p className="sub">Đang tải báo cáo…</p></section>;

  const publish = async () => {
    setPublishing(true);
    try { await onPublish(report); } finally { setPublishing(false); }
  };
  // Kỳ chưa đủ thì không so với kỳ trước (dễ hiểu nhầm là giảm mạnh) và chưa công bố được.
  const provisional = reportState(report) === "provisional";
  const compareWith = provisional ? null : previous;
  // Mốc so sánh ghi một lần ở đầu khung, thẻ KPI chỉ hiện mũi tên tăng/giảm.
  const cmp = { previousLabel: "", showChange: !!compareWith };
  const { revenue, accounts, creators } = report;
  const aiShare = revenue && revenue.creditsGranted > 0 ? Math.min(100, Math.round((revenue.creditsUsed / revenue.creditsGranted) * 100)) : 0;

  return (
    <section ref={rootRef} className="st-card sr-detail" aria-label={`Báo cáo ${periodLabel(report)}`}>
      <div className="sr-detail-h">
        <h3 className="display">{periodLabel(report)}</h3>
        <ReportStatusPill report={report} />
        <span className="sub">{reportAsOfText(report)}</span>
        {report.publishedAt && <span className="sub">công bố {fmt(report.publishedAt)}</span>}
        {compareWith && <span className="sub">so với {periodLabel(compareWith)}</span>}
        {report.status !== "Published" && (
          <button type="button" className="btn btn-ok" disabled={publishing || provisional}
            title={provisional ? "Kỳ chưa kết thúc, chưa công bố được." : undefined} onClick={() => void publish()}>
            <Send className="ic" />Công bố
          </button>
        )}
      </div>

      <div className="sr-kpis">
        {revenue && <KpiCard hero label="Doanh thu" format={money} {...cmp} showChange={!!compareWith?.revenue}
          metric={metric(revenue.totalRevenueVnd, compareWith?.revenue?.totalRevenueVnd ?? null)} />}
        <KpiCard label="Truyện được tạo" {...cmp} metric={metric(report.storiesGenerated, compareWith?.storiesGenerated ?? null)} />
        <KpiCard label="Truyện được duyệt" {...cmp} metric={metric(report.storiesApproved, compareWith?.storiesApproved ?? null)} />
        <KpiCard label="Bị từ chối / chặn" invert {...cmp} metric={metric(report.storiesRejected, compareWith?.storiesRejected ?? null)} />
        <KpiCard label="Lượt đọc hoàn thành" {...cmp} metric={metric(report.readingSessionsCompleted, compareWith?.readingSessionsCompleted ?? null)} />
      </div>

      {!revenue && !accounts && !creators && (
        <p className="sub sr-group">Báo cáo này được tạo trước khi hệ thống ghi doanh thu, tài khoản và nhà sáng tạo.</p>
      )}

      {revenue && (
        <div className="sr-group">
          <h4 className="sec-h">Doanh thu và lượt AI</h4>
          <div className="sr-facts">
            <StatCard plain icon={Users} label="Phụ huynh trả phí" value={count(revenue.buyingParents)} />
            <StatCard plain icon={CircleCheck} label="Giao dịch đã trả" value={count(revenue.transactionsByStatus.paid)} />
            <StatCard plain icon={Coins} label="Quỹ nhà sáng tạo" value={money(revenue.creatorFundVnd)} />
          </div>
          <div className="sr-meter">
            <span>Lượt AI đã dùng <b>{count(revenue.creditsUsed)}</b> / {count(revenue.creditsGranted)} đã cấp</span>
            <div className="sr-bar" role="progressbar" aria-label="Tỷ lệ lượt AI đã dùng" aria-valuenow={aiShare} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${aiShare}%` }} />
            </div>
          </div>
          {revenue.transactionsByStatus.mismatchAmount > 0 && (
            <span className="pill wait">{count(revenue.transactionsByStatus.mismatchAmount)} giao dịch sai số tiền cần kiểm tra</span>
          )}
        </div>
      )}

      {accounts && (
        <div className="sr-group">
          <h4 className="sec-h">Tài khoản</h4>
          <div className="sr-facts">
            <StatCard plain icon={UserPlus} label="Phụ huynh mới" value={count(accounts.newAccounts)} />
            <StatCard plain icon={Users} label="Tổng phụ huynh" value={count(accounts.totalParentAccounts)} />
            <StatCard plain icon={Baby} label="Hồ sơ bé" value={count(accounts.childProfiles)} />
          </div>
          {accounts.lockedOrDisabledAccounts > 0 && (
            <span className="pill wait">{count(accounts.lockedOrDisabledAccounts)} tài khoản bị khoá</span>
          )}
        </div>
      )}

      {creators && (
        <div className="sr-group">
          <h4 className="sec-h">Nhà sáng tạo</h4>
          <div className="sr-facts">
            <StatCard plain icon={Users} label="Đang hoạt động" value={count(creators.activeCreators)} />
            <StatCard plain icon={Coins} label="Thu nhập dự kiến" value={money(creators.estimatedEarningsVnd)} />
          </div>
          {creators.creators.length > 0 && (
            <details className="sr-more">
              <summary>Chi tiết theo nhà sáng tạo ({count(creators.creators.length)})</summary>
              <CreatorStatsTable stats={creators} />
            </details>
          )}
        </div>
      )}
    </section>
  );
}
