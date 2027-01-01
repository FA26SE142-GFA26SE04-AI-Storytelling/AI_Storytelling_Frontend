'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import { ApiResponse } from '@/app/types/auth';
import { normalizeQuizType, regenerationMessage } from '@/app/lib/storyRules';
import { showToast } from '@/app/lib/toast';
import type { RegenerationCounter, VocabularyItemDto } from '@/app/types/aiStory';
import { AIProposalDto, ArtifactGenerationResultDto, GenerateArtifactsRequestDto, LISTENING_TYPE_LABELS, ListeningReviewDto, NarrationMode, PartialEditRequestDto, QuizQuestionDto, ReviewArtifact, UpdateListeningInteractionRequestDto, ValidationResultDto } from '@/app/types/aiStory';
import { quizItemsToSave } from './quizDraft';
import { narrationModeField } from '@/app/features/studio/NarrationModePicker';
import { hasMissingLearning, missingLearning } from './storyReviewLearning';
import { loadStoryReviewBundle, requireReviewData as requireData, type StoryReviewBundle } from './storyReviewBundle';
export type { StoryReviewBundle } from './storyReviewBundle';

/** Chặn trên số request tạo tương tác nghe trong một lần bấm, phòng khi máy chủ không bao giờ báo xong. */
const MAX_LISTENING_REQUESTS = 12;

type LearningFeedback = { tone: 'pending' | 'ok' | 'warn' | 'err'; message: string };
type FailedListening = NonNullable<ArtifactGenerationResultDto['listeningFailed']>;

/** Câu báo các loại AI chưa làm đạt; `kept`: lần bấm này có phần đã được lưu. */
function failedListeningMessage(failed: FailedListening[], kept: boolean): string {
  const names = [...new Set(failed.map(item => LISTENING_TYPE_LABELS[item.type] ?? item.type))];
  if (names.length === 1) return `${failed[0].message}${kept ? ' Các phần đã tạo xong vẫn được giữ.' : ''}`;
  return `AI chưa tạo được ${names.length} tương tác: ${names.map(name => `“${name}”`).join(', ')}. ${kept ? 'Các phần đã tạo xong vẫn được giữ; bấm lại để thử tiếp.' : 'Bấm lại để thử tiếp.'}`;
}

/** Các câu hỏi trong nội dung đề xuất của AI (`{ items: [...] }`), loại câu hỏi đưa về mã của backend; sai dạng thì trả null. */
function quizItemsOf(content: unknown): QuizQuestionDto[] | null {
  const raw = (content as { items?: unknown } | null)?.items;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const items: QuizQuestionDto[] = [];
  for (const it of raw as Record<string, unknown>[]) {
    if (typeof it?.type !== 'string' || typeof it.question !== 'string') return null;
    items.push({
      type: normalizeQuizType(it.type) ?? it.type,
      question: it.question,
      correctAnswer: typeof it.correctAnswer === 'string' ? it.correctAnswer : null,
      hint: typeof it.hint === 'string' ? it.hint : null,
      choices: Array.isArray(it.choices) ? it.choices.filter((c): c is string => typeof c === 'string') : null,
    });
  }
  return items;
}

/** Một lần sinh lại đã được máy chủ tính: giảm số còn lại ngay, không chờ tải lại. */
function spend<T extends RegenerationCounter>(counter: T): T {
  return { ...counter, used: counter.used + 1, remaining: Math.max(0, counter.remaining - 1) };
}

