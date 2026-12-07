"use client";

import { Pencil, ShieldAlert, Sparkles } from "lucide-react";
import type { InputWarning } from "@/app/features/story-workflow/useInputWarningsGate";

/** Khung nhắc ý tưởng dễ làm truyện thiếu tương tác; thay chỗ nút "Viết dàn ý" chính khi đang hiện. */
export default function InputWarningsNotice({ warnings, busy, onEdit, onConfirm }: {
  warnings: InputWarning[]; busy?: boolean; onEdit: () => void; onConfirm: () => void;
}) {
  if (!warnings.length) return null;
  return (
    <div className="notice warn input-warn" role="alert" data-inline-notice>
      <ShieldAlert className="ic" aria-hidden />
      <div className="input-warn-body">
        {warnings.length === 1
          ? <p>{warnings[0].message}</p>
          : <ul>{warnings.map((w) => <li key={w.code}>{w.message}</li>)}</ul>}
        <div className="input-warn-actions">
          <button type="button" className="btn btn-s" disabled={busy} onClick={onEdit}><Pencil className="ic" aria-hidden />Sửa ý tưởng</button>
          <button type="button" className="btn btn-p" disabled={busy} onClick={onConfirm}><Sparkles className="ic" aria-hidden />Vẫn viết dàn ý</button>
        </div>
      </div>
    </div>
  );
}
