'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isQuizAnswer, quizAnswerText } from '@/app/lib/storyRules';
import { Check, ChevronDown, Circle, CircleAlert, Eye, ImagePlus, Loader2, Lock, PackagePlus, RefreshCw, RotateCcw, Send, Undo2, User, Wand2 } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { confirmDialog } from '@/app/lib/confirm';
import { showToast } from '@/app/lib/toast';
import type * as B from '@/app/types/backendContracts';
import type { ChildProfile } from '@/app/types/childProfile';
import { parentAuthoringService } from '@/app/services/parentAuthoringService';
import { parentPackageService as svc, type PackageComponents, type ParentPackage, type ParentPackagePreview } from '@/app/services/parentPackageService';
import { CoverPickerPanel, type CoverPic } from '@/app/features/created/CoverPickerDialog';
import { coverFor } from '@/app/lib/storyView';
import '@/app/styles/features/created/created.css';
import PackageAssessmentPanel from './PackageAssessmentPanel';
import { acknowledgementKey, isCheckEligible, isGeneratingPackage, needsAssessmentAcknowledgement, packageFailureMessage, runningBannerText } from './packageAssessment';
import PackageReselectForm, { PartPicker } from './PackageReselectForm';
import { latestByChild, usePackageList, usePackagePreview } from './useFamilyPackages';
import PackageMediaPreview, { PackageMediaItem, audioPartLabel } from './PackageMediaPreview';
import {
  buildInitialReselectDrafts,
  DEFAULT_PACKAGE_PARTS,
  executePackageReselect,
  planPackageReselect,
} from './packageReselect';

/** Nhóm tiến độ của Backend: check, vocabulary, quiz, listening, media (tranh + giọng đọc chung một nhóm). */
const STATUS_GROUP: { key: string; label: string }[] = [
  { key: 'check', label: 'Kiểm tra an toàn' }, { key: 'vocabulary', label: 'Từ vựng' }, { key: 'quiz', label: 'Câu đố' },
  { key: 'listening', label: 'Tương tác lúc nghe' }, { key: 'media', label: 'Tranh và giọng đọc' },
];
const PART_STATE: Record<string, [string, string]> = {
  NotStarted: ['draft', 'chưa tạo'], Pending: ['wait', 'đang chờ'], Processing: ['wait', 'đang tạo'], Completed: ['ok', 'xong'], Failed: ['flag', 'lỗi'], Cancelled: ['draft', 'đã huỷ'],
};
const RUNNING = ['PendingCheck', 'Checking', 'Generating'];
/** Gói không dùng được nữa (nội dung đã mở lại hoặc gói đã huỷ). */
const STALE = ['Stale', 'Cancelled'];
const busyPart = (p: ParentPackage) => isGeneratingPackage(p);
const requested = (p: ParentPackage) => STATUS_GROUP.filter((g) => g.key !== 'check' && p.componentStatus?.[g.key] && p.componentStatus[g.key] !== 'NotRequested');
const allDone = (p: ParentPackage) => p.componentStatus?.check === 'Completed' && requested(p).every((g) => p.componentStatus[g.key] === 'Completed');
const needsGenerate = (p: ParentPackage) => p.status === 'Review' && isCheckEligible(p) && requested(p).some((g) => p.componentStatus[g.key] === 'NotStarted');
const canConfirm = (p: ParentPackage) => p.status === 'Review' && isCheckEligible(p) && allDone(p);
/** Đã xong phần học liệu (kiểm tra, từ vựng, câu đố, tương tác); chưa tính tranh và giọng đọc. */
const learningDone = (p: ParentPackage) => p.componentStatus?.check === 'Completed' && requested(p).filter((g) => g.key !== 'media').every((g) => p.componentStatus[g.key] === 'Completed');

/** Tóm tắt trạng thái một gói thành [tông, chữ] cho người dùng. */
export function headline(p: ParentPackage): [string, string] {
  if (p.status === 'PendingCheck' || p.status === 'Checking') return ['wait', 'Đang kiểm tra cho bé'];
  if (p.status === 'Generating' || busyPart(p)) return ['wait', 'Đang tạo học liệu'];
  if (p.status === 'Review') {
    if (needsGenerate(p)) return ['wait', needsAssessmentAcknowledgement(p) ? 'Có cảnh báo, chờ tạo học liệu' : 'Đạt kiểm tra, chờ tạo học liệu'];
    return needsAssessmentAcknowledgement(p) ? ['wait', 'Có cảnh báo, cần xác nhận'] : ['wait', 'Chờ bạn xem và chốt'];
  }
  if (p.status === 'Confirmed') return ['ok', 'Đã chốt gói'];
  if (p.status === 'Blocked') return ['flag', 'Chưa phù hợp với bé'];
  if (p.status === 'Failed') return ['flag', 'Bị lỗi'];
  if (p.status === 'Stale') return ['draft', 'Gói đã cũ'];
  if (p.status === 'Cancelled') return ['draft', 'Đã huỷ'];
  return ['draft', p.status];
}

