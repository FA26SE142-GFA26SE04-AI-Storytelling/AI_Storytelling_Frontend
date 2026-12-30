"use client";

import { useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import InfoTip from "@/app/components/InfoTip";
import KpiCard from "@/app/components/stats/KpiCard";
import { count, money } from "@/app/components/stats/statFormat";
import { useRiseIn } from "@/app/lib/motion";
import type { AdminBusinessReportDto } from "@/app/types/backendContracts";
import type { AdminCreatorStatistics } from "@/app/types/creatorAdmin";
import { CreatorStatsTable } from "./admin-statistics/CreatorStatsTable";
import { metric } from "./creator-statistics/creatorStatsPeriods";
import { periodLabel } from "./savedReportMonths";
import { fmt, fmtDay } from "./ui";

/** Thống kê Creator đã chụp lúc tạo báo cáo (5e); hợp đồng sinh từ backend cũ chưa có trường này. */
export type ReportWithCreators = AdminBusinessReportDto & { creators?: AdminCreatorStatistics | null };

/**
 * Tạm tính: kỳ chưa kết thúc. Chờ: kỳ đã hết, chờ chốt thu nhập tác giả. Cả hai tính lại số liệu mỗi lần xem.
 * Bản nháp: đã chốt, chưa công bố.
 */
export type ReportState = "provisional" | "awaiting" | "draft" | "published";
type ReportStatus = Pick<AdminBusinessReportDto, "status" | "isFinalized" | "awaitingEarningsClose">;

export function reportState(r: ReportStatus): ReportState {
  if (r.status === "Published") return "published";
  if (r.isFinalized) return "draft";
  return r.awaitingEarningsClose ? "awaiting" : "provisional";
}

const REPORT_STATE: Record<ReportState, [string, string]> = {
  provisional: ["wait", "Tạm tính"],
  awaiting: ["wait", "Chờ chốt thu nhập"],
  draft: ["draft", "Chưa công bố"],
  published: ["ok", "Đã công bố"],
};

export function ReportStatusPill({ report }: { report: ReportStatus }) {
  const [tone, label] = REPORT_STATE[reportState(report)];
  return <span className={`pill ${tone}`}>{label}</span>;
}

/** Thời điểm của số liệu: tạm tính thì "tính đến", đã chốt thì "chốt". */
export function reportAsOfText(r: Pick<AdminBusinessReportDto, "isFinalized" | "dataAsOf">): string {
  return r.isFinalized ? `chốt ${fmt(r.dataAsOf)}` : `số liệu tính đến ${fmt(r.dataAsOf)}`;
}

/** Việc cần biết về báo cáo lúc này; báo cáo đã công bố thì không còn gì phải làm. */
function stateNote(state: ReportState, label: string): string | null {
  const month = label.startsWith("Tháng");
  if (state === "provisional") {
    return `Số liệu tạm tính. Công bố được sau khi ${month ? `${label.toLowerCase()} kết thúc và thu nhập tác giả đã chốt` : "kỳ này kết thúc"}.`;
  }
  if (state === "awaiting") return `${label} đã kết thúc, đang chờ chốt thu nhập tác giả.`;
  return state === "draft" ? "Số liệu đã chốt, sẵn sàng công bố." : null;
}

/** Bảng hai cột "tên – số"; dòng có số là null (báo cáo cũ không lưu) thì bỏ. */
function Facts({ title, rows }: { title: string; rows: [label: ReactNode, value: string | null][] }) {
  const shown = rows.filter(([, value]) => value !== null);
  if (shown.length === 0) return null;
  return (
    <section className="sr-facts">
      <h4>{title}</h4>
      <dl>{shown.map(([label, value], i) => <div key={i}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}

function StoryBreakdown({ report }: { report: AdminBusinessReportDto }) {
  const { storiesGenerated: total, storiesApproved: approved, storiesRejected: rejected } = report;
  if (total === 0) return <p className="sub">Chưa có truyện AI nào được tạo trong kỳ.</p>;
  const parts: [string, number, string][] = [
    ["ok", approved, "đã duyệt"],
    ["wait", Math.max(0, total - approved - rejected), "đang xử lý"],
    ["no", rejected, "bị từ chối"],
  ];
  return (
    <section className="sr-stories">
      <h4>{count(total)} truyện AI được tạo</h4>
      <div className="sr-bar" aria-hidden="true">
        {parts.map(([tone, value]) => value > 0 && <i key={tone} className={tone} style={{ flexGrow: value }} />)}
      </div>
      <ul>{parts.map(([tone, value, label]) => <li key={tone} className={tone}><b>{count(value)}</b> {label}</li>)}</ul>
    </section>
  );
}

/** Chi tiết một báo cáo: việc cần làm, bốn số chính, truyện, rồi hai bảng số liệu. */
export default function AdminReportDetail({ report, previous, onPublish }: {
  report: ReportWithCreators;
  /** Tháng liền trước để so sánh; null khi báo cáo này không so được. */
  previous: { label: string; report: AdminBusinessReportDto | null } | null;
  onPublish: (report: AdminBusinessReportDto) => Promise<void>;
}) {
  const [publishing, setPublishing] = useState(false);
  const rootRef = useRiseIn<HTMLElement>(".kpi-card, .sr-stories, .sr-facts", [report.id], { delay: 35, distance: 10 });

  const publish = async () => {
    setPublishing(true);
    try { await onPublish(report); } finally { setPublishing(false); }
  };
  const label = periodLabel(report);
  const state = reportState(report);
  const note = stateNote(state, label);
  const { revenue, accounts, creators } = report;
  const before = previous?.report ?? null;
  // Tháng so sánh ghi một lần ở đầu khung; thẻ chỉ hiện mũi tên, và chỉ khi tháng trước có số đó.
  const compared = (value: number, old: number | null | undefined) =>
    ({ metric: metric(value, old ?? null), previousLabel: "", showChange: old != null });
  const estimated = !!creators && (!report.isFinalized || creators.unclosedEstimatedEarningsVnd !== 0);

  return (
    <section ref={rootRef} className="st-card sr-detail" aria-label={`Báo cáo ${label}`}>
      <div className="sr-detail-h">
        <h3 className="display">{label}</h3>
        {state === "published" && <ReportStatusPill report={report} />}
        <span className="sub">{report.publishedAt ? `ngày ${fmtDay(report.publishedAt)}` : reportAsOfText(report)}</span>
        {previous && <span className="sub">{before ? `so với ${previous.label}` : `Chưa có báo cáo ${previous.label} để so sánh`}</span>}
      </div>

      {note && (
        <div className={`sr-note ${state}`}>
          <span>{note}</span>
          {state === "draft" && (
            <button type="button" className="btn btn-p" disabled={publishing} onClick={() => void publish()}>
              <Send className="ic" />Công bố
            </button>
          )}
        </div>
      )}

      <div className="sr-kpis">
        {revenue && <KpiCard hero label="Doanh thu" format={money} {...compared(revenue.totalRevenueVnd, before?.revenue?.totalRevenueVnd)} />}
        {revenue && <KpiCard label="Phụ huynh trả phí" {...compared(revenue.buyingParents, before?.revenue?.buyingParents)} />}
        {accounts && <KpiCard label="Phụ huynh mới" {...compared(accounts.newAccounts, before?.accounts?.newAccounts)} />}
        <KpiCard label="Lượt đọc hoàn thành" {...compared(report.readingSessionsCompleted, before?.readingSessionsCompleted)} />
      </div>

      <StoryBreakdown report={report} />

      {!revenue && !accounts && !creators && (
        <p className="sub">Báo cáo này được tạo trước khi hệ thống ghi doanh thu, tài khoản và tác giả.</p>
      )}

      <div className="sr-tables">
        <Facts title="Tài chính" rows={[
          ["Giao dịch đã trả", revenue && count(revenue.transactionsByStatus.paid)],
          [<>Quỹ tác giả <InfoTip text="Trích từ tiền gói theo tỷ lệ, chia theo số ngày của gói nằm trong kỳ." /></>, revenue && money(revenue.creatorFundVnd)],
          [`Tác giả nhận${estimated ? " (dự kiến)" : ""}`, creators ? money(creators.estimatedEarningsVnd) : null],
          ["Quỹ chưa chia", revenue && creators ? money(Math.max(0, revenue.creatorFundVnd - creators.estimatedEarningsVnd)) : null],
        ]} />
        <Facts title="Người dùng và lượt AI" rows={[
          ["Tổng phụ huynh", accounts && count(accounts.totalParentAccounts)],
          ["Hồ sơ bé", accounts && count(accounts.childProfiles)],
          ["Lượt AI cấp trong kỳ", revenue && count(revenue.creditsGranted)],
          ["Lượt AI dùng trong kỳ", revenue && count(revenue.creditsUsed)],
        ]} />
      </div>

      {revenue && revenue.transactionsByStatus.mismatchAmount > 0 && (
        <span className="pill wait">{count(revenue.transactionsByStatus.mismatchAmount)} giao dịch sai số tiền cần kiểm tra</span>
      )}
      {accounts && accounts.lockedOrDisabledAccounts > 0 && (
        <span className="pill wait">{count(accounts.lockedOrDisabledAccounts)} tài khoản bị khoá</span>
      )}

      {creators && creators.creators.length > 0 && (
        <details className="sr-more">
          <summary>Chi tiết {count(creators.creators.length)} tác giả</summary>
          <div className="sr-more-b">
            <CreatorStatsTable stats={creators} />
            <p className="sub">Gồm cả phụ huynh có truyện chia sẻ và tác giả không còn hoạt động.</p>
          </div>
        </details>
      )}
    </section>
  );
}