export function useStoryReview(storyId: number, actor: 'parent' | 'creator' = 'parent') {
  const [bundle, setBundle] = useState<StoryReviewBundle | null>(null);
  const [proposal, setProposal] = useState<AIProposalDto | null>(null);
  const [validation, setValidation] = useState<ValidationResultDto | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [aiTask, setAiTask] = useState<string | null>(null);
  const [learningFeedback, setLearningFeedback] = useState<LearningFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const confirmation = useRef<{ versionId: number; operationId: string; narrationMode: NarrationMode } | null>(null);
  const validationSeq = useRef(0);

  /** Kiểm tra nội dung trước khi duyệt; gọi chồng hoặc đổi truyện thì bỏ kết quả cũ. Lỗi chỉ báo nhẹ, không chặn màn hình. */
  const loadValidation = useCallback(async (signal: AbortSignal) => {
    const seq = ++validationSeq.current;
    const current = () => !signal.aborted && seq === validationSeq.current;
    setValidating(true); setValidationError(null);
    try {
      const result = requireData(await api.validateReview(storyId, signal));
      if (current()) setValidation(result);
    } catch {
      if (current()) {
        const text = 'Chưa kiểm tra được nội dung. Bạn hãy thử tải lại trang.';
        setValidationError(text); showToast(text, 'warn');
      }
    } finally {
      if (current()) setValidating(false);
    }
  }, [storyId]);

  const load = useCallback(async (signal: AbortSignal) => {
    const next = await loadStoryReviewBundle(storyId, signal);
    if (signal.aborted) return;
    setBundle(next);
    void loadValidation(signal);
    return next;
  }, [storyId, loadValidation]);

  useEffect(() => {
    const c = new AbortController(); controller.current = c;
    validationSeq.current++;
    setBundle(null); setProposal(null); setValidation(null); setValidating(false); setValidationError(null); setBusy(true); setError(null);
    setLearningFeedback(null); lock.current = true;
    void load(c.signal).catch(e => { if (!c.signal.aborted) setError((e as Error).message); })
      .finally(() => { if (!c.signal.aborted) { lock.current = false; setBusy(false); } });
    return () => { c.abort(); controller.current?.abort(); };
  }, [load]);

  const run = async (action: (signal: AbortSignal) => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null); setLearningFeedback(null);
    const c = new AbortController(); controller.current = c;
    try { await action(c.signal); }
    catch (e) { if (!c.signal.aborted) setError(regenerationMessage((e as Error).message)); }
    finally { if (!c.signal.aborted) { lock.current = false; setBusy(false); } }
  };

  const saveVocabulary = (items: VocabularyItemDto[], onSaved: () => void) => run(async signal => {
    if (!bundle || bundle.summary.storyId !== storyId || !bundle.summary.canEdit || proposal) return;
    const versionId = bundle.vocabulary.versionId;
    const vocabulary = requireData(await api.updateVocabularyReview(storyId, { versionId, items }, signal));
    if (signal.aborted) return;
    if (vocabulary.storyId !== storyId || vocabulary.versionId !== versionId)
      throw new Error('Phiên bản truyện đã thay đổi. Hãy tải lại trang.');
    // Giữ ID máy chủ cấp ngay cả khi tải lại các phần khác của bản thảo thất bại.
    setBundle({ ...bundle, vocabulary });
    onSaved();
    showToast('Đã lưu từ vựng.', 'ok');
    await load(signal);
  });

  const saveQuiz = (items: QuizQuestionDto[], onSaved: () => void) => run(async signal => {
    if (!bundle || bundle.summary.storyId !== storyId || !bundle.summary.canEdit || proposal) return;
    const versionId = bundle.quiz.versionId;
    const quiz = requireData(await api.updateQuizReview(storyId, { versionId, items: quizItemsToSave(items) }, signal));
    if (signal.aborted) return;
    if (quiz.storyId !== storyId || quiz.versionId !== versionId)
      throw new Error('Phiên bản truyện đã thay đổi. Hãy tải lại trang.');
    // Giữ ID máy chủ cấp ngay cả khi tải lại các phần khác của bản thảo thất bại.
    setBundle({ ...bundle, quiz });
    onSaved();
    showToast('Đã lưu câu hỏi đọc hiểu.', 'ok');
    await load(signal);
  });

  const createProposal = async (result: ApiResponse<{ proposalId: string }>, signal: AbortSignal) => {
    if (signal.aborted) return;
    const created = requireData(result);
    const data = requireData(await api.getProposal(storyId, created.proposalId, signal));
    if (!signal.aborted) setProposal(data);
  };

  const decideProposal = (apply: boolean) => run(async signal => {
    if (!proposal) return;
    if (!apply) {
      const result = requireData(await api.discardProposal(storyId, proposal.proposalId, signal));
      if (signal.aborted) return;
      if (!result.success) throw new Error(result.message);
      setProposal(null); await load(signal);
      return;
    }
    const applied = await api.applyProposal(storyId, proposal.proposalId, signal);
    if (signal.aborted) return;
    if (applied.success && applied.data?.success) { setProposal(null); await load(signal); return; }
    // Backend lỗi 500 khi áp dụng đề xuất câu hỏi (ProposalService đọc loại "multiple_choice" bằng Enum.Parse): tự lưu đúng các câu hỏi
    // của đề xuất bằng đường lưu học liệu rồi đóng đề xuất. Chỉ dùng khi áp dụng thường bị lỗi máy chủ.
    const items = proposal.artifactType === 'quiz' && (applied.status ?? 0) >= 500 ? quizItemsOf(proposal.suggestedContent) : null;
    if (!items) throw new Error(applied.data?.message || applied.message || 'Chưa áp dụng được đề xuất.');
    requireData(await api.updateQuizReview(storyId, { versionId: proposal.storyVersionId, items }, signal));
    if (signal.aborted) return;
    await api.discardProposal(storyId, proposal.proposalId, signal);
    setProposal(null); await load(signal);
  });

  const approve = (onApproved: () => void, narrationMode: NarrationMode = 'standard') => run(async signal => {
    if (!bundle || hasMissingLearning(bundle)) throw new Error('Hãy tạo đủ học liệu cho bản thảo hiện tại trước khi phê duyệt.');
    const versionId = bundle.summary.storyVersionId;
    if (confirmation.current?.versionId !== versionId || confirmation.current?.narrationMode !== narrationMode)
      confirmation.current = { versionId, operationId: `review-${actor}-${crypto.randomUUID()}`, narrationMode };
    const response = await api.confirmPackage(storyId, {
      versionId: confirmation.current.versionId,
      operationId: confirmation.current.operationId,
      ...narrationModeField(narrationMode),
    }, signal);
    const result = requireData(response);
    if (signal.aborted) return;
    if (result.storyId !== storyId || ('versionId' in result && result.versionId !== versionId))
      throw new Error('Máy chủ trả kết quả cho bản thảo khác. Hãy tải lại trạng thái truyện.');
    confirmation.current = null;
    onApproved();
  });

  /** Đổi bộ hoạt động khi nghe: máy chủ trả bộ mới, xác nhận cũ hết hiệu lực nên kiểm tra lại truyện. */
  const changeListening = (versionId: number | undefined, call: (signal: AbortSignal) => Promise<ApiResponse<ListeningReviewDto>>, onDone: () => void) =>
    run(async signal => {
      if (!bundle?.listening || versionId !== bundle.summary.storyVersionId || versionId !== bundle.listening.versionId)
        throw new Error('Bản thảo đã thay đổi. Hãy tải lại trước khi sửa.');
      const updated = requireData(await call(signal));
      if (signal.aborted) return;
      if (updated.storyId !== storyId || updated.versionId !== versionId)
        throw new Error('Máy chủ trả kết quả cho bản thảo khác. Hãy tải lại trạng thái truyện.');
      setBundle({ ...bundle, listening: updated });
      setValidation(null);
      void loadValidation(signal);
      onDone();
    });

  const saveListening = (interactionId: number, input: UpdateListeningInteractionRequestDto, onSaved: () => void) =>
    changeListening(input.versionId, signal => api.updateListeningInteraction(storyId, interactionId, input, signal), () => {
      onSaved();
      showToast('Đã lưu. Hãy xác nhận lại các tương tác khi nghe.', 'ok');
    });

  /** Bỏ một loại hoạt động khi nghe hoặc lấy lại đúng nội dung cũ; không gọi AI. */
  const setListeningSkipped = (type: string, targetAge: number, skip: boolean) => {
    const versionId = bundle?.listening?.versionId;
    return changeListening(versionId, signal =>
      (skip ? api.skipListeningType : api.restoreListeningType)(storyId, type, { versionId: versionId!, targetAge }, signal),
    () => showToast(`${skip ? 'Đã bỏ hoạt động, bấm “Khôi phục” nếu muốn lấy lại' : 'Đã khôi phục hoạt động'}. Hãy xác nhận lại các tương tác khi nghe.`, 'ok'));
  };

  /** Người duyệt xác nhận các tương tác khi nghe (POST /review/listening/complete), rồi tải lại để cập nhật trạng thái. */
  const confirmListening = () => run(async signal => {
    if (!bundle?.listening?.required) return;
    requireData(await api.completeListening(storyId, signal));
    if (signal.aborted) return;
    await load(signal);
  });

  /** Gọi AI tạo đề xuất; aiTask là nhãn hiển thị trong lúc chờ (AI có thể mất vài giây). */
  const askAi = (label: string, call: (signal: AbortSignal) => Promise<ApiResponse<{ proposalId: string }>>, onCreated?: () => void,
    counted?: (current: StoryReviewBundle) => StoryReviewBundle) => run(async signal => {
    if (!bundle || proposal) return;
    setAiTask(label);
    try {
      const result = await call(signal);
      if (!signal.aborted && result.success && counted) setBundle(counted(bundle));
      await createProposal(result, signal);
      if (!signal.aborted) onCreated?.();
    }
    finally { if (!signal.aborted) setAiTask(null); }
  });

  /** Sinh lại một loại tương tác khi nghe (loại bị lỗi thời hoặc thiếu); ra đề xuất để xem trước rồi mới áp dụng. */
  const regenerateListening = (type: string, targetAge?: number | null) =>
    askAi('AI đang soạn lại tương tác khi nghe…', signal => api.regenerateListening(storyId, type, targetAge, signal), undefined, current => ({
      ...current,
      listening: current.listening && {
        ...current.listening,
        regenerations: current.listening.regenerations?.map(x => x.type === type && x.targetAge === targetAge ? spend(x) : x),
      },
    }));

  const reviseStory = (selection: PartialEditRequestDto['selection'], instruction: string) =>
    askAi('AI đang viết lại đoạn đã chọn…', signal => api.partialEditStory(storyId, { versionId: bundle!.story.versionId, selection, instruction }, signal));

  const regenerateArtifact = (artifact: Exclude<ReviewArtifact, 'story'>, onCreated?: () => void) =>
    askAi('AI đang soạn lại học liệu, có thể mất khoảng một phút…', signal => api.regenerateReviewArtifact(storyId, artifact, signal), onCreated, current => {
      const counter = current[artifact].regeneration;
      return counter ? { ...current, [artifact]: { ...current[artifact], regeneration: spend(counter) } } : current;
    });

  const saveStory = (draft: { title: string; description?: string; content: string; lesson: string; lessonMessage?: string; assistanceReferences?: import('@/app/types/backendContracts').AssistanceReference[] }, onSaved?: () => void) => run(async signal => {
    if (!bundle) return;
    requireData(await api.updateStoryReview(storyId, { versionId: bundle.story.versionId, ...draft }, signal));
    if (signal.aborted) return;
    await load(signal);
    onSaved?.();
  });

  const generateMissingLearning = () => run(async signal => {
    if (!bundle || proposal || !bundle.summary.canEdit || !hasMissingLearning(bundle)) return;
    const request = missingLearning(bundle);
    let partSaved = false;
    let saved = false;
    /** Mỗi request chỉ tạo một phần: ngắn hơn giới hạn thời gian của kết nối, và bị ngắt thì phần đã xong vẫn còn. */
    const generatePart = async (message: string, part: GenerateArtifactsRequestDto) => {
      setLearningFeedback({ tone: 'pending', message });
      const result = requireData(await api.generateArtifacts(storyId, {
        storyVersionId: request.storyVersionId, includeVocabulary: false, includeQuiz: false, includeListening: false, ...part,
      }, signal));
      if (signal.aborted) return null;
      if (!result.success) throw new Error(result.message || 'Máy chủ chưa trả kết quả tạo học liệu.');
      if (result.storyId !== storyId || result.storyVersionId !== request.storyVersionId)
        throw new Error('Máy chủ trả kết quả cho bản thảo khác. Hãy tải lại trang để kiểm tra.');
      // Loại AI làm không đạt thì máy chủ không lưu gì.
      if (!result.listeningFailed) partSaved = true;
      return result;
    };
    try {
      if (request.includeVocabulary && !await generatePart('Đang tạo từ vựng…', { includeVocabulary: true })) return;
      // Sau từ vựng: câu hỏi được soạn theo từ vựng hiện có.
      if (request.includeQuiz && !await generatePart('Đang tạo câu hỏi…', { includeQuiz: true })) return;
      let remaining = Infinity;
      const failed: FailedListening[] = [];
      for (let sent = 0; request.includeListening && sent < MAX_LISTENING_REQUESTS; sent++) {
        const result = await generatePart(sent === 0 ? 'Đang tạo tương tác khi nghe…' : `Đang tạo tương tác khi nghe, còn ${remaining} phần…`,
          { includeListening: true, missingListeningOnly: true, skipListening: failed.map(({ type, targetAge }) => ({ type, targetAge })) });
        if (!result) return;
        if (result.listeningFailed) failed.push(result.listeningFailed);
        const left = result.listeningRemaining ?? 0;
        if (left <= 0 || left >= remaining) break;
        remaining = left;
      }
      saved = partSaved;

      const updated = await load(signal);
      if (!updated) return;
      if (updated.summary.storyVersionId !== request.storyVersionId) {
        setLearningFeedback({ tone: 'warn', message: 'Bản thảo đã thay đổi. Hãy kiểm tra học liệu của bản hiện tại.' });
      } else if (failed.length > 0) {
        setLearningFeedback({ tone: 'warn', message: failedListeningMessage(failed, partSaved) });
      } else if (hasMissingLearning(updated)) {
        setLearningFeedback({ tone: 'warn', message: 'Đã cập nhật học liệu. Bản thảo vẫn còn mục cần bổ sung hoặc sửa.' });
      } else {
        setLearningFeedback({ tone: 'ok', message: 'Đã tạo đủ học liệu cho bản thảo này.' });
      }
    } catch (cause) {
      if (signal.aborted) return;
      const detail = cause instanceof Error ? cause.message : 'Hãy kiểm tra lại trạng thái bản thảo.';
      if (saved) {
        setLearningFeedback({ tone: 'warn', message: 'Máy chủ đã tạo học liệu nhưng chưa tải được bản cập nhật. Hãy tải lại trang để kiểm tra.' });
        return;
      }
      if (partSaved) {
        // Hiện các phần đã lưu; tải lại lỗi thì vẫn báo lỗi gốc.
        await load(signal).catch(() => undefined);
        if (signal.aborted) return;
      }
      setLearningFeedback({ tone: 'err', message: `Chưa hoàn tất tạo học liệu. ${detail}${partSaved ? ' Các phần đã tạo xong vẫn được giữ; bấm lại để làm tiếp.' : ''}` });
    }
  });

  return { bundle, proposal, validation, validating, validationError, busy, aiTask, learningFeedback, error, run, load, requireData, createProposal, decideProposal, approve, generateMissingLearning, saveListening, setListeningSkipped, confirmListening, regenerateListening,
    reviseStory, regenerateArtifact, saveStory, saveVocabulary, saveQuiz,
    refresh: () => run(load), clearProposal: () => setProposal(null) };
}
