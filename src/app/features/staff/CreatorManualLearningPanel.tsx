'use client';

import '@/app/styles/features/review/review.css';
import '@/app/styles/features/review/review-tools.css';
import { useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Headphones, Loader2, PencilLine, Plus, Sparkles, Trash2, WandSparkles, X } from 'lucide-react';
import { ArtifactItems, QuizHintField, RegenerateButton, VocabDefHint, VocabQuote } from '@/app/features/review/ArtifactList';
import ListeningItemDetails, { checkpointKindLabel } from '@/app/features/review/ListeningItemDetails';
import { creatorService } from '@/app/services/creatorService';
import { notifyCreatorQuotaChanged } from '@/app/services/paymentService';
import { normalizeQuizType, normalizeTrueFalse, quizTypesFor, regenerationMessage } from '@/app/lib/storyRules';
import { LISTENING_TYPE_LABELS, type ListeningInteractionDto, type QuizQuestionDto, type VocabularyItemDto } from '@/app/types/aiStory';
import type { CreatorDraft, CreatorResult, ManualLearningPackage, ManualListeningState } from '@/app/types/creator';
import { CreatorManualConfirmSection } from './CreatorContentCheck';
import { loadErrorText } from './ui';

type LearningTab = 'vocabulary' | 'quiz' | 'listening';

const ERRORS: Record<string, string> = {
  LISTENING_PLAN_INFEASIBLE: 'Truyện cần ít nhất 6 đoạn để tạo tương tác lúc nghe. Hãy quay lại bước 1 viết thêm rồi lưu bản mới.',
  STALE_STORY_VERSION: 'Nội dung vừa được lưu bản mới. Hãy tải lại bước này rồi tạo học liệu cho bản mới.',
  MANUAL_CONTENT_REQUIRED: 'Hãy viết và lưu nội dung truyện trước khi tạo học liệu.',
  LEARNING_ARTIFACT_NOT_ENABLED: 'Truyện này đang ở chế độ Chỉ đọc/nghe.',
  LISTENING_TYPE_NOT_IN_PLAN: 'Loại tương tác này không thuộc bộ của độ tuổi đã chọn.',
  INVALID_STORY_STATUS: 'Truyện không còn ở trạng thái bản nháp nên không sửa hoặc sinh thêm được.',
  QUIZ_TYPE_NOT_ALLOWED: 'Bé 6–8 tuổi chỉ dùng trắc nghiệm và đúng/sai.',
};
const errorText = (message: string) => Object.entries(ERRORS).find(([code]) => message.includes(code))?.[1] ?? regenerationMessage(message);
const typeLabel = (t: string) => LISTENING_TYPE_LABELS[t] ?? t;

/** Truyện có đủ đoạn để tạo bộ nghe không. Backend cũ chưa trả `canGenerate` thì khoá khi còn lời nhắn thiếu, như trước. */
export const canGenerateListening = (listening: ManualListeningState) => listening.canGenerate ?? !listening.shortfallReason;

export type LearningSequenceHandlers = {
  generateVocabulary: () => Promise<CreatorResult<ManualLearningPackage>>;
  generateQuiz: () => Promise<CreatorResult<ManualLearningPackage>>;
  generateListening: (type: string) => Promise<CreatorResult<ManualLearningPackage>>;
};

