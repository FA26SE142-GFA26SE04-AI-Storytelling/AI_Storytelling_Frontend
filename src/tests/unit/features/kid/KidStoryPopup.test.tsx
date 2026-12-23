import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidAfterReading, { KidLesson } from "@/app/features/kid/KidAfterReading";
import { feedbackOf, QuizFeedback } from "@/app/features/kid/KidQuiz";
import KidStoryPopup from "@/app/features/kid/KidStoryPopup";
import type { ChildStory, QuizAnswerResult, ReadingCompleted } from "@/app/types/childReading";

const baseStory: ChildStory = {
  storyId: 1,
  title: "Chú ếch",
  coverImageUrl: null,
  description: null,
  source: "x",
};

describe("KidStoryPopup", () => {
  it("hiện Đọc từ đầu và Đọc tiếp khi đang đọc dở, không hiện Đọc truyện", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: true,
          lastPage: 3,
          totalPages: 8,
          completionPercent: 60,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain("Đọc từ đầu");
    expect(html).toContain("Đọc tiếp");
    expect(html).not.toContain("Đọc truyện");
  });

  it("chỉ hiện Đọc truyện và không có progressbar khi chưa đọc và completionPercent là null", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: false,
          completionPercent: null,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain("Đọc truyện");
    expect(html).not.toContain("Đọc từ đầu");
    expect(html).not.toContain('role="progressbar"');
  });

  it("hiện progressbar với aria-valuenow 40 khi completionPercent là 40", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: false,
          completionPercent: 40,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="40"');
  });
});

describe("Trang bài học sau khi đọc", () => {
  const completed = { sessionId: 1, expGained: 0, newBadges: [] } as unknown as ReadingCompleted;
  const after = (lessonMessage?: string | null) => renderToStaticMarkup(<KidAfterReading token="t" completed={completed} lessonMessage={lessonMessage} />);
  const lesson = (heard: boolean, at: number | null = null) => renderToStaticMarkup(
    <KidLesson text="Cáo nhỏ đã chia bánh." at={at} speaking={!heard} heard={heard} onReplay={() => {}} onNext={() => {}} />);

  it("đứng đầu popup và khoá nút sang trang khi bé chưa nghe xong", () => {
    const html = after("Cáo nhỏ đã chia bánh.");
    expect(html).toMatch(/<li class="on" aria-current="step"><span class="sr-only">Bài học từ truyện/);
    expect(html).toContain("Bước 1 trên 8");
    expect(html).toMatch(/aria-label="Phần sau"[^>]*disabled=""/);
  });

  it("không có lời nhắn thì vào thẳng trang cảm nhận", () => {
    for (const message of [undefined, null, "  "]) {
      const html = after(message);
      expect(html).not.toContain("Bài học từ truyện");
      expect(html).toContain("Bước 1 trên 7");
      expect(html).not.toMatch(/aria-label="Phần sau"[^>]*disabled=""/);
    }
  });

  it("nghe xong thì mở nút Tiếp theo; chữ đang đọc được tô", () => {
    expect(lesson(false)).toMatch(/<button[^>]*disabled=""[^>]*>Tiếp theo/);
    expect(lesson(true)).not.toContain('disabled=""');
    expect(lesson(false, 4)).toContain("Cáo <mark>nhỏ</mark> đã chia bánh.");
  });
});

describe("Gợi ý câu đố", () => {
  const answer = (extra: Partial<QuizAnswerResult>): QuizAnswerResult => ({
    quizItemId: 1, isCorrect: false, feedback: "Chưa khớp rồi. Bé thử nghe lại đoạn truyện nhé!", expGained: 0, newBadges: [],
    runCompleted: false, currentPercent: 0, bestPercent: null, ...extra });

  it("trả lời chưa đúng thì hiện và đọc gợi ý; chưa có gợi ý thì dùng câu nhắc chung", () => {
    expect(renderToStaticMarkup(<QuizFeedback answer={answer({ hint: "Bé nhớ lúc Thỏ ra vườn nhé." })} />)).toContain("Gợi ý: Bé nhớ lúc Thỏ ra vườn nhé.");
    for (const hint of [undefined, null, " "]) expect(feedbackOf(answer({ hint }))).toBe("Chưa khớp rồi. Bé thử nghe lại đoạn truyện nhé!");
  });

  it("trả lời đúng thì chỉ khen", () => {
    expect(feedbackOf(answer({ isCorrect: true, feedback: "Giỏi quá!", hint: "Bé nhớ lại nhé." }))).toBe("Giỏi quá!");
  });
});
