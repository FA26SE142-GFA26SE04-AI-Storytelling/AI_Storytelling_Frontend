'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Flag, Pencil, RefreshCw, ShieldCheck, X } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import InfoTip from '@/app/components/InfoTip';
import Select from '@/app/components/Select';
import { confirmDialog } from '@/app/lib/confirm';
import { prefersReducedMotion, useRiseIn } from '@/app/lib/motion';
import { moderationService } from '@/app/services/moderationService';
import type * as B from '@/app/types/backendContracts';
import type { ApiResponse } from '@/app/types/auth';
import type { QueueItem } from '@/app/types/staff';
import ChangeRequestDialog from './ChangeRequestDialog';
import { MAX_PART_NOTE, newPartDraft, type ChangePartDraft } from './changeRequestOptions';
import FindingVerdictsSection, {
  FindingsReadOnlyList,
  allVerdictsChosen,
  allVerdictsPassed,
  buildFindingVerdicts,
  notPassedCount,
  type FindingVerdictState,
} from './FindingVerdictsSection';
import LearningMaterials from './LearningMaterials';
import { RejectionReasonFields, validateRejection } from './ModerationStoryOutcomeFields';
import {
  EditorialReviewSplit,
  InspectionSnapshotBar,
  ManuscriptCard,
  ReadingFilterBar,
  ReviewHistoryList,
  SceneCardShell,
  countWords,
  type SnapshotMetric,
} from './ModerationInspectionPrimitives';
import { ListeningList, SafetyScanSection, SourceNote, StoryFacts, Warn, criterionEvidence } from './PublicReviewEvidence';
import ReviewPicture, { ZoomLightbox } from './ReviewPicture';
import { ReviewPanelHeader } from './ReviewPanelHeader';
import { showToast } from '@/app/lib/toast';
import SegmentAudio from './SegmentAudio';
import VersionComparison from './VersionComparison';
import { useReviewItem } from './useReviewItem';

const CHECK_LABEL = {
  safety: 'An toàn',
  ageFit: 'Phù hợp tuổi',
  education: 'Giá trị giáo dục',
  language: 'Ngôn ngữ',
  copyright: 'Bản quyền',
  image: 'Tranh',
  audio: 'Âm thanh',
  interaction: 'Tương tác',
} as const;

const CHECK_OPTIONS = [
  { value: '', label: 'Chưa chấm' },
  { value: 'true', label: 'Đạt' },
  { value: 'false', label: 'Không đạt' },
];

export type PublicAnchorTarget = { id: string; label: string };

export function publicBlockerAnchor(code: string): PublicAnchorTarget {
  if (/view|scene|audio|image/i.test(code)) return { id: 'creator-sec-media', label: 'Xem Nội dung & media' };
  if (/checklist/i.test(code)) return { id: 'creator-sec-checklist', label: 'Xem Checklist' };
  if (/flag|safety/i.test(code)) return { id: 'creator-sec-ai', label: 'Xem Bằng chứng AI' };
  if (/label/i.test(code)) return { id: 'creator-sec-labels', label: 'Xem Nhãn nội dung' };
  return { id: 'creator-sec-decision', label: 'Xem Quyết định' };
}

function jumpTo(id: string, retried = false) {
  const el = document.getElementById(id);
  const rail = el?.closest<HTMLElement>('.mod-peek-rail');
  // Mục nằm trong ngăn bên phải đang thu gọn: focus tab để ngăn mở ra, đợi một khung hình rồi mới cuộn tới.
  const handle = rail?.querySelector<HTMLElement>('.mod-peek-handle');
  if (el && rail && handle?.offsetParent && !rail.classList.contains('open') && !retried) {
    handle.focus({ preventScroll: true });
    requestAnimationFrame(() => jumpTo(id, true));
    return;
  }
  el?.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  });
}

