import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NarratorControls } from "@/app/features/kid/KidNarrator";
import { failedTurnResponse } from "@/app/features/kid/KidStorytellingBar";
import { FOLLOW_UP_WINDOW_MS, proactiveCueToOffer, storytellingReaderBlocked, storytellingVoiceModeAllows, useStorytellingTurn } from "@/app/features/kid/useStorytellingTurn";

const player = vi.hoisted(() => ({ play: vi.fn(), stop: vi.fn() }));
const recorder = vi.hoisted(() => ({
  state: "idle" as string, seconds: 0, blob: null, start: vi.fn(), stop: vi.fn(), reset: vi.fn(),
}));
vi.mock("@/app/features/kid/interaction/useClips", () => ({ useClips: () => ({ player }) }));
vi.mock("@/app/features/kid/useRecorder", () => ({ useRecorder: () => recorder }));

class TestNode extends EventTarget {
  children: TestNode[] = [];
  constructor(public nodeType: number, public nodeName: string) { super(); }
  get tagName() { return this.nodeName; }
  get ownerDocument() { return testDocument; }
  get namespaceURI() { return "http://www.w3.org/1999/xhtml"; }
  appendChild(child: TestNode) { this.children.push(child); }
  removeChild(child: TestNode) { this.children.splice(this.children.indexOf(child), 1); }
}
const testDocument = Object.assign(new EventTarget(), {
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, "#text"),
});

type Turn = ReturnType<typeof useStorytellingTurn>;
type Props = { blocked: boolean; voiceAllowed: boolean; autoVoiceWindow?: boolean };
let turn: Turn;
let root: Root;
const hold = vi.fn();
const holdForConversation = vi.fn(() => hold);

function Harness(props: Props) {
  const current = useStorytellingTurn(props);
  useEffect(() => {
    current.controlsRef.current = { holdForConversation } as unknown as NarratorControls;
    turn = current;
  });
  return null;
}
const render = (props: Props) => act(() => root.render(<Harness {...props} />));
const invitation = { url: "/cue.wav", text: "Em thấy thế nào?" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  player.play.mockResolvedValue(true);
  recorder.state = "idle";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("window", {
    document: testDocument, HTMLIFrameElement: class {},
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
  });
  root = createRoot(new TestNode(1, "DIV") as unknown as HTMLElement);
});

