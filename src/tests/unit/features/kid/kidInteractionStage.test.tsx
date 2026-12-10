import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidInteraction, { WorldReward } from "@/app/features/kid/KidInteraction";
import { BODIES } from "@/app/features/kid/interaction/bodies";
import { WORLD } from "@/app/features/kid/interaction/worlds";
import { ClipPlayer } from "@/app/features/kid/interaction/useClips";
import { canRetry, placeCard, pointIn, toneOf } from "@/app/features/kid/interaction/kit";
import { voiceDone } from "@/app/features/kid/interaction/VoiceTry";
import { afterGrade } from "@/app/features/kid/interaction/RelationshipMap";
import { modelEditorClips, storyEditor } from "@/app/features/kid/interaction/Age9Bodies";
import { coverage, onTrack, strokesFor, GLYPH_W, GAP } from "@/app/features/kid/interaction/letterStrokes";
import LetterTrace from "@/app/features/kid/interaction/LetterTrace";
import type { Kit } from "@/app/features/kid/interaction/kit";
import type { ListeningAttemptResult, ReadAloudResult, ReadingInteraction } from "@/app/types/childReading";

const base: ReadingInteraction = {
  id: 1, type: "Checkpoint", kind: null, prompt: null, instruction: null, characterName: null, modelSentence: null, modelAudioUrl: null,
  maskedSentence: null, hint: null, waitFeedback: null, revealSceneIndex: null, audioUrls: {}, options: [],
};
const render = (q: Partial<ReadingInteraction>, extra: Partial<Parameters<typeof KidInteraction>[0]> = {}) =>
  renderToStaticMarkup(<KidInteraction interaction={{ ...base, ...q }} busy={false} onSubmit={async () => null} onContinue={() => {}} onReplay={() => {}} {...extra} />);
const result = (r: Partial<ListeningAttemptResult>): ListeningAttemptResult => ({
  interactionId: 1, type: "Checkpoint", matched: null, feedback: null, feedbackAudioUrl: null, suggestedAnswer: null,
  replaySceneIndexes: [], revealed: false, correctOrderOptionIds: null, ...r,
});

/** Audio giả: ghi lại thứ tự phát, tự kết thúc khi gọi end(). */
function fakeAudio() {
  const log: string[] = [];
  const live: { url: string; end: () => void; paused: boolean; tick: (t: number) => void }[] = [];
  const make = (url: string) => {
    const a = { currentTime: 0, duration: 2, paused: false, onended: null as null | (() => void), onerror: null, ontimeupdate: null as null | (() => void),
      play: () => { log.push(`play ${url}`); return Promise.resolve(); }, pause: () => { a.paused = true; log.push(`pause ${url}`); } };
    live.push({ url, end: () => a.onended?.(), get paused() { return a.paused; }, tick: t => { a.currentTime = t; a.ontimeupdate?.(); } });
    return a as unknown as HTMLAudioElement;
  };
  return { log, live, make };
}