/** Sinh tuần tự các phần học liệu còn thiếu hoặc chưa đạt (Từ vựng → Câu hỏi → Tương tác khi nghe); dừng ngay ở lỗi đầu tiên. */
export async function generateManualLearningSequence(
  initial: ManualLearningPackage,
  versionId: number,
  handlers: LearningSequenceHandlers,
  onPackage: (pkg: ManualLearningPackage) => void,
  onProgress: (label: string) => void = () => {},
  cancelled: () => boolean = () => false,
): Promise<string | null> {
  let current = initial;
  const apply = (result: CreatorResult<ManualLearningPackage>, fallback: string): string | null => {
    if (cancelled()) return null;
    if (!result.ok || !result.data || result.data.versionId !== versionId)
      return errorText(result.message || fallback);
    current = result.data;
    onPackage(current);
    return null;
  };

  if (!current.vocabulary.valid) {
    onProgress('AI đang trích xuất từ vựng phù hợp độ tuổi…');
    const err = apply(await handlers.generateVocabulary(), 'Không tạo được từ vựng.');
    if (err || cancelled()) return err;
  }

  if (!current.quiz.valid) {
    onProgress('AI đang soạn câu hỏi đọc hiểu…');
    const err = apply(await handlers.generateQuiz(), 'Không tạo được câu hỏi đọc hiểu.');
    if (err || cancelled()) return err;
  }

  if (current.listening.required && !current.listening.complete) {
    if (!canGenerateListening(current.listening)) return current.listening.shortfallReason ?? ERRORS.LISTENING_PLAN_INFEASIBLE;
    const badTypes = new Set(current.listening.issues.map((i) => i.type).filter((t): t is string => !!t));
    const missingTypes = current.listening.plan
      .map((p) => p.type)
      .filter((t) => {
        const rows = current.listening.items.filter((i) => i.type === t);
        return rows.length === 0 || rows.some((i) => i.isStale) || badTypes.has(t);
      });
    for (const type of missingTypes) {
      if (cancelled()) return null;
      onProgress(`AI đang tạo tương tác: ${typeLabel(type)}…`);
      const err = apply(await handlers.generateListening(type), `Không sinh được ${typeLabel(type)}.`);
      if (err || cancelled()) return err;
    }
  }

  return null;
}

function StatusChip({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <span className={`pill ${ok ? 'ok' : 'wait'} cml-chip`}>
      {ok ? <Check className="ic" /> : <CircleAlert className="ic" />}
      <b>{label}:</b> {detail}
    </span>
  );
}