afterEach(async () => {
  try {
    await act(() => root.unmount());
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

describe("useStorytellingTurn orchestration", () => {
  it("plays the invitation, opens the voice window by itself and resumes on silence (ST-TC-26, ST-TC-27, ST-TC-29)", async () => {
    await render({ blocked: false, voiceAllowed: true });

    let begun = false;
    await act(async () => { begun = await turn.begin(invitation, { cueId: "cue-1", timeoutMs: 5000 }); });

    expect(begun).toBe(true);
    expect(player.play).toHaveBeenCalledWith([invitation]);
    expect(turn.phase).toBe("listening");
    expect(recorder.start).toHaveBeenCalledTimes(1);

    await act(async () => { vi.advanceTimersByTime(4999); });
    expect(hold).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(hold).toHaveBeenCalledWith("resume");
    expect(turn.phase).toBe("narrating");
  });

  it("stops capture at seven seconds and accepts the WAV after the listening deadline", async () => {
    recorder.stop.mockReturnValueOnce(true);
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(invitation, { cueId: "cue-1", timeoutMs: 7000 }); });
    await act(async () => { vi.advanceTimersByTime(7000); });
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect(turn.phase).toBe("listening");
    expect(hold).not.toHaveBeenCalled();

    await act(async () => { vi.advanceTimersByTime(500); });
    const resolve = vi.fn(async () => ({ action: "resume" as const, text: "Mình kể tiếp nhé." }));
    await act(async () => { await turn.respond(resolve); });
    expect(resolve).toHaveBeenCalledOnce();
    expect(hold).toHaveBeenCalledOnce();
  });

  it("lets a long question finish instead of closing the turn halfway", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD", timeoutMs: 8000 }); });
    await act(async () => { vi.advanceTimersByTime(7000); });
    await act(async () => { turn.keepListening(); });
    await act(async () => { vi.advanceTimersByTime(15_000); });
    expect(turn.phase).toBe("listening");
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(turn.phase).toBe("narrating");
  });

  it("keeps a push-to-talk recording open for the full fifteen seconds", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { turn.startVoiceCapture(); });
    await act(async () => { vi.advanceTimersByTime(15_500); });
    expect(hold).not.toHaveBeenCalled();
  });

  it("plays the answer before replaying the requested pages, and shows what was heard", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    const clip = { url: "data:audio/wav;base64,AA", text: "Vì Thỏ mất cà rốt." };
    await act(async () => { await turn.respond(async () => ({ action: "pause", clip, text: clip.text, replayPages: [1], heardText: "vì sao thỏ khóc" })); });
    expect(player.play).toHaveBeenLastCalledWith([clip]);
    expect(player.play.mock.invocationCallOrder.at(-1)!).toBeLessThan(hold.mock.invocationCallOrder.at(-1)!);
    expect(hold).toHaveBeenLastCalledWith("pause");
    expect(turn.heardText).toBe("vì sao thỏ khóc");
  });

  it("never opens the mic when voice is off or the child chose listen-only (ST-TC-30)", async () => {
    await render({ blocked: false, voiceAllowed: false });
    await act(async () => { await turn.begin(invitation); });
    await act(async () => { turn.startVoiceCapture(); });
    expect(recorder.start).not.toHaveBeenCalled();
    await act(async () => { turn.finish(); });

    await render({ blocked: false, voiceAllowed: true, autoVoiceWindow: false });
    await act(async () => { await turn.begin(invitation); });
    expect(recorder.start).not.toHaveBeenCalled();
  });

  it("closes the turn, the mic and the pending request when the reader blocks or unmounts (ST-TC-32)", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(invitation); });
    let signal: AbortSignal | undefined;
    await act(async () => { void turn.respond(s => { signal = s; return new Promise(() => {}); }); });

    await render({ blocked: true, voiceAllowed: true });

    expect(signal?.aborted).toBe(true);
    expect(recorder.reset).toHaveBeenCalled();
    expect(player.stop).toHaveBeenCalled();
    expect(hold).toHaveBeenLastCalledWith("stop");
    expect(turn.phase).toBe("narrating");
  });

  it("stops the held narration when the reader unmounts mid-turn (ST-TC-32)", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(invitation); });

    await act(() => root.unmount());
    root = createRoot(new TestNode(1, "DIV") as unknown as HTMLElement);

    expect(hold).toHaveBeenCalledWith("stop");
  });

  it("ignores a response that arrives after the turn closed (ST-TC-33)", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    let answer!: (value: { action: "resume"; clip: { url: string; text: string } }) => void;
    await act(async () => { void turn.respond(() => new Promise(resolve => { answer = resolve; })); });
    await act(async () => { turn.finish(); });
    player.play.mockClear();

    await act(async () => { answer({ action: "resume", clip: { url: "/late.wav", text: "Trả lời muộn" } }); });

    expect(player.play).not.toHaveBeenCalled();
    expect(turn.responseText).toBe("");
    expect(hold).toHaveBeenCalledTimes(1);
  });

  it("says it heard the child while looking for the answer, and never cuts itself off", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    const ack = { url: "/heard.wav", text: "Tale nghe rồi" };
    const clip = { url: "/answer.wav", text: "Cua muốn dọn biển." };
    let ackEnded!: (played: boolean) => void;
    player.play.mockImplementationOnce(() => new Promise(resolve => { ackEnded = resolve; }));
    const resolve = vi.fn(async () => ({ action: "resume" as const, clip }));

    await act(async () => { void turn.respond(resolve, ack); });
    // Câu hỏi được gửi ngay, không đợi nói xong; câu trả lời đến sớm thì chờ câu báo nói hết.
    expect(resolve).toHaveBeenCalledOnce();
    expect(player.play.mock.calls).toEqual([[[ack]]]);

    await act(async () => { ackEnded(true); });
    expect(player.play).toHaveBeenLastCalledWith([clip]);
    await act(async () => { vi.advanceTimersByTime(FOLLOW_UP_WINDOW_MS); });
    expect(hold).toHaveBeenCalledWith("resume");
  });

  it("keeps listening to the child who called even when the greeting cannot play", async () => {
    await render({ blocked: false, voiceAllowed: true });
    player.play.mockResolvedValueOnce(false);
    let begun = false;
    await act(async () => { begun = await turn.begin(invitation, { initiator: "CHILD" }); });
    expect(begun).toBe(true);
    expect(turn.phase).toBe("listening");
  });

  it("still answers when the acknowledgement cannot play, and stays silent once the turn is closed", async () => {
    await render({ blocked: false, voiceAllowed: true });
    const ack = { url: "/heard.wav", text: "Tale nghe rồi" };
    const clip = { url: "/answer.wav", text: "Cua muốn dọn biển." };
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    player.play.mockResolvedValueOnce(false);
    await act(async () => { await turn.respond(async () => ({ action: "resume", clip }), ack); });
    expect(player.play).toHaveBeenLastCalledWith([clip]);

    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    player.play.mockClear();
    let ackEnded!: (played: boolean) => void;
    player.play.mockImplementationOnce(() => new Promise(resolve => { ackEnded = resolve; }));
    await act(async () => { void turn.respond(async () => ({ action: "resume", clip }), ack); });
    await act(async () => { turn.finish(); ackEnded(false); });
    expect(player.play).toHaveBeenCalledOnce();
  });

  it("keeps a single audio/mic owner: no turn while blocked and no second turn while one is open (ST-TC-39)", async () => {
    await render({ blocked: true, voiceAllowed: true });
    let begun = true;
    await act(async () => { begun = await turn.begin(invitation); });
    expect(begun).toBe(false);
    expect(holdForConversation).not.toHaveBeenCalled();

    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(invitation); });
    await act(async () => { begun = await turn.begin(undefined, { initiator: "CHILD" }); });
    expect(begun).toBe(false);
    expect(holdForConversation).toHaveBeenCalledTimes(1);
    expect(recorder.start).toHaveBeenCalledTimes(1);
  });

  it("lets the child ask by voice outside a cue, plays the approved answer and resumes (ST-TC-42)", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD", promptText: "Em muốn hỏi gì?" }); });

    expect(turn.phase).toBe("listening");
    expect(turn.initiator).toBe("CHILD");
    expect(recorder.start).not.toHaveBeenCalled();

    await act(async () => { turn.startVoiceCapture(); });
    expect(recorder.start).toHaveBeenCalledTimes(1);

    const clip = { url: "/answer.wav", text: "Pin Vuông muốn làm đồng hồ nhạc." };
    await act(async () => { await turn.respond(async () => ({ action: "resume", clip })); });

    expect(player.play).toHaveBeenLastCalledWith([clip]);
    expect(turn.responseText).toBe(clip.text);
    // Bé im lặng sau lời đáp thì truyện kể tiếp.
    await act(async () => { vi.advanceTimersByTime(FOLLOW_UP_WINDOW_MS); });
    expect(hold).toHaveBeenCalledWith("resume");
    expect(turn.phase).toBe("narrating");
  });

  it("keeps listening after the reply when the child is asked to speak again", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    const firstTurn = turn.turnId;

    const clip = { url: "/unheard.wav", text: "Em thử nói lại nhé." };
    await act(async () => { await turn.respond(async () => ({ action: "resume", clip, listenAgain: true })); });

    expect(player.play).toHaveBeenLastCalledWith([clip]);
    expect(turn.phase).toBe("listening");
    expect(turn.promptText).toBe(clip.text);
    // Máy chủ chỉ nhận mỗi lượt một câu nên nghe lại phải là lượt mới.
    expect(turn.turnId).not.toBe(firstTurn);
    expect(hold).not.toHaveBeenCalled();

    await act(async () => { await turn.respond(async () => ({ action: "resume" })); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
  });

  it("keeps listening a little after answering the child so a follow-up needs no name", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    const firstTurn = turn.turnId;
    const answer = { url: "/answer.wav", text: "Bạn cáo buồn vì lạc mẹ." };

    await act(async () => { await turn.respond(async () => ({ action: "resume", clip: answer })); });

    expect(turn.phase).toBe("listening");
    expect(turn.turnId).not.toBe(firstTurn);
    expect(turn.responseText).toBe(answer.text);
    expect(hold).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(7_999); });
    expect(hold).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
  });

  it("stops offering follow-ups after two in a row and goes back to the story", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    const answer = { url: "/answer.wav", text: "Đây là câu trả lời." };

    for (let index = 0; index < 2; index++) {
      await act(async () => { await turn.respond(async () => ({ action: "resume", clip: answer })); });
      expect(turn.phase).toBe("listening");
    }
    await act(async () => { await turn.respond(async () => ({ action: "resume", clip: answer })); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
  });

  it("goes straight back to the story after telling the child Tale is offline", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { await turn.respond(async () => failedTurnResponse(0)); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
    expect(turn.phase).toBe("narrating");
  });

  it("resumes the story first and only then hides Tale when the admin has just turned it off", async () => {
    const order: string[] = [];
    hold.mockImplementation(async (action: string) => { order.push(`hold:${action}`); });
    const onTaleClosed = vi.fn(() => { order.push("closed"); });
    await render({ blocked: false, voiceAllowed: true, onTaleClosed });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { await turn.respond(async () => failedTurnResponse(403, ["STORYTELLING_UNAVAILABLE"])); });
    expect(order).toEqual(["hold:resume", "closed"]);
    expect(turn.phase).toBe("narrating");
    expect(turn.responseText).toBe("");
    // Màn đọc ẩn Tale thì khoá hội thoại; truyện đang kể không bị dừng thêm lần nào.
    await render({ blocked: true, voiceAllowed: false, onTaleClosed });
    expect(order).toEqual(["hold:resume", "closed"]);
  });

  it("keeps Tale when the refusal is about something else", async () => {
    const onTaleClosed = vi.fn();
    await render({ blocked: false, voiceAllowed: true, onTaleClosed });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { await turn.respond(async () => failedTurnResponse(403, ["OTHER"])); });
    expect(onTaleClosed).not.toHaveBeenCalled();
  });

  it("goes straight back to the story when the server answers too late", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    let answered = false;
    const pending = turn.respond(() => new Promise(() => {}));
    await act(async () => { vi.advanceTimersByTime(20_000); });
    await act(async () => { await pending; answered = true; });
    expect(answered).toBe(true);
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
    expect(turn.phase).toBe("narrating");
  });

  it("does not wait for a follow-up after the storyteller's own question or a safety pause", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { await turn.respond(async () => ({ action: "pause", clip: { url: "/safe.wav", text: "Em nói với người lớn nhé." } })); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("pause");
  });

  it("goes back to the story when the child stays silent after being asked again", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });
    await act(async () => { await turn.respond(async () => ({ action: "resume", listenAgain: true })); });
    await act(async () => { vi.advanceTimersByTime(15_000); });
    expect(hold).toHaveBeenCalledExactlyOnceWith("resume");
    expect(turn.phase).toBe("narrating");
  });

  it("gives the child a longer window than a storyteller cue before resuming (ST-TC-29, ST-TC-42)", async () => {
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });

    await act(async () => { vi.advanceTimersByTime(14_999); });
    expect(hold).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(hold).toHaveBeenCalledWith("resume");
  });

  it("aborts in-flight grounded request and drops late audio when narrator interrupts mid-turn (e.g. scene change unmount)", async () => {
    let capturedOnInterrupted: (() => void) | undefined;
    holdForConversation.mockImplementation((onInterrupted?: () => void) => {
      capturedOnInterrupted = onInterrupted;
      return hold;
    });
    await render({ blocked: false, voiceAllowed: true });
    await act(async () => { await turn.begin(undefined, { initiator: "CHILD" }); });

    let signal: AbortSignal | undefined;
    let resolveAnswer!: (value: { action: "resume"; clip: { url: string; text: string } }) => void;
    await act(async () => {
      void turn.respond(s => {
        signal = s;
        return new Promise(resolve => { resolveAnswer = resolve; });
      });
    });
    expect(turn.phase).toBe("resolving");
    expect(signal?.aborted).toBe(false);

    // Simulate KidNarrator unmounting due to scene change calling onInterrupted
    await act(async () => { capturedOnInterrupted?.(); });
    expect(signal?.aborted).toBe(true);
    expect(turn.phase).toBe("narrating");
    player.play.mockClear();

    // Late response arrives after scene switch -> must be completely ignored (no overlapping audio)
    await act(async () => {
      resolveAnswer({ action: "resume", clip: { url: "data:audio/wav;base64,UklGRg==", text: "Câu trả lời cảnh cũ" } });
    });
    expect(player.play).not.toHaveBeenCalled();
    expect(turn.responseText).toBe("");
  });
});