describe("ClipPlayer (phát chuỗi tiếng của tương tác)", () => {
  it("plays clips in order, skips missing urls and reports the clip being read", async () => {
    const audio = fakeAudio(); const reading: unknown[] = [];
    const p = new ClipPlayer({ reading: id => reading.push(id), word: () => {} }, audio.make as never);
    const done = p.play([{ url: "q.mp3", id: "prompt" }, { url: null, id: 7 }, { url: "a.mp3", id: 8 }]);
    audio.live[0].end();
    audio.live[1].end();
    expect(await done).toBe(true);
    expect(audio.log).toEqual(["play q.mp3", "play a.mp3"]);
    expect(reading).toContain("prompt");
    expect(reading).toContain(8);
    expect(reading.at(-1)).toBeNull();
  });

  it("reports playing while a clip runs and idle once the chain ends or stops", async () => {
    const audio = fakeAudio();
    const p = new ClipPlayer({ reading: () => {}, word: () => {} }, audio.make as never);
    expect(p.playing).toBe(false);
    const done = p.play([{ url: "a.mp3" }, { url: "b.mp3" }]);
    expect(p.playing).toBe(true);
    audio.live[0].end();
    expect(p.playing).toBe(true);
    audio.live[1].end();
    await done;
    expect(p.playing).toBe(false);
    const canceled = p.play([{ url: "c.mp3" }]);
    expect(p.playing).toBe(true);
    p.stop();
    expect(p.playing).toBe(false);
    expect(await canceled).toBe(false);
  });

  it("stops the running chain when a new one starts and never plays after close (Bỏ qua / đóng hộp)", async () => {
    const audio = fakeAudio();
    const p = new ClipPlayer({ reading: () => {}, word: () => {} }, audio.make as never);
    const first = p.play([{ url: "1.mp3" }, { url: "2.mp3" }]);
    p.close();
    expect(audio.live[0].paused).toBe(true);
    expect(await first).toBe(false);
    audio.live[0].end();   // tiếng cũ kết thúc muộn cũng không phát tiếp
    expect(await p.play([{ url: "feedback.mp3" }])).toBe(false);
    expect(audio.log).toEqual(["play 1.mp3", "pause 1.mp3"]);
  });

  it("lights the word being spoken from the word timings", () => {
    const audio = fakeAudio(); const words: unknown[] = [];
    const p = new ClipPlayer({ reading: () => {}, word: w => words.push(w) }, audio.make as never);
    void p.play([{ url: "s.mp3", id: "model", text: "Có ai không", timings: JSON.stringify([{ word: "Có", start: 0 }, { word: "ai", start: 0.5 }, { word: "không", start: 1 }]) }]);
    audio.live[0].tick(0.6);
    expect(words.at(-1)).toEqual({ id: "model", start: 3, end: 5 });
  });
});

describe("tương tác: hàm thuần", () => {
  it("normalises a tap to 0–1 of the shown picture (top-left origin, clamped)", () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(pointIn(rect, 300, 100)).toEqual({ x: 0.5, y: 0.25 });
    expect(pointIn(rect, 90, 400)).toEqual({ x: 0, y: 1 });
  });

  it("places a card into a slot, moving it from its old slot and pushing the occupant back", () => {
    expect(placeCard([null, null, null], 5, 1)).toEqual([null, 5, null]);
    expect(placeCard([5, 6, null], 5, 1)).toEqual([null, 5, null]);
    expect(placeCard([null, null], 5, 9)).toEqual([null, null]);
  });

  it("maps results to feedback tones and retry rules without ever saying wrong", () => {
    expect(toneOf(result({ matched: true }))).toBe("ok");
    expect(toneOf(result({ matched: false, canRetry: true }))).toBe("hint");
    expect(toneOf(result({ matched: false, revealed: true }))).toBe("info");
    expect(toneOf(result({ type: "RolePlay", matched: null }))).toBe("ok");   // loại không chấm: khen
    expect(toneOf(result({ type: "EventOrdering", matched: false, revealed: false }))).toBe("hint");
    // EventOrdering không có canRetry: xếp chưa khớp và chưa lộ đáp án thì xếp lại.
    expect(canRetry(result({ type: "EventOrdering", matched: false, revealed: false }))).toBe(true);
    expect(canRetry(result({ type: "EventOrdering", matched: false, revealed: true }))).toBe(false);
    expect(canRetry(result({ type: "PictureSearch", matched: false, canRetry: true }))).toBe(true);
  });

  it("ends the soft mic check when every word is clear or after the last allowed re-read", () => {
    const r = (good: number, total: number) => ({ goodCount: good, totalCount: total } as ReadAloudResult);
    expect(voiceDone(r(3, 3), 1, 2)).toBe(true);
    expect(voiceDone(r(2, 3), 1, 2)).toBe(false);
    expect(voiceDone(r(2, 3), 3, 2)).toBe(true);   // 1 lần đầu + 2 lần đọc lại
  });

  it("builds trace strokes for single letters, digraphs and letters with tone marks", () => {
    expect(strokesFor("o").strokes).toHaveLength(1);
    expect(strokesFor("Th").width).toBe(GLYPH_W * 2 + GAP);
    expect(strokesFor("ỏ").strokes).toEqual(strokesFor("o").strokes);
    expect(strokesFor("ơ").strokes).toHaveLength(2);
    expect(strokesFor("@").strokes).toHaveLength(0);
  });

  it("accepts a trace along the guide and flags one that wanders off", () => {
    const { strokes } = strokesFor("l");
    const along = [[25, 12], [25, 30], [25, 50], [25, 70], [25, 79]] as [number, number][];
    expect(onTrack(strokes, along)).toBe(1);
    expect(coverage(strokes, [along])).toBeGreaterThan(0.9);
    const off = along.map(([, y]) => [48, y] as [number, number]);
    expect(onTrack(strokes, off)).toBe(0);
    expect(coverage(strokes, [off])).toBe(0);
  });

  it("shows only the first stroke (number 1) of a multi-stroke letter until it is traced", () => {
    const html = renderToStaticMarkup(<LetterTrace kit={{} as Kit} letter="ng" onDone={() => {}} />);
    expect(html.match(/kid-trace-guide/g)).toHaveLength(1);
    expect(html).toContain("is-active");
    expect(html).toContain('aria-label="Nét 1"');
    expect(html).not.toContain('aria-label="Nét 2"');
  });
});