export default function CreatorManualLearningPanel({
  draft,
  disabled,
  missing,
  safetyPassed,
  onReadyChange,
  onWorkingChange,
  onConfirmed,
}: {
  draft: CreatorDraft;
  disabled: boolean;
  missing: string[];
  safetyPassed: boolean;
  onReadyChange: (ready: boolean) => void;
  onWorkingChange: (working: boolean) => void;
  onConfirmed: (status: string) => void;
}) {
  const versionId = draft.selectedVersionId;
  const confirmed = draft.status !== 'Draft';
  const [pkg, setPkg] = useState<ManualLearningPackage | null>(null);
  const [tab, setTab] = useState<LearningTab>('vocabulary');
  const [editing, setEditing] = useState<'vocabulary' | 'quiz' | null>(null);
  const [vocabDraft, setVocabDraft] = useState<VocabularyItemDto[]>([]);
  const [quizDraft, setQuizDraft] = useState<QuizQuestionDto[]>([]);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    onWorkingChange(!!busyLabel || confirmBusy);
    return () => onWorkingChange(false);
  }, [busyLabel, confirmBusy, onWorkingChange]);

  useEffect(() => {
    if (!versionId) {
      onReadyChange(false);
      return;
    }
    let active = true;
    setPkg(null);
    setEditing(null);
    setNote(null);
    setLoadError('');
    onReadyChange(false);
    void creatorService.learningPackage(draft.storyId).then((res) => {
      if (!active) return;
      if (res.ok && res.data?.versionId === versionId) {
        setPkg(res.data);
        onReadyChange(res.data.readyToConfirm);
      } else {
        setLoadError(errorText(loadErrorText(res, 'Không tải được gói học liệu.')));
      }
    });
    return () => { active = false; };
  }, [draft.storyId, versionId, loadAttempt, onReadyChange]);

  const applyPackage = (next: ManualLearningPackage) => {
    setPkg(next);
    onReadyChange(next.readyToConfirm);
  };

  const canMutate = !confirmed && !disabled && !busyLabel && !!versionId && safetyPassed;

  const runAction = async (label: string, call: () => Promise<CreatorResult<ManualLearningPackage>>, okText?: string) => {
    if (!canMutate) return;
    setBusyLabel(label);
    setNote(null);
    const res = await call();
    if (!mounted.current) return;
    setBusyLabel(null);
    void notifyCreatorQuotaChanged();
    if (res.ok && res.data && res.data.versionId === versionId) {
      applyPackage(res.data);
      setEditing(null);
      if (okText) setNote({ ok: true, text: okText });
    } else {
      setNote({ ok: false, text: errorText(res.message || 'Thao tác chưa thành công.') });
    }
  };

  const runGenerateAll = async () => {
    if (!canMutate || !pkg || !versionId) return;
    setBusyLabel('Đang chuẩn bị tạo gói học liệu…');
    setEditing(null);
    setNote(null);
    const err = await generateManualLearningSequence(
      pkg,
      versionId,
      {
        generateVocabulary: () => creatorService.generateManualVocabulary(draft.storyId),
        generateQuiz: () => creatorService.generateManualQuiz(draft.storyId),
        generateListening: (type) => creatorService.generateManualListening(draft.storyId, type),
      },
      (updated) => { if (mounted.current) applyPackage(updated); },
      (label) => { if (mounted.current) setBusyLabel(label); },
      () => !mounted.current,
    );
    if (!mounted.current) return;
    setBusyLabel(null);
    void notifyCreatorQuotaChanged();
    if (err) setNote({ ok: false, text: err });
    else setNote({ ok: true, text: 'AI đã tạo xong học liệu còn thiếu. Bạn hãy kiểm tra hoặc chỉnh sửa nếu cần trước khi chốt.' });
  };

  const startVocabEdit = () => {
    if (!pkg) return;
    setVocabDraft(pkg.vocabulary.items.map((v) => ({ ...v })));
    setEditing('vocabulary');
    setNote(null);
  };

  const saveVocabEdit = async () => {
    if (!canMutate || !versionId) return;
    if (vocabDraft.some((v) => !v.term.trim() || !v.definition.trim())) {
      setNote({ ok: false, text: 'Mỗi từ cần có cả từ và giải nghĩa.' });
      return;
    }
    await runAction('Đang lưu từ vựng…', () => creatorService.updateManualVocabulary(draft.storyId, versionId, vocabDraft), 'Đã lưu từ vựng.');
  };

  const startQuizEdit = () => {
    if (!pkg) return;
    setQuizDraft(pkg.quiz.items.map((q) => ({ ...q, choices: q.choices ? [...q.choices] : null })));
    setEditing('quiz');
    setNote(null);
  };

  const saveQuizEdit = async () => {
    if (!canMutate || !versionId) return;
    if (quizDraft.some((q) => !q.question.trim() || !q.correctAnswer?.trim())) {
      setNote({ ok: false, text: 'Mỗi câu hỏi cần có nội dung và đáp án đúng.' });
      return;
    }
    if (quizDraft.some((q) => normalizeQuizType(q.type) === 'MultipleChoice' && (q.choices ?? []).filter((c) => c.trim()).length < 2)) {
      setNote({ ok: false, text: 'Câu trắc nghiệm cần ít nhất 2 phương án.' });
      return;
    }
    const normalized = quizDraft.map((q) => ({
      ...q,
      type: normalizeQuizType(q.type) ?? q.type,
      correctAnswer: normalizeQuizType(q.type) === 'TrueFalse' ? (normalizeTrueFalse(q.correctAnswer) ?? q.correctAnswer) : q.correctAnswer,
      choices: q.choices?.filter((c) => c.trim()) ?? null,
    }));
    await runAction('Đang lưu câu hỏi…', () => creatorService.updateManualQuiz(draft.storyId, versionId, normalized), 'Đã lưu câu hỏi đọc hiểu.');
  };

  const quizTypes = quizTypesFor(draft.ageBand);
  const badListeningTypes = new Set(pkg?.listening.issues.map((i) => i.type).filter((t): t is string => !!t) ?? []);
  const listeningOfType = (type: string): ListeningInteractionDto[] =>
    pkg?.listening.items.filter((i) => i.type === type) ?? [];
  const listeningNeedsFix = (type: string) => {
    const items = listeningOfType(type);
    return items.length === 0 || items.some((i) => i.isStale) || badListeningTypes.has(type);
  };
  const missingListeningTypes = pkg?.listening.plan.map((p) => p.type).filter((t) => listeningNeedsFix(t)) ?? [];

  const blockingReason = !safetyPassed
    ? 'Hãy hoàn thành kiểm tra an toàn (An toàn) ở bước 2 trước khi tạo học liệu hoặc chốt nội dung.'
    : pkg && !pkg.readyToConfirm
      ? (pkg.blockingIssues[0] ?? 'Cần hoàn thiện Từ vựng, Câu hỏi đọc hiểu và Tương tác khi nghe.')
      : null;

  return (
    <section className="pa-card" aria-label="Học liệu AI cho truyện thủ công">
      <div className="pa-head">
        <h3><span className="pa-num">3</span>Gói học liệu AI</h3>
        <div className="pa-head-tools">
          <span className="pill draft">{pkg?.age ?? draft.age ?? 7} tuổi</span>
          <span className="pill draft">Mức đọc {pkg?.readingLevel ?? draft.readingLevel ?? 2}</span>
          {pkg && !confirmed && (
            <button type="button" className="btn btn-p" disabled={!canMutate || pkg.readyToConfirm} onClick={() => void runGenerateAll()}>
              <Sparkles className="ic" />{pkg.readyToConfirm ? 'Đã đủ học liệu' : 'AI tạo toàn bộ học liệu'}
            </button>
          )}
        </div>
      </div>


      {busyLabel && (
        <p className="fp-running" role="status">
          <Loader2 className="ic as-spin" />
          <span>{busyLabel}</span>
        </p>
      )}

      {note && <p className={`notice ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}

      {loadError && (
        <div className="notice err" role="alert" data-inline-notice>{loadError}{' '}
          <button type="button" className="btn btn-g" onClick={() => setLoadAttempt((n) => n + 1)}>Thử lại</button></div>
      )}

      {!pkg && !note && !loadError && <p className="sub">Đang tải gói học liệu…</p>}

      {pkg && (
        <>
          <div className="cml-checks">
            <StatusChip label="Từ vựng" ok={pkg.vocabulary.valid} detail={`${pkg.vocabulary.items.length} từ`} />
            <StatusChip label="Câu hỏi" ok={pkg.quiz.valid} detail={`${pkg.quiz.items.length} câu`} />
            <StatusChip
              label="Khi nghe"
              ok={!pkg.listening.required || pkg.listening.complete}
              detail={!pkg.listening.required ? 'Không áp dụng (< 2 đoạn)' : `${pkg.listening.items.length} mục`}
            />
          </div>

          {!confirmed && (pkg.vocabulary.items.length > 0 || pkg.quiz.items.length > 0) && (
            <p className="sub">Khi bạn sửa truyện, học liệu còn khớp được giữ lại. Hãy đọc lại từ vựng và câu hỏi trước khi chốt.</p>
          )}

          <div className="tabs cml-tabs" role="tablist" aria-label="Thành phần học liệu">
            <button type="button" role="tab" aria-selected={tab === 'vocabulary'} className={tab === 'vocabulary' ? 'on' : ''} onClick={() => { setTab('vocabulary'); setEditing(null); }}>
              Từ vựng <span className={`pill ${pkg.vocabulary.valid ? 'ok' : 'wait'}`}>{pkg.vocabulary.items.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === 'quiz'} className={tab === 'quiz' ? 'on' : ''} onClick={() => { setTab('quiz'); setEditing(null); }}>
              Câu hỏi đọc hiểu <span className={`pill ${pkg.quiz.valid ? 'ok' : 'wait'}`}>{pkg.quiz.items.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === 'listening'} className={tab === 'listening' ? 'on' : ''} onClick={() => { setTab('listening'); setEditing(null); }}>
              Tương tác khi nghe <span className={`pill ${!pkg.listening.required || pkg.listening.complete ? 'ok' : 'wait'}`}>{pkg.listening.items.length}</span>
            </button>
          </div>

          {tab === 'vocabulary' && (
            <div className="pa-step cml-panel">
              <div className="row">
                <h4 className="grow">Từ vựng ({pkg.vocabulary.items.length})</h4>
                {!confirmed && editing !== 'vocabulary' && (
                  <>
                    <RegenerateButton label={pkg.vocabulary.items.length > 0 ? 'AI tạo lại' : 'AI tạo từ vựng'} counter={pkg.vocabulary.valid ? pkg.vocabulary.regeneration : null}
                      disabled={!canMutate} onClick={() => void runAction('AI đang trích xuất từ vựng…', () => creatorService.generateManualVocabulary(draft.storyId), 'Đã tạo từ vựng bằng AI.')} />
                    <button type="button" className="btn btn-g" disabled={!canMutate} onClick={startVocabEdit}>
                      <PencilLine className="ic" />Chỉnh sửa thủ công
                    </button>
                  </>
                )}
              </div>
              {pkg.vocabulary.issue && <p className="notice warn" role="status" data-inline-notice>{pkg.vocabulary.issue}</p>}

              {editing === 'vocabulary' ? (
                <div className="cml-edit-wrap">
                  <div className="edit-list cml-edit-list">
                    {vocabDraft.map((v, i) => (
                      <div key={i} className="edit-item">
                        <div className="sec grow" style={{ gap: 6 }}>
                          <div className="row">
                            <input className="inp" value={v.term} onChange={(e) => setVocabDraft((list) => list.map((it, k) => (k === i ? { ...it, term: e.target.value } : it)))} placeholder="Từ (phải có trong truyện)" aria-label="Từ" style={{ maxWidth: 200 }} />
                            <input className="inp" value={v.definition} onChange={(e) => setVocabDraft((list) => list.map((it, k) => (k === i ? { ...it, definition: e.target.value } : it)))} placeholder="Giải nghĩa phù hợp độ tuổi" aria-label="Nghĩa" />
                          </div>
                          <VocabQuote quote={v.sourceQuote} term={v.term} />
                          <VocabDefHint definition={v.definition} />
                        </div>
                        <button type="button" className="btn btn-g" aria-label="Xoá từ" onClick={() => setVocabDraft((list) => list.filter((_, k) => k !== i))}><Trash2 className="ic" /></button>
                      </div>
                    ))}
                    {vocabDraft.length === 0 && <p className="sub">Chưa có từ nào.</p>}
                  </div>
                  <div className="row">
                    <button type="button" className="btn btn-s" onClick={() => setVocabDraft((list) => [...list, { term: '', definition: '' }])}><Plus className="ic" />Thêm từ</button>
                    <span className="grow" />
                    <button type="button" className="btn btn-g" onClick={() => setEditing(null)}><X className="ic" />Huỷ</button>
                    <button type="button" className="btn btn-p" disabled={!canMutate} onClick={() => void saveVocabEdit()}><Check className="ic" />Lưu từ vựng</button>
                  </div>
                </div>
              ) : (
                <ArtifactItems kind="vocabulary" items={pkg.vocabulary.items} />
              )}
            </div>
          )}

          {tab === 'quiz' && (
            <div className="pa-step cml-panel">
              <div className="row">
                <h4 className="grow">Câu hỏi đọc hiểu ({pkg.quiz.items.length})</h4>
                {!confirmed && editing !== 'quiz' && (
                  <>
                    <RegenerateButton label={pkg.quiz.items.length > 0 ? 'AI tạo lại' : 'AI tạo câu hỏi'} counter={pkg.quiz.valid ? pkg.quiz.regeneration : null}
                      disabled={!canMutate} onClick={() => void runAction('AI đang soạn câu hỏi đọc hiểu…', () => creatorService.generateManualQuiz(draft.storyId), 'Đã tạo câu hỏi đọc hiểu bằng AI.')} />
                    <button type="button" className="btn btn-g" disabled={!canMutate} onClick={startQuizEdit}>
                      <PencilLine className="ic" />Chỉnh sửa thủ công
                    </button>
                  </>
                )}
              </div>
              {pkg.quiz.issue && <p className="notice warn" role="status" data-inline-notice>{pkg.quiz.issue}</p>}

              {editing === 'quiz' ? (
                <div className="cml-edit-wrap">
                  <div className="edit-list cml-edit-list">
                    {quizDraft.map((q, i) => {
                      const normType = normalizeQuizType(q.type) ?? q.type;
                      return (
                        <div key={i} className="edit-item">
                          <div className="sec grow" style={{ gap: 6 }}>
                            <div className="row">
                              <select className="inp" style={{ width: 'auto' }} value={normType} aria-label="Loại câu hỏi" onChange={(e) => {
                                const nextType = e.target.value;
                                setQuizDraft((list) => list.map((it, k) => (k === i ? {
                                  ...it,
                                  type: nextType,
                                  choices: nextType === 'MultipleChoice' ? (it.choices?.length ? it.choices : ['', '', '']) : nextType === 'TrueFalse' ? ['Đúng', 'Sai'] : null,
                                } : it)));
                              }}>
                                {quizTypes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                              </select>
                              <input className="inp" value={q.question} onChange={(e) => setQuizDraft((list) => list.map((it, k) => (k === i ? { ...it, question: e.target.value } : it)))} placeholder="Nội dung câu hỏi" aria-label="Câu hỏi" />
                            </div>
                            {normType === 'MultipleChoice' && (
                              <div className="row" style={{ flexWrap: 'wrap' }}>
                                {(q.choices ?? []).map((c, k) => (
                                  <label key={k} className="row" style={{ gap: 4 }}>
                                    <input type="radio" name={`cml-ans-${i}`} checked={!!c && q.correctAnswer === c} onChange={() => setQuizDraft((list) => list.map((it, idx) => (idx === i ? { ...it, correctAnswer: c } : it)))} aria-label={`Đáp án đúng ${k + 1}`} />
                                    <input className="inp" style={{ width: 150 }} value={c} onChange={(e) => {
                                      const val = e.target.value;
                                      setQuizDraft((list) => list.map((it, idx) => {
                                        if (idx !== i) return it;
                                        const choices = [...(it.choices ?? [])];
                                        const wasRight = it.correctAnswer === choices[k];
                                        choices[k] = val;
                                        return { ...it, choices, ...(wasRight ? { correctAnswer: val } : {}) };
                                      }));
                                    }} placeholder={`Phương án ${k + 1}`} />
                                  </label>
                                ))}
                              </div>
                            )}
                            {normType === 'TrueFalse' && (
                              <div className="seg" style={{ maxWidth: 200 }}>
                                {([['true', 'Đúng'], ['false', 'Sai']] as const).map(([v, label]) => (
                                  <button type="button" key={v} className={normalizeTrueFalse(q.correctAnswer) === v ? 'on' : ''} onClick={() => setQuizDraft((list) => list.map((it, idx) => (idx === i ? { ...it, correctAnswer: v } : it)))}>{label}</button>
                                ))}
                              </div>
                            )}
                            {normType === 'ShortAnswer' && (
                              <input className="inp" value={q.correctAnswer ?? ''} onChange={(e) => setQuizDraft((list) => list.map((it, idx) => (idx === i ? { ...it, correctAnswer: e.target.value } : it)))} placeholder="Đáp án chấp nhận" aria-label="Đáp án" />
                            )}
                            <QuizHintField value={q.hint} onChange={(hint) => setQuizDraft((list) => list.map((it, idx) => (idx === i ? { ...it, hint } : it)))} />
                          </div>
                          <button type="button" className="btn btn-g" aria-label="Xoá câu hỏi" onClick={() => setQuizDraft((list) => list.filter((_, k) => k !== i))}><Trash2 className="ic" /></button>
                        </div>
                      );
                    })}
                    {quizDraft.length === 0 && <p className="sub">Chưa có câu hỏi nào.</p>}
                  </div>
                  {draft.ageBand === '6-8' && <p className="sub">Bé 6–8 tuổi chỉ dùng trắc nghiệm và đúng/sai.</p>}
                  <div className="row">
                    <button type="button" className="btn btn-s" onClick={() => setQuizDraft((list) => [...list, { type: quizTypes[0].id, question: '', correctAnswer: '', choices: quizTypes[0].id === 'MultipleChoice' ? ['', '', ''] : null }])}><Plus className="ic" />Thêm câu hỏi</button>
                    <span className="grow" />
                    <button type="button" className="btn btn-g" onClick={() => setEditing(null)}><X className="ic" />Huỷ</button>
                    <button type="button" className="btn btn-p" disabled={!canMutate} onClick={() => void saveQuizEdit()}><Check className="ic" />Lưu câu hỏi</button>
                  </div>
                </div>
              ) : (
                <ArtifactItems kind="quiz" items={pkg.quiz.items} />
              )}
            </div>
          )}

          {tab === 'listening' && (
            <div className="pa-step cml-panel">
              <div className="row">
                <h4 className="grow"><Headphones className="ic" />Tương tác khi nghe ({pkg.listening.age} tuổi)</h4>
                {!confirmed && pkg.listening.required && missingListeningTypes.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-s"
                    disabled={!canMutate || !canGenerateListening(pkg.listening)}
                    onClick={() => void runAction('AI đang tạo các tương tác còn thiếu…', async () => {
                      let last: CreatorResult<ManualLearningPackage> = { ok: true, status: 200, message: '', data: pkg };
                      for (const t of missingListeningTypes) {
                        setBusyLabel(`AI đang tạo tương tác: ${typeLabel(t)}…`);
                        last = await creatorService.generateManualListening(draft.storyId, t);
                        if (!last.ok || !last.data) return last;
                        if (mounted.current) applyPackage(last.data);
                      }
                      return last;
                    }, 'Đã sinh đủ bộ tương tác khi nghe.')}
                  >
                    <WandSparkles className="ic" />Sinh các loại còn thiếu ({missingListeningTypes.length})
                  </button>
                )}
              </div>

              {!pkg.listening.required ? (
                <p className="sub">Truyện hiện có ít hơn 2 đoạn nên chưa cần bộ tương tác khi nghe.</p>
              ) : (
                <>
                  {pkg.listening.shortfallReason && (
                    <p className="notice warn" role="status" data-inline-notice>{pkg.listening.shortfallReason}</p>
                  )}
                  <ol className="li-types">
                    {pkg.listening.plan.map((planItem) => {
                      const items = listeningOfType(planItem.type);
                      const needsFix = listeningNeedsFix(planItem.type);
                      const kind = planItem.type === 'Checkpoint' ? checkpointKindLabel(items[0]?.kind ?? null) : null;
                      return (
                        <li key={planItem.type} className={`li-type${needsFix ? ' bad' : ''}`}>
                          <div className="row li-type-h">
                            <b className="grow">{typeLabel(planItem.type)}</b>
                            {kind && <span className="pill draft">{kind}</span>}
                            <span className={`pill ${items.length > 0 && !needsFix ? 'ok' : 'wait'}`}>
                              {items.length > 0 ? (needsFix ? 'Cần sinh lại' : 'Đã tạo') : 'Chưa tạo'}
                            </span>
                            {!confirmed && (
                              <RegenerateButton
                                label={items.length > 0 ? 'Sinh lại' : 'Sinh'}
                                counter={needsFix ? null : pkg.listening.regenerations?.find((x) => x.type === planItem.type)}
                                disabled={!canMutate || !canGenerateListening(pkg.listening)}
                                onClick={() => void runAction(`AI đang tạo "${typeLabel(planItem.type)}"…`, () => creatorService.generateManualListening(draft.storyId, planItem.type))}
                              />
                            )}
                          </div>
                          {items.length === 0
                            ? <p className="sub">Chưa có nội dung. Bấm “Sinh” để AI tạo từ truyện bạn đã viết.</p>
                            : items.map((it) => <ListeningItemDetails key={it.id} item={it} />)}
                        </li>
                      );
                    })}
                  </ol>
                </>
              )}
            </div>
          )}
        </>
      )}

      <CreatorManualConfirmSection
        embedded
        draft={draft}
        disabled={disabled || !!busyLabel || editing !== null}
        missing={missing}
        safetyPassed={safetyPassed}
        readyToConfirm={!!pkg?.readyToConfirm}
        blockingReason={blockingReason}
        onWorkingChange={setConfirmBusy}
        onConfirmed={onConfirmed}
      />
    </section>
  );
}
