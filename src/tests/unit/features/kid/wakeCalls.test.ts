import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWakeCalls, handsFreeStatus } from "@/app/features/kid/wakeCalls";
import type { StorytellingWakeCheck } from "@/app/types/childReading";

const other: StorytellingWakeCheck = { addressed: false, hasQuestion: false, promptText: null, promptAudioUrl: null };
const called: StorytellingWakeCheck = { ...other, addressed: true };
const clip = (name: string) => new Blob([name]);
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

describe("handsFreeStatus (dòng chỉ dẫn khi rảnh tay)", () => {
  const idle = { micFailed: false, listening: true, hearing: false, checking: false };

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
    expect(handsFreeStatus({ ...idle, micFailed: true, listening: false }, "Tale ơi")).toContain("cho phép micro");
    expect(handsFreeStatus({ ...idle, hearing: true }, "Tale ơi")).toBe("Nghe thấy tiếng nói…");
    expect(handsFreeStatus({ ...idle, checking: true }, "Tale ơi")).toBe("Đang xem em có gọi người kể không…");
    expect(handsFreeStatus({ ...idle, listening: false }, "Tale ơi")).toBeNull();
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
    expect(onCalled).toHaveBeenCalledExactlyOnceWith(second, called);
  });

  it("tells the screen when the server heard no call", async () => {
    const onMissed = vi.fn();
    const calls = createWakeCalls(check, onCalled, onMissed);
    calls.submit(clip("a"));
    pending[0].resolve(other); await flush();
    expect(onMissed).toHaveBeenCalledTimes(1);
    calls.submit(clip("b"));
    pending[1].resolve(called); await flush();
    expect(onMissed).toHaveBeenCalledTimes(1);
  });

  it("asks about one utterance at a time and keeps only the newest one waiting", async () => {
    const calls = createWakeCalls(check, onCalled);
    const newest = clip("c");
    calls.submit(clip("a")); calls.submit(clip("b")); calls.submit(newest);
    expect(pending).toHaveLength(1);
    pending[0].resolve(other); await flush();
    expect(pending).toHaveLength(2);
    expect(pending[1].audio).toBe(newest);
  });

  it("drops the waiting utterance once the storyteller has been called", async () => {
    const calls = createWakeCalls(check, onCalled);
    calls.submit(clip("a")); calls.submit(clip("b"));
    pending[0].resolve(called); await flush();
    expect(pending).toHaveLength(1);
    expect(onCalled).toHaveBeenCalledTimes(1);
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
