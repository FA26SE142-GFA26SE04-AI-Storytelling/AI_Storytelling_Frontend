"use client";

import { ShieldAlert } from "lucide-react";
import type { InputWarning } from "@/app/features/story-workflow/useInputWarningsGate";

/** Khung nhắc ý tưởng dễ làm truyện thiếu tương tác; luôn có nút "Vẫn viết dàn ý" để tạo tiếp. */
export default function InputWarningsNotice({ warnings, busy, onEdit, onConfirm }: {
  warnings: InputWarning[]; busy?: boolean; onEdit: () => void; onConfirm: () => void;
}) {
  if (!warnings.length) return null;
  return (
    <div className="notice warn" role="alert" data-inline-notice>
      <ShieldAlert className="ic" aria-hidden />
      <div>
        <ul style={{ margin: 0, paddingLeft: 18 }}>{warnings.map((w) => <li key={w.code}>{w.message}</li>)}</ul>
        <div className="row st-wrap" style={{ gap: 8, marginTop: 8 }}>
          <button type="button" className="btn btn-s" disabled={busy} onClick={onEdit}>Sửa ý tưởng</button>
          <button type="button" className="btn btn-p" disabled={busy} onClick={onConfirm}>Vẫn viết dàn ý</button>
        </div>
      </div>
    </div>
  );
}
