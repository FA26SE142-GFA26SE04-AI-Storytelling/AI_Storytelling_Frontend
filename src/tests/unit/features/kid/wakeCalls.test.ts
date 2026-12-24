import { beforeEach, describe, expect, it, vi } from "vitest";
import { AFTER_REPLAY_MS, createAskedPlaces, clipsOfCall, createWakeCalls, justReplayed, taleStatus } from "@/app/features/kid/wakeCalls";
import type { StorytellingWakeCheck } from "@/app/types/childReading";

const other: StorytellingWakeCheck = { addressed: false, hasQuestion: false, promptText: null, promptAudioUrl: null };
const called: StorytellingWakeCheck = { ...other, addressed: true };
const clip = (name: string) => new Blob([name]);
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

describe("taleStatus (biểu tượng Tale cho biết người kể đang làm gì)", () => {
  const ready = {
    on: true, listenOnly: false, bedtime: false, conversationOff: false, blocked: false, hasNarration: true, phase: "narrating" as const,
    micFailed: false, ready: true, hearing: false, checking: false, missed: false, problem: null,
  };
  const handsFreeStatus = (changes: Partial<typeof ready>, phrase: string | undefined) => taleStatus({ ...ready, ...changes }, phrase).text;
  const idle = {};

  it("never claims to listen while it cannot hear the child", () => {
    const notListening: Partial<Parameters<typeof taleStatus>[0]>[] = [
      { ready: false }, { hasNarration: false, ready: false }, { on: false }, { listenOnly: true }, { bedtime: true, listenOnly: true },
      { conversationOff: true, blocked: true }, { blocked: true }, { micFailed: true }, { problem: "offline" }, { problem: "refused" },
    ];
    for (const changes of notListening) expect(taleStatus({ ...ready, ...changes }, "Tale ơi").state, JSON.stringify(changes)).not.toBe("ready");
    expect(taleStatus(ready, "Tale ơi").state).toBe("ready");
  });

  it("says why the storyteller is resting and how to wake it", () => {
    expect(taleStatus({ ...ready, listenOnly: true }, "Tale ơi")).toEqual({ state: "resting", text: "Em đang bật Chỉ nghe nên Tale nghỉ. Tắt Chỉ nghe để gọi Tale nhé" });
    expect(taleStatus({ ...ready, listenOnly: true, bedtime: true }, "Tale ơi").text).toBe("Đến giờ ngủ rồi nên Tale chỉ kể chuyện thôi nhé");
    expect(taleStatus({ ...ready, on: false }, "Tale ơi").text).toBe("Tale đang ngủ. Em chạm vào Tale để gọi dậy nhé");
    expect(taleStatus({ ...ready, hasNarration: false }, "Tale ơi").text).toBe("Trang này chưa có giọng kể nên Tale chưa nghe em được");
    expect(taleStatus({ ...ready, ready: false }, "Tale ơi").text).toBe("Tale đang chuẩn bị nghe…");
  });

  it("reports a lost connection", () => {
    expect(taleStatus({ ...ready, problem: "offline" }, "Tale ơi")).toEqual({ state: "trouble", text: "Tale chưa nối được mạng, em gọi lại sau một chút nhé" });
    expect(taleStatus({ ...ready, problem: "refused" }, "Tale ơi").state).toBe("trouble");
  });

  it("follows the conversation", () => {
    expect((["inviting", "listening", "resolving", "responding"] as const).map((phase) => taleStatus({ ...ready, ready: false, phase }, "Tale ơi").state))
      .toEqual(["talking", "hearing", "thinking", "talking"]);
  });

  it("tells the child the exact words the server can recognise", () => {
    expect(handsFreeStatus(idle, "Kể chuyện ơi")).toBe("Em gọi “Kể chuyện ơi” rồi hỏi nhé");
    // Máy chủ nghe được tên thì cũng nghe được tiếng gọi tiếng Việt: chỉ cả hai để bé có cách khác khi bị nghe sai tên.
    expect(handsFreeStatus(idle, "Tale ơi")).toBe("Em gọi “Tale ơi” hoặc “Kể chuyện ơi” rồi hỏi nhé");
    // Máy chủ cũ chưa gửi tiếng gọi: chỉ biết tên.
    expect(handsFreeStatus(idle, undefined)).toBe("Em gọi “Tale ơi” rồi hỏi nhé");
  });

  it("says when speech was heard but not the name, instead of staying silent", () => {
    expect(handsFreeStatus({ ...idle, missed: true }, "Tale ơi")).toBe("Chưa nghe ra tên gọi, em gọi “Kể chuyện ơi” thử nhé");
    expect(handsFreeStatus({ ...idle, missed: true, hearing: true }, "Tale ơi")).toBe("Nghe thấy tiếng nói…");
  });

  it("puts a microphone problem and live hearing before the hint", () => {
    expect(handsFreeStatus({ ...idle, micFailed: true, ready: false }, "Tale ơi")).toContain("cho phép micro");
    expect(handsFreeStatus({ ...idle, hearing: true }, "Tale ơi")).toBe("Nghe thấy tiếng nói…");
    expect(handsFreeStatus({ ...idle, checking: true }, "Tale ơi")).toBe("Đang xem em có gọi Tale không…");
  });
});