/** Danh sách tiến độ hiện thẳng trong thẻ gói: bước tạo học liệu (4 phần) hoặc bước tranh và giọng đọc. */
function PartChecklist({ pkg, media }: { pkg: ParentPackage; media: boolean }) {
  const parts = STATUS_GROUP.filter((g) => (media ? g.key === 'media' : g.key !== 'media') && pkg.componentStatus?.[g.key] && pkg.componentStatus[g.key] !== 'NotRequested');
  return <div className="prep-list fp-checklist">{parts.map((g) => {
    const st = pkg.componentStatus[g.key];
    return <div className="ck" key={g.key}><span className={`st ${st === 'Completed' ? 'ok' : 'warn'}`}>{st === 'Completed' ? <Check /> : st === 'Failed' ? <CircleAlert /> : <Circle />}</span>{g.label}<small>{PART_STATE[st]?.[1] ?? st}</small></div>;
  })}</div>;
}

const choicesOf = (c: unknown): string[] => {
  if (Array.isArray(c)) return c.map(String);
  if (typeof c === 'string') { try { const v = JSON.parse(c); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } }
  return [];
};

/** Tranh, lời truyện và giọng đọc theo từng cảnh, hiện ngay trong thẻ gói ở bước 4. */
function LiveMedia({ storyId, pkg }: { storyId: number; pkg: ParentPackage }) {
  const { data, error } = usePackagePreview(storyId, pkg);
  if (!data) return error ? null : <p className="sub">Đang tải tranh và giọng đọc…</p>;
  return <PackageMediaPreview data={data} storyId={storyId} packageId={pkg.packageId} />;
}

/**
 * Từ vựng, câu đố và tương tác khi nghe của gói; giọng đọc gắn với từng mục hiện ngay dưới mục đó.
 * `part` chỉ hiện một phần; `bare` bỏ tiêu đề (khi phần đã nằm trong khung thu gọn có tiêu đề riêng).
 */
function LearningSections({ data, storyId, packageId, running, part, bare = false }: { data: ParentPackagePreview; storyId: number; packageId: number; running: boolean; part?: 'vocabulary' | 'quiz' | 'listening'; bare?: boolean }) {
  const mediaList = (pick: (m: NonNullable<ParentPackagePreview['media']>[number]) => boolean) => (data.media ?? []).filter(pick).map((m) =>
    <PackageMediaItem key={m.assetId} storyId={storyId} packageId={packageId} item={m} label={audioPartLabel(m)} running={running} />);
  const title = (text: string) => bare ? null : <h4>{text}</h4>;
  const has = { vocabulary: (data.vocabulary ?? []).length > 0, quiz: (data.quiz ?? []).length > 0, listening: (data.listening ?? []).length > 0 };
  if (part && !has[part]) return <p className="sub">Chưa có nội dung.</p>;
  return <>
    {(!part || part === 'vocabulary') && has.vocabulary && <section>{title('Từ vựng')}<ul className="fp-list">{(data.vocabulary ?? []).map((w) => <li key={w.id}><b>{w.term}</b>{w.definition && <> — {w.definition}</>}{w.example && <small>Ví dụ: {w.example}</small>}{mediaList((m) => m.storyVocabularyId === w.id)}</li>)}</ul></section>}
    {(!part || part === 'quiz') && has.quiz && <section>{title('Câu đố (bé không thấy đáp án, chỉ thấy gợi ý khi trả lời chưa đúng)')}<ol className="fp-list">{(data.quiz ?? []).map((q) => <li key={q.id}><b>{q.question}</b>
      {choicesOf(q.choices).length > 0 && <span className="fp-choices">{choicesOf(q.choices).map((c) => <span key={c} className={`pill${isQuizAnswer(c, q.correctAnswer) ? ' ok' : ''}`}>{c}</span>)}</span>}
      {q.correctAnswer && choicesOf(q.choices).length === 0 && <small>Đáp án: {quizAnswerText(q.correctAnswer)}</small>}
      {q.hint?.trim() && <small>Gợi ý cho bé: {q.hint}</small>}</li>)}</ol></section>}
    {(!part || part === 'listening') && has.listening && <section>{title('Tương tác khi nghe')}<ul className="fp-list">{(data.listening ?? []).map((l) => <li key={l.id}><b>{l.prompt ?? l.type}</b>
      {(l.options ?? []).length > 0 && <span className="fp-choices">{(l.options ?? []).map((o) => <span key={o.id} className={`pill${o.isMatch ? ' ok' : ''}`}>{o.text}</span>)}</span>}
      {mediaList((m) => m.listeningInteractionId === l.id || (m.listeningInteractionOptionId != null && (l.options ?? []).some((o) => o.id === m.listeningInteractionOptionId)))}</li>)}</ul></section>}
  </>;
}

