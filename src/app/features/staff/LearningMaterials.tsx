import type { ReactNode } from 'react';
import { isQuizAnswer, quizAnswerText } from '@/app/lib/storyRules';

type Quiz = { id?: number | null; question: string; correctAnswer?: string | null; hint?: string | null; choices?: string | string[] | null };
type Props = {
  vocabulary: { id?: number | null; term: string; definition: string }[];
  quizzes: Quiz[];
  /** Nội dung thêm dưới từng mục có mã (ví dụ nút Đánh dấu lỗi của Moderator). */
  vocabularyExtra?: (id: number, term: string) => ReactNode;
  quizExtra?: (id: number, no: number) => ReactNode;
};

/** Lựa chọn của câu đố có thể là mảng hoặc chuỗi JSON; không đọc được thì bỏ qua. */
function choiceList(choices: Quiz['choices']): string[] {
  if (!choices) return [];
  if (Array.isArray(choices)) return choices;
  try { const v = JSON.parse(choices); if (Array.isArray(v)) return v.map(String); } catch { /* chuỗi thường */ }
  return choices.split('|').map(x => x.trim()).filter(Boolean);
}

/** Học liệu của truyện, luôn đủ hai mục có tiêu đề (từ vựng, câu đố); mục trống ghi rõ "Chưa có". */
export default function LearningMaterials({ vocabulary, quizzes, vocabularyExtra, quizExtra }: Props) {
  return <div className="st-learn">
    <section><b className="st-learn-title">Từ vựng ({vocabulary.length})</b>
      {vocabulary.length ? <div className="st-learn-vocab">{vocabulary.map((v, i) => <div className="st-learn-vitem" key={i}><b>{v.term}</b><span>{v.definition}</span>{v.id != null && vocabularyExtra?.(v.id, v.term)}</div>)}</div> : <p className="sub">Chưa có từ vựng.</p>}
    </section>
    <section><b className="st-learn-title">Câu đố ({quizzes.length})</b>
      {quizzes.length ? quizzes.map((q, i) => { const choices = choiceList(q.choices); return <div className="st-learn-item" key={i}>
        <p><b>{i + 1}. {q.question}</b></p>
        {choices.length > 0 && <ul>{choices.map((c, j) => <li key={j} className={isQuizAnswer(c, q.correctAnswer) ? 'ok' : ''}>{c}</li>)}</ul>}
        {q.correctAnswer && <small>Đáp án đúng: <b>{quizAnswerText(q.correctAnswer)}</b></small>}
        {q.hint?.trim() && <small>Gợi ý cho bé: {q.hint}</small>}
        {q.id != null && quizExtra?.(q.id, i + 1)}
      </div>; }) : <p className="sub">Chưa có câu đố.</p>}
    </section>
  </div>;
}