describe("createAskedPlaces (TC13: câu hỏi thuộc về trang lúc bé bắt đầu nói)", () => {
  it("keeps the page the child spoke on after the story moved to the next page", () => {
    const places = createAskedPlaces<{ page: number }>();
    const question = clip("đoạn này kể gì");

    places.speechStarted({ page: 5 });
    places.recorded(question);
    places.speechStarted({ page: 6 });
    const later = clip("câu sau");
    places.recorded(later);

    expect(places.of(question)).toEqual({ page: 5 });
    expect(places.of(later)).toEqual({ page: 6 });
  });

  it("knows no place for a recording made with the button, so the current page is used", () => {
    const places = createAskedPlaces<{ page: number }>();
    places.speechStarted({ page: 5 });
    expect(places.of(clip("bấm nút"))).toBeUndefined();
    // Đoạn ghi không có lúc bắt đầu thì không mượn vị trí của đoạn trước.
    places.recorded(clip("a"));
    const second = clip("b");
    places.recorded(second);
    expect(places.of(second)).toBeUndefined();
  });

  it("keeps the place where the child began when several recordings are joined", () => {
    const places = createAskedPlaces<{ page: number }>();
    const [first, joined] = [clip("a"), clip("ab")];
    places.speechStarted({ page: 5 });
    places.recorded(first);
    places.joined(joined, first);
    expect(places.of(joined)).toEqual({ page: 5 });
  });
});

