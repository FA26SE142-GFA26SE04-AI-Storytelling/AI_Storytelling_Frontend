"use client";

import { useEffect, useState } from "react";
import { Award, Check, RefreshCw, X } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { count, pct } from "@/app/components/stats/statFormat";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { creatorAdminService } from "@/app/services/creatorAdminService";
import type { CreatorTierOverview, PartnerCriterion } from "@/app/types/creatorAdmin";
import { fmtDay } from "./ui";

const CRITERIA: Record<string, string> = {
  published_stories: "Truyện đang công khai",
  completion_rate: "Tỷ lệ đọc hết",
  valid_reads: "Lượt đọc hợp lệ",
  no_violation_removals: "Truyện bị gỡ vì vi phạm",
};

const criterionLabel = (key: string, days?: number) => {
  const label = CRITERIA[key] ?? key;
  return days === undefined || key === "published_stories" ? label : `${label} (${days} ngày)`;
};

const value = (c: PartnerCriterion, v: number) => (c.key === "completion_rate" ? `${Math.round(v * 100)}%` : v.toLocaleString("vi-VN"));
const month = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { month: "2-digit", year: "numeric" });

/**
 * Cấp Creator đối tác (5g): cấp hiện tại, tiến độ 4 tiêu chí theo cửa sổ cấu hình, lịch sử xét 12 tháng và thu hồi cấp (lý do bắt buộc).
 * Việc xét lên / xuống cấp chạy tự động mỗi tháng.
 */
export function CreatorPartnerTierDialog({ creator, onClose }: { creator: { id: number; fullName: string }; onClose: () => void }) {
  const [tier, setTier] = useState<CreatorTierOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void creatorAdminService.partnerTier(creator.id).then((r) => {
      if (!alive) return;
      if (r.success) setTier(r.data); else showToast(r.message, "err");
      setLoading(false);
    });
    return () => { alive = false; };
  }, [creator.id]);

  const revoke = async () => {
    if (!(await confirmDialog(`Thu hồi cấp đối tác của ${creator.fullName}? Nhà sáng tạo về cấp thường ngay và nhận thông báo.`))) return;
    setBusy(true);
    const r = await creatorAdminService.revokePartner(creator.id, reason.trim());
    setBusy(false);
    showToast(r.success ? "Đã thu hồi cấp đối tác; nhà sáng tạo về cấp thường ngay." : r.message, r.success ? "ok" : "err");
    if (r.success && r.data) { setTier(r.data); setReason(""); }
  };

  const reevaluate = async () => {
    if (!(await confirmDialog("Xét lại cấp tháng này theo tiêu chí hiện tại? Kết quả xét trước của tháng này sẽ được thay thế."))) return;
    setBusy(true);
    const r = await creatorAdminService.reevaluatePartnerTier(creator.id);
    setBusy(false);
    if (r.success && r.data) {
      setTier(r.data);
      showToast("Đã xét lại cấp nhà sáng tạo.");
    } else {
      showToast(r.message, "err");
    }
  };

  const partner = tier?.tier === "Partner";
  return (
    <Dialog title={`Cấp đối tác · ${creator.fullName}`} onClose={onClose} wide>
      {loading && <p className="sub">Đang tải…</p>}
      {tier && <>
        <div className="kv">
          <div><small>Cấp hiện tại</small><b><Award className="ic" />{partner ? "Nhà sáng tạo đối tác" : "Nhà sáng tạo thường"}</b></div>
          <div><small>Đối tác từ</small><b>{partner ? fmtDay(tier.partnerSince) : "—"}</b></div>
        </div>

        <h4 className="sec-h">Tiến độ {fmtDay(tier.progress.windowStart)} – {fmtDay(tier.progress.windowEnd)}</h4>
        <table className="st-table">
          <tbody>
            {tier.progress.criteria.map((c) => (
              <tr key={c.key}>
                <td>{criterionLabel(c.key, tier.progress.windowDays)}</td>
                <td>{value(c, c.current)} / {c.key === "no_violation_removals" ? `tối đa ${value(c, c.target)}` : value(c, c.target)}</td>
                <td>{c.met ? <span className="pill ok"><Check className="ic" />Đạt</span> : <span className="pill wait"><X className="ic" />Chưa đạt</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="row"><h4 className="sec-h">Lịch sử xét cấp</h4>
          <button className="btn btn-s" disabled={busy} onClick={() => void reevaluate()}><RefreshCw className="ic" />Xét lại ngay</button>
        </div>
        {tier.evaluations.length === 0 ? <p className="sub">Chưa được xét lần nào.</p> : (
          <table className="st-table stack-table">
            <thead><tr><th>Tháng</th><th>Kết quả</th><th>Cấp</th><th>Truyện công khai</th><th>Tỷ lệ đọc hết</th><th>Lượt đọc hợp lệ</th><th>Truyện bị gỡ</th></tr></thead>
            <tbody>
              {tier.evaluations.map((e) => (
                <tr key={e.periodMonth}>
                  <td data-label="Tháng">{month(e.periodMonth)}</td>
                  <td data-label="Kết quả">{e.eligible ? "Đạt cả 4 tiêu chí" : "Chưa đạt"}</td>
                  <td data-label="Cấp">{e.tierBefore === e.tierAfter ? (e.tierAfter === "Partner" ? "Giữ đối tác" : "Giữ cấp thường") : e.tierAfter === "Partner" ? "Lên đối tác" : "Về cấp thường"}</td>
                  <td data-label="Truyện công khai">{count(e.publishedStories)}</td>
                  <td data-label="Tỷ lệ đọc hết">{pct(e.completionRate)}</td>
                  <td data-label="Lượt đọc hợp lệ">{count(e.validReads)}</td>
                  <td data-label="Truyện bị gỡ">{count(e.violationRemovals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {partner && <>
          <h4 className="sec-h">Thu hồi cấp đối tác</h4>
          <label className="field"><span className="lbl">Lý do (bắt buộc, tối đa 500 ký tự)</span>
            <textarea className="inp" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="row"><button className="btn btn-no" disabled={busy || !reason.trim()} onClick={() => void revoke()}>Thu hồi</button></div>
        </>}
      </>}
    </Dialog>
  );
}
