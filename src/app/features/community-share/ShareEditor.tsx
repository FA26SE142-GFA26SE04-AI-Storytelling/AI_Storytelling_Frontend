'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, FilePen, Undo2 } from 'lucide-react';
import { CreatorFindingsEntry, RevisionBaseDialog } from '@/app/features/staff/CreatorFindingsPanel';
import CreatorManualMedia from '@/app/features/staff/CreatorManualMedia';
import { canCreateRevisionFromPub, canEditCreatorMedia, creatorPublicationState, isStoryLockedByModeration } from '@/app/features/staff/creatorPublicationState';
import { useRealtimeActivity } from '@/app/hooks/useRealtimeActivity';
import { useUnsavedGuard } from '@/app/lib/leaveGuard';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { creatorService } from '@/app/services/creatorService';
import { parentCommunityService } from '@/app/services/parentCommunityService';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import type { ParentSubmitQuota } from '@/app/types/parentCommunity';
import RemovalDialog from './RemovalDialog';
import ShareContentStep from './ShareContentStep';
import ShareDescription from './ShareDescription';
import ShareSubmitStep from './ShareSubmitStep';
import { withdrawShare } from './shareActions';
import { shareStep } from './shareState';

const STEPS = ['Nội dung', 'Tranh và giọng đọc', 'Ảnh bìa và nhãn', 'Gửi duyệt'];
const UNSAVED = 'Nội dung vừa sửa chưa được lưu. Rời đi và bỏ thay đổi?';