describe("proactiveCueToOffer", () => {
  const cue = {
    cueId: "cue-1", segmentId: 7, trigger: "AFTER_PROGRESS", progressRatio: 0.55,
    promptText: "Em thấy sao?", promptAudioUrl: "/cue.wav", timeoutMs: 7000,
  };
  const base = {
    cue, sessionId: 3, segmentId: 7, progress: 0.6, blocked: false, listenOnly: false,
    narrating: true, hasInteraction: false, offered: new Set<string>(),
  };

  it("offers the approved invitation once the segment passes its trigger point (ST-TC-26)", () => {
    expect(proactiveCueToOffer(base)).toBe("3:cue-1");
    expect(proactiveCueToOffer({ ...base, progress: 0.5 })).toBeNull();
    expect(proactiveCueToOffer({ ...base, segmentId: 8 })).toBeNull();
  });

  it("offers each cue only once per reading session", () => {
    expect(proactiveCueToOffer({ ...base, offered: new Set(["3:cue-1"]) })).toBeNull();
  });

  it("never interrupts listen-only, a checkpoint, a blocked reader or a running turn (ST-TC-20, ST-TC-30, ST-TC-39)", () => {
    expect(proactiveCueToOffer({ ...base, listenOnly: true })).toBeNull();
    expect(proactiveCueToOffer({ ...base, hasInteraction: true })).toBeNull();
    expect(proactiveCueToOffer({ ...base, blocked: true })).toBeNull();
    expect(proactiveCueToOffer({ ...base, narrating: false })).toBeNull();
  });

  it("needs approved prompt audio and a supported trigger", () => {
    expect(proactiveCueToOffer({ ...base, cue: { ...cue, promptAudioUrl: null } })).toBeNull();
    expect(proactiveCueToOffer({ ...base, cue: { ...cue, trigger: "ON_SCENE_END" } })).toBeNull();
    expect(proactiveCueToOffer({ ...base, cue: null })).toBeNull();
  });
});

