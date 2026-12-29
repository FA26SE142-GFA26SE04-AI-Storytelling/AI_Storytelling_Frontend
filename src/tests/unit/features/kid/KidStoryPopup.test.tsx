import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidAfterReading, { afterPages, afterTitle, KidLesson, lessonCharAt, lessonSpeech, TITLE_CLIPS } from "@/app/features/kid/KidAfterReading";
import { feedbackClips, feedbackOf, questionClips, QuizFeedback } from "@/app/features/kid/KidQuiz";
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
  const lesson = (at: number | null) => renderToStaticMarkup(
    <KidLesson text="Cáo nhỏ đã chia bánh." at={at} speaking onReplay={() => {}} onNext={() => {}} />);

  it("đứng đầu popup và cho bé sang trang ngay, không bắt nghe hết", () => {
    const html = after("Cáo nhỏ đã chia bánh.");
    expect(html).toMatch(/<li class="on" aria-current="step"><span class="sr-only">Bài học từ truyện/);
    expect(html).toContain("Bước 1 trên 6");
    expect(html).not.toMatch(/aria-label="Phần sau"[^>]*disabled=""/);
  });

  it("không có lời nhắn thì vào thẳng trang kể lại", () => {
    for (const message of [undefined, null, "  "]) {
      const html = after(message);
      expect(html).not.toContain("Bài học từ truyện");
      expect(html).toContain("Bước 1 trên 5");
      expect(html).not.toMatch(/aria-label="Phần sau"[^>]*disabled=""/);
    }
  });

  it("đang đọc vẫn bấm được Tiếp theo; chữ đang đọc được tô", () => {
    expect(lesson(null)).not.toContain('disabled=""');
    expect(lesson(4)).toContain("Cáo <mark>nhỏ</mark> đã chia bánh.");
  });

  it("giọng máy tự nói câu mở đầu và không tô lệch chữ; file thu sẵn đã có câu đó", () => {
    const text = "Cáo nhỏ đã chia bánh.";
    const spoken = lessonSpeech(text, false);
    expect(spoken).toBe("Bài học từ truyện. Cáo nhỏ đã chia bánh.");
    expect(lessonCharAt(spoken.indexOf("học"), false)).toBeNull();
    expect(lessonCharAt(spoken.indexOf("nhỏ"), false)).toBe(text.indexOf("nhỏ"));
    expect(lessonSpeech(text, true)).toBe(text);
    expect(lessonCharAt(4, true)).toBe(4);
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

describe("giọng đọc câu đố", () => {
  const question = {
    quizItemId: 1, type: "MultipleChoice", question: "Thỏ ra đâu?", choices: ["Vườn", "Sông"],
    questionAudioUrl: "q.mp3", choiceAudios: [{ index: 0, audioUrl: "vuon.mp3" }, { index: 1, audioUrl: "song.mp3" }],
  };
  const answer = { quizItemId: 1, isCorrect: false, feedback: "Chưa khớp rồi.", feedbackAudioUrl: "f.mp3", expGained: 0, newBadges: [], runCompleted: false, currentPercent: 0, bestPercent: null };

  it("đọc đáp án theo thứ tự đang hiện sau khi xáo", () => {
    expect(questionClips(question, ["Sông", "Vườn"])).toEqual(["q.mp3", "song.mp3", "vuon.mp3"]);
    expect(questionClips({ ...question, choices: [], choiceAudios: [] }, [])).toEqual(["q.mp3"]);
  });

  it("thiếu một file thì không dùng file nào để tránh trộn hai giọng", () => {
    expect(questionClips({ ...question, choiceAudios: [question.choiceAudios[0]] }, ["Sông", "Vườn"])).toBeNull();
    expect(questionClips({ ...question, questionAudioUrl: null }, question.choices)).toBeNull();
  });

  it("có gợi ý thì đọc gợi ý, chưa có file gợi ý thì không đọc nhầm lời khác", () => {
    expect(feedbackClips(answer)).toEqual(["f.mp3"]);
    expect(feedbackClips({ ...answer, hint: "Nhớ nơi trồng rau.", hintAudioUrl: "h.mp3" })).toEqual(["h.mp3"]);
    expect(feedbackClips({ ...answer, hint: "Nhớ nơi trồng rau." })).toBeNull();
  });

  it("mỗi câu hỏi cố định có đúng một file thu sẵn", () => {
    for (const page of afterPages({ voice: true, reflection: true, quiz: true })) expect(TITLE_CLIPS[afterTitle(page, false)], page).toBeTruthy();
    for (const url of [...Object.values(TITLE_CLIPS), "/audio/after-reading/quiz-done.wav"]) expect(existsSync(`public${url}`), url).toBe(true);
  });
});
