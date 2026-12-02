import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidInteraction from "@/app/features/kid/KidInteraction";
import { putCard, regrade, toPlacements } from "@/app/features/kid/interaction/Age10Board";
import { logicPuzzle } from "@/app/features/kid/interaction/Age10Puzzle";
import type { ReadingInteraction } from "@/app/types/childReading";

const base: ReadingInteraction = {
  id: 1, type: "LogicPuzzle", kind: null, prompt: "Ai cao hơn?", instruction: "Hãy chọn nhé", characterName: null, modelSentence: null, modelAudioUrl: null,
  maskedSentence: null, hint: null, waitFeedback: null, revealSceneIndex: null, audioUrls: {}, options: [],
};
const render = (q: Partial<ReadingInteraction>) =>
  renderToStaticMarkup(<KidInteraction interaction={{ ...base, ...q }} busy={false} onSubmit={async () => null} onContinue={() => {}} onReplay={() => {}} />);
const card = (id: number, text: string) => ({ id, text });

describe("tuổi 10: xếp thẻ (Age10Board)", () => {
  it("puts a card into a slot; single slot pushes the old card back, a locked card or slot never changes", () => {
    expect(putCard({}, 5, "slot:1", [], true)).toEqual({ 5: "slot:1" });
    expect(putCard({ 5: "slot:1" }, 6, "slot:1", [], true)).toEqual({ 6: "slot:1" });
    expect(putCard({ 5: "slot:1" }, 6, "slot:1", [5], true)).toEqual({ 5: "slot:1" });
    expect(putCard({ 5: "slot:1" }, 5, "slot:2", [5], true)).toEqual({ 5: "slot:1" });
    expect(putCard({ 5: "column:1" }, 6, "column:1", [], false)).toEqual({ 5: "column:1", 6: "column:1" });
  });

  it("after grading keeps and locks the right cards only; the rest go back to the pool", () => {
    expect(regrade({ 1: "slot:1", 2: "slot:2", 3: "slot:3" }, [1, 3])).toEqual({ assign: { 1: "slot:1", 3: "slot:3" }, locked: [1, 3] });
  });

  it("when attempts run out the model placements replace everything and lock every card", () => {
    const model = [{ edgeIndex: 0, cardOptionId: 2, slotKey: "slot:1" }, { edgeIndex: 0, cardOptionId: 1, slotKey: "slot:2" }];
    expect(regrade({ 1: "slot:1", 3: "slot:2" }, [], model)).toEqual({ assign: { 2: "slot:1", 1: "slot:2" }, locked: [2, 1] });
  });

  it("builds the request placements with edgeIndex 0 and the slot key", () => {
    expect(toPlacements({ 4: "column:2", 7: "meet" })).toEqual([
      { edgeIndex: 0, cardOptionId: 4, slotKey: "column:2" }, { edgeIndex: 0, cardOptionId: 7, slotKey: "meet" },
    ]);
  });
});

describe("tuổi 10: dựng từng loại", () => {
  it("LogicPuzzle: numbered facts then answer buttons", () => {
    const html = render({ facts: [{ id: 1, text: "An cao hơn Bình" }, { id: 2, text: "Bình cao hơn Chi" }],
      options: [{ id: 3, text: "An", imageUrl: null, audioUrl: null, feedback: null, feedbackAudioUrl: null }] });
    expect(html).toContain("An cao hơn Bình");
    expect(html).toContain("kid-puzzle-fact");
    expect(html).toContain("kid-answer-text");
    expect(html.indexOf("Gợi ý")).toBeLessThan(html.indexOf("Chọn câu trả lời"));
  });

  it("LogicPuzzle: reads the question, each fact, then answers A, B, C in screen order", () => {
    const opt = (id: number) => ({ id, text: `Đáp án ${id}`, imageUrl: null, audioUrl: `a${id}.mp3`, feedback: null, feedbackAudioUrl: null });
    const clips = logicPuzzle.intro!({ ...base, audioUrls: { prompt: "q.mp3" },
      facts: [{ id: 1, text: "Dữ kiện", audioUrl: "f1.mp3" }], options: [opt(3), opt(4), opt(5)] });
    expect(clips.map(c => c.url)).toEqual(["q.mp3", "f1.mp3", "a3.mp3", "a4.mp3", "a5.mp3"]);
  });

  it("CompareTable: two subjects, three columns, cards in the pool, Xong disabled", () => {
    const html = render({ type: "CompareTable", subjects: [{ id: 1, name: "Mèo" }, { id: 2, name: "Chó" }], compareCards: [card(5, "Có đuôi")] });
    expect(html).toContain("Chỉ có ở Mèo");
    expect(html).toContain("Cả hai");
    expect(html).toContain("Chỉ có ở Chó");
    expect(html).toContain("Có đuôi");
    expect(html).toMatch(/kid-btn3d is-gold"[^>]*disabled/);
  });

  it("ProblemPlan: problem card, steps up to planSlots, the last ones optional, instruction in the heading", () => {
    const html = render({ type: "ProblemPlan", prompt: "Cây bị héo", planCards: [card(1, "Tưới nước")], planSlots: 4, allowedPlanLengths: [3, 4] });
    expect(html).toContain("Cây bị héo");
    expect(html).toContain("Bước 4");
    expect(html).toContain("(tuỳ chọn)");
    expect(html).toContain("Hãy chọn nhé");
    expect(html).not.toContain("Bước 3 (tuỳ chọn)");
  });

  it("ConsequenceChain: fixed start and three empty slots", () => {
    const html = render({ type: "ConsequenceChain", chainStart: "Hạt giống được tưới", chainCards: [card(1, "Nảy mầm"), card(2, "Mưa to")] });
    expect(html).toContain("Hạt giống được tưới");
    expect(html.match(/data-drop="slot:/g)).toHaveLength(3);
    expect(html).toContain("Nảy mầm");
  });

  it("ParallelTracks: given events as text, empty cells and the meeting slot as drop targets", () => {
    const html = render({ type: "ParallelTracks", subjects: [{ id: 1, name: "An" }, { id: 2, name: "Bình" }], meetingSlot: "meet", cards: [card(9, "Gặp ở cầu")],
      tracks: [{ row: 1, subjectOptionId: 1, events: [{ position: 1, text: "An đi chợ" }, { position: 2, slotKey: "track:1:2" }] },
        { row: 2, subjectOptionId: 2, events: [{ position: 1, slotKey: "track:2:1" }] }] });
    expect(html).toContain("An đi chợ");
    expect(html).toContain("Điểm gặp nhau");
    expect(html).toContain('data-drop="track:1:2"');
    expect(html).toContain('data-drop="track:2:1"');
    expect(html).toContain('data-drop="meet"');
    expect(html).toContain("Gặp ở cầu");
    // Mỗi hành trình một cột; khay thẻ + nút Xong nằm trong dock dính đáy để luôn kéo được.
    expect(html.match(/class="kid-track"/g)).toHaveLength(2);
    expect(html).toMatch(/kid-track-dock[\s\S]*Gặp ở cầu[\s\S]*Xong/);
  });
});