describe("storytellingVoiceModeAllows (EP-07)", () => {
  it.each([
    ["Off", false, false],
    ["WindowOnly", true, false],
    ["PushToTalk", false, true],
    ["WindowAndPushToTalk", true, true],
    ["HandsFree", true, true],
    [undefined, true, true],
  ] as const)("mode %s: storyteller invite %s, child request %s", (mode, storyteller, child) => {
    expect(storytellingVoiceModeAllows(mode, "STORYTELLER")).toBe(storyteller);
    expect(storytellingVoiceModeAllows(mode, "CHILD")).toBe(child);
  });
});

describe("storytellingReaderBlocked", () => {
  const open = { conversationEnabled: true, narrationDisabled: false, checkpointOpen: false, onPractice: false, readingAloud: false, leaving: false };

  it("lets the storyteller talk only when nothing else owns the audio or mic", () => {
    expect(storytellingReaderBlocked(open)).toBe(false);
    expect(storytellingReaderBlocked({ ...open, conversationEnabled: false })).toBe(true);
    expect(storytellingReaderBlocked({ ...open, narrationDisabled: true })).toBe(true);
    expect(storytellingReaderBlocked({ ...open, checkpointOpen: true })).toBe(true);
    expect(storytellingReaderBlocked({ ...open, onPractice: true })).toBe(true);
    expect(storytellingReaderBlocked({ ...open, readingAloud: true })).toBe(true);
  });

  it("closes the mic while the leave-story confirmation is open (ST-TC-32)", () => {
    expect(storytellingReaderBlocked({ ...open, leaving: true })).toBe(true);
  });
});
