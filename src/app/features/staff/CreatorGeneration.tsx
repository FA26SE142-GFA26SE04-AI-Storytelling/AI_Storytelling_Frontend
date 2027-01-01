'use client';
import '@/app/styles/features/studio/studio.css';
import '@/app/styles/features/review/review.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert, Sparkles } from 'lucide-react';
import type * as B from '@/app/types/backendContracts';
import { creatorInputService } from '@/app/services/creatorPublicationService';
import { creatorService } from '@/app/services/creatorService';
import { storyTrashService } from '@/app/services/storyTrashService';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import { notifyCreatorQuotaChanged } from '@/app/services/paymentService';
import { useCreatorGeneration } from '@/app/features/story-workflow/useCreatorGeneration';
import { useAiGenerationCapacity } from '@/app/features/story-workflow/useAiGenerationCapacity';
import AiCapacityBanner from '@/app/features/studio/AiCapacityBanner';
import { characterList, generationOptions } from '@/app/features/story-workflow/aiStoryInputFlowUtils';
import type { GenerationMode } from '@/app/types/aiStory';
import { useStoryProgressPolling } from '@/app/features/story-workflow/useStoryProgressPolling';
import { ApproveSlot, type ApproveAction } from '@/app/features/story-workflow/approveSlot';
import { mediaKeepPolling } from '@/app/features/story-workflow/mediaPackage';
import { useAuth } from '@/app/context/AuthContext';
import { readCreatorIdeaReuse, writeCreatorAiStory, writeCreatorIdeaReuse } from '@/app/features/story-workflow/storyStudioSession';
import OutlinePanel from '@/app/features/studio/OutlinePanel';
import ReviewGate from '@/app/features/review/ReviewGate';
import { usePreparedNarration } from '@/app/features/review/StoryTab';
import CreatorPublication from './CreatorPublication';
import StudioSteps from '@/app/features/studio/StudioSteps';
import { studioProgress } from '@/app/features/studio/studioProgress';
import { useSteppedProgress } from '@/app/features/studio/useSteppedProgress';
import { needsOutlineEdit, retryRefused, type Stage } from '@/app/features/story-workflow/generationSnapshot';
import { CreditFailureActions } from '@/app/features/story-workflow/CreditFailureActions';
import { TabActions } from '@/app/features/story-workflow/tabActions';
import StudioControls from '@/app/features/studio/StudioControls';
import StageProgress from '@/app/features/studio/StageProgress';
import CreatorBrief from './CreatorBrief';
import { ageBandForAge, type BriefChoice, briefChoiceFor, DEFAULT_CREATOR_AGE, readingLevelForAge } from './creatorBriefAudience';
import CreatorMedia from './CreatorMedia';
import CreatorModerationTimeline from './CreatorModerationTimeline';
import { buildReuseBriefSeed, canReuseStoryIdea, isIdeaReuseDeniedResponse } from './creatorIdeaReuse';
import { canEditCreatorMedia, canReviewRevisionMissingListening, creatorPublicationState, isStoryLockedByModeration, shouldShowCreatorEditGuidance } from './creatorPublicationState';
import { violatedPartLabel } from './ModerationStoryOutcomeFields';
import RemovalReasonDialog from './RemovalReasonDialog';
import { generationFailureMessage, OUTLINE_EDIT_FAILURE_MESSAGE } from '@/app/features/story-workflow/storyGenerationFlow';
const continueMedia = mediaKeepPolling;

/** Ý tưởng đã nhập, giữ lại khi quay về form (sửa ý tưởng); null = form trống. */
type Seed = { topic: string; lesson: string; genre: string; charactersText: string; setting: string; outputMode: string; generationMode: GenerationMode; quizQuestionCount: number; sourceStoryId?: number | null;
  age: number; readingLevel: number; targetLength: number; vocabularyLevel: string } | null;

/**
 * Vỏ ngoài: "bỏ truyện / quay lại sửa ý tưởng" dựng lại toàn bộ luồng bằng key mới, nên mọi trạng thái cũ (dàn ý, tiến trình) sạch hẳn.
 * "Bỏ truyện" xoá hẳn truyện rồi làm mới form; "Quay lại sửa ý tưởng" chỉ làm mới form, bản nháp vẫn nằm trong Thư viện.
 */
