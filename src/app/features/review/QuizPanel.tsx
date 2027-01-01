"use client";

import { useEffect, useRef, useState } from "react";
import { CircleHelp, PencilLine, Plus, Trash2, X } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import type { QuizTypeId } from "@/app/lib/storyRules";
import type { QuizQuestionDto, RegenerationCounter, StoryReviewDto } from "@/app/types/aiStory";
import { ArtifactItems, QuizHintField, RegenerateButton } from "./ArtifactList";
import { StoryView } from "./StoryTab";
import type { StorySelection } from "@/app/features/story-workflow/storySelection";
import { deleteQuizMessage, MAX_CHOICES, MIN_CHOICES, QUIZ_TYPE_GUIDE, QUIZ_TYPE_OPTIONS, quizDraftChanged, quizDraftOf, quizDraftProblem, quizFromDraft, quizMissing, quizTypeCounts, savedQuote, type QuizDraft } from "@/app/features/story-workflow/quizDraft";

type Props = {
  story: StoryReviewDto;
  items: QuizQuestionDto[];
  busy: boolean;
  disabled: boolean;
  error: string | null;
  save: (items: QuizQuestionDto[], onSaved: () => void) => Promise<void>;
  regenerate: () => void;
  regeneration?: RegenerationCounter | null;
};

/** Truyện để đọc ngay trong lúc viết câu hỏi, thêm từ vựng hoặc sửa hoạt động khi nghe; chọn được một đoạn làm căn cứ. */
export function StorySource({ story, quote, busy, hint, selectable = true, onPick }: { story: StoryReviewDto; quote: string; busy: boolean; hint: string; selectable?: boolean; onPick: (quote: string, at: StorySelection | null) => void }) {
  const textRef = useRef<HTMLDivElement>(null);
  // Mở mục cũ thì cuộn tới đoạn căn cứ của nó; chỉ làm một lần để không giật khi đang gõ.
  useEffect(() => {
    const box = textRef.current, hit = box?.querySelector<HTMLElement>("p.picked");
    if (box && hit) box.scrollTop += hit.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
  }, []);
  // Máy chủ lấy chỗ xuất hiện đầu tiên của đoạn, nên tô đúng chỗ đó.
  const start = quote ? story.content.indexOf(quote) : -1;
  return (
    <section className="quiz-source" aria-label="Nội dung truyện">
      <b className="display">{story.title}</b>
      <p className="hint">{hint}</p>
      <div ref={textRef} className="quiz-source-text" tabIndex={0}>
        <StoryView story={story} selectable={selectable && !busy} showSafetyWarnings={false} selection={start >= 0 ? { start, endExclusive: start + quote.length, text: quote } : null} onSelect={(s) => onPick(s?.text ?? "", s)} />
      </div>
    </section>
  );
}

