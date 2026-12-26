'use client';

import { useRef, useState } from 'react';
import { Send } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { showToast } from '@/app/lib/toast';
import { parentIncomeService } from '@/app/services/parentIncomeService';
import { INCOME_TERMS, type ParentIncomeApplicationSummary, type ParentIncomeEnrollment } from '@/app/types/parentIncome';

const RIGHTS = 'Tôi có quyền chia sẻ truyện, tranh và giọng đọc trong các truyện của mình';
const TERMS = 'Tôi đồng ý điều khoản nhận thu nhập';

/** Đơn nhận thu nhập. Gửi lại sau khi bị từ chối thì điền sẵn đơn cũ, nhưng phải xác nhận lại hai cam kết. */
export default function IncomeEnrollmentDialog({ previous, onClose, onSent }: {
  previous: ParentIncomeApplicationSummary | null;
  onClose: () => void;
  onSent: (next: ParentIncomeEnrollment) => void;
}) {
  const [penName, setPenName] = useState(previous?.penName ?? '');
  const [introduction, setIntroduction] = useState(previous?.introduction ?? '');
  const [rights, setRights] = useState(false);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const name = penName.trim();
  const intro = introduction.trim();
  const valid = name.length >= 2 && intro.length >= 20 && rights && terms;

  const send = async () => {
    if (running.current || !valid) return;
    running.current = true;
    setBusy(true); setError('');
    const r = await parentIncomeService.submit({
      penName: name, introduction: intro, rightsConfirmed: rights, termsVersion: INCOME_TERMS.version, termsAccepted: terms,
    });
    running.current = false;
    setBusy(false);
    if (r.success && r.data) { showToast('Đã gửi đơn. Bạn sẽ nhận thông báo khi có kết quả.', 'ok'); onSent(r.data); }
    else setError(r.message || 'Không gửi được đơn.');
  };

  return (
    <Dialog title="Đăng ký nhận thu nhập" closeOnBackdrop={false} onClose={() => { if (!busy) onClose(); }}>
      <label className="field"><span className="lbl">Bút danh</span>
        <input className="inp" autoFocus maxLength={40} aria-label="Bút danh" value={penName} onChange={(e) => setPenName(e.target.value)} placeholder="VD: Mẹ Sóc" />
      </label>
      <p className="sub">Bút danh hiện công khai trong thư viện. Đừng dùng tên của bé hoặc thông tin liên hệ.</p>
      {name && <p>Tác giả: {name}</p>}
      <label className="field"><span className="lbl">Giới thiệu bản thân</span>
        <textarea className="inp" rows={4} maxLength={1000} aria-label="Giới thiệu bản thân" value={introduction} onChange={(e) => setIntroduction(e.target.value)} placeholder="Từ 20 ký tự. Chỉ quản trị viên đọc phần này." />
      </label>
      <details>
        <summary>Điều khoản nhận thu nhập</summary>
        <ol>{INCOME_TERMS.items.map((item) => <li key={item}>{item}</li>)}</ol>
      </details>
      <label className="pa-check"><input type="checkbox" aria-label={RIGHTS} checked={rights} disabled={busy} onChange={(e) => setRights(e.target.checked)} />{RIGHTS}</label>
      <label className="pa-check"><input type="checkbox" aria-label={TERMS} checked={terms} disabled={busy} onChange={(e) => setTerms(e.target.checked)} />{TERMS}</label>
      {error && <p className="notice err" role="alert" data-inline-notice>{error}</p>}
      <div className="row">
        <button type="button" className="btn btn-g" disabled={busy} onClick={onClose}>Huỷ</button>
        <span className="grow" />
        <button type="button" className="btn btn-p" disabled={busy || !valid} onClick={() => void send()}><Send className="ic" />{busy ? 'Đang gửi…' : 'Gửi đơn'}</button>
      </div>
    </Dialog>
  );
}