export default function CreatorGeneration({ initialId = null, eventId = null, reuseFrom = null, onBack, onOpenMyStories, onBuyCredits, onReuseIdea }: { initialId?: number | null; eventId?: number | null; reuseFrom?: number | null; onBack: () => void; onOpenMyStories?: () => void; onBuyCredits?: () => void; onReuseIdea?: (storyId: number) => void }) {
  const [run, setRun] = useState(0);
  const [seed, setSeed] = useState<Seed>(null);
  const [activeStoryId, setActiveStoryId] = useState<number | null>(initialId);
  return (
    <CreatorGenerationRun
      key={run}
      initialId={activeStoryId}
      eventId={eventId}
      reuseFrom={run === 0 ? reuseFrom : null}
      seed={seed}
      onReset={(next) => { setSeed(next); setActiveStoryId(null); setRun((n) => n + 1); }}
      onOpenStory={(storyId) => { setSeed(null); setActiveStoryId(storyId); setRun((n) => n + 1); }}
      onOpenMyStories={onOpenMyStories ?? onBack}
      onBuyCredits={onBuyCredits}
      onReuseIdea={onReuseIdea}
    />
  );
}
function CreatorGenerationRun({ initialId, eventId, reuseFrom, seed, onReset, onOpenStory, onOpenMyStories, onBuyCredits, onReuseIdea }: { initialId: number | null; eventId: number | null; reuseFrom: number | null; seed: Seed; onReset: (seed: Seed) => void; onOpenStory: (storyId: number) => void; onOpenMyStories: () => void; onBuyCredits?: () => void; onReuseIdea?: (storyId: number) => void }) {
  const flow = useCreatorGeneration(initialId);
  const capacityState = useAiGenerationCapacity(true, `${flow.stage}:${flow.id ?? 'new'}:${flow.concurrencyLimitReached}`);
  // Nhớ truyện AI đang soạn để tải lại trang vẫn mở lại đúng truyện (truyện mới bắt đầu thì xóa).
  const { user: sessionUser } = useAuth();
  const sessionUserId = sessionUser?.id ?? null;
  useEffect(() => { if (sessionUserId !== null) writeCreatorAiStory(sessionUserId, flow.id); }, [sessionUserId, flow.id]);
  const retryKey = useRef<{ storyId: number; kind: string; key: string } | null>(null);
  const [context, setContext] = useState<B.CreatorAIStoryInputContextDto | null>(null);
  const [ageBand, setAgeBand] = useState(ageBandForAge(seed?.age ?? DEFAULT_CREATOR_AGE));
  const [age, setAge] = useState(seed?.age ?? DEFAULT_CREATOR_AGE);
  const [readingLevel, setReadingLevel] = useState(seed?.readingLevel ?? readingLevelForAge(DEFAULT_CREATOR_AGE));
  const [topic, setTopic] = useState(seed?.topic ?? '');
  const [genre, setGenre] = useState(seed?.genre ?? '');
  const [charactersText, setCharactersText] = useState(seed?.charactersText ?? '');
  const [setting, setSetting] = useState(seed?.setting ?? '');
  const [lesson, setLesson] = useState(seed?.lesson ?? '');
  const [sourceStoryId, setSourceStoryId] = useState<number | null>(seed?.sourceStoryId ?? null);
  const [reuseError, setReuseError] = useState<string | null>(null);
  const [targetLength, setTargetLength] = useState(500);
  const [vocabularyLevel, setVocabularyLevel] = useState('basic');
  const [outputMode, setOutputMode] = useState(seed?.outputMode ?? 'learning');
  const [generationMode, setGenerationMode] = useState<GenerationMode>(seed?.generationMode ?? 'standard');
  const [quizQuestionCount, setQuizQuestionCount] = useState(seed?.quizQuestionCount ?? 3);
  const [contextError, setContextError] = useState('');
  const [contextAttempt, setContextAttempt] = useState(0);
  // Độ dài và từ vựng đã chọn trước khi quay lại sửa ý tưởng; bỏ khi Creator đổi tuổi hoặc mức đọc.
  const previousChoice = useRef<BriefChoice | null>(seed ? { targetLength: seed.targetLength, vocabularyLevel: seed.vocabularyLevel } : null);
  const [approve, setApprove] = useState<ApproveAction | null>(null);
  const [locked, setLocked] = useState(true);
  // Phiên bản dàn ý đã duyệt đang được mở lại để sửa (nội dung bị chặn vì phần người dùng sửa).
  const [reopenedVersionId, setReopenedVersionId] = useState<number | null>(null);
  const [savedStatus, setSavedStatus] = useState('');
  const [savedVersion, setSavedVersion] = useState<number | null>(null);
  const [publicationStatus, setPublicationStatus] = useState<B.CreatorPublicationStatus | null>(null);
  const [removalReasonOpen, setRemovalReasonOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [findingsTick, setFindingsTick] = useState(0);
  const [submitted, setSubmitted] = useState<B.SubmitCreatorAIStoryInputRequestDto | null>(null);
  useEffect(() => {
    if (initialId !== null || seed !== null) return;
    const cached = sessionUserId !== null ? readCreatorIdeaReuse(sessionUserId) : null;
    if (cached && (!reuseFrom || cached.sourceStoryId === reuseFrom)) {
      if (sessionUserId !== null) writeCreatorIdeaReuse(sessionUserId, null);
      const next = buildReuseBriefSeed(cached.input, cached.sourceStoryId);
      setSourceStoryId(next.sourceStoryId);
      setTopic(next.topic);
      setLesson(next.lesson);
      setGenre(next.genre);
      setCharactersText(next.charactersText);
      setSetting(next.setting);
      setReuseError(null);
      return;
    }
    if (reuseFrom == null) return;
    const controller = new AbortController();
    void creatorService.getSavedInput(reuseFrom, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      if (!r.success || !r.data) {
        setReuseError(r.message || 'Không thể dùng lại ý tưởng từ truyện này.');
        return;
      }
      const next = buildReuseBriefSeed(r.data, reuseFrom);
      setSourceStoryId(next.sourceStoryId);
      setTopic(next.topic);
      setLesson(next.lesson);
      setGenre(next.genre);
      setCharactersText(next.charactersText);
      setSetting(next.setting);
      setReuseError(null);
    });
    return () => controller.abort();
  }, [initialId, reuseFrom, seed, sessionUserId]);
  useEffect(() => {
    const controller = new AbortController(); let alive = true; setContext(null); setContextError('');
    void creatorInputService.context(ageBand, readingLevel, 'vi', controller.signal).then(r => {
      if (!alive) return;
      if (!r.success || !r.data) { setContextError(r.message || 'Không tải được cấu hình tạo truyện.'); return; }
      const choice = briefChoiceFor(r.data, previousChoice.current);
      setContext(r.data);
      setVocabularyLevel(choice.vocabularyLevel);
      setTargetLength(choice.targetLength);
    });
    return () => { alive = false; controller.abort(); };
  }, [ageBand, readingLevel, contextAttempt]);
  useEffect(() => {
    if (flow.id === null) return;
    let alive = true;
    void creatorService.get(flow.id).then(r => { if (alive && r.ok && r.data) { setAgeBand(r.data.ageBand === 'Age_9_10' || r.data.ageBand === '9-10' ? '9-10' : '6-8'); setSavedStatus(r.data.status ?? ''); setSavedVersion(r.data.selectedVersionId); } });
    return () => { alive = false; };
  }, [flow.id, flow.stage, refresh]);
  const media = useStoryProgressPolling(flow.stage === 'media' ? flow.id : null, api.getMediaProgress, continueMedia, 600_000, 15_000);
  const refreshFlow = flow.refresh;
  // Đọc lại cả trạng thái kiểm duyệt, nếu không số "Đã xác nhận x/y" vẫn là số cũ sau khi lưu phản hồi.
  const refreshState = useCallback(() => { refreshFlow(); setRefresh(v => v + 1); setFindingsTick(n => n + 1); }, [refreshFlow]);
  const creative = (): B.AIStoryCreativeInputDto => {
    // Mỗi nhân vật một dòng; để trống thì AI tự nghĩ (giống form của phụ huynh).
    const characters = characterList(charactersText);
    const place = setting.trim();
    // Bỏ khoảng trắng hai đầu: backend đếm cả khoảng trắng vào giới hạn ký tự, còn form thì không.
    return { topic: topic.trim(), genre: genre.trim() || null, characterMode: characters.length ? 'specified' : 'ai_suggested', characters, settingMode: place ? 'specified' : 'ai_suggested', setting: place || null, lesson: lesson.trim(), vocabularyLevel, language: 'vi', targetLength };
  };
  const start = () => {
    if (reuseError || (reuseFrom && sourceStoryId !== reuseFrom)) return;
    const body: B.SubmitCreatorAIStoryInputRequestDto = {
      ...creative(), ageBand, age, readingLevel, outputMode,
      ...generationOptions(outputMode, generationMode, quizQuestionCount),
      existingStoryId: null, idempotencyKey: `creator-${crypto.randomUUID()}`,
      ...(eventId ? { eventId } : {}),
      ...(sourceStoryId ? { sourceStoryId } : {}),
    };
    setReuseError(null);
    // Tải lại số lượt sau khi Backend nhận yêu cầu (đã trừ lượt), không phải ngay lúc bấm.
    setSubmitted(body);
    void Promise.resolve(flow.submit(body))
      .then((r) => {
        if (r && !r.data && isIdeaReuseDeniedResponse(r)) {
          setReuseError(r.message || 'Quyền dùng lại ý tưởng từ truyện gốc đã bị thu hồi.');
        }
      })
      .finally(notifyCreatorQuotaChanged);
  };
  const outline = flow.snapshot?.outline?.currentVersion ?? null;
  const outlineReopened = needsOutlineEdit(flow.snapshot, flow.failure);
  const editingReopened = outlineReopened && outline?.id === reopenedVersionId;
  const storyStatus = media.data?.storyStatus ?? savedStatus;
  const versionId = media.data?.approvedStoryVersionId ?? savedVersion;
  const reviewIncompleteRevision = flow.stage === 'generating'
    && canReviewRevisionMissingListening(publicationStatus, flow.snapshot?.generation);
  const failed = reviewIncompleteRevision ? null : flow.failure?.code ?? null;
  const stage: Stage = flow.id === null ? 'brief'
    : flow.input && flow.input.inputStatus !== 'input_accepted' ? (['input_blocked', 'input_check_failed'].includes(flow.input.inputStatus) ? 'blocked' : 'checking')
    : reviewIncompleteRevision ? 'review' : flow.stage;
  usePreparedNarration(flow.id, stage === 'generating', flow.snapshot?.generation);
  const baseProgress = studioProgress(stage, flow.snapshot, media.data, stage === 'media' ? null : failed, undefined, outlineReopened || flow.failure !== null && retryRefused(flow.failure));
  const publicationState = publicationStatus?.storyId === flow.id && publicationStatus.versionId === versionId
    ? creatorPublicationState(publicationStatus) : null;
  const progress = useSteppedProgress(baseProgress.mode === 'done'
    ? { ...baseProgress, caption: publicationState?.kind === 'revision' ? 'Cần tạo bản chỉnh sửa để gửi lại' : publicationState?.label ?? 'Nội dung và media đã hoàn tất' }
    : baseProgress);
  const reviewing = flow.id !== null && stage === 'review';
  // Bước Tranh & giọng đọc có bố cục riêng như phụ huynh: khung giữa + cột phải cuộn riêng (không còn một trang dài cuộn dọc).
  const mediaStage = flow.id !== null && flow.stage === 'media' && stage === 'media';
  const publication = (hidden: boolean) => flow.id !== null && <CreatorPublication storyId={flow.id} versionId={versionId} storyStatus={storyStatus} storySource="Ai" onLockChange={setLocked} onPublicationChange={setPublicationStatus} onRevision={refreshState} hidden={hidden} refreshToken={findingsTick} onBuyCredits={onBuyCredits} onReuseIdea={onReuseIdea} />;
  const moderationLocked = isStoryLockedByModeration(publicationStatus);
  const effectiveLocked = locked || moderationLocked;
  const mediaLocked = !canEditCreatorMedia(publicationStatus, flow.id, versionId, effectiveLocked);
  const canReuse = flow.id !== null && !!onReuseIdea && canReuseStoryIdea({ ...publicationStatus, source: 'Ai' });
  const waiting = flow.id !== null && !flow.failure && ['checking', 'outline_wait', 'generating', 'moderation'].includes(stage);
  // Thử lại bước AI vừa lỗi (như phụ huynh): viết truyện / học liệu qua generation/retry, hoặc tạo dàn ý lần đầu qua outline/retry.
  // Lỗi khi viết lại dàn ý đã có thì không có ở đây: bấm "Viết lại" trong dàn ý.
  const canRetry = !effectiveLocked && flow.id !== null && flow.failure !== null && (flow.failure.kind === 'generation' || !outline) && !retryRefused(flow.failure) && !outlineReopened;
  const retryFailed = async () => {
    if (flow.id === null || !flow.failure) return;
    const storyId = flow.id, kind = flow.failure.kind;
    // Cùng một khoá cho cùng một lỗi: gửi lại sau khi mất phản hồi không tạo thêm lệnh mới.
    if (retryKey.current?.storyId !== storyId || retryKey.current.kind !== kind) retryKey.current = { storyId, kind, key: `retry-${storyId}-${crypto.randomUUID()}` };
    const key = retryKey.current.key;
    const r = await flow.command(() => kind === 'generation' ? api.retryGeneration(storyId, { retryKey: key }) : api.retryOutline(storyId, { operationKey: key }));
    if (r && r.status !== 0 && (r.status ?? 0) < 500) retryKey.current = null;
  };
  const notices = <>
    {(flow.message || flow.error) && <p className="notice" role="status">{flow.error || flow.message}</p>}
    {flow.timedOut && <p className="notice" role="status">Đã dừng theo dõi tự động. Kiểm tra trạng thái trước khi gửi lệnh khác.</p>}
    {flow.input && flow.input.inputStatus !== 'input_accepted' && <><p>{flow.input.fallbackMessage ?? 'Đang kiểm tra ý tưởng…'}</p>{flow.input.canRetry && submitted && <button className="btn btn-s" disabled={flow.busy} onClick={() => void flow.retry(submitted!)}>Kiểm tra lại</button>}</>}
    {flow.failure && !editingReopened && <div className="notice err" role="alert" data-inline-notice style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
      <span data-error-code={flow.failure.code}>{outlineReopened ? OUTLINE_EDIT_FAILURE_MESSAGE : generationFailureMessage(flow.failure.code, flow.failure.source)}</span>
      {flow.id !== null && <CreditFailureActions storyId={flow.id} source={flow.failure.source} retrying={flow.busy} onRetry={canRetry ? retryFailed : undefined} onToppedUp={notifyCreatorQuotaChanged} onBuyCredits={onBuyCredits}
        onEditOutline={outlineReopened && outline && !effectiveLocked ? () => setReopenedVersionId(outline.id) : undefined} />}
    </div>}
    {flow.stage === 'stopped' && <p className="notice" role="status">Quá trình đã dừng và sẽ không tự thử lại.</p>}
    {moderationLocked && (
      <div className="notice err" role="status" data-inline-notice style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span>Truyện đã bị gỡ và khóa sau kiểm duyệt, không thể tiếp tục soạn, tạo media hoặc gửi duyệt lại.</span>
        <div className="row st-wrap">
          {canReuse && flow.id !== null && (
            <button type="button" className="btn btn-s" onClick={() => onReuseIdea?.(flow.id!)}>
              <Sparkles className="ic" />Dùng lại ý tưởng
            </button>
          )}
          <button type="button" className="btn btn-s" onClick={() => setRemovalReasonOpen(true)}>
            <ShieldAlert className="ic" />Xem lý do gỡ
          </button>
        </div>
      </div>
    )}
    {!moderationLocked && publicationStatus && shouldShowCreatorEditGuidance(publicationStatus, versionId) && (
      <div className="notice warn" role="status" data-inline-notice style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <b>Kiểm duyệt viên yêu cầu chỉnh sửa{publicationStatus.targetVersionNo != null ? ` (từ V${publicationStatus.targetVersionNo})` : ''}</b>
        {(publicationStatus.violatedParts?.length ?? 0) > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
            <span>Phần vi phạm:</span>
            {publicationStatus.violatedParts!.map((part) => (
              <span key={part} className="pill wait">{violatedPartLabel(part)}</span>
            ))}
          </div>
        )}
        {publicationStatus.latestDecisionReason?.trim() && <span>Lý do: {publicationStatus.latestDecisionReason.trim()}</span>}
        <CreatorModerationTimeline priorApprovals={publicationStatus.priorApprovals} removalHistory={publicationStatus.removalHistory} compact />
      </div>
    )}
  </>;
  // Cụm nút điều khiển giống phụ huynh (quay lại / bỏ / duyệt, chỉ có biểu tượng).
  // "Bỏ truyện" xoá hẳn truyện chưa hoàn chỉnh (không khôi phục được) để trả lại chỗ trong giới hạn số truyện AI cùng lúc;
  // "Quay lại ý tưởng" chỉ làm mới form và bản nháp vẫn nằm trong Thư viện.
  const currentSeed: Seed = { topic, lesson, genre, charactersText, setting, outputMode, generationMode, quizQuestionCount, sourceStoryId,
    age, readingLevel, targetLength, vocabularyLevel };
  const controls = <StudioControls storyId={flow.id} stage={stage} valuesKnown={submitted !== null} localOnly failed={failed !== null}
    onEditIdea={() => onReset(currentSeed)}
    onRestart={async (keepIdea) => {
      if (!keepIdea && flow.id !== null) {
        // Backend chỉ xoá vĩnh viễn truyện đã ở thùng rác, nên chuyển rồi xoá ngay: bản nháp chưa hoàn chỉnh không đọng lại thùng rác.
        const r = await creatorService.moveToTrash(flow.id);
        if (!r.ok) return r.message || 'Không bỏ được truyện. Vui lòng thử lại.';
        // Xoá vĩnh viễn lỗi thì truyện vẫn nằm trong Thùng rác (đã trả chỗ và lượt AI), nên vẫn cho về form trống.
        await storyTrashService.purge('creator', flow.id);
        notifyCreatorQuotaChanged();
      }
      onReset(keepIdea ? currentSeed : null);
      return null;
    }}
    onLeave={(keepIdea) => onReset(keepIdea ? currentSeed : null)}
    onStartNew={() => onReset(null)}
    approve={approve ? { ...approve, disabled: approve.disabled || effectiveLocked } : null} />;
  const showOutline = flow.id !== null && (flow.stage === 'outline' || editingReopened) && !!outline;
  return <section className="ws with-steps" style={reviewing || mediaStage ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
    <StudioSteps progress={progress} context={flow.error || flow.timedOut ? <button className="btn btn-s" onClick={refreshState}>Tải lại</button> : undefined}>
      {/* Màn duyệt truyện tự hiện cụm nút ở thanh tab của nó (như phụ huynh); các bước khác hiện ngay trên thanh tiến trình. */}
      {!reviewing && controls}
    </StudioSteps>
    <TabActions.Provider value={controls}>
    <ApproveSlot.Provider value={setApprove}>
      {reviewing && <ReviewGate key={`${flow.id}:${refresh}`} storyId={flow.id!} ageBand={ageBand} actor="creator" locked={effectiveLocked} onApproved={refreshState} onVersionChange={setSavedVersion}
        revision={!moderationLocked && publicationStatus?.storyId === flow.id && publicationStatus?.moderationOutcome === 'RequestEditAndResubmit' ? publicationStatus : null} />}
      {/* Giữ cùng bộ theo dõi quyền khi bản chỉnh sửa chuyển từ lỗi học liệu sang màn duyệt. */}
      {!mediaStage && publication(true)}
      {mediaStage && flow.id !== null && (
        <CreatorMedia storyId={flow.id} versionId={versionId} media={media} locked={mediaLocked} busy={flow.busy}
          onRetry={() => void flow.command(() => api.retryMedia(flow.id!)).then(() => media.refresh())}
          onChanged={() => { media.refresh(); refreshState(); }}
          publication={publicationStatus?.storyId === flow.id ? publicationStatus : null}
          onFindingsClosed={() => setFindingsTick(n => n + 1)}>
          {publication(false)}
        </CreatorMedia>
      )}
      {!reviewing && !mediaStage && <div className="pane"><div className="plan-stage"><div className={`plan-scroll${showOutline ? ' plan-outline' : ''}`}>
        {flow.id === null && <>
          {eventId && <p className="sub">Đang sáng tác cho sự kiện #{eventId}.</p>}
          <AiCapacityBanner
            capacity={capacityState.capacity}
            loading={capacityState.loading}
            limitRejected={flow.concurrencyLimitReached}
            onRefresh={() => void capacityState.refresh()}
            onRetrySubmit={flow.concurrencyLimitReached ? start : undefined}
            onOpenStory={onOpenStory}
            busy={flow.busy}
          />
          <CreatorBrief
          values={{ topic, lesson, genre, charactersText, setting, targetLength, vocabularyLevel, outputMode, generationMode, quizQuestionCount }} context={context} contextError={contextError} busy={flow.busy}
          onRetryContext={() => setContextAttempt((n) => n + 1)}
          atLimit={capacityState.capacity !== null && !capacityState.capacity.canStartNewStory}
          limit={capacityState.capacity?.limit}
          ageBand={ageBand} age={age} onAge={(a) => { previousChoice.current = null; setAge(a); setAgeBand(ageBandForAge(a)); setReadingLevel(readingLevelForAge(a)); }} readingLevel={readingLevel} onAudience={(a, l) => { previousChoice.current = null; setAgeBand(a); setReadingLevel(l); }}
          onChange={(v) => {
            if (v.topic !== undefined) setTopic(v.topic);
            if (v.lesson !== undefined) setLesson(v.lesson);
            if (v.genre !== undefined) setGenre(v.genre);
            if (v.charactersText !== undefined) setCharactersText(v.charactersText);
            if (v.setting !== undefined) setSetting(v.setting);
            if (v.targetLength !== undefined) setTargetLength(v.targetLength);
            if (v.vocabularyLevel !== undefined) setVocabularyLevel(v.vocabularyLevel);
            if (v.outputMode !== undefined) setOutputMode(v.outputMode);
            if (v.generationMode !== undefined) setGenerationMode(v.generationMode);
            if (v.quizQuestionCount !== undefined) setQuizQuestionCount(v.quizQuestionCount);
          }}
          onSubmit={start} onBuyCredits={onBuyCredits}
          sourceStoryId={sourceStoryId}
          reuseError={reuseError}
          onExitReuse={onOpenMyStories} />
        </>}
        {/* Lúc AI đang làm: thẻ chờ giống phụ huynh (con cóc ngồi chờ + bước hiện tại). */}
        {waiting && <div style={{ height: '100%', minHeight: 380 }}><StageProgress stage={stage} snapshot={flow.snapshot} outputMode={outputMode} message={flow.error || flow.message} onRetry={refreshState} /></div>}
        <div className={showOutline ? 'outline-wrap' : undefined} style={showOutline ? undefined : { maxWidth: 900, margin: '0 auto', display: 'grid', gap: 16 }}>
          {notices}
          {showOutline && flow.id !== null && outline && <OutlinePanel key={flow.id} storyId={flow.id} version={outline} checkedParts={flow.snapshot?.outline?.checkedParts} regeneration={flow.snapshot?.outline?.regeneration} sectionEdit={flow.snapshot?.outline?.sectionEdit} storyElements={flow.snapshot?.outline?.storyElements ?? null} editable={!effectiveLocked} reopened={editingReopened} visible onReveal={() => {}} onApproved={refreshState} onChanged={refreshState} onRegenerated={flow.applyOutlineProgress} onToppedUp={notifyCreatorQuotaChanged} onBuyCredits={onBuyCredits} />}
        </div>
      </div></div></div>}
    </ApproveSlot.Provider>
    </TabActions.Provider>
    {removalReasonOpen && <RemovalReasonDialog open={removalReasonOpen} title={outline?.title ?? ''} pub={publicationStatus} canReuseIdea={canReuse} onReuseIdea={flow.id !== null ? () => { setRemovalReasonOpen(false); onReuseIdea?.(flow.id!); } : undefined} onClose={() => setRemovalReasonOpen(false)} />}
  </section>;
}