/** Bốn phần của bước tạo học liệu (kiểm tra an toàn, từ vựng, câu đố, tương tác), thu gọn sẵn; bấm vào một phần mới hiện chi tiết. */
export function LearningFolds({ storyId, pkg, assessment }: { storyId: number; pkg: ParentPackage; assessment: ReactNode }) {
  const { data } = usePackagePreview(storyId, pkg);
  const running = RUNNING.includes(pkg.status) || busyPart(pkg);
  const parts = STATUS_GROUP.filter((g) => g.key !== 'media' && pkg.componentStatus?.[g.key] && pkg.componentStatus[g.key] !== 'NotRequested');
  const counts: Record<string, number | undefined> = { vocabulary: pkg.vocabularyCount, quiz: pkg.quizCount, listening: pkg.listeningCount };
  return <>
    <div className="prep-list fp-folds">{parts.map((g) => {
      const st = pkg.componentStatus[g.key];
      const n = counts[g.key];
      const body = g.key === 'check' ? assessment
        : data ? <LearningSections data={data} storyId={storyId} packageId={pkg.packageId} running={running} part={g.key as 'vocabulary' | 'quiz' | 'listening'} bare />
        : <p className="sub">Đang tải…</p>;
      // Kiểm tra chạy xong nhưng có cảnh báo (hoặc AI không kiểm tra được): không hiện như đã đạt, mở sẵn chi tiết.
      const warned = g.key === 'check' && st === 'Completed' && needsAssessmentAcknowledgement(pkg);
      const done = st === 'Completed' && !warned;
      return <details className="fp-fold" key={g.key} open={warned}>
        <summary className="ck"><span className={`st ${done ? 'ok' : 'warn'}`}>{done ? <Check /> : warned || st === 'Failed' ? <CircleAlert /> : <Circle />}</span>{g.label}<small>{[warned ? 'có cảnh báo' : PART_STATE[st]?.[1] ?? st, n ? `${n}` : null].filter(Boolean).join(' · ')}</small><ChevronDown className="ic fp-fold-chev" aria-hidden /></summary>
        <div className="fp-fold-body">{body}</div>
      </details>;
    })}</div>
    {!parts.some((g) => g.key === 'check') && assessment}
  </>;
}

/** Khung Ảnh bìa ở bước chốt và giao: chọn một tranh trong các gói của truyện (bìa dùng chung cho mọi bé). */
function CoverFrame({ storyId, packages, kidName, canWrite }: { storyId: number; packages: ParentPackage[]; kidName: (id: number) => string; canWrite: boolean }) {
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [pics, setPics] = useState<CoverPic[] | null>(null);
  const [tick, setTick] = useState(0);
  const urls = useRef<string[]>([]);
  const release = () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; };
  useEffect(() => () => release(), []);
  useEffect(() => {
    let alive = true;
    // Truyện tự soạn không có trong GET /Story/{id}: lấy bìa (đã ký) từ chính bản nháp của phụ huynh, như trang Truyện của tôi.
    void parentAuthoringService.get(storyId).then((res) => { if (alive && res.success) setCover(res.data?.story.coverImageUrl ?? null); });
    return () => { alive = false; };
  }, [storyId, tick]);
  const open = async () => {
    setPicking(true);
    if (pics !== null) return;
    const list: CoverPic[] = [];
    for (const p of packages) {
      const r = await svc.preview(storyId, p.packageId);
      if (!r.success || !r.data) continue;
      const ready = (r.data.media ?? []).filter((m) => m.type === 'Illustration' && m.status === 'Ready' && !!m.previewUrl).sort((a, b) => (a.sceneIndex ?? 0) - (b.sceneIndex ?? 0));
      for (const m of ready) {
        const blob = await svc.asset(storyId, p.packageId, m.assetId);
        if (!blob.success || !blob.data) continue;
        urls.current.push(blob.data.url);
        list.push({ assetId: m.assetId, url: blob.data.url, label: `${packages.length > 1 ? `${kidName(p.childProfileId)} · ` : ''}Cảnh ${(m.sceneIndex ?? 0) + 1}` });
      }
    }
    setPics(list);
  };
  return <div className={`pa-cover${picking ? ' expanded' : ''}`} role="group" aria-label="Ảnh bìa">
    {picking
      ? pics === null ? <p className="sub" role="status">Đang tải tranh của truyện…</p>
        : <CoverPickerPanel inline storyId={storyId} cover={cover} pictures={pics} onClose={() => setPicking(false)} onSaved={(next) => { if (next !== undefined) setCover(next); setTick((n) => n + 1); }} />
      : <>
        <b>Ảnh bìa</b>
        <div className="edit-story-cover">
          <div className="edit-story-cover-preview" role="img" aria-label="Ảnh bìa hiện tại" style={{ background: coverFor(cover) }} />
          <button type="button" className="btn btn-s" disabled={!canWrite} onClick={() => void open()}><ImagePlus className="ic" />{cover ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa'}</button>
        </div>
        {cover === null && <span className="notice warn" role="status">Truyện chưa có ảnh bìa. Hãy chọn một tranh trong truyện.</span>}
      </>}
  </div>;
}

function PreviewDialog({ storyId, pkg, kidName, onClose }: { storyId: number; pkg: ParentPackage; kidName: string; onClose: () => void }) {
  const { data, error, refresh } = usePackagePreview(storyId, pkg);
  const running = RUNNING.includes(pkg.status);
  return <Dialog title={`Truyện và học liệu của ${kidName}`} wide onClose={onClose}>
    {error && <p className="notice err" data-inline-notice>{error} <button type="button" className="btn btn-s" onClick={() => void refresh()}><RefreshCw className="ic" />Thử tải lại</button></p>}
    {!data ? !error && <p className="sub">Đang tải…</p> : <div className="fp-preview">
      <div className="row fp-preview-head"><b className="display grow">{data.title}</b><button type="button" className="btn btn-g" onClick={() => void refresh()}><RefreshCw className="ic" />Làm mới</button></div>
      <PackageMediaPreview data={data} storyId={storyId} packageId={pkg.packageId} />
      <LearningSections data={data} storyId={storyId} packageId={pkg.packageId} running={running} />
    </div>}
  </Dialog>;
}