function buildPublicMetrics(d: B.PublicReviewPackageDto): SnapshotMetric[] {
  const totalScenes = d.scenes.length;
  const viewedScenes = d.scenes.filter(s => s.viewed).length;
  const segments = d.scenes.flatMap(s => s.segments);
  const audioSegments = segments.filter(s => s.audioUrl);
  const audioTotal = audioSegments.length;
  const audioHeard = audioSegments.filter(s => s.heard).length;
  const openFlags = d.flags.filter(f => !f.resolved).length;
  const checkKeys = (Object.keys(CHECK_LABEL) as (keyof typeof CHECK_LABEL)[])
    .filter(key => key !== 'interaction' || !d.readingMediaOnly);
  const checkedDone = checkKeys.filter(k => d.checklist[k] !== null).length;

  return [
    {
      id: 'scenes',
      label: 'Cảnh đã xem',
      value: totalScenes === 0 ? 'Văn bản' : `${viewedScenes}/${totalScenes}`,
      hint: totalScenes === 0 ? 'Bản không chia cảnh' : viewedScenes === totalScenes ? undefined : 'Cần bấm Đã xem',
      tone: totalScenes === 0 || viewedScenes === totalScenes ? 'ok' : 'wait',
      targetId: 'creator-sec-media',
    },
    {
      id: 'audio',
      label: 'Âm thanh đã nghe',
      value: audioTotal === 0 ? 'Không có' : `${audioHeard}/${audioTotal}`,
      hint: audioTotal === 0 ? 'Chưa có tệp audio' : audioHeard >= audioTotal ? undefined : 'Nghe đoạn cảnh báo',
      tone: audioTotal === 0 || audioHeard >= audioTotal ? 'ok' : 'wait',
      targetId: 'creator-sec-media',
    },
    {
      id: 'ai',
      label: 'Quét an toàn AI',
      value: openFlags > 0 ? `${openFlags} cờ mở` : d.safetyScan?.status === 'HardBlock' ? 'HardBlock' : 'Ổn định',
      hint: d.flags.length ? `${d.flags.length} cờ vùng xám` : d.safetyScan?.status === 'Safe' ? 'Safe (0 cờ)' : 'Chưa phát hiện cờ',
      tone: openFlags > 0 || d.safetyScan?.status === 'HardBlock' ? 'flag' : 'ok',
      targetId: 'creator-sec-ai',
    },
    {
      id: 'checks',
      label: 'Checklist',
      value: `${checkedDone}/${checkKeys.length}`,
      hint: checkedDone === checkKeys.length ? undefined : `Còn ${checkKeys.length - checkedDone} mục`,
      tone: checkedDone === checkKeys.length ? 'ok' : 'wait',
      targetId: 'creator-sec-checklist',
    },
    {
      id: 'blockers',
      label: 'Chặn duyệt',
      value: d.approveBlockers.length === 0 ? 'Sẵn sàng' : `${d.approveBlockers.length} mục`,
      hint: d.approveBlockers.length === 0 ? undefined : 'Xem mục cần gỡ',
      tone: d.approveBlockers.length === 0 ? 'ok' : 'flag',
      targetId: 'creator-sec-decision',
    },
  ];
}

/** Ghi chú mẫu theo loại phần: bấm để điền nhanh, vẫn sửa thêm được. AI dùng ghi chú này làm chỉ dẫn khi sửa. */
const NOTE_TEMPLATES = {
  scene_text: ['Sai chính tả hoặc ngữ pháp', 'Từ ngữ chưa phù hợp độ tuổi', 'Câu quá dài, khó hiểu', 'Nội dung chưa phù hợp với trẻ'],
  scene_image: ['Tranh không khớp nội dung cảnh', 'Nhân vật không giống các cảnh khác', 'Tranh bị lỗi hình (méo, thừa chi tiết)', 'Hình ảnh gây sợ hoặc không phù hợp'],
  quiz: ['Đáp án đúng bị sai', 'Câu hỏi khó hiểu hoặc mơ hồ', 'Có nhiều lựa chọn cùng đúng', 'Câu hỏi không có trong nội dung truyện'],
  vocabulary: ['Nghĩa của từ chưa đúng', 'Giải thích khó hiểu với độ tuổi', 'Từ quá dễ hoặc quá khó', 'Từ chưa phù hợp với trẻ'],
  listening: ['Câu hỏi khó hiểu', 'Đáp án hoặc lời phản hồi chưa đúng', 'Tranh đáp án không khớp', 'Không khớp nội dung đoạn truyện'],
} as const;

const addTemplate = (note: string, text: string) =>
  note.includes(text) ? note : [note.trim(), text].filter(Boolean).join('; ').slice(0, MAX_PART_NOTE);

