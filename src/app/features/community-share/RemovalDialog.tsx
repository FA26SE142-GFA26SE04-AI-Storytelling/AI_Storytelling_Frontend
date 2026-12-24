'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';

/** Xin gỡ truyện đang đăng; kiểm duyệt viên xử lý yêu cầu, bắt buộc có lý do. */
export default function RemovalDialog({ storyId, onClose, onSent }: { storyId: number; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy || !reason.trim()) return;
    setBusy(true);
    const r = await creatorPublicationService.remove(storyId, reason.trim());
    setBusy(false);
    showToast(r.success ? 'Đã gửi yêu cầu gỡ. Truyện vẫn hiện cho tới khi kiểm duyệt viên xử lý.' : r.message, r.success ? 'ok' : 'err');
    if (r.success) onSent();
  };
  return (
    <Dialog title="Xin gỡ truyện" onClose={() => { if (!busy) onClose(); }}>
      <label className="field"><span className="lbl">Lý do xin gỡ</span>
        <textarea className="inp" autoFocus rows={3} maxLength={2000} aria-label="Lý do xin gỡ" value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn btn-g" disabled={busy} onClick={onClose}>Huỷ</button>
        <span className="grow" />
        <button type="button" className="btn btn-no" disabled={busy || !reason.trim()} onClick={() => void send()}><Send className="ic" />Gửi yêu cầu</button>
      </div>
    </Dialog>
  );
}