describe("tương tác tuổi 6–7: khung sân khấu và phần thân", () => {
  it("keeps the top row (question, listen, close) and the 'Để sau' button for every type", () => {
    const html = render({ type: "PictureSearch", prompt: "Tìm cái nón đỏ", audioUrls: { prompt: "p.mp3" }, searchImageUrl: "https://cdn.test/pic.png" });
    expect(html).toContain("Tìm cái nón đỏ");
    expect(html).toContain('aria-label="Nghe câu hỏi"');
    expect(html).toContain('aria-label="Đóng"');
    expect(html).toContain("Để sau");
    expect(html).toContain("https://cdn.test/pic.png");
    expect(html).not.toMatch(/\bsai\b/i);
  });

  it("CharacterLetter shows the character, the name with one blank and three letters to pick", () => {
    const html = render({ type: "CharacterLetter", instruction: "Bé hãy chọn chữ còn thiếu trong tên bạn Thỏ nhé!", characterImageUrl: "https://cdn.test/tho.png",
      nameUnits: ["Th", null], maskedName: "Th_", letterOptions: [{ id: 11, text: "o" }, { id: 12, text: "a" }, { id: 13, text: "e" }] });
    expect(html).toContain("https://cdn.test/tho.png");
    expect(html.match(/kid-name-unit/g)).toHaveLength(2);
    expect(html).toContain("is-blank");
    expect(html.match(/class="kid-letter display"/g)).toHaveLength(3);
  });

  it("WhoSaidIt shows the spoken line in a bubble and every speaker as a big button", () => {
    const html = render({ type: "WhoSaidIt", instruction: "Bé hãy nghe rồi chạm vào bạn đã nói câu này nhé!", speakerLine: "Ai ăn cà rốt của tớ?",
      audioUrls: { text: "line.mp3" }, speakers: [{ id: 1, name: "Thỏ" }, { id: 2, name: "Gấu" }] });
    expect(html).toContain("Ai ăn cà rốt của tớ?");
    expect(html).toContain('aria-label="Nghe câu thoại"');
    expect(html.match(/class="kid-cast-member"/g)).toHaveLength(2);
  });

  it("TrueFalse asks one statement at a time with big ✓ / ✗ icon buttons", () => {
    const html = render({ type: "TrueFalse", statements: [{ id: 21, text: "Thỏ đội nón xanh" }, { id: 22, text: "Gấu ngủ trưa" }] });
    expect(html).toContain("Thỏ đội nón xanh");
    expect(html).not.toContain("Gấu ngủ trưa");
    expect(html).toContain('aria-label="Đúng"');
    expect(html).toContain('aria-label="Chưa đúng"');
  });

  it("FollowAction offers a drop target and the items to drag", () => {
    const html = render({ type: "FollowAction", prompt: "Bé giúp thỏ nhé: cất nón vào giỏ", actionTarget: { id: 9, name: "cái giỏ" },
      actionItems: [{ id: 31, name: "cái nón" }, { id: 32, name: "quả táo" }] });
    expect(html).toContain('data-drop="target"');
    expect(html).toContain('aria-label="Đặt vào cái giỏ"');
    expect(html.match(/class="kid-card pic"/g)).toHaveLength(2);
  });

  it("SentenceBuilder lays out one empty slot per word and the shuffled word cards", () => {
    const html = render({ type: "SentenceBuilder", slotCount: 3, wordCards: [{ id: 41, text: "chạy nhanh" }, { id: 42, text: "con thỏ" }, { id: 43, text: "rất" }] });
    expect(html.match(/class="kid-slot"/g)).toHaveLength(3);
    expect(html.match(/class="kid-card"/g)).toHaveLength(3);
    expect(html).toContain("con thỏ");
  });

  it("RolePlay for age 6 uses the mic with a skip button; without voice it keeps 'Bé nói xong rồi'", () => {
    const q = { type: "RolePlay", characterName: "Thỏ", modelSentence: "Có ai không?", modelAudioUrl: "m.mp3", maxVoiceRetries: 2 };
    const onPractice = async () => ({ success: false, data: null, message: "" });
    const voice = render(q, { voiceOn: true, onPractice });
    expect(voice).toContain('aria-label="Đọc to"');
    expect(voice).toContain("Bỏ qua");
    expect(voice).not.toContain("Bé nói xong rồi");
    const quiet = render(q, { voiceOn: false, onPractice });
    expect(quiet).toContain("Bé nói xong rồi");
  });

  it("PicturePrediction shows the two pictures as the stage", () => {
    const option = (id: number) => ({ id, text: `Tranh ${id}`, imageUrl: `https://cdn.test/${id}.png`, audioUrl: null, feedback: null, feedbackAudioUrl: null });
    const html = render({ type: "PicturePrediction", prompt: "Theo bé chuyện gì sẽ xảy ra tiếp?", options: [option(1), option(2)] });
    expect(html).toContain("kid-answer-grid pics is-stage");
    expect(html.match(/class="kid-answer pic"/g)).toHaveLength(2);
  });
});