/** Đánh dấu lỗi ngay lúc đang xem / nghe; các mục này được điền sẵn vào hộp thoại Yêu cầu sửa. */
export function PartMarker({ partType, targetId: partId, label, marks, onChange, disabled }: {
  partType: keyof typeof NOTE_TEMPLATES;
  targetId: number;
  label: string;
  marks: ChangePartDraft[];
  onChange: (next: ChangePartDraft[]) => void;
  disabled: boolean;
}) {
  const targetId = String(partId);
  const same = (m: ChangePartDraft) => m.partType === partType && m.targetId === targetId;
  const mine = marks.filter(same);
  return (
    <div className="st-mark">
      <button
        type="button"
        className="btn btn-g st-mark-btn"
        aria-pressed={mine.length > 0}
        disabled={disabled}
        onClick={() => onChange(mine.length > 0 ? marks.filter(m => !same(m)) : [...marks, newPartDraft(partType, targetId)])}
      >
        <Flag className="ic" aria-hidden="true" />
        {mine.length > 0 ? `Bỏ đánh dấu ${label}` : `Đánh dấu lỗi ${label}`}
      </button>
      {mine.map(mark => (
        <div key={mark.key} className="st-mark-note">
          <div className="row st-wrap" role="group" aria-label={`Ghi chú mẫu cho ${label}`}>
            {NOTE_TEMPLATES[partType].map(text => (
              <button
                key={text}
                type="button"
                className="btn btn-s"
                aria-pressed={mark.note.includes(text)}
                disabled={disabled}
                onClick={() => onChange(marks.map(m => (m.key === mark.key ? { ...m, note: addTemplate(m.note, text) } : m)))}
              >
                {text}
              </button>
            ))}
          </div>
          <textarea
            className="inp"
            rows={2}
            maxLength={MAX_PART_NOTE}
            disabled={disabled}
            aria-label={`Nội dung cần sửa của ${label}`}
            placeholder="Chọn ghi chú mẫu hoặc tự ghi chỗ cần sửa…"
            value={mark.note}
            onChange={e => onChange(marks.map(m => (m.key === mark.key ? { ...m, note: e.target.value } : m)))}
          />
        </div>
      ))}
    </div>
  );
}

