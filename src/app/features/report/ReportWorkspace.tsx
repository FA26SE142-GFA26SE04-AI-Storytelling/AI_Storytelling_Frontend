"use client";

import "@/app/styles/features/report/report.css";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { ageLabel } from "@/app/lib/storyView";
import { useRiseIn, useDrawDonut } from "@/app/lib/motion";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { useRecentStories } from "./useRecentStories";
import { REPORT_REASON_LABEL, REPORT_STATUS, useMyReports } from "./useMyReports";

const SLICES = [
  { key: "ok", label: "Đã duyệt / sẵn sàng", color: "var(--mint)" },
  { key: "wait", label: "Đang chờ duyệt", color: "var(--gold)" },
  { key: "draft", label: "Nháp / từ chối", color: "var(--faint)" },
] as const;

export default function ReportWorkspace() {
  const { storyCounts: counts, error } = useWorkspaceData();
  const recent = useRecentStories();
  const canReport = useAccessLookup()("content.report.submit").state !== "Hidden";
  const reports = useMyReports(canReport);
  const rootRef = useRiseIn<HTMLElement>(".kpi, tbody tr", [counts.total, recent.items.length, reports.items.length], { delay: 35, distance: 10 });
  const donutRef = useDrawDonut<SVGSVGElement>([counts.total]);
  const rate = (n: number) => (counts.total ? Math.round((n / counts.total) * 100) : 0);
  const total = Math.max(1, counts.total);
  let acc = 0;

  const kpis = [
    { l: "Tổng số truyện", v: String(counts.total) },
    { l: "Do AI tạo", v: String(counts.ai), d: `${rate(counts.ai)}% tổng số` },
    { l: "Đã duyệt", v: String(counts.ok), d: `${rate(counts.ok)}% tổng số`, c: "var(--ok-ink)" },
    { l: "Đang chờ duyệt", v: String(counts.wait), d: "cần bạn xem", c: "var(--warn-ink)" },
    { l: "Nháp / từ chối", v: String(counts.draft), d: "chưa đến tay bé", muted: true },
  ];

  return (
    <section ref={rootRef} className="ws dock report">
      <div className="kpi-row">
        {kpis.map((k) => (
          <div key={k.l} className="kpi">
            <small>{k.l}</small>
            <b className="display" style={{ color: k.c }}>{k.v}</b>
            {k.d && <span className="d" style={k.muted ? { color: "var(--muted)" } : undefined}>{k.d}</span>}
          </div>
        ))}
      </div>
      {error && <div className="notice err" role="alert">{error}</div>}

      <div className="pane" style={{ gridColumn: "1/-1" }}>
        <div className="sec-h"><span>Trạng thái truyện</span></div>
        <div className="pb" style={{ flexDirection: "row", alignItems: "center", gap: 28, flexWrap: "wrap" }}>
          <svg ref={donutRef} width="130" height="130" viewBox="0 0 42 42" style={{ transform: "rotate(-90deg)" }} role="img" aria-label="Biểu đồ tròn trạng thái truyện">
            <circle cx="21" cy="21" r="15.9" fill="none" style={{ stroke: "var(--line)" }} strokeWidth="6" />
            {SLICES.map((s) => {
              const len = (counts[s.key] / total) * 100;
              const el = len > 0 ? <circle key={s.key} cx="21" cy="21" r="15.9" fill="none" style={{ stroke: s.color }} strokeWidth="6" data-d={`${Math.max(len - 1, 0.1)} ${101 - len}`} strokeDasharray={`${Math.max(len - 1, 0.1)} ${101 - len}`} strokeDashoffset={-acc} /> : null;
              acc += len;
              return el;
            })}
          </svg>
          <div className="dl grow" style={{ maxWidth: 360 }}>
            {SLICES.map((s) => <div key={s.key}><i style={{ background: s.color }} />{s.label}<b>{counts[s.key]}</b></div>)}
          </div>
        </div>
      </div>

      <div className="pane" style={{ gridColumn: "1/-1" }}>
        <div className="sec-h"><span>Nhật ký truyện gần đây</span></div>
        {recent.error && <div className="notice err" role="alert">{recent.error}</div>}
        <div style={{ overflowX: "auto" }}>
          <table className="stack-table">
            <thead><tr><th>Ngày tạo</th><th>Tên truyện</th><th>Nguồn</th><th>Độ tuổi</th><th>Trạng thái</th></tr></thead>
            <tbody>
              {recent.items.map((s) => (
                <tr key={s.id}>
                  <td data-label="Ngày tạo">{new Date(s.createdAt).toLocaleDateString("vi-VN")}</td>
                  <td data-label="Tên truyện">{s.title}</td>
                  <td data-label="Nguồn">{s.fromAi ? "AI" : "Tự viết"}</td>
                  <td data-label="Độ tuổi">{ageLabel(s.ageBand)}</td>
                  <td data-label="Trạng thái"><span className={`pill ${s.tone}`}>{s.statusLabel}</span></td>
                </tr>
              ))}
              {!recent.loading && !recent.error && recent.items.length === 0 && <tr><td colSpan={5} className="sub">Chưa có dữ liệu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {canReport && (
        <div className="pane" style={{ gridColumn: "1/-1" }}>
          <div className="sec-h"><span>Nội dung đã báo cáo</span></div>
          {reports.error && <div className="notice err" role="alert">{reports.error}</div>}
          <div style={{ overflowX: "auto" }}>
            <table className="stack-table">
              <thead><tr><th>Ngày báo cáo</th><th>Tên truyện</th><th>Lý do</th><th>Nội dung báo cáo</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {reports.items.map((r) => {
                  const [tone, label] = REPORT_STATUS[r.status] ?? ["draft", r.status];
                  return (
                    <tr key={r.reportId}>
                      <td data-label="Ngày báo cáo">{new Date(r.createdAt).toLocaleDateString("vi-VN")}</td>
                      <td data-label="Tên truyện">{r.storyTitle || "—"}</td>
                      <td data-label="Lý do">{REPORT_REASON_LABEL[r.reason] ?? r.reason}</td>
                      <td data-label="Nội dung báo cáo">{r.description?.trim() || "—"}</td>
                      <td data-label="Trạng thái"><span className={`pill ${tone}`}>{label}</span></td>
                    </tr>
                  );
                })}
                {reports.items.length === 0 && <tr><td colSpan={5} className="sub">Bạn chưa báo cáo nội dung nào.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
