'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageIcon, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';
import CoverPickerDialog from '@/app/features/created/CoverPickerDialog';
import CreatorPublicationLabels from '@/app/features/staff/CreatorPublicationLabels';
import { canSubmitWithSafety, creatorSafetyMessage } from '@/app/features/story-workflow/creatorSafety';
import { labelIdsForGenre } from '@/app/features/story-workflow/publicationLabelSelection';
import { creatorLabelSubmission, useCreatorPublicationLabels } from '@/app/features/story-workflow/useCreatorPublicationLabels';
import { coverFor } from '@/app/lib/storyView';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { parentCommunityService } from '@/app/services/parentCommunityService';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { ContentCategory } from '@/app/types/childProfile';
import type { CreatorDraft } from '@/app/types/creator';
import type { ParentSubmitQuota, PersonalInfoReport } from '@/app/types/parentCommunity';
import PersonalInfoNotice from './PersonalInfoNotice';
import { outOfSubmitsText, submitQuotaText } from './shareState';

const CONSENT = 'Tôi đồng ý công khai truyện này cho mọi người trong thư viện cộng đồng';
const NAMES_OK = 'Tôi đã xem các tên trên và vẫn muốn công khai';

/** Gửi lại sau khi bị yêu cầu sửa thì không trừ lượt; đã rút yêu cầu trước đó thì lượt đã hoàn nên phải trả lại. */
export const isFreeResubmit = (p: CreatorPublicationStatus) =>
  p.latestDecisionType === 'PublicStoryReview' && p.latestDecisionStatus === 'ChangesRequested' && !p.canResubmitWithdrawn;