export default function PublicStoryReviewPanel({
  id,
  queueItem,
  onDecision,
  onAccessRevoked,
}: {
  id: number;
  queueItem?: QueueItem;
  onDecision: (outcome?: 'Approved' | 'ChangesRequested' | 'Rejected') => void;
  onAccessRevoked?: (message: string) => void;
}) {
  const { item, message, claimBlocked, busy, act, patch, refresh } = useReviewItem(
    'PublicStoryReview',
    id,
    () => onDecision(),
    onAccessRevoked,
  );
  const riseRef = useRiseIn<HTMLDivElement>('.st-group', [id, item ? 1 : 0], { delay: 40, distance: 10 });

  const [reason, setReason] = useState('');
  const [readTab, setReadTab] = useState<'all' | 'brief' | 'scenes' | 'learning'>('all');
  const [compare, setCompare] = useState<B.PublicVersionComparisonDto | null>(null);
  const [previousMarks, setPreviousMarks] = useState<B.FindingChangeMarkDto[]>([]);
  const needsMarks = item?.kind === 'PublicStoryReview' && item.data.itemId === id &&
    item.data.isResubmission && !!item.data.previousFindings?.length;
  const comparisonRequest = useRef(0);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeFailed, setChangeFailed] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReasons, setRejectReasons] = useState<string[]>([]);
  const [rejectScopeVerified, setRejectScopeVerified] = useState(false);
  const [rejectError, setRejectError] = useState('');
  const [rejectFailed, setRejectFailed] = useState(false);
  const [flagDialog, setFlagDialog] = useState<{ flagId: string; name: string } | null>(null);
  const [flagReason, setFlagReason] = useState('');
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [verdicts, setVerdicts] = useState<FindingVerdictState>({});
  const [marks, setMarks] = useState<ChangePartDraft[]>([]);

  useEffect(() => {
    setVerdicts({});
    setMarks([]);
    comparisonRequest.current++; // bỏ kết quả so sánh của truyện trước
    setChecklistOpen(false);
    setReadTab('all');
    setCompare(null);
    setPreviousMarks([]);
    setChangeOpen(false);
    setChangeFailed(false);
    setRejectOpen(false);
    setRejectReasons([]);
    setRejectError('');
    setRejectFailed(false);
    setFlagDialog(null);
  }, [id]);

  useEffect(() => {
    if (!needsMarks) return;
    let cancelled = false;
    void moderationService.compare(id, 'previous').then(r => {
      if (!cancelled && r.success && r.data) setPreviousMarks(r.data.findingMarks ?? []);
    });
    return () => { cancelled = true; };
  }, [id, needsMarks]);
  if (!item || item.kind !== 'PublicStoryReview') {
    return (
      <div className="st-card">
        <p role="status">{message || 'Đang tải gói duyệt truyện nhà sáng tạo…'}</p>
        <div className="row">
          <button type="button" className="btn btn-s" onClick={refresh}>
            <RefreshCw className="ic" />Tải lại
          </button>
        </div>
      </div>
    );
  }

  const d = item.data;
  const discussion = d.discussionQuestions ?? [];
  const content = d.version.content ?? '';
  // Đã đánh dấu lỗi thì không còn là hướng Duyệt: ẩn phần chấm tiêu chí và khóa nút Duyệt.
  const hasMarks = marks.length > 0;
  const blockers = hasMarks ? d.approveBlockers.filter(b => b.code !== 'checklist_incomplete') : d.approveBlockers;
  const has = (code: string) => blockers.some(b => b.code === code);
  const locked = busy || claimBlocked;
  // Bản gửi lại có mục lỗi vòng trước: phải kết luận Đạt / Chưa đạt đủ từng mục trước khi Duyệt, Yêu cầu sửa hoặc Từ chối.
  const previousFindings = d.previousFindings ?? [];
  const hasPrevious = previousFindings.length > 0;
  const verdictsChosen = !hasPrevious || allVerdictsChosen(previousFindings, verdicts);
  const verdictsPassed = !hasPrevious || allVerdictsPassed(previousFindings, verdicts);
  const carriedCount = hasPrevious ? notPassedCount(previousFindings, verdicts) : 0;
  const verdictHint = !hasPrevious ? null
    : !verdictsChosen ? `Chọn Đạt hoặc Chưa đạt cho đủ ${previousFindings.length} mục lỗi vòng trước rồi mới quyết định được.`
    : !verdictsPassed ? 'Còn mục Chưa đạt nên không duyệt được. Hãy Yêu cầu sửa để chuyển các mục này sang vòng sau.'
    : null;
  const verdictBlockedTitle = hasPrevious && !verdictsChosen ? verdictHint ?? undefined : undefined;
  // Từ chối / Yêu cầu sửa cũng phải xem đủ scene và audio bắt buộc như Duyệt (backend kiểm lại).
  const viewsIncomplete = d.progress.requiredViewsComplete === false;
  const viewsBlockedTitle = viewsIncomplete
    ? blockers.find(b => b.code === 'views_incomplete')?.message ?? 'Chưa xem đủ scene và audio bắt buộc.'
    : verdictBlockedTitle;
  const jumpPublic = (targetId: string) => {
    if (targetId === 'creator-sec-checklist') { setChecklistOpen(true); return; }
    if (targetId === 'creator-sec-media' || targetId === 'creator-sec-learning') setReadTab('all');
    requestAnimationFrame(() => jumpTo(targetId));
  };

  const setCheck = async (key: keyof typeof CHECK_LABEL, value: boolean) => {
    patch(cur => cur.kind === 'PublicStoryReview'
      ? { ...cur, data: { ...cur.data, checklist: { ...cur.data.checklist, [key]: value } } }
      : cur);
    if (!(await act(() => moderationService.publicChecklist(id, { [key]: value })))) refresh();
  };

  const viewScene = async (sceneId: number) => {
    patch(cur => cur.kind === 'PublicStoryReview'
      ? { ...cur, data: { ...cur.data, scenes: cur.data.scenes.map(s => s.sceneId === sceneId ? { ...s, viewed: true } : s) } }
      : cur);
    if (!(await act(() => moderationService.view(id, 'scene', sceneId)))) refresh();
  };

  const decide = async (
    question: string,
    outcome: 'Approved' | 'Rejected',
    fn: () => Promise<ApiResponse<unknown>>,
  ) => {
    if (!(await confirmDialog(question))) return;
    const ok = await act(fn, false);
    if (ok) onDecision(outcome);
  };

  const checklistKeys = (Object.keys(CHECK_LABEL) as (keyof typeof CHECK_LABEL)[])
    .filter(key => key !== 'interaction' || !d.readingMediaOnly);
  const checklistFields = (
    <div className="st-checks">
      {checklistKeys.map(key => {
        const evidence = criterionEvidence(d, key);
        return (
          <div className="field" key={key}>
            <span className="st-flabel">
              {CHECK_LABEL[key]} <InfoTip text={evidence} />
              {d.checklist[key] === null && <Warn why="Chưa chấm" />}
            </span>
            <Select<string>
              ariaLabel={CHECK_LABEL[key]}
              disabled={locked}
              value={d.checklist[key] === null ? '' : String(d.checklist[key])}
              options={CHECK_OPTIONS}
              onChange={v => { if (v && !locked) void setCheck(key, v === 'true'); }}
            />
          </div>
        );
      })}
    </div>
  );

  const markProps = { marks, onChange: setMarks, disabled: claimBlocked };

  const showBrief = readTab === 'all' || readTab === 'brief';
  const showScenes = readTab === 'all' || readTab === 'scenes';
  const showLearning = readTab === 'all' || readTab === 'learning';

  const header = (
    <>
      <ReviewPanelHeader
        item={item}
        queueItem={queueItem}
        message={message}
        snapshot={<InspectionSnapshotBar metrics={buildPublicMetrics(d).filter(m => !hasMarks || m.id !== 'checks')} onJump={jumpPublic} />}
      />
      {claimBlocked && (
        <div className="notice err row st-wrap" role="alert" data-inline-notice>
          <span>
            {message ? `${message} ` : ''}
            Quyền giữ hồ sơ không còn hiệu lực hoặc phân công sự kiện đã thay đổi; bài cần được người có phân công nhận lại. Ghi chú chưa gửi vẫn được giữ nguyên; hãy tải lại danh sách để kiểm tra trạng thái mới.
          </span>
          <button type="button" className="btn btn-s" onClick={refresh}><RefreshCw className="ic" />Tải lại quyền</button>
        </div>
      )}
      <ReviewHistoryList history={d.reviewHistory ?? []} />
    </>
  );

  const left = (
    <>
      <div id="creator-sec-media" className="mod-anchor-target">
        <div className={showBrief ? '' : 'mod-hidden-section'}>
          <StoryFacts d={d} />
          {d.readingMediaOnly && <p className="notice" data-inline-notice>Chế độ Chỉ đọc/nghe. Phạm vi duyệt gồm nội dung truyện, tranh minh họa và giọng đọc.</p>}
        </div>
        <div className={`st-group${showScenes ? '' : ' mod-hidden-section'}`}>
          <b className="st-group-title">
            Các cảnh cần xem và nghe
            {has('views_incomplete') && <Warn why="Chưa xem đủ các cảnh hoặc chưa nghe audio" />}
          </b>
          {d.scenes.length > 0 && content.trim().length > 0 && (
            <details className="mod-fulltext-acc">
              <summary>Đọc toàn văn bản gốc nhà sáng tạo gửi ({countWords(content)} từ)</summary>
              <ManuscriptCard variant="story" label="Toàn văn tác phẩm" text={content} />
            </details>
          )}
          {d.scenes.length === 0 ? (
            content.trim()
              ? <ManuscriptCard variant="story" label="Toàn văn tác phẩm nhà sáng tạo gửi" text={content} />
              : <p className="sub">Phiên bản này chưa có cảnh hoặc nội dung văn bản.</p>
          ) : (
            d.scenes.map(scene => {
              const hasMedia = scene.illustrations.length > 0 || scene.segments.length > 0;
              return (
                <SceneCardShell
                  key={scene.sceneId}
                  sceneNumber={scene.sceneIndex + 1}
                  viewed={scene.viewed}
                  headerBadge={!scene.viewed ? <Warn why="Chưa xác nhận đã xem cảnh này" /> : null}
                  prose={scene.sceneText}
                  proseExtra={<PartMarker partType="scene_text" targetId={scene.sceneId} label="chữ" {...markProps} />}
                  hasMedia={hasMedia}
                  mediaSlot={
                    <>
                      {scene.illustrations.length > 0 && (
                        <div className="st-scene-part st-scene-pics">
                          <b className="st-scene-label">Tranh minh hoạ</b>
                          <div className="st-pics">
                            {scene.illustrations.map(i => (
                              <div className="pr-pic" key={i.beatOrder}>
                                {i.url
                                  ? <ReviewPicture url={i.url} alt={i.visualFocus} onZoom={(url, alt) => setZoom({ url, alt })} />
                                  : <div className="st-pic st-pic-empty"><span>Tranh chưa sẵn sàng</span></div>}
                                <SourceNote source={i.source} sourceDeclaration={i.sourceDeclaration} rightsDeclaration={i.rightsDeclaration} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {scene.segments.length > 0 && (
                        <div className="st-scene-part st-scene-audio">
                          <b className="st-scene-label">Âm thanh</b>
                          {scene.segments.map(s => (
                            <div key={s.segmentId} className="st-seg">
                              <div className="row st-wrap">
                                <SourceNote source={s.audioSource} sourceDeclaration={s.sourceDeclaration} rightsDeclaration={s.rightsDeclaration} />
                                {s.hasPronunciationWarning && <span className="pill wait">Cần nghe kỹ phát âm</span>}
                              </div>
                              {!scene.sceneText.includes(s.text.trim()) && <p className="mod-pre">{s.text}</p>}
                              <SegmentAudio
                                url={s.audioUrl}
                                heard={s.heard}
                                onHeard={() => void act(() => moderationService.view(id, 'audio', s.segmentId))}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  }
                  mediaExtra={scene.illustrations.length > 0 && <PartMarker partType="scene_image" targetId={scene.sceneId} label="tranh" {...markProps} />}
                  actionSlot={
                    <button type="button" className="btn btn-s" disabled={locked || scene.viewed} onClick={() => void viewScene(scene.sceneId)}>
                      <Check className="ic" aria-hidden="true" />
                      {scene.viewed ? 'Đã xem' : 'Xác nhận đã xem'}
                    </button>
                  }
                />
              );
            })
          )}
        </div>
      </div>

      <div id="creator-sec-learning" className={`mod-anchor-target${showLearning ? '' : ' mod-hidden-section'}`}>
        {!d.readingMediaOnly && <ListeningList
          items={d.listeningInteractions ?? []}
          itemExtra={(itemId, no) => <PartMarker partType="listening" targetId={itemId} label={`tương tác ${no}`} {...markProps} />}
        />}
        <div className="st-group">
          <b className="st-group-title">{d.readingMediaOnly ? 'So sánh phiên bản' : 'Học liệu và so sánh phiên bản'}</b>
          {!d.readingMediaOnly && <details open>
            <summary>Học liệu</summary>
            <LearningMaterials
              vocabulary={d.vocabulary}
              quizzes={d.quizzes}
              vocabularyExtra={(wordId, term) => <PartMarker partType="vocabulary" targetId={wordId} label={`từ “${term}”`} {...markProps} />}
              quizExtra={(quizId, no) => <PartMarker partType="quiz" targetId={quizId} label={`câu đố ${no}`} {...markProps} />}
            />
            {discussion.length > 0 && (
              <div className="st-learn">
                <section>
                  <b className="st-learn-title">Câu hỏi thảo luận ({discussion.length})</b>
                  {discussion.map((dq, idx) => (
                    <p key={idx}>• {dq.question}{dq.isMoralLesson ? ' (Bài học đạo đức)' : ''}</p>
                  ))}
                </section>
              </div>
            )}
          </details>}
          <div className="row">
            {/* Backend chỉ có "bản trước" khi hồ sơ là bản gửi lại. */}
            {!d.isResubmission && d.hasPublicComparison === false && <p className="sub">Đây là lần gửi đầu tiên, chưa có bản để đối chiếu.</p>}
            {(['previous','public'] as const).filter(key => key === 'previous' ? d.isResubmission : d.hasPublicComparison !== false).map(against => (
              <button
                key={against}
                type="button"
                className="btn btn-s"
                disabled={locked}
                onClick={async () => {
                  const request = ++comparisonRequest.current;
                  setCompare(null);
                  const r = await moderationService.compare(id, against);
                  if (comparisonRequest.current !== request) return;
                  if (r.success) setCompare(r.data);
                  else showToast(r.message || 'Chưa so sánh được phiên bản. Bạn thử lại nhé.', 'warn');
                }}
              >
                So với {against === 'previous' ? 'bản trước' : 'bản công khai'}
              </button>
            ))}
          </div>
          {compare && (
            <details open>
              <summary>So sánh phiên bản</summary>
              <VersionComparison data={compare} />
            </details>
          )}
        </div>
      </div>
    </>
  );

  const right = (
    <>
      <div id="creator-sec-ai" className="mod-anchor-target">
        <SafetyScanSection
          packageData={d}
          content={content}
          busy={locked}
          onResolveFlag={(flagId, name) => { setFlagReason(''); setFlagDialog({ flagId, name }); }}
        />
      </div>

      {!hasMarks && <div id="creator-sec-checklist" className="st-group mod-anchor-target">
        <b className="st-group-title">
          Tiêu chí chấm điểm
          {has('checklist_incomplete') && <Warn why="Checklist chưa chấm đủ" />}
        </b>
        {!checklistOpen && checklistFields}
        {checklistOpen && <p className="sub">Đang chấm trong cửa sổ Checklist.</p>}
      </div>}

      <div id="creator-sec-labels" className="st-group mod-anchor-target">
        <b className="st-group-title">
          Nhãn đề xuất
          {has('no_labels') && <Warn why="Nhà sáng tạo chưa đề xuất nhãn nào" />}
        </b>
        {d.proposedLabels.length > 0 ? (
          <div className="st-label-pills">
            {d.proposedLabels.map(l => <span className="pill ok" key={l.contentCategoryId}>{l.displayName}</span>)}
          </div>
        ) : (
          <div className="st-quote">
            <p>Chưa duyệt được khi chưa có nhãn. Dùng &ldquo;Yêu cầu sửa&rdquo; (khối Quyết định) để nhà sáng tạo bổ sung.</p>
          </div>
        )}
      </div>

      <FindingVerdictsSection marks={previousMarks} current={d} findings={previousFindings} value={verdicts} onChange={setVerdicts} disabled={locked} />
      <FindingsReadOnlyList findings={d.findings ?? []} title="Mục lỗi đã ghi cho hồ sơ này" />

      <div id="creator-sec-decision" className="st-group mod-anchor-target mod-decision-dock">
        <b className="st-group-title">Quyết định</b>
        {verdictHint && <p className="notice warn" role="status" data-inline-notice>{verdictHint}</p>}
        {blockers.length > 0 && (
          <ul className="st-blockers" role="status" aria-label="Việc còn thiếu trước khi duyệt">
            {blockers.map(b => {
              const target = publicBlockerAnchor(b.code);
              return (
                <li key={b.code} className="mod-blocker-item">
                  <span className="row mod-blocker-copy">
                    <CircleAlert className="ic" aria-hidden="true" />
                    <span>{b.message}</span>
                  </span>
                  <button type="button" className="mod-blocker-link" onClick={() => jumpPublic(target.id)}>
                    {target.label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {hasMarks && (
          <div className="notice row st-wrap" role="status" data-inline-notice>
            <span>
              Đã đánh dấu {marks.length} vị trí cần sửa nên không duyệt được. {viewsIncomplete ? 'Xem và nghe đủ rồi' : 'Bạn có thể'} bấm Yêu cầu sửa để gửi.
            </span>
            {/* Mục thêm trong hộp thoại (ảnh bìa, thông tin chung) không có nút bỏ đánh dấu riêng. */}
            <button type="button" className="btn btn-s" disabled={locked} onClick={() => setMarks([])}>Bỏ tất cả đánh dấu</button>
          </div>
        )}
        <label className="field">
          <span className="lbl">
            Lý do / ghi chú quyết định <InfoTip text="Bắt buộc khi Từ chối hoặc Yêu cầu sửa." />
          </span>
          <textarea
            className="inp"
            maxLength={1000}
            rows={3}
            value={reason}
            onChange={e => setReason(e.target.value)}
          />
        </label>
        <div className="row st-wrap">
          <button
            type="button"
            className="btn btn-ok"
            disabled={locked || hasMarks || !d.canApprove || !verdictsChosen || !verdictsPassed}
            title={hasMarks ? 'Đang có vị trí được đánh dấu cần sửa.' : blockers.map(b => b.message).join(' · ') || verdictHint || undefined}
            onClick={() => void decide(
              'Duyệt truyện này? Truyện sẽ được công khai lên thư viện cộng đồng.',
              'Approved',
              () => moderationService.approve('PublicStoryReview', id, hasPrevious ? { findingVerdicts: buildFindingVerdicts(previousFindings, verdicts) } : undefined),
            )}
          >
            <Check className="ic" />Duyệt và công khai
          </button>
          <button
            type="button"
            className="btn btn-s"
            disabled={locked || viewsIncomplete || !verdictsChosen}
            title={viewsBlockedTitle}
            onClick={() => { setChangeFailed(false); setChangeOpen(true); }}
          >
            <Pencil className="ic" />Yêu cầu sửa
          </button>
          <button
            type="button"
            className="btn btn-no"
            disabled={locked || viewsIncomplete || !verdictsChosen}
            title={viewsBlockedTitle}
            onClick={() => { setRejectError(''); setRejectFailed(false); setRejectScopeVerified(false); setRejectOpen(true); }}
          >
            <X className="ic" />Từ chối
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      <EditorialReviewSplit
        innerRef={riseRef}
        header={header}
        readingControls={
          <ReadingFilterBar
            value={readTab}
            onChange={setReadTab}
            tabs={[
              { id: 'all', label: 'Tất cả nội dung' },
              { id: 'brief', label: 'Thông tin & Dàn ý' },
              { id: 'scenes', label: `Cảnh & Media (${d.scenes.length})` },
              { id: 'learning', label: d.readingMediaOnly ? 'So sánh phiên bản' : 'Học liệu & So sánh' },
            ]}
          />
        }
        left={left}
        right={right}
        railMode="stacked"
      />

      <ChangeRequestDialog
        open={changeOpen}
        item={{ kind: 'PublicStoryReview', data: d }}
        initialNote={reason}
        busy={locked}
        errorMessage={changeFailed ? message : ''}
        findingVerdicts={hasPrevious ? buildFindingVerdicts(previousFindings, verdicts, true) : undefined}
        carriedCount={carriedCount}
        initialParts={marks}
        onKeepParts={setMarks}
        onClose={() => { setChangeFailed(false); setChangeOpen(false); }}
        onSubmit={async payload => {
          if (payload.kind !== 'PublicStoryReview') return false;
          setChangeFailed(false);
          const ok = await act(() => moderationService.publicChanges(id, payload.body), false);
          if (ok) { setMarks([]); onDecision('ChangesRequested'); }
          else setChangeFailed(true);
          return ok;
        }}
      />

      {checklistOpen && (
        <Dialog title="Checklist chấm điểm của kiểm duyệt viên" className="st-dlg" onClose={() => setChecklistOpen(false)}>
          <p className="sub">
            Đã chấm {checklistKeys.filter(k => d.checklist[k] !== null).length}/{checklistKeys.length} mục.
          </p>
          {checklistFields}
          <div className="row st-wrap" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-s" onClick={() => setChecklistOpen(false)}>Xong</button>
          </div>
        </Dialog>
      )}

      {rejectOpen && (
        <Dialog title="Từ chối &amp; khóa truyện" className="st-dlg st-change-dlg" onClose={() => { if (!locked) setRejectOpen(false); }}>
          <div className="st-form">
            <p className="notice warn" role="status" data-inline-notice>
              Từ chối ở bước duyệt công khai sẽ gỡ và khóa truyện (không thể chỉnh sửa hoặc gửi duyệt lại). Nếu chỉ cần nhà sáng tạo sửa lại, hãy dùng &ldquo;Yêu cầu sửa&rdquo;.
            </p>
            <RejectionReasonFields
              reasons={rejectReasons}
              onReasonsChange={(next) => { setRejectReasons(next); setRejectError(''); setRejectScopeVerified(false); }}
              reason={reason}
              onReasonChange={(val) => { setReason(val); setRejectError(''); setRejectScopeVerified(false); }}
              disabled={locked}
              readingMediaOnlyVerification={d.readingMediaOnly ? { verified: rejectScopeVerified, onChange: setRejectScopeVerified } : undefined}
            />
            {(rejectError || (rejectFailed && message)) && (
              <div className="notice err" role="alert">{rejectError || message}</div>
            )}
            <div className="row st-wrap" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-g" disabled={locked} onClick={() => setRejectOpen(false)}>Huỷ</button>
              <button
                type="button"
                className="btn btn-no"
                disabled={locked || rejectReasons.length === 0 || !reason.trim() || (!!d.readingMediaOnly && !rejectScopeVerified)}
                onClick={async () => {
                  const err = validateRejection({ reasons: rejectReasons, reason });
                  if (err) { setRejectError(err); return; }
                  const confirmed = await confirmDialog('Từ chối và khóa truyện này? Truyện sẽ ngừng hiển thị và bị khóa vĩnh viễn.');
                  if (!confirmed) return;
                  setRejectFailed(false);
                  const ok = await act(
                    () => moderationService.reject('PublicStoryReview', id, {
                      reason: reason.trim(),
                      rejectionReasons: rejectReasons,
                      targetVersionId: d.storyVersionId,
                      ...(hasPrevious && { findingVerdicts: buildFindingVerdicts(previousFindings, verdicts) }),
                      ...(d.readingMediaOnly && { readingMediaOnlyVerified: rejectScopeVerified }),
                    }),
                    false,
                  );
                  if (ok) {
                    setRejectOpen(false);
                    onDecision('Rejected');
                  } else {
                    setRejectFailed(true);
                  }
                }}
              >
                <X className="ic" />Xác nhận từ chối &amp; khóa
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {flagDialog && (
        <Dialog title={`Xác nhận cờ “${flagDialog.name}” là an toàn`} onClose={() => setFlagDialog(null)}>
          <label className="field">
            <span className="lbl">Lý do</span>
            <textarea
              className="inp"
              autoFocus
              rows={3}
              maxLength={1000}
              placeholder="Ví dụ: Tên nhân vật hư cấu, không phải thông tin thật của trẻ"
              value={flagReason}
              onChange={e => setFlagReason(e.target.value)}
            />
          </label>
          <div className="row">
            <button type="button" className="btn btn-g" disabled={locked} onClick={() => setFlagDialog(null)}>Huỷ</button>
            <button
              type="button"
              className="btn btn-p"
              disabled={locked || !flagReason.trim()}
              onClick={() => {
                const target = flagDialog;
                setFlagDialog(null);
                void act(() => moderationService.resolveFlag(id, target.flagId, flagReason));
              }}
            >
              <ShieldCheck className="ic" />Xác nhận
            </button>
          </div>
        </Dialog>
      )}

      <ZoomLightbox zoom={zoom} onClose={() => setZoom(null)} />
    </>
  );
}