/**
 * Luồng 3b, gói nhiều bé: chốt nội dung → tạo gói riêng từng bé (Backend kiểm tra theo hồ sơ từng bé)
 * → tạo học liệu / media → xem trước → chốt gói → giao nhiều bé trong một lần; thu hồi riêng từng bé.
 */
/** Còn gói đang kiểm tra hoặc đang tạo học liệu (khi đó khoá các nút chuyển trạng thái). */
export const packagesBusy = (list: ParentPackage[]) => latestByChild(list).some((p) => RUNNING.includes(p.status) || busyPart(p));

/** Tiến độ gói của các bé: số bé có gói, số bé đã xong học liệu (chốt được), số bé đã giao. */
export type PackageProgress = { total: number; learning: number; prepared: number; delivered: number };
export function packageProgress(list: ParentPackage[], workflow: B.ParentOperationDto[]): PackageProgress {
  const granted = new Set(workflow.filter((o) => o.kind === 'FamilyConfirmation' && !o.revokedAt).map((o) => (o.result as B.ParentFamilyConfirmationDto | null)?.childProfileId));
  const usable = latestByChild(list).filter((p) => !STALE.includes(p.status));
  return {
    total: usable.length,
    learning: usable.filter((p) => granted.has(p.childProfileId) || p.status === 'Confirmed' || (!STALE.includes(p.status) && p.status !== 'Blocked' && p.status !== 'Failed' && isCheckEligible(p) && learningDone(p))).length,
    prepared: usable.filter((p) => granted.has(p.childProfileId) || p.status === 'Confirmed' || canConfirm(p)).length,
    delivered: usable.filter((p) => granted.has(p.childProfileId)).length,
  };
}