/** Tab "Câu hỏi đọc hiểu" khi còn sửa được: thêm, sửa, xoá từng câu ngay trên danh sách. */
export default function QuizPanel({ story, items, busy, disabled, error, save, regenerate, regeneration }: Props) {
  const [draft, setDraft] = useState<QuizDraft | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [guide, setGuide] = useState(false);
  const missing = quizMissing(items);
  const original = draft ? items[draft.index] : undefined;
  const problem = draft && quizDraftProblem(draft, items);
  // Câu "Cần xem lại" lưu được ngay: lưu là xác nhận câu đang hiện vẫn đúng.
  const dirty = !!draft && (quizDraftChanged(draft, items) || !!original?.needsReview);

  const open = (index: number) => { setSubmitted(false); setDraft(quizDraftOf(items, index)); };
  const close = () => setDraft(null);
  const edit = (change: Partial<QuizDraft>) => { setSubmitted(false); setDraft((d) => d && { ...d, ...change }); };
  const remove = async (index: number) => {
    if (await confirmDialog(deleteQuizMessage(items, index))) await save(items.filter((_, i) => i !== index), close);
  };
  const removeChoice = (d: QuizDraft, at: number) => edit({
    choices: d.choices.filter((_, i) => i !== at),
    right: d.right === at ? -1 : d.right > at ? d.right - 1 : d.right,
  });

  return (
    <article className="sheet quiz-panel">
      <div className="row">
        <h3 className="display grow" style={{ margin: 0 }}>Câu hỏi đọc hiểu</h3>
        <button type="button" className="btn btn-s" aria-label="Thêm câu hỏi" disabled={disabled} onClick={() => open(-1)}><Plus className="ic" />Thêm câu hỏi</button>
        {items.length > 0 && <RegenerateButton label="Sinh lại bằng AI" counter={regeneration} disabled={disabled} onClick={regenerate} />}
      </div>
      <div className="quiz-guide">
        <div className="row">
          {quizTypeCounts(items).map((t) => <span key={t.id} className={`pill ${t.count > 0 ? "ok" : "wait"}`}>{t.label} {t.count}</span>)}
          <button type="button" className="quiz-guide-toggle" aria-label="Cách tạo câu hỏi" aria-expanded={guide} aria-controls="quiz-guide" onClick={() => setGuide((open) => !open)}><CircleHelp className="ic" aria-hidden />Cách tạo câu hỏi</button>
        </div>
        <p className="sub" role="status">{missing.length > 0 ? `Để duyệt được truyện, còn cần: ${missing.join("; ")}.` : "Đã đủ số câu và đủ ba dạng."}</p>
        {guide && <ul id="quiz-guide">
          {QUIZ_TYPE_OPTIONS.map((t) => <li key={t.id}><b>{t.label}</b><span>{QUIZ_TYPE_GUIDE[t.id].how}</span><span className="sub">Ví dụ: {QUIZ_TYPE_GUIDE[t.id].example}</span></li>)}
          <li><b>Trước khi lưu</b><span>Đối chiếu đáp án với truyện, vì hệ thống không kiểm phần này. Câu hỏi không được trùng câu đã có.</span></li>
        </ul>}
      </div>
      <ArtifactItems kind="quiz" items={items} quizActions={(_, i) => (
        <span className="quiz-acts">
          <button type="button" className="btn btn-g" disabled={disabled} aria-label={`Sửa câu hỏi ${i + 1}`} onClick={() => open(i)}><PencilLine className="ic" />Sửa</button>
          <button type="button" className="btn btn-no" disabled={disabled} aria-label={`Xóa câu hỏi ${i + 1}`} onClick={() => void remove(i)}><Trash2 className="ic" />Xóa</button>
        </span>
      )} />
      {draft && <Dialog title={original ? "Sửa câu hỏi" : "Thêm câu hỏi"} onClose={() => { if (!busy) close(); }} closeOnBackdrop={false} className="quiz-dlg">
        <div className="quiz-compose">
        <StorySource key={draft.index} story={story} quote={draft.quote} busy={busy} hint="Chạm vào một đoạn, hoặc bôi đen vài câu, để lấy làm căn cứ cho câu hỏi." onPick={(quote) => edit({ quote: quote || savedQuote(original) })} />
        <form className="vocab-form" onSubmit={(event) => {
          event.preventDefault();
          if (disabled || problem || !dirty) return;
          setSubmitted(true);
          const next = quizFromDraft(draft, original);
          void save(original ? items.map((item, i) => (i === draft.index ? next : item)) : [...items, next], close);
        }}>
          <label className="field"><span className="lbl">Dạng câu hỏi</span>
            <select className="inp" aria-label="Dạng câu hỏi" disabled={busy} value={draft.type}
              onChange={(e) => edit({ type: e.target.value as QuizTypeId, answer: "" })}>
              {QUIZ_TYPE_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <span className="hint">{QUIZ_TYPE_GUIDE[draft.type].how} Ví dụ: {QUIZ_TYPE_GUIDE[draft.type].example}</span>
          </label>
          <label className="field"><span className="lbl">Câu hỏi</span>
            <textarea className="inp" rows={2} aria-label="Câu hỏi" disabled={busy} value={draft.question} onChange={(e) => edit({ question: e.target.value })} />
          </label>
          {draft.type === "MultipleChoice" && (
            <fieldset className="quiz-choices" disabled={busy}>
              <legend className="lbl">Phương án (chọn ô tròn ở đáp án đúng)</legend>
              {draft.choices.map((choice, i) => (
                <div key={i} className="quiz-choice">
                  <input type="radio" name="quiz-right" checked={draft.right === i} aria-label={`Phương án ${i + 1} là đáp án đúng`} onChange={() => edit({ right: i })} />
                  <input className="inp" aria-label={`Phương án ${i + 1}`} placeholder={`Phương án ${i + 1}`} value={choice}
                    onChange={(e) => edit({ choices: draft.choices.map((c, k) => (k === i ? e.target.value : c)) })} />
                  <button type="button" className="btn btn-g" aria-label={`Xóa phương án ${i + 1}`} disabled={draft.choices.length <= MIN_CHOICES} onClick={() => removeChoice(draft, i)}><X className="ic" /></button>
                </div>
              ))}
              {draft.choices.length < MAX_CHOICES && <button type="button" className="btn btn-s" aria-label="Thêm phương án" onClick={() => edit({ choices: [...draft.choices, ""] })}><Plus className="ic" />Thêm phương án</button>}
            </fieldset>
          )}
          {draft.type === "TrueFalse" && (
            <div className="field"><span className="lbl">Đáp án đúng</span>
              <div className="seg" style={{ maxWidth: 200 }}>
                {([["true", "Đúng"], ["false", "Sai"]] as const).map(([value, label]) => (
                  <button key={value} type="button" className={draft.answer === value ? "on" : ""} aria-pressed={draft.answer === value} disabled={busy} onClick={() => edit({ answer: value })}>{label}</button>
                ))}
              </div>
            </div>
          )}
          {draft.type === "ShortAnswer" && (
            <label className="field"><span className="lbl">Đáp án đúng</span>
              <textarea className="inp" rows={2} aria-label="Đáp án" disabled={busy} value={draft.answer} onChange={(e) => edit({ answer: e.target.value })} />
              <span className="hint">Nên ghi thật ngắn. Có nhiều cách trả lời đúng thì cách nhau bằng dấu |, ví dụ: bút màu | hộp bút màu. Bé cần viết trọn một đáp án, thiếu dấu hoặc khác chữ hoa vẫn được tính đúng.</span>
            </label>
          )}
          <QuizHintField value={draft.hint} onChange={(hint) => edit({ hint })} />
          <div className="field"><span className="lbl">Đoạn làm căn cứ</span>
            {draft.quote
              ? <blockquote className="excerpt">“{draft.quote.length > 160 ? `${draft.quote.slice(0, 160)}…` : draft.quote}”</blockquote>
              : <span className="hint">Chưa chọn đoạn nào (không bắt buộc). Nếu chọn, sau này đoạn đó bị sửa thì câu hỏi sẽ báo “Cần xem lại”.</span>}
          </div>
          {problem && <div className="sub" role="status">{problem}</div>}
          {submitted && error && <div className="notice err" role="alert" data-inline-notice>{error}</div>}
          <div className="row">
            <button type="button" className="btn btn-g" disabled={busy} onClick={close}>Hủy</button>
            <button type="submit" className="btn btn-p" disabled={disabled || !dirty || !!problem}>{busy ? "Đang lưu…" : "Lưu"}</button>
          </div>
        </form>
        </div>
      </Dialog>}
    </article>
  );
}