/** Bước 3 và 4: chọn bìa, nhãn, đồng ý công khai rồi gửi kiểm duyệt viên. */
export default function ShareSubmitStep({ draft, publication, quota, unsaved = false, onSubmitted, onChanged }: {
  draft: CreatorDraft;
  publication: CreatorPublicationStatus;
  quota: ParentSubmitQuota | null;
  /** Phần giới thiệu đang sửa chưa lưu. */
  unsaved?: boolean;
  onSubmitted: () => void;
  /** Đã đổi bìa hoặc kiểm tra lại an toàn: nơi gọi tải lại trạng thái. */
  onChanged?: () => void;
}) {
  const { user } = useAuth();
  const versionId = publication.versionId;
  const [pickingCover, setPickingCover] = useState(false);
  const [info, setInfo] = useState<PersonalInfoReport | null>(null);
  const [infoError, setInfoError] = useState('');
  const [agreed, setAgreed] = useState({ versionId, consent: false, names: false });
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const lastLabels = (publication.lastProposedLabels ?? []).map((l) => l.contentCategoryId);
  const [genreLabels, setGenreLabels] = useState<{ from: ContentCategory[]; ids: number[] } | null>(null);
  const labels = useCreatorPublicationLabels(draft.storyId, versionId, user?.id, true, lastLabels.length ? lastLabels : genreLabels?.ids ?? []);
  // Chưa gửi lần nào thì gợi ý nhãn theo thể loại của truyện.
  if (labels.categories.length > 0 && genreLabels?.from !== labels.categories) setGenreLabels({ from: labels.categories, ids: labelIdsForGenre(draft.genre, labels.categories) });

  const infoRun = useRef(0);
  const loadInfo = useCallback(async () => {
    const run = ++infoRun.current;
    const r = await parentCommunityService.personalInfo(draft.storyId);
    if (run !== infoRun.current) return;
    if (r.success && r.data) { setInfo(r.data); setInfoError(''); } else setInfoError(r.message);
  }, [draft.storyId]);
  useEffect(() => { void loadInfo(); }, [loadInfo, versionId, draft.description]);

  // Đồng ý chỉ có giá trị với đúng phiên bản đã xem.
  const consent = agreed.versionId === versionId && agreed.consent;
  const namesOk = agreed.versionId === versionId && agreed.names;
  const agree = (patch: { consent?: boolean; names?: boolean }) => setAgreed({ versionId, consent, names: namesOk, ...patch });

  const report = info?.storyVersionId === versionId ? info : null;
  const free = isFreeResubmit(publication);
  const outOfSubmits = !free && quota?.remaining === 0 ? quota : null;
  const { labelsOnly, labelsChanged } = creatorLabelSubmission(publication, true, labels.selectedIds);
  const safe = canSubmitWithSafety(publication.safetyCheck);
  const unanswered = (publication.findingCount ?? 0) > (publication.answeredFindingCount ?? 0);
  const blocker = unsaved ? 'Hãy lưu phần giới thiệu truyện trước khi gửi.'
    : !draft.coverImageUrl ? 'Hãy chọn ảnh bìa.'
    : !labels.canSubmit ? 'Hãy chọn ít nhất một nhãn nội dung.'
    : labelsOnly && !labelsChanged ? 'Hãy đổi nhãn nội dung theo góp ý rồi gửi lại.'
    : unanswered ? 'Hãy phản hồi đủ các mục kiểm duyệt viên yêu cầu sửa.'
    : !safe ? creatorSafetyMessage(publication.safetyCheck)
    : !report ? infoError || 'Đang kiểm tra thông tin riêng trong truyện…'
    : report.hasContactInfo ? 'Truyện còn email hoặc số điện thoại nên chưa gửi được.'
    : publication.allowedActions?.canSubmitReview === false ? 'Bản này chưa gửi duyệt được. Hãy tải lại trang hoặc tạo bản sửa mới.'
    : outOfSubmits ? outOfSubmitsText(outOfSubmits)
    : report.warnings.length > 0 && !namesOk ? 'Hãy xác nhận các tên còn trong truyện.'
    : !consent ? 'Hãy tích ô đồng ý công khai.'
    : null;

  const check = async () => {
    if (running.current) return;
    running.current = true; setBusy(true);
    const r = await creatorPublicationService.check(draft.storyId, versionId);
    running.current = false; setBusy(false);
    if (!r.success) showToast(r.message, 'err');
    onChanged?.();
  };
  const submit = async () => {
    if (running.current || blocker) return;
    running.current = true; setBusy(true);
    const r = await parentCommunityService.submit(draft.storyId, {
      storyVersionId: versionId, contentCategoryIds: labels.selectedIds, consentToPublish: consent, acknowledgePersonalInfo: namesOk,
    });
    running.current = false; setBusy(false);
    if (r.success) { showToast('Đã gửi truyện cho kiểm duyệt viên.'); onSubmitted(); return; }
    showToast(r.message, 'err');
    // Truyện vừa đổi (tên mới, đã gửi ở tab khác…): đọc lại để hiện đúng điều kiện.
    if (r.status === 409) { void loadInfo(); onChanged?.(); }
  };

  return <>
    <section className="pa-card" aria-label="Ảnh bìa và nhãn">
      <div className="pa-head"><h3><span className="pa-num">3</span>Ảnh bìa và nhãn</h3></div>
      <div className="cs-cover-row">
        <span className="cs-cover" style={{ background: coverFor(draft.coverImageUrl) }} role="img" aria-label={draft.coverImageUrl ? 'Ảnh bìa hiện tại' : 'Chưa có ảnh bìa'} />
        <div className="cs-info"><b>Ảnh bìa</b><span className="sub">Chọn một tranh trong truyện làm ảnh bìa.</span>
          <button type="button" className="btn btn-s" disabled={busy || publication.allowedActions?.canEditCover === false} onClick={() => setPickingCover(true)}><ImageIcon className="ic" />{draft.coverImageUrl ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa'}</button></div>
      </div>
      <CreatorPublicationLabels categories={labels.categories} selectedIds={labels.selectedIds} loading={labels.loading} error={labels.error} disabled={busy} onChange={labels.setSelected} onReload={labels.reload} />
    </section>
    <section className="pa-card" aria-label="Gửi duyệt">
      <div className="pa-head"><h3><span className="pa-num">4</span>Gửi duyệt</h3>
        {free ? <span className="pill ok">Gửi lại không tốn lượt</span> : quota && <span className="pill draft">{submitQuotaText(quota)}</span>}</div>
      <p className="notice" data-inline-notice>Truyện chỉ xuất hiện trong thư viện sau khi kiểm duyệt viên duyệt.</p>
      {publication.safetyCheck?.required && !safe && <div className="pa-actions"><button type="button" className="btn btn-s" disabled={busy} onClick={() => void check()}><ShieldCheck className="ic" />Kiểm tra an toàn</button></div>}
      {report && <PersonalInfoNotice report={report} texts={{ title: draft.title, description: draft.description }} />}
      {infoError && !report && <button type="button" className="btn btn-s" onClick={() => void loadInfo()}>Kiểm tra lại thông tin riêng</button>}
      {!!report?.warnings.length && <label className="pa-check"><input type="checkbox" aria-label={NAMES_OK} checked={namesOk} disabled={busy} onChange={(e) => agree({ names: e.target.checked })} />{NAMES_OK}</label>}
      <label className="pa-check"><input type="checkbox" aria-label={CONSENT} checked={consent} disabled={busy} onChange={(e) => agree({ consent: e.target.checked })} />{CONSENT}</label>
      <div className="pa-actions bar">
        {blocker && <span className="sub grow" role="status">{blocker}</span>}
        {outOfSubmits && <Link className="btn btn-s" href="/app/account-payment">Xem gói bổ sung</Link>}
        <button type="button" className="btn btn-p push" disabled={busy || !!blocker} onClick={() => void submit()}><Send className="ic" />{busy ? 'Đang gửi…' : 'Gửi duyệt'}</button>
      </div>
    </section>
    {pickingCover && <CoverPickerDialog storyId={draft.storyId} cover={draft.coverImageUrl} onClose={() => setPickingCover(false)} onSaved={() => onChanged?.()} />}
  </>;
}
