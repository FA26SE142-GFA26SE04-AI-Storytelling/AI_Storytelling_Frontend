"use client";

import "@/app/styles/features/review/review-tools.css";
import { useState } from "react";
import { Flag, X } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { guardianService } from "@/app/services/guardianService";

import type { ReportReason } from "@/app/types/progress";
import type { StoryCard } from "@/app/lib/storyView";
import { FREE_TEXT_MAX } from "@/app/lib/storyRules";

const REASONS: { id: ReportReason; label: string }[] = [
  { id: "safety_concern", label: "Không an toàn cho trẻ" },
  { id: "inappropriate", label: "Nội dung không phù hợp" },
  { id: "wrong_age_band", label: "Không hợp lứa tuổi" },
  { id: "copyright", label: "Vi phạm bản quyền" },
  { id: "cultural", label: "Không phù hợp văn hoá" },
  { id: "other", label: "Lý do khác" },
];

/** Luồng 4 Bước 4.6 — báo cáo truyện có vấn đề; không tự lưu trữ, chuyển tới hàng đợi kiểm duyệt. */
export function ReportDialog({ story, onClose, onDone }: { story: StoryCard; onClose: () => void; onDone: (msg: string) => void }) {
  const [reason, setReason] = useState<ReportReason>("safety_concern");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    const r = await guardianService.reportStory(story.id, reason, desc);
    setBusy(false);
    // 409: báo cáo trước của bạn cho truyện này vẫn đang chờ xử lý, coi như đã báo cáo.
    if (r.success || r.status === 409) onDone(r.success ? r.message || "Đã gửi báo cáo." : r.message); else setErr(r.message);
  };
  return (
    <Dialog title={`Báo cáo “${story.title}”`} onClose={onClose}>
      <p className="sub">Kiểm duyệt viên của nền tảng sẽ xem xét. Báo cáo không tự ẩn truyện; nếu là truyện riêng của bé, bạn có thể tự lưu trữ ngay.</p>
      <div className="sec" style={{ gap: 6 }}>
        {REASONS.map((x) => (
          <label key={x.id} className={`opt${reason === x.id ? " on" : ""}`}>
            <input type="radio" name="reason" checked={reason === x.id} onChange={() => setReason(x.id)} /><span><b>{x.label}</b></span>
          </label>
        ))}
      </div>
      <textarea className="inp" rows={3} maxLength={FREE_TEXT_MAX * 2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Mô tả thêm (không bắt buộc)" aria-label="Mô tả" />
      {err && <div className="notice err" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-g" onClick={onClose}><X className="ic" />Hủy</button>
        <button type="button" className="btn btn-no" disabled={busy} onClick={() => void submit()}><Flag className="ic" />Gửi báo cáo</button>
      </div>
    </Dialog>
  );
}
