"use client";

import { Check, WandSparkles } from "lucide-react";
import { normalizeQuizType, normalizeTrueFalse, quizAnswerText } from "@/app/lib/storyRules";
import type { QuizQuestionDto, RegenerationCounter, ReviewArtifact, VocabularyItemDto } from "@/app/types/aiStory";
import { splitQuoteByTerm, vocabularyDefinitionHint } from "./vocabularyReviewHints";

export type ArtifactKind = Exclude<ReviewArtifact, "story">;

export const ARTIFACT_LABEL: Record<ArtifactKind, string> = {
  vocabulary: "Từ vựng",
  quiz: "Câu hỏi đọc hiểu",
};

const QUIZ_TYPE: Record<string, string> = {
  MultipleChoice: "Trắc nghiệm",
  TrueFalse: "Đúng / Sai",
  ShortAnswer: "Trả lời ngắn",
};

/** Nút AI sinh lại một phần học liệu, kèm số lần còn lại. Không có bộ đếm (backend cũ, hoặc lần này miễn phí) thì chỉ là nút thường. */
export function RegenerateButton({ label, counter, disabled, title, onClick }: {
  label: string; counter?: RegenerationCounter | null; disabled: boolean; title?: string; onClick: () => void;
}) {
  const exhausted = counter?.remaining === 0;
  return (
    <>
      <button type="button" className="btn btn-s" disabled={disabled || exhausted} title={title} onClick={onClick}>
        <WandSparkles className="ic" />{counter ? `${label} (còn ${counter.remaining})` : label}
      </button>
      {exhausted && <small className="sub">Đã hết lần sinh lại phần này.</small>}
    </>
  );
}

/** Nhãn cho mục học liệu chép từ bản trước khi sửa chữ mà đoạn truyện liên quan đã bị sửa. */
export function NeedsReviewPill({ on }: { on?: boolean }) {
  // Style riêng: thẻ từ vựng (.voc-i span) biến mọi span thành khối chữ xám.
  return on ? <span className="pill flag" style={{ display: "inline-flex", width: "fit-content", color: "var(--danger)", marginTop: 4 }} title="Đoạn truyện liên quan đã được sửa. Hãy sửa lại hoặc xoá mục này.">Cần xem lại</span> : null;
}

export function VocabQuote({ quote, term, label }: { quote?: string | null; term: string; label?: string }) {
  const clean = quote?.trim();
  if (!clean) return null;
  const parts = splitQuoteByTerm(clean, term);
  return (
    <p className="voc-quote">
      {label && <strong className="voc-quote-label">{label}: </strong>}
      {parts ? <>“{parts.before}<mark className="voc-quote-term">{parts.match}</mark>{parts.after}”</> : <>“{clean}”</>}
    </p>
  );
}

export function VocabDefHint({ definition }: { definition: string }) {
  const hint = vocabularyDefinitionHint(definition);
  if (!hint?.tooLong) return null;
  return <p className="voc-hint" role="note">{hint.message}</p>;
}

const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Ô sửa gợi ý của một câu đố, dùng chung cho phụ huynh và nhà sáng tạo. */
export function QuizHintField({ value, onChange }: { value?: string | null; onChange: (hint: string) => void }) {
  return (
    <label className="field"><span className="lbl">Gợi ý cho bé</span>
      <input className="inp" maxLength={300} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="Ví dụ: Bé nhớ lại lúc Thỏ ra vườn nhé" />
      <span className="hint">Bé thấy sau khi trả lời chưa đúng. Đừng ghi đáp án vào đây, nếu có thì gợi ý sẽ không hiện.</span></label>
  );
}

/** Danh sách học liệu chỉ đọc; dùng cho tab học liệu và cho thẻ đề xuất của AI. */
export function ArtifactItems({ kind, items, vocabularyActions }: { kind: ArtifactKind; items: unknown[]; vocabularyActions?: (item: VocabularyItemDto, index: number) => React.ReactNode }) {
  if (items.length === 0) return <p className="sub">Chưa có mục nào.</p>;
  if (kind === "vocabulary") {
    return (
      <div className="art-list">
        {(items as VocabularyItemDto[]).map((v, i) => (
          <div key={v.id ?? `${v.term}-${i}`} className="voc-i">
            <div className="grow"><b>{v.term}</b><span>{v.definition}</span><VocabQuote quote={v.sourceQuote} term={v.term} /><VocabDefHint definition={v.definition} /><NeedsReviewPill on={v.needsReview} /></div>
            {vocabularyActions?.(v, i)}
          </div>
        ))}
      </div>
    );
  }
  return (
    <ol className="art-list quiz-list">
      {(items as QuizQuestionDto[]).map((q, i) => (
        <li key={q.id ?? i}>
          <div className="row"><b className="grow">{q.question}</b><NeedsReviewPill on={q.needsReview} /><span className="pill draft">{QUIZ_TYPE[normalizeQuizType(q.type) ?? ""] ?? q.type}</span></div>
          {q.choices && q.choices.length > 0 ? (
            <ul className="choices">
              {q.choices.map((c, j) => { const right = normalizeQuizType(q.type) === "TrueFalse" ? normalizeTrueFalse(q.correctAnswer) !== null && normalizeTrueFalse(c) === normalizeTrueFalse(q.correctAnswer) : same(c, q.correctAnswer); return <li key={j} className={right ? "right" : ""}>{right && <Check />}{c}</li>; })}
            </ul>
          ) : q.correctAnswer && <p className="sub">Đáp án: {quizAnswerText(q.correctAnswer)}</p>}
          {q.hint?.trim() && <p className="sub">Gợi ý cho bé: {q.hint}</p>}
        </li>
      ))}
    </ol>
  );
}