export default function FamilyPackages({
  story,
  kids,
  workflow,
  canWrite,
  canRevoke,
  onReload,
  onBack,
  onList,
  reselectMode = false,
  onReselectDone,
  onCancelReselect,
  onBusyChange,
  defaultChildId = null,
  view = 'choose',
  onCreated,
  familyAi,
}: {
  /** Phần của khung hiện ở bước nào: chọn bé (bước 2), tạo học liệu (bước 3), tranh và giọng đọc (bước 4), chốt và giao (bước 5). */ view?: 'choose' | 'make' | 'media' | 'send';
  /** Gọi sau khi tạo gói thành công để workspace chuyển sang bước tạo học liệu. */ onCreated?: () => void;
  /** Bé đã chọn lúc bắt đầu soạn: được tích sẵn khi chưa có gói nào. */ defaultChildId?: number | null;
  story: Pick<B.CreatorDraftDto, 'storyId' | 'selectedVersionId' | 'revisionToken'>; kids: ChildProfile[]; workflow: B.ParentOperationDto[]; canWrite: boolean;
  /** Cho phép thu hồi quyền đọc riêng với canWrite (tránh khoá nút thu hồi khi hồ sơ 1 bé thay đổi). */ canRevoke?: boolean;
  familyAi?: { finalized: boolean; listeningRequired: boolean; grants: B.ParentFamilyConfirmationDto[] };
  /** Tải lại bản nháp (token mới, quyền đọc). */ onReload: () => Promise<void> | void;
  /** Chưa có gói nào thì cho quay về cách giao một bé. */ onBack?: () => void;
  /** Nhận danh sách gói mới nhất để hiện tiến độ ở cột trái. */ onList?: (list: ParentPackage[]) => void;
  /** Chế độ chọn lại thành phần gói inline (không dùng popup). */ reselectMode?: boolean;
  onReselectDone?: () => void;
  onCancelReselect?: () => void;
  /** Báo trạng thái đang gửi command gói ra workspace cha để khoá điều hướng/bản nháp mới. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const storyId = story.storyId;
  const allowRevoke = canRevoke ?? canWrite;
  const { list, retrying, reload } = usePackageList(storyId);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Record<number, PackageComponents | null>>({});
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [sendIds, setSendIds] = useState<number[] | null>(null);
  const [acks, setAcks] = useState<Record<string, boolean>>({});
  const [reselectDrafts, setReselectDrafts] = useState<Record<number, PackageComponents>>({});
  const [reselectAdded, setReselectAdded] = useState<Record<number, PackageComponents | null>>({});
  const [reselectError, setReselectError] = useState('');
  const reselectInitialized = useRef(false);
  const onBusyChangeRef = useRef(onBusyChange);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { onBusyChangeRef.current = onBusyChange; }, [onBusyChange]);
  useEffect(() => { onBusyChangeRef.current?.(busy); }, [busy]);
  useEffect(() => () => { onBusyChangeRef.current?.(false); }, []);

  useEffect(() => { void reload(); }, [reload, story.selectedVersionId]);

  const live = useMemo(() => latestByChild(list ?? []), [list]);
  // Lấy gói mới nhất theo id (kể cả bản cũ) để hộp thoại xem trước theo kịp tiến độ; gói không còn thì hộp thoại đóng.
  const preview = previewId === null ? null : list?.find((p) => p.packageId === previewId) ?? null;
  // Truyện soạn cho một bé: tích sẵn bé đó (một lần) để giao một bé cũng đi theo gói và đọc bằng trang đọc thường của bé.
  const preselected = useRef(false);
  const isFamilyAi = Boolean(familyAi);
  const familyListeningRequired = Boolean(familyAi?.listeningRequired);
  const familyDefaults = useMemo(() => isFamilyAi ? {
    ...DEFAULT_PACKAGE_PARTS, images: false, narration: familyListeningRequired,
    listening: familyListeningRequired, conversation: false,
  } : null, [isFamilyAi, familyListeningRequired]);
  const lockedParts = useMemo<Partial<Record<keyof PackageComponents, string>> | undefined>(() =>
    familyListeningRequired
      ? {
          listening: 'Truyện nhóm bắt buộc tương tác khi nghe',
          narration: 'Cần giọng đọc cho tương tác khi nghe',
        }
      : undefined,
  [familyListeningRequired]);
  const inactiveChildIds = useMemo(
    () => new Set(live.map((p) => p.childProfileId).filter((id) => !kids.some((k) => k.id === id && k.status === 'Active'))),
    [live, kids],
  );
  useEffect(() => {
    if (preselected.current || list === null || (defaultChildId === null && !familyDefaults)) return;
    preselected.current = true;
    if (familyDefaults) {
      setPick(Object.fromEntries(kids.filter(kid => kid.status === 'Active' && !list.some(pkg => pkg.childProfileId === kid.id && !STALE.includes(pkg.status)))
        .map(kid => [kid.id, { ...familyDefaults }])));
      return;
    }
    if (defaultChildId === null) return;
    if (list.length === 0 && kids.some((k) => k.id === defaultChildId && k.status === 'Active')) setPick((v) => (Object.keys(v).length ? v : { [defaultChildId]: { ...DEFAULT_PACKAGE_PARTS } }));
  }, [list, defaultChildId, kids, familyDefaults]);
  // Còn gói dùng được (chưa cũ, chưa huỷ) nghĩa là nội dung đang chốt.
  const usable = live.filter((p) => !STALE.includes(p.status));
  const active = familyAi?.finalized || usable.length > 0;
  const kidName = (id: number) => kids.find((k) => k.id === id)?.nickname ?? `Bé #${id}`;
  // Quyền đọc đang hiệu lực (giao bằng gói hoặc cách cũ), theo từng bé.
  const grants = familyAi?.grants ?? workflow.filter((o) => o.kind === 'FamilyConfirmation' && !o.revokedAt).map((o) => o.result as B.ParentFamilyConfirmationDto).filter(Boolean);
  const grantOf = (childId: number) => grants.find((g) => g.childProfileId === childId) ?? null;

  useEffect(() => {
    if (!reselectMode) {
      reselectInitialized.current = false;
      setReselectDrafts((prev) => (Object.keys(prev).length ? {} : prev));
      setReselectAdded((prev) => (Object.keys(prev).length ? {} : prev));
      setReselectError((prev) => (prev ? '' : prev));
      return;
    }
    if (list === null) return;
    if (!reselectInitialized.current) {
      reselectInitialized.current = true;
      const initial = buildInitialReselectDrafts(live);
      if (familyListeningRequired) {
        for (const p of live) {
          if (!grants.some((g) => g.childProfileId === p.childProfileId)) {
            initial[p.childProfileId] = { ...initial[p.childProfileId], narration: true, listening: true };
          }
        }
      }
      setReselectDrafts(initial);
      setReselectAdded({});
      setReselectError('');
      return;
    }
    setReselectDrafts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of live) {
        if (!next[p.childProfileId]) {
          const base = { ...p.components };
          next[p.childProfileId] = familyListeningRequired && !grants.some((g) => g.childProfileId === p.childProfileId)
            ? { ...base, narration: true, listening: true }
            : base;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [reselectMode, list, live, familyListeningRequired, grants]);
  // Báo danh sách gói mới nhất lên để cột "Các bước" hiện tiến độ.
  useEffect(() => { if (list !== null) onList?.(list); }, [list, onList]);
  const bannerText = runningBannerText(live);
  const running = bannerText !== null;
  // Đang tạo thì khoá các nút đổi trạng thái chung (tạo gói, đổi thành phần, giao, mở lại) để tránh lỗi giữa chừng.
  const lock = busy || running;

  const run = async (fn: () => Promise<{ success: boolean; message: string }>, ok: string) => {
    if (busy) return false;
    setBusy(true);
    const r = await fn();
    if (!alive.current) return false;
    setBusy(false);
    showToast(r.success ? ok : r.message, r.success ? 'ok' : 'err');
    await reload();
    return r.success;
  };
  const cmd = (): B.CreatorVersionCommand => ({ operationId: crypto.randomUUID(), revisionToken: story.revisionToken, baseVersionId: story.selectedVersionId });

  // Bé chưa có gói còn dùng được (bỏ qua gói Đã huỷ / Đã cũ) thì được chọn để tạo gói.
  const eligible = kids.filter((k) => k.status === 'Active' && !live.some((p) => p.childProfileId === k.id && !STALE.includes(p.status)));
  const eligibleNewKids = eligible.filter((k) => !live.some((p) => p.childProfileId === k.id));
  const picked = Object.entries(pick).filter(([id, v]) => v && (!familyAi || eligible.some(kid => kid.id === Number(id))))
    .map(([id, v]) => ({ childProfileId: Number(id), components: v! }));
  const create = async () => {
    if (!picked.length) return;
    // Chốt nội dung trước (bản đã chốt thì Backend báo đã chốt, bỏ qua), rồi tạo gói cho các bé đã chọn.
    // Chỉ còn gói đã cũ (sau khi mở lại) cũng phải chốt lại nội dung mới.
    if (!active) {
      if (!(await confirmDialog('Chốt nội dung để tạo gói? Sau khi chốt, muốn sửa nội dung phải mở lại và các gói cũ sẽ không dùng được nữa.'))) return;
      setBusy(true);
      const f = await svc.finalize(storyId, cmd());
      setBusy(false);
      if (!f.success && !/FINALIZED/i.test(f.message)) { showToast(f.message, 'err'); return; }
    }
    const created = await run(() => svc.create(storyId, cmd(), picked), `Đã tạo gói cho ${picked.length} bé. Hệ thống đang kiểm tra truyện theo hồ sơ từng bé.`);
    // Finalize locks the content even when package creation fails. Refresh the editor state either way.
    await onReload();
    if (created) { setPick({}); onCreated?.(); }
  };
  const enforceFamilyParts = (parts: PackageComponents): PackageComponents =>
    familyAi?.listeningRequired ? { ...parts, narration: true, listening: true } : parts;
  const submitReselect = async () => {
    if (lock || !canWrite) return;
    const plan = planPackageReselect({
      livePackages: live,
      drafts: reselectDrafts,
      addedPicks: reselectAdded,
      grants,
      currentVersionId: story.selectedVersionId ?? null,
      active,
      inactiveChildIds,
    });
    if (!plan.hasChanges) {
      showToast('Giữ nguyên cấu hình gói hiện tại.', 'info');
      onReselectDone?.();
      return;
    }
    setBusy(true);
    setReselectError('');
    try {
      const reselectDeps = familyAi ? {
        getDraft: async (id: number) => {
          const r = await svc.getFamilyAiWorkspace(id);
          if (!r.success || !r.data) return { ...r, data: null };
          return {
            ...r,
            data: {
              story: {
                storyId: r.data.storyId,
                selectedVersionId: r.data.storyVersionId,
                revisionToken: r.data.revisionToken,
              },
            } as B.ParentDraftDto,
          };
        },
        finalizeContent: (id: number, c: B.CreatorVersionCommand) => svc.finalize(id, c),
        createPackages: (id: number, c: B.CreatorVersionCommand, recipients: { childProfileId: number; components: PackageComponents }[]) =>
          svc.create(id, c, recipients),
        getPackage: (id: number, packageId: number) => svc.get(id, packageId),
        revisePackage: (id: number, pkg: ParentPackage, components: PackageComponents) => svc.revise(id, pkg, components),
      } : undefined;
      const result = await executePackageReselect(storyId, plan, () =>
        confirmDialog('Chốt nội dung để tạo gói? Sau khi chốt, muốn sửa nội dung phải mở lại và các gói cũ sẽ không dùng được nữa.'),
      reselectDeps);
      if (!alive.current) return;
      if (result.status === 'error') {
        if (result.message) {
          setReselectError(result.message);
          showToast(result.message, 'err');
        }
        await reload();
        await onReload();
        return;
      }
      if (result.status === 'no_changes') {
        showToast('Giữ nguyên cấu hình gói hiện tại.', 'info');
        onReselectDone?.();
        return;
      }
      showToast('Đã cập nhật cấu hình gói cho các bé.', 'ok');
      await reload();
      await onReload();
      onReselectDone?.();
    } catch (err) {
      if (!alive.current) return;
      const msg = err instanceof Error && err.message ? err.message : 'Chưa cập nhật được cấu hình gói.';
      setReselectError(msg);
      showToast(msg, 'err');
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  /** Lệnh trên một gói: đọc gói mới nhất (token đổi theo worker) rồi mới gửi. */
  const onPackage = async (p: ParentPackage, fn: (fresh: ParentPackage) => Promise<{ success: boolean; message: string }>, ok: string) => {
    const fresh = await svc.get(storyId, p.packageId);
    if (!fresh.success || !fresh.data) { showToast(fresh.message, 'err'); return false; }
    return run(() => fn(fresh.data!), ok);
  };

  const confirmed = live.filter((p) => p.status === 'Confirmed' && !grantOf(p.childProfileId));
  const selected = sendIds ?? confirmed.map((p) => p.packageId);
  const deliver = async () => {
    const chosen = confirmed.filter((p) => selected.includes(p.packageId));
    if (!chosen.length || !(await confirmDialog(`Giao truyện cho ${chosen.map((p) => kidName(p.childProfileId)).join(', ')}? Một gói chưa đạt thì không bé nào được giao.`))) return;
    const fresh = await Promise.all(chosen.map((p) => svc.get(storyId, p.packageId)));
    if (fresh.some((r) => !r.success || !r.data)) { showToast('Chưa tải được gói mới nhất. Hãy thử lại.', 'err'); return; }
    if (await run(() => svc.deliver(storyId, fresh.map((r) => r.data!)), 'Đã giao truyện. Các bé thấy truyện trong thư viện của mình.')) { setSendIds(null); await onReload(); }
  };
  const revoke = async (childId: number) => {
    const g = grantOf(childId);
    if (!g || !(await confirmDialog(`Thu hồi quyền đọc của ${kidName(childId)}? Các bé khác vẫn đọc được.`))) return;
    const request = { ...cmd(), confirmationId: g.confirmationId } as B.ParentFamilyRevokeRequest;
    if (await run(() => familyAi ? svc.revokePackageGrant(storyId, request) : parentAuthoringService.revokeFamily(storyId, request), `Đã thu hồi quyền đọc của ${kidName(childId)}.`)) await onReload();
  };

  return <section className="pa-card fp" aria-label="Gói cho từng bé">
    <div className="pa-head"><h3><span className="pa-num">{view === 'choose' ? 2 : view === 'make' ? 3 : view === 'media' ? 4 : 5}</span>{view === 'choose' ? 'Chọn bé nhận truyện' : view === 'make' ? 'Tạo học liệu cho từng bé' : view === 'media' ? 'Tranh và giọng đọc cho từng bé' : 'Chốt và giao'}</h3>
      <button className="btn btn-g icon-only" disabled={busy} onClick={() => void reload()} aria-label="Tải lại" title="Tải lại"><RefreshCw className="ic" /></button></div>

    {list === null ? <p className="sub">Đang tải…</p> : <>
      {bannerText && (
        <p className="fp-running" data-inline-notice>
          <Loader2 className="ic spin" aria-hidden />
          {bannerText}
        </p>
      )}
      {retrying && <p className="sub" role="status">Chưa cập nhật được tiến độ. Đang thử lại…</p>}
      {reselectMode && view === 'choose' ? (
        <PackageReselectForm
          livePackages={live}
          eligibleNewKids={eligibleNewKids}
          drafts={reselectDrafts}
          addedPicks={reselectAdded}
          currentVersionId={story.selectedVersionId ?? null}
          canWrite={canWrite}
          canRevoke={allowRevoke}
          inactiveChildIds={inactiveChildIds}
          lockedKeys={lockedParts}
          listeningRequired={familyListeningRequired}
          busy={busy}
          lock={lock}
          error={reselectError}
          kidName={kidName}
          grantOf={grantOf}
          onDraftChange={(childId, next) =>
            setReselectDrafts((prev) => ({ ...prev, [childId]: enforceFamilyParts(next) }))
          }
          onAddToggle={(childId, checked) =>
            setReselectAdded((prev) => ({
              ...prev,
              [childId]: checked ? { ...(familyDefaults ?? DEFAULT_PACKAGE_PARTS) } : null,
            }))
          }
          onAddedPartsChange={(childId, next) =>
            setReselectAdded((prev) => ({ ...prev, [childId]: enforceFamilyParts(next) }))
          }
          onRevoke={(childId) => void revoke(childId)}
          onCancel={() => {
            setReselectError('');
            onCancelReselect?.();
          }}
          onSubmit={() => void submitReselect()}
        />
      ) : (
        <>
          {view === 'choose' && eligible.length > 0 && canWrite && <div className="pa-step fp-new">
            <h4><PackagePlus className="ic" aria-hidden />{active ? 'Thêm bé nhận truyện' : 'Chọn bé nhận truyện'}</h4>
            {eligible.map((k) => <div className={`fp-kid${pick[k.id] ? ' on' : ''}`} key={k.id}>
              <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!pick[k.id]} disabled={busy} onChange={(e) => setPick((v) => ({ ...v, [k.id]: e.target.checked ? { ...(familyDefaults ?? DEFAULT_PACKAGE_PARTS) } : null }))} style={{ accentColor: 'var(--primary)' }} /><b>{k.nickname}</b></label>
              {pick[k.id] && <PartPicker value={pick[k.id]!} disabled={busy} lockedKeys={lockedParts} onChange={(v) => setPick((p) => ({ ...p, [k.id]: familyListeningRequired ? { ...v, narration: true, listening: true } : v }))} />}
            </div>)}
            <div className="pa-actions">
              {onBack && !live.length && <button className="btn btn-s" disabled={lock} onClick={onBack} title="Quay về cách giao cho một bé (4 bước)"><User className="ic" />Chỉ giao cho một bé</button>}
              <button className="btn btn-p push" disabled={lock || !picked.length} onClick={() => void create()}><Lock className="ic" />{active ? `Tạo gói cho ${picked.length || ''} bé` : 'Chốt nội dung và tạo gói'}</button>
            </div>
          </div>}

          {view === 'choose' && usable.length > 0 && <p className="sub">Đã có gói cho: {usable.map((p) => kidName(p.childProfileId)).join(', ')}. Qua bước 3 để tạo học liệu.</p>}

          {view !== 'choose' && live.map((p) => {
            const [tone, label] = headline(p);
            const grant = grantOf(p.childProfileId);
            // Gói đang chờ người dùng thao tác (tạo học liệu, chốt, giao) có viền vàng nhấn.
            const todo = !grant && (needsGenerate(p) || canConfirm(p) || p.status === 'Confirmed');
            const ackKey = acknowledgementKey(p);
            const acked = !!acks[ackKey];
            const requiresAck = needsAssessmentAcknowledgement(p);
            const confirmReady = canConfirm(p);
            const assessmentPanel = <PackageAssessmentPanel
              pkg={p}
              kidName={kidName(p.childProfileId)}
              canConfirmPackage={confirmReady && view === 'send'}
              canWrite={canWrite}
              busy={busy}
              acknowledged={acked}
              onAcknowledgeChange={(checked) => setAcks((prev) => ({ ...prev, [ackKey]: checked }))}
            />;
            return <article className={`fp-card${todo ? ' todo' : ''}`} key={p.packageId}>
              <div className="row fp-card-h"><b className="display grow">{kidName(p.childProfileId)}</b>{p.revision > 1 && <span className="pill draft">Bản {p.revision}</span>}<span className={`pill ${grant ? 'ok' : tone}`}>{grant ? 'Đã giao' : label}</span></div>
              {view === 'media' && <PartChecklist pkg={p} media />}
              {view === 'make' && !STALE.includes(p.status) && p.status !== 'Blocked' ? <LearningFolds storyId={storyId} pkg={p} assessment={assessmentPanel} /> : assessmentPanel}
              {p.status === 'Failed' && <p className="notice warn" data-inline-notice>{packageFailureMessage(p)}</p>}
              {view === 'media' && !STALE.includes(p.status) && p.status !== 'Blocked' && (p.components.images || p.components.narration) &&
                <LiveMedia storyId={storyId} pkg={p} />}
              {view === 'media' && !STALE.includes(p.status) && !(p.components.images || p.components.narration) && <p className="sub">Gói này không có tranh và giọng đọc.</p>}
              <div className="pa-actions">
                {view === 'make' && needsGenerate(p) && <button className="btn btn-p" disabled={busy || !canWrite} onClick={() => void onPackage(p, (f) => svc.generate(storyId, f), 'Đang tạo học liệu cho gói.')}><Wand2 className="ic" />Tạo học liệu</button>}
                {view !== 'make' && view !== 'media' && !STALE.includes(p.status) && <button className="btn btn-s" onClick={() => setPreviewId(p.packageId)}><Eye className="ic" />{RUNNING.includes(p.status) || p.status === 'Failed' ? 'Xem tiến độ và nội dung' : 'Xem trước'}</button>}
                {view === 'send' && confirmReady && <button className="btn btn-ok" disabled={busy || !canWrite || (requiresAck && !acked)} onClick={async () => { if (await confirmDialog(`Chốt gói của ${kidName(p.childProfileId)}? Gói đã chốt không sửa được, chỉ tạo bản mới.`)) void onPackage(p, (f) => svc.confirm(storyId, f, f.packageToken === p.packageToken && acked), 'Đã chốt gói.'); }}><Check className="ic" />Chốt gói</button>}
                {(view === 'make' || view === 'media') && p.status === 'Failed' && <button className="btn btn-s" disabled={busy || !canWrite} onClick={() => void onPackage(p, (f) => svc.retry(storyId, f), 'Đang thử lại phần bị lỗi.')}><RotateCcw className="ic" />Thử lại</button>}
                {view === 'send' && grant && <button className="btn btn-no" disabled={busy || !allowRevoke} onClick={() => void revoke(p.childProfileId)}><Undo2 className="ic" />Thu hồi quyền đọc</button>}
              </div>
            </article>;
          })}

          {view === 'send' && !familyAi && live.some((p) => !STALE.includes(p.status) && p.components.images) && <CoverFrame storyId={storyId} packages={live.filter((p) => !STALE.includes(p.status) && p.components.images)} kidName={kidName} canWrite={canWrite} />}

          {view === 'send' && confirmed.length > 0 && <div className="pa-step fp-deliver">
            <h4><Send className="ic" aria-hidden />Giao truyện</h4>
            <div className="fp-parts">{confirmed.map((p) => { const on = selected.includes(p.packageId); return <button key={p.packageId} type="button" className={`fp-part${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setSendIds(on ? selected.filter((x) => x !== p.packageId) : [...selected, p.packageId])}>{on && <Check className="ic" aria-hidden />}{kidName(p.childProfileId)}</button>; })}</div>
            <div className="pa-actions"><button className="btn btn-ok push" disabled={lock || !canWrite || !selected.length} onClick={() => void deliver()}><Send className="ic" />Giao cho {selected.length} bé</button></div>
          </div>}
        </>
      )}
    </>}

    {preview && <PreviewDialog key={preview.packageId} storyId={storyId} pkg={preview} kidName={kidName(preview.childProfileId)} onClose={() => setPreviewId(null)} />}
  </section>;
}
