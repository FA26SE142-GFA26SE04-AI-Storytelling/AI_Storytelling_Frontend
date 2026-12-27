"use client";

import { CircleHelp, Headphones, Sparkles } from "lucide-react";
import { ArtifactItems } from "@/app/features/review/ArtifactList";
import ListeningItemDetails from "@/app/features/review/ListeningItemDetails";
import { LISTENING_TYPE_LABELS, type ListeningInteractionDto, type QuizQuestionDto } from "@/app/types/aiStory";
import { useRiseIn } from "@/app/lib/motion";
import "@/app/styles/features/review/review.css";

export function PreviewAgeChips({ ages, age, onChange }: { ages: number[]; age: number | null; onChange: (age: number) => void }) {
  if (ages.length <= 1) return null;
  return (
    <div className="preview-age-chips" role="group" aria-label="Chọn tuổi">
      {ages.map((a) => (
        <button
          key={a}
          type="button"
          className="btn btn-s"
          aria-pressed={age === a}
          onClick={() => onChange(a)}
        >
          {a} tuổi
        </button>
      ))}
    </div>
  );
}

export function PreviewLearningCards({ items }: { items: ListeningInteractionDto[] }) {
  const ref = useRiseIn<HTMLDivElement>(".preview-learning", [items]);
  if (!items || items.length === 0) return null;

  return (
    <div ref={ref} className="preview-learning-list">
      {items.map((item, index) => (
        <section key={item.id ?? index} className="preview-learning">
          <header className="preview-learning-head">
            <Headphones className="ic" aria-hidden="true" />
            <b>Tương tác: {LISTENING_TYPE_LABELS[item.type] ?? item.type}</b>
          </header>
          <div className="preview-learning-body">
            <ListeningItemDetails item={item} />
          </div>
        </section>
      ))}
    </div>
  );
}

/** Đoạn bé nghe ngay sau khi đọc xong, trước phần cảm xúc và câu đố. */
export function PreviewLessonPage({ text }: { text: string }) {
  return (
    <section className="preview-quiz">
      <h3 className="display preview-quiz-title">
        <Sparkles className="ic" aria-hidden="true" /> Bài học cho bé
      </h3>
      <p className="sub" style={{ margin: 0 }}>Bé nghe đoạn này ngay sau khi đọc xong, trước phần cảm xúc và câu đố.</p>
      <p className="preview-lesson-text">{text}</p>
    </section>
  );
}

export function PreviewQuizPage({ questions }: { questions: QuizQuestionDto[] }) {
  const ref = useRiseIn<HTMLElement>(".quiz-list > li", [questions]);
  return (
    <section ref={ref} className="preview-quiz">
      <h3 className="display preview-quiz-title">
        <CircleHelp className="ic" aria-hidden="true" /> Câu đố cuối truyện
      </h3>
      <ArtifactItems kind="quiz" items={questions} />
    </section>
  );
}