describe("createWakeCalls (gọi \"Tale ơi\" khi rảnh tay)", () => {
  const onCalled = vi.fn();
  let pending: { audio: Blob; signal: AbortSignal; resolve: (value: StorytellingWakeCheck | null) => void; reject: (reason: unknown) => void }[];
  const check = (audio: Blob, signal: AbortSignal) => new Promise<StorytellingWakeCheck | null>((resolve, reject) => {
    pending.push({ audio, signal, resolve, reject });
  });
  beforeEach(() => { pending = []; onCalled.mockReset(); });

  it("reports only speech that calls the storyteller", async () => {
    const calls = createWakeCalls(check, onCalled);
    const first = clip("a"), second = clip("b");
    calls.submit(first);
    pending[0].resolve(other); await flush();
    expect(onCalled).not.toHaveBeenCalled();
    calls.submit(second);
    pending[1].resolve(called); await flush();
    expect(onCalled).toHaveBeenCalledExactlyOnceWith(second, called, { followed: [], speaking: false });
  });

  it("tells the screen when the server heard no call", async () => {
    const onMissed = vi.fn();
    const calls = createWakeCalls(check, onCalled, { onMissed });
    calls.submit(clip("a"));
    pending[0].resolve(other); await flush();
    expect(onMissed).toHaveBeenCalledTimes(1);
    calls.submit(clip("b"));
    pending[1].resolve(called); await flush();
    expect(onMissed).toHaveBeenCalledTimes(1);
  });

  it("asks the child back only when the server is unsure and nothing newer was said", async () => {
    const onUnsure = vi.fn(), onMissed = vi.fn();
    const calls = createWakeCalls(check, onCalled, { onUnsure, onMissed });
    calls.submit(clip("a"));
    pending[0].resolve({ ...other, unsure: true }); await flush();
    expect([onUnsure.mock.calls.length, onMissed.mock.calls.length]).toEqual([1, 0]);
    calls.submit(clip("b")); calls.submit(clip("c"));
    pending[1].resolve({ ...other, unsure: true }); await flush();
    expect(onUnsure).toHaveBeenCalledTimes(1);
    expect(pending).toHaveLength(3);
  });

  it("reports a failed check instead of looking like it is still listening", async () => {
    const onFailed = vi.fn();
    const calls = createWakeCalls(check, onCalled, { onFailed });
    calls.submit(clip("a"));
    pending[0].reject(new Error("offline")); await flush();
    calls.submit(clip("b"));
    pending[1].resolve(null); await flush();
    expect(onFailed.mock.calls).toEqual([["offline"], ["refused"]]);
    calls.submit(clip("c")); calls.cancel();
    pending[2].reject(new Error("aborted")); await flush();
    expect(onFailed).toHaveBeenCalledTimes(2);
  });

  it("asks about one utterance at a time and checks every waiting one in order", async () => {
    const calls = createWakeCalls(check, onCalled);
    const [b, c] = [clip("b"), clip("c")];
    calls.submit(clip("a")); calls.submit(b); calls.submit(c);
    expect(pending).toHaveLength(1);
    pending[0].resolve(other); await flush();
    expect(pending[1].audio).toBe(b);
    // Tiếng truyện vọng lại ngay sau tiếng gọi không được đè mất tiếng gọi.
    pending[1].resolve(other); await flush();
    expect(pending[2].audio).toBe(c);
  });

  it("keeps only the newest few waiting so a noisy room does not pile up checks", async () => {
    const calls = createWakeCalls(check, onCalled);
    const waiting = ["b", "c", "d", "e"].map(clip);
    calls.submit(clip("a")); waiting.forEach(calls.submit);
    for (let index = 0; index < 4; index++) { pending[index].resolve(other); await flush(); }
    expect(pending.slice(1).map(p => p.audio)).toEqual(waiting.slice(1));
  });

  it("hands over what the child said after pausing, instead of losing it", async () => {
    const calls = createWakeCalls(check, onCalled);
    const [name, request, more] = [clip("Tale ơi"), clip("nghe lại"), clip("đoạn 1")];
    calls.submit(name); calls.submit(request); calls.submit(more);
    pending[0].resolve(called); await flush();
    expect(pending).toHaveLength(1);
    expect(onCalled).toHaveBeenCalledExactlyOnceWith(name, called, { followed: [request, more], speaking: false });
    // Lần gọi sau không mang theo lời cũ.
    calls.submit(clip("Tale ơi"));
    pending[1].resolve(called); await flush();
    expect(onCalled.mock.calls[1][2]).toEqual({ followed: [], speaking: false });
  });

  it("knows the child is still speaking when the name is confirmed", async () => {
    const calls = createWakeCalls(check, onCalled);
    calls.submit(clip("Tale ơi"));
    calls.speaking(true);
    pending[0].resolve(called); await flush();
    expect(onCalled.mock.calls[0][2]).toEqual({ followed: [], speaking: true });
    calls.speaking(false);
    calls.submit(clip("Tale ơi"));
    pending[1].resolve(called); await flush();
    expect(onCalled.mock.calls[1][2]).toEqual({ followed: [], speaking: false });
  });

  it("keeps the story going when the check fails, then still works", async () => {
    const calls = createWakeCalls(check, onCalled);
    calls.submit(clip("a"));
    pending[0].reject(new Error("offline")); await flush();
    calls.submit(clip("b"));
    pending[1].resolve(null); await flush();
    expect(onCalled).not.toHaveBeenCalled();
    calls.submit(clip("c"));
    expect(pending).toHaveLength(3);
  });

  it("ignores late results after cancel", async () => {
    const calls = createWakeCalls(check, onCalled);
    calls.submit(clip("a")); calls.submit(clip("b"));
    calls.cancel();
    expect(pending[0].signal.aborted).toBe(true);
    pending[0].resolve(called); await flush();
    expect(onCalled).not.toHaveBeenCalled();
    expect(pending).toHaveLength(1);
    calls.submit(clip("c"));
    expect(pending).toHaveLength(2);
  });
});

describe("clipsOfCall (bé ngừng một nhịp giữa tiếng gọi và yêu cầu)", () => {
  const [call, rest] = [clip("Tale ơi"), clip("nghe lại đoạn 1")];

  it("sends only the request when the first recording was just the name", () => {
    expect(clipsOfCall(call, called, [rest])).toEqual([rest]);
    expect(clipsOfCall(call, called, [])).toEqual([]);
  });

  it("keeps the beginning of the question when it was said together with the name", () => {
    expect(clipsOfCall(call, { ...called, hasQuestion: true }, [rest])).toEqual([call, rest]);
  });
});

describe("justReplayed (bé hỏi tiếp ngay sau khi Tale kể lại một đoạn)", () => {
  it("is open for a short while after a replay the child asked for, and never before one", () => {
    expect(justReplayed(null, 5_000)).toBe(false);
    expect(justReplayed(1_000, 1_000 + 14_000)).toBe(true);
    expect(justReplayed(1_000, 1_000 + AFTER_REPLAY_MS)).toBe(false);
  });
});
