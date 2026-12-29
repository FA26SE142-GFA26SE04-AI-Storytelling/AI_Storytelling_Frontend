import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ start: vi.fn(), content: vi.fn(), signal: vi.fn(), progress: vi.fn(), complete: vi.fn() }));
vi.mock("@/app/services/childReadingService", () => ({ childReadingService: api, childNotebookService: {} }));
vi.mock("@/app/services/notificationRealtime", () => ({ subscribeChildActivity: () => () => {} }));
vi.mock("@/app/lib/useAuthedMediaUrl", () => ({ prefetchMedia: () => null }));
const narrating = vi.hoisted(() => ({ value: false }));
vi.mock("@/app/lib/kidActivity", async (original) => ({ ...await original<object>(), isNarrating: () => narrating.value }));

import { useChildReader } from "@/app/features/kid/useChildReader";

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
  visibilityState: "visible", hasFocus: () => true,
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, "#text"),
});

const ok = (data: unknown) => ({ success: true, status: 200, message: "", data });
const failed = (status: number) => ({ success: false, status, message: "Lỗi", data: null });
const scene = (sceneIndex: number) => ({ sceneId: sceneIndex + 1, sceneIndex, text: "Chữ", illustrationUrl: null, segments: [], interaction: null });

let reader: ReturnType<typeof useChildReader>;
let root: Root;
const onLibrary = vi.fn();
function Harness() {
  const current = useChildReader("token", onLibrary);
  useEffect(() => { reader = current; });
  return null;
}
const nextSignal = () => act(async () => { await vi.advanceTimersByTimeAsync(8_000); });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("HTMLIFrameElement", class {});
  api.start.mockReset().mockResolvedValue(ok({ sessionId: 44, storyId: 116, lastPage: 1, lastReadingMode: null }));
  api.content.mockReset().mockResolvedValue(ok({ sessionId: 44, storyId: 116, scenes: [scene(0), scene(1)], vocabulary: [] }));
  api.signal.mockReset().mockResolvedValue(ok({ shouldExit: false, readingTime: null }));
  api.progress.mockReset();
  root = createRoot(new TestNode(1, "DIV") as unknown as Element);
  await act(async () => { root.render(<Harness />); });
  await act(async () => { await reader.open({ storyId: 116 }); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  testDocument.visibilityState = "visible";
  narrating.value = false;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("giọng đọc bài học khi bé đọc xong", () => {
  const lesson = { sessionId: 44, storyId: 116, scenes: [scene(0)], vocabulary: [], lessonMessage: "Cáo đã chia bánh.", lessonAudioUrl: null, lessonWordTimingsJson: null };
  beforeEach(async () => {
    api.content.mockResolvedValue(ok(lesson));
    api.progress.mockResolvedValue(ok({ page: 1, readingMode: "ReadFirst" }));
    api.complete.mockReset().mockResolvedValue(ok({ sessionId: 44, expGained: 0, newBadges: [] }));
    await act(async () => { await reader.open({ storyId: 116 }); });
  });

  it("file vừa tạo xong trong lúc bé đọc thì dùng ngay", async () => {
    api.content.mockResolvedValue(ok({ ...lesson, lessonAudioUrl: "https://cdn.test/lesson.mp3", lessonWordTimingsJson: "[]" }));
    await act(async () => { await reader.complete(); });
    expect(reader.done).toBe(true);
    expect(reader.content).toMatchObject({ lessonAudioUrl: "https://cdn.test/lesson.mp3", lessonWordTimingsJson: "[]" });
  });

  it("máy chủ lỗi hoặc trả lời quá chậm thì bé vẫn đọc xong bình thường", async () => {
    for (const slow of [() => Promise.reject(new Error("mạng")), () => new Promise(() => {})]) {
      await act(async () => { await reader.open({ storyId: 116 }); });
      api.content.mockImplementationOnce(slow);
      await act(async () => { const finished = reader.complete(); await vi.advanceTimersByTimeAsync(2_500); await finished; });
      expect(reader.done).toBe(true);
      expect(reader.content?.lessonAudioUrl).toBeNull();
    }
  });
});

describe("chế độ đọc trong hồ sơ của bé", () => {
  const voiced = { ...scene(0), segments: [{ segmentId: 1, segmentOrder: 0, text: "Chữ", audioUrl: "https://cdn.test/a.mp3", wordTimingsJson: null }] };
  const reopen = async (started: object, scenes: object[]) => {
    api.start.mockResolvedValue(ok({ sessionId: 45, storyId: 116, lastPage: 1, resumed: false, lastReadingMode: null, ...started }));
    api.content.mockResolvedValue(ok({ sessionId: 45, storyId: 116, scenes, vocabulary: [] }));
    await act(async () => { await reader.open({ storyId: 116 }); });
  };

  it("Nghe là chính: tự kể khi mở truyện và ghi lần đọc là nghe", async () => {
    await reopen({ preferredReadingMode: "ListenFirst" }, [voiced, scene(1)]);
    expect(reader).toMatchObject({ autoNarrate: true, mode: "ListenFirst" });
  });

  it("Nghe là chính nhưng truyện chưa có giọng kể thì không tự kể", async () => {
    await reopen({ preferredReadingMode: "ListenFirst" }, [scene(0), scene(1)]);
    expect(reader).toMatchObject({ autoNarrate: false, mode: "ReadFirst" });
  });

  it("Tự đọc: không tự kể, lần đọc mới không dính lần nghe trước", async () => {
    await reopen({ preferredReadingMode: "ReadFirst", lastReadingMode: "ListenFirst" }, [voiced]);
    expect(reader).toMatchObject({ autoNarrate: false, mode: "ReadFirst" });
  });

  it("Tự đọc: đọc tiếp phiên dở đã nghe thì vẫn ghi là nghe", async () => {
    await reopen({ preferredReadingMode: "ReadFirst", lastReadingMode: "ListenFirst", resumed: true }, [voiced]);
    expect(reader).toMatchObject({ autoNarrate: false, mode: "ListenFirst" });
  });

  it("máy chủ cũ chưa trả chế độ đọc thì giữ như trước, không tự kể", async () => {
    await reopen({}, [voiced]);
    expect(reader).toMatchObject({ autoNarrate: false, mode: "ReadFirst" });
  });
});

describe("màn đọc khi mất máy chủ", () => {
  it.each([0, 503])("khoá khi lưu trang lỗi %i rồi tự mở lại khi máy chủ trả lời", async (status) => {
    api.progress.mockResolvedValueOnce(failed(status));
    api.signal.mockResolvedValue(failed(status));
    await act(async () => { await reader.save(2); });
    expect(reader).toMatchObject({ blocked: true, offline: true });
    await nextSignal();
    expect(reader.blocked).toBe(true);

    api.signal.mockResolvedValue(ok({ shouldExit: false, readingTime: null }));
    await nextSignal();
    expect(reader).toMatchObject({ blocked: false, offline: false });

    api.progress.mockResolvedValueOnce(ok({ page: 2, readingMode: "ReadFirst" }));
    await act(async () => { await reader.save(2); });
    expect(reader.page).toBe(2);
  });

  it("phiên đọc đã kết thúc (409) thì vẫn khoá dù máy chủ trả lời", async () => {
    api.progress.mockResolvedValueOnce(failed(409));
    await act(async () => { await reader.save(2); });
    await nextSignal();
    expect(reader).toMatchObject({ blocked: true, offline: false });
  });
});

describe("Admin tắt Tale khi bé đang đọc", () => {
  it("chỉ ẩn Tale: truyện, trang và phiên đọc giữ nguyên", async () => {
    api.content.mockResolvedValue(ok({ sessionId: 44, storyId: 116, scenes: [scene(0), scene(1)], vocabulary: [], storytellingConversationEnabled: true }));
    await act(async () => { await reader.open({ storyId: 116 }); });
    expect(reader.content?.storytellingConversationEnabled).toBe(true);
    await act(async () => { reader.closeTale(); });
    expect(reader.content).toMatchObject({ storytellingConversationEnabled: false, scenes: [{ sceneId: 1 }, { sceneId: 2 }] });
    expect(reader).toMatchObject({ blocked: false, done: false, page: 1, session: { sessionId: 44 } });
  });
});

describe("tín hiệu khi tab bị ẩn", () => {
  const show = (state: "visible" | "hidden") => act(async () => {
    testDocument.visibilityState = state;
    testDocument.dispatchEvent(new Event("visibilitychange"));
  });

  it("ẩn và im lặng: không hỏi", async () => {
    await show("hidden");
    const before = api.signal.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(24_000); });
    expect(api.signal).toHaveBeenCalledTimes(before);
  });

  it("ẩn nhưng đang phát giọng đọc: vẫn hỏi", async () => {
    narrating.value = true;
    await show("hidden");
    const before = api.signal.mock.calls.length;
    await nextSignal();
    expect(api.signal).toHaveBeenCalledTimes(before + 1);
  });

  it("hiện lại: hỏi ngay, rồi hỏi tiếp mỗi 8 giây", async () => {
    await show("hidden");
    const before = api.signal.mock.calls.length;
    await show("visible");
    expect(api.signal).toHaveBeenCalledTimes(before + 1);
    await nextSignal();
    expect(api.signal).toHaveBeenCalledTimes(before + 2);
  });

  it("hiện lại nhiều lần khi request đang chạy: chỉ một request", async () => {
    await show("hidden");
    const before = api.signal.mock.calls.length;
    let answer: (value: unknown) => void = () => {};
    api.signal.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    for (let i = 0; i < 3; i++) { await show("visible"); await show("hidden"); }
    await show("visible");
    expect(api.signal).toHaveBeenCalledTimes(before + 1);
    await act(async () => { answer(ok({ shouldExit: false, readingTime: null })); });
  });

  it("hiện lại và nhận 403: đóng truyện", async () => {
    await show("hidden");
    onLibrary.mockClear();
    api.signal.mockResolvedValue(failed(403));
    await show("visible");
    expect(reader.content).toBeNull();
    expect(onLibrary).toHaveBeenCalled();
  });
});
