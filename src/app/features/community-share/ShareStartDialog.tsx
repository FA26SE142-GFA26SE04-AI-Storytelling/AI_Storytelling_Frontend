'use client';

import { useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { newOperationId } from '@/app/services/creatorService';
import { parentCommunityService, SHARE_EXISTS } from '@/app/services/parentCommunityService';

const RIGHTS = 'Tôi là tác giả hoặc có quyền chia sẻ truyện này, và đồng ý để kiểm duyệt viên xem truyện trước khi đăng';

/** Tạo bản chia sẻ riêng từ một truyện của gia đình. Truyện gốc không đổi. */
export default function ShareStartDialog({ story, onClose, onCreated }: {
  story: { id: number; title: string; description?: string | null };
  onClose: () => void;
  onCreated: (storyId: number) => void;
}) {
  const [description, setDescription] = useState((story.description ?? '').slice(0, 1000));
  const [source, setSource] = useState('');
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  /** Mã thao tác gắn với đúng nội dung đã gửi: thử lại thì dùng lại, sửa ô nhập thì đổi mã. */
  const operation = useRef<{ key: string; id: string } | null>(null);
  const valid = !!description.trim() && !!source.trim() && rights;

  const create = async () => {
    if (running.current || !valid) return;
    const key = JSON.stringify([description.trim(), source.trim()]);
    if (operation.current?.key !== key) operation.current = { key, id: newOperationId('share') };
    running.current = true;
    setBusy(true); setError('');
    const r = await parentCommunityService.create({
      sourceStoryId: story.id, operationId: operation.current.id, description: description.trim(),
      sourceDeclaration: source.trim(), rightsDeclaration: RIGHTS,
    });
    let openId = r.success && r.data ? r.data.storyId : null;
    if (r.status === 409 && r.errors?.includes(SHARE_EXISTS)) {
      openId = (await parentCommunityService.list(1, 1, story.id)).data?.items[0]?.storyId ?? null;
    }
    running.current = false;
    setBusy(false);
    if (openId !== null) onCreated(openId);
    else setError(r.message || 'Không tạo được bản chia sẻ.');
  };

  return (
    <Dialog title="Chia sẻ lên cộng đồng" onClose={() => { if (!busy) onClose(); }}>
      <p className="sub">Hệ thống tạo một bản riêng của “{story.title || 'Truyện chưa đặt tên'}” để kiểm duyệt. Truyện gốc của gia đình không thay đổi.</p>
      <p className="notice warn" data-inline-notice>Bản chia sẻ không kèm tranh và giọng đọc cũ. Tạo mới dùng 1 lượt AI của bạn.</p>
      <label className="field"><span className="lbl">Giới thiệu truyện</span>
        <textarea className="inp" rows={3} maxLength={1000} aria-label="Giới thiệu truyện" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Vài câu để người đọc biết truyện kể về điều gì" />
      </label>
      <label className="field"><span className="lbl">Nguồn nội dung</span>
        <input className="inp" maxLength={2000} aria-label="Nguồn nội dung" value={source} onChange={(e) => setSource(e.target.value)} placeholder="VD: Tự sáng tác" />
      </label>
      <label className="pa-check">
        <input type="checkbox" aria-label={RIGHTS} checked={rights} onChange={(e) => setRights(e.target.checked)} />
        {RIGHTS}
      </label>
      {error && <p className="notice err" role="alert" data-inline-notice>{error}</p>}
      <div className="row">
        <button type="button" className="btn btn-g" disabled={busy} onClick={onClose}>Huỷ</button>
        <span className="grow" />
        <button type="button" className="btn btn-p" disabled={busy || !valid} onClick={() => void create()}><Share2 className="ic" />{busy ? 'Đang tạo…' : 'Tạo bản chia sẻ'}</button>
      </div>
    </Dialog>
  );
}