/** Trình soạn một bản chia sẻ. Quyền thao tác theo `allowedActions` của backend. */
export default function ShareEditor({ storyId, onBack }: { storyId: number; onBack: () => void }) {
  const [draft, setDraft] = useState<CreatorDraft | null>(null);
  const [publication, setPublication] = useState<CreatorPublicationStatus | null>(null);
  const [quota, setQuota] = useState<ParentSubmitQuota | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [introDirty, setIntroDirty] = useState(false);
  const [revising, setRevising] = useState(false);
  const [removing, setRemoving] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const run = ++latest.current;
    const [d, p, q] = await Promise.all([creatorService.get(storyId), creatorPublicationService.status(storyId), parentCommunityService.quota()]);
    if (run !== latest.current) return;
    if (!d.ok || !d.data || !p.success || !p.data) {
      setError(d.status === 404 || p.status === 404 ? 'Không tìm thấy bản chia sẻ này.' : (!d.ok && d.message) || p.message || 'Không mở được bản chia sẻ.');
      return;
    }
    setError(''); setDraft(d.data); setPublication(p.data);
    if (q.success) setQuota(q.data);
  }, [storyId]);
  useEffect(() => { void load(); return () => { latest.current = -1; }; }, [load]);
  useRealtimeActivity(['creator_stories', 'community_library'], (event) => { if (event?.storyId == null || event.storyId === storyId) void load(); });
  // Nút quay lại cũng đi qua khung trang nên chỉ hỏi ở đây.
  useUnsavedGuard(dirty || introDirty, UNSAVED);

  const reload = useCallback(() => { void load(); }, [load]);
  const withdraw = async (itemId: number) => {
    if (busy) return;
    setBusy(true);
    if (await withdrawShare(itemId)) await load();
    setBusy(false);
  };
  const revise = async (sourceVersionId: number) => {
    if (busy) return;
    setBusy(true);
    const r = await creatorPublicationService.revision(storyId, sourceVersionId);
    setBusy(false);
    showToast(r.success ? 'Đã tạo bản sửa. Hãy sửa nội dung rồi gửi duyệt lại.' : r.message, r.success ? 'ok' : 'err');
    setRevising(false);
    await load();
  };

  const head = <div className="cs-head">
    <button type="button" className="btn btn-g" onClick={onBack}><ArrowLeft className="ic" />Danh sách chia sẻ</button>
    {draft && <b className="cs-title grow">{draft.title || 'Truyện chưa đặt tên'}</b>}
  </div>;
  const failed = error && <div className="notice err" role="alert" data-inline-notice>{error} <button type="button" className="btn btn-s" onClick={reload}>Thử lại</button></div>;
  if (!draft || !publication) return <>{head}{failed || <p className="sub" role="status">Đang mở bản chia sẻ…</p>}</>;

  const p = publication;
  const locked = isStoryLockedByModeration(p) || !!p.isTrashed;
  const editable = !locked && !p.isPublished && !p.openItemId && (p.reviewStatus === 'None' || p.canResubmitLabels === true);
  const step = shareStep(draft.status ?? '');
  const findings = p.findingCount ?? 0;
  // Backend chỉ nhận "Đã sửa" cho tranh, giọng đọc khi đã có bản sửa và bản đó có tranh.
  const mediaReady = p.reviewStatus === 'None' && (draft.status === 'MediaReview' || draft.status === 'Ready');
  const canRevise = !locked && canCreateRevisionFromPub(p, draft.status);
  const reviewOpen = p.openItemType === 'PublicStoryReview' && p.openItemStatus === 'Pending';
  const state = editable ? null : creatorPublicationState(p)
    ?? (p.reviewStatus === 'Rejected' ? { label: 'Bị từ chối', hint: 'Kiểm duyệt viên từ chối đăng truyện này.' } : { label: 'Đang được xử lý', hint: 'Truyện chưa sửa được lúc này.' });
  return <>
    {head}
    {failed}
    {editable && <nav className="pa-steps" aria-label="Các bước chia sẻ"><ol>
      {STEPS.map((label, i) => {
        const done = i + 1 < step;
        const on = i + 1 === step || (step === 3 && i === 3);
        return <li key={label}><span className={`pa-stepbtn${on ? ' on' : ''}${done ? ' done' : ''}`} aria-current={i + 1 === step ? 'step' : undefined}>
          <span className="pa-num">{done ? <Check className="ic" aria-hidden /> : i + 1}</span><span className="pa-steptxt"><b>{label}</b></span></span></li>;
      })}
    </ol></nav>}
    {(state || findings > 0 || p.latestDecisionReason && p.latestDecisionStatus !== 'Approved') && <section className="pa-card" aria-label="Trạng thái duyệt">
      {state && <><b>{state.label}</b><p className="sub">{state.hint}</p></>}
      {p.latestDecisionReason && p.latestDecisionStatus !== 'Approved' && <p className="cs-reason">Lý do của kiểm duyệt viên: {p.latestDecisionReason}</p>}
      <CreatorFindingsEntry publication={p} storyId={storyId} allowAiSuggestions={false} contentStep={!mediaReady} locked={!!p.openItemId} onChanged={reload}
        revisionDueAt={p.revisionDueAt} isPublished={p.isPublished} expired={p.revisionExpiredUnpublished} findingCount={p.findingCount} answeredFindingCount={p.answeredFindingCount} />
      {canRevise && p.isPublished && <p className="notice warn" data-inline-notice>Truyện sẽ rời thư viện cho đến khi bản mới được duyệt.</p>}
      <div className="pa-actions">
        {reviewOpen && p.openItemId && <button type="button" className="btn btn-s" disabled={busy} onClick={() => void withdraw(p.openItemId!)}><Undo2 className="ic" />Rút lại</button>}
        {canRevise && !editable && <button type="button" className="btn btn-p" disabled={busy} onClick={() => setRevising(true)}><FilePen className="ic" />Sửa truyện</button>}
        {p.isPublished && !p.openItemId && !p.hasOpenContentReport && !locked && <button type="button" className="btn btn-s" disabled={busy} onClick={() => setRemoving(true)}>Xin gỡ</button>}
      </div>
    </section>}
    {editable && <ShareDescription key={draft.description ?? ''} storyId={storyId} description={draft.description ?? ''} disabled={busy} onSaved={reload} onDirty={setIntroDirty} />}
    {editable && step === 1 && <ShareContentStep draft={draft} disabled={busy || p.allowedActions?.canEditContent === false} onSaved={reload} onConfirmed={reload} onDirty={setDirty} />}
    {editable && step === 2 && <CreatorManualMedia draft={draft} disabled={busy || !canEditCreatorMedia(p, storyId, draft.selectedVersionId, false)} stepNo={2} onWorkingChange={noop} onStatus={reload} />}
    {editable && step === 3 && <>
      <ShareSubmitStep draft={draft} publication={p} quota={quota} unsaved={introDirty} onSubmitted={reload} onChanged={reload} />
      {canRevise && <div className="pa-actions"><button type="button" className="btn btn-g" disabled={busy} onClick={() => setRevising(true)}><FilePen className="ic" />Sửa lại nội dung</button></div>}
    </>}
    {revising && <RevisionBaseDialog storyId={storyId} defaultVersionId={p.versionId} unpublish={p.isPublished} busy={busy} onClose={() => setRevising(false)} onConfirm={(id) => void revise(id)} />}
    {removing && <RemovalDialog storyId={storyId} onClose={() => setRemoving(false)} onSent={() => { setRemoving(false); reload(); }} />}
  </>;
}

const noop = () => {};