describe("tương tác tuổi 8–9", () => {
  const card = (id: number, text: string) => ({ id, text, audioUrl: null });

  it("AlternateReading starts by asking which character the child plays", () => {
    const html = render({ type: "AlternateReading", instruction: "Bé hãy chọn một bạn rồi cùng đọc lời của bạn ấy nhé!", characters: ["Thỏ", "Rùa"],
      lines: [{ id: 1, speaker: "Thỏ", text: "Chào Rùa!" }, { id: 2, speaker: "Rùa", text: "Chào Thỏ!" }], maxVoiceRetries: 2 });
    expect(html.match(/class="kid-role"/g)).toHaveLength(2);
    expect(html).not.toContain("Chào Rùa!");   // lời thoại hiện sau khi chọn vai
  });

  it("InferenceQuestion shows the passage, the question and three answers; clues stay hidden until answered", () => {
    const option = (id: number, text: string) => ({ id, text, imageUrl: null, audioUrl: null, feedback: null, feedbackAudioUrl: null });
    const html = render({ type: "InferenceQuestion", prompt: "Vì sao thỏ trốn sau cây?", passage: "Thỏ run cầm cập. Tiếng sói hú vang.", audioUrls: { text: "t.mp3", prompt: "p.mp3" },
      options: [option(1, "Vì sợ sói"), option(2, "Vì buồn ngủ"), option(3, "Vì đói")] });
    expect(html).toContain("Vì sao thỏ trốn sau cây?");
    expect(html).toContain("Thỏ run cầm cập.");
    expect(html).toContain('aria-label="Nghe đoạn truyện"');
    expect(html.match(/class="kid-answer"/g)).toHaveLength(3);
    expect(html).not.toContain("kid-clue");
  });

  it("SceneTitle uses its own scene picture; ThoughtBubble draws the answers as thought bubbles", () => {
    const option = (id: number) => ({ id, text: `Ý ${id}`, imageUrl: null, audioUrl: null, feedback: null, feedbackAudioUrl: null });
    expect(render({ type: "SceneTitle", prompt: "Tên cảnh?", sceneImageUrl: "https://cdn.test/scene.png", options: [option(1), option(2)] }, { sceneImageUrl: "https://cdn.test/other.png" }))
      .toContain("https://cdn.test/scene.png");
    expect(render({ type: "ThoughtBubble", prompt: "Thỏ nghĩ gì?", sceneImageUrl: "https://cdn.test/s.png", options: [option(1), option(2)] })).toContain("kid-answer-grid is-thought");
  });

  it("CauseEffect lists what happened and a drop target for every reason", () => {
    const html = render({ type: "CauseEffect", effects: [card(1, "Thỏ thua"), card(2, "Rùa thắng")], causes: [card(3, "Thỏ ngủ quên"), card(4, "Rùa chăm chỉ")] });
    expect(html.match(/class="kid-card"/g)).toHaveLength(2);
    expect(html.match(/data-drop="[34]"/g)).toHaveLength(2);
  });

  it("CharacterTrial keeps the instruction on top and shows the situation with three verdicts", () => {
    const html = render({ type: "CharacterTrial", prompt: "Thỏ bỏ cuộc đua để đi ngủ.", situation: "Thỏ bỏ cuộc đua để đi ngủ.", instruction: "Bé hãy nghe tình huống rồi chọn nhận định và lý do của mình nhé!",
      verdicts: [{ code: "reasonable", label: "Hợp lý" }, { code: "notYet", label: "Chưa hợp lý" }, { code: "couldBeBetter", label: "Có thể làm tốt hơn" }],
      reasons: [card(5, "Vì thỏ mệt")], allowsFreeAnswer: true, freeAnswerMaxLength: 100 });
    expect(html).toMatch(/kid-stage-q[^>]*>.*Bé hãy nghe tình huống/);
    expect(html.match(/class="kid-verdict"/g)).toHaveLength(3);
    expect(html).not.toContain("Vì thỏ mệt");   // lý do hiện sau khi chọn nhận định
  });

  it("FindWrongDetail lets the child tap a sentence before the detail choices unlock", () => {
    const option = (id: number, text: string) => ({ id, text, imageUrl: null, audioUrl: null, feedback: null, feedbackAudioUrl: null });
    const html = render({ type: "FindWrongDetail", prompt: "Thỏ đội nón xanh. Rùa chạy nhanh.", instruction: "Bé hãy tìm câu có chi tiết lạ rồi chọn chi tiết trong truyện nhé!",
      retoldSentences: [{ index: 0, text: "Thỏ đội nón xanh." }, { index: 1, text: "Rùa chạy nhanh." }], options: [option(7, "nón đỏ"), option(8, "nón vàng")] });
    expect(html.match(/class="kid-sentence"/g)).toHaveLength(2);
    expect(html.match(/class="kid-answer"[^>]*disabled=""/g)).toHaveLength(2);
  });

  it("RelationshipMap draws one 'A → [ô] → B' row per edge and waits until every slot is filled", () => {
    const html = render({ type: "RelationshipMap", nodes: [{ id: 1, name: "Thỏ" }, { id: 2, name: "Rùa" }, { id: 3, name: "Cáo" }],
      edges: [{ index: 0, fromNodeId: 1, toNodeId: 2 }, { index: 1, fromNodeId: 3, toNodeId: 1 }], cards: [card(9, "giúp đỡ"), card(10, "cản trở")] });
    expect(html.match(/class="kid-map-row"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Quan hệ từ Cáo đến Thỏ"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*?Xong<\/button>/);
  });

  it("StoryEditor shows every sentence as a toggle and the kept count against the limit", () => {
    const html = render({ type: "StoryEditor", keepLimit: 3, editSentences: [1, 2, 3, 4, 5].map(i => card(i, `Câu ${i}.`)) });
    expect(html.match(/class="kid-sentence"/g)).toHaveLength(5);
    expect(html).toContain("5/3");
  });

  it("StoryEditor identifies each sentence while reading choices and model answers", () => {
    const intro = storyEditor.intro!({ ...base, type: "StoryEditor", audioUrls: { instruction: "prompt.mp3" },
      editSentences: [{ ...card(11, "Câu một"), audioUrl: "one.mp3" }, { ...card(12, "Câu hai"), audioUrl: "two.mp3" }] });
    expect(intro.map(clip => [clip.url, clip.id])).toEqual([
      ["prompt.mp3", "prompt"], ["one.mp3", 11], ["two.mp3", 12],
    ]);
    expect(modelEditorClips(result({ modelKeptOptionIds: [12, 11], modelSentenceAudioUrls: ["two.mp3", "one.mp3"] })))
      .toEqual([{ url: "two.mp3", id: 12 }, { url: "one.mp3", id: 11 }]);
  });

  it("WhatIf offers prepared outcomes and a box for the child's own idea", () => {
    const html = render({ type: "WhatIf", question: "Nếu thỏ không ngủ thì sao?", outcomes: [card(1, "Thỏ thắng"), card(2, "Hai bạn hoà")], allowsFreeAnswer: true, freeAnswerMaxLength: 100 });
    expect(html).toContain("Nếu thỏ không ngủ thì sao?");
    expect(html.match(/class="kid-answer"/g)).toHaveLength(2);
    expect(html).toContain('maxLength="100"');
  });

  it("keeps matched relation slots, fills revealed ones and frees the rest after grading", () => {
    expect(afterGrade({ 0: 9, 1: 10, 2: 9 }, [
      { edgeIndex: 0, matched: true }, { edgeIndex: 1, matched: false }, { edgeIndex: 2, matched: false, acceptedCardOptionId: 11 },
    ])).toEqual({ 0: 9, 2: 11 });
  });
});

describe("thế giới chơi (bản thử)", () => {
  it("attaches pond or case world attributes and badges for the 6 trial types", () => {
    const pondExtras: Record<string, Partial<ReadingInteraction>> = {
      Checkpoint: {},
      WhoSaidIt: {},
      EventOrdering: {},
    };
    for (const type of ["Checkpoint", "WhoSaidIt", "EventOrdering"] as const) {
      const html = render({ type, prompt: "Câu hỏi thử", ...pondExtras[type] });
      expect(html).toContain('data-world="pond"');
      expect(html).toContain("Câu cá");
    }

    const caseExtras: Record<string, Partial<ReadingInteraction>> = {
      InferenceQuestion: { passage: "Thỏ run." },
      FindWrongDetail: { instruction: "Bé hãy tìm câu có chi tiết lạ nhé!", retoldSentences: [{ index: 0, text: "Thỏ đội nón xanh." }] },
      PictureSearch: { searchImageUrl: "https://cdn.test/pic.png" },
    };
    for (const type of ["InferenceQuestion", "FindWrongDetail", "PictureSearch"] as const) {
      const html = render({ type, prompt: "Câu hỏi thử", ...caseExtras[type] });
      expect(html).toContain('data-world="case"');
      expect(html).toContain("Thám tử nhí");
      expect(html).not.toContain("HỒ SƠ VỤ ÁN");
      expect(html).toContain("kid-stage-q display is-bubble");
    }
  });

  it("attaches stage world attributes and badge for the 5 speaking types", () => {
    for (const type of ["RolePlay", "AlternateReading", "CharacterLetter", "WhatIf", "StoryEditor"] as const) {
      const html = render({ type, prompt: "Câu hỏi thử" });
      expect(html).toContain('data-world="stage"');
      expect(html).toContain("Sân khấu");
      expect(html).not.toContain("kid-case-tab");
    }
  });

  it("renders the drum and blooms reward for the stage world", () => {
    const html = renderToStaticMarkup(<WorldReward world="stage" />);
    expect(html).toContain("kid-drum");
    expect(html.match(/kid-bloom/g)).toHaveLength(6);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("kid-case-stamp");
  });

  it("every interaction type with a body belongs to a world", () => {
    expect(Object.keys(BODIES).filter(t => !WORLD[t])).toEqual([]);
  });

  it("does not render data-win or kid-case-stamp on initial render without feedback", () => {
    const html = render({ type: "InferenceQuestion", prompt: "Câu hỏi thử", passage: "Thỏ run." });
    expect(html).not.toContain("data-win");
    expect(html).not.toContain("kid-case-stamp");
  });

  it("renders WorldReward for case and pond worlds", () => {
    const caseHtml = renderToStaticMarkup(<WorldReward world="case" />);
    expect(caseHtml).toContain("kid-case-stamp");
    expect(caseHtml).toContain("ĐÃ TÌM RA!");

    const pondHtml = renderToStaticMarkup(<WorldReward world="pond" />);
    expect(pondHtml).toContain("kid-ripple");
    expect(pondHtml).toContain("kid-coin");
    expect(pondHtml).not.toContain("kid-case-stamp");
  });
});
