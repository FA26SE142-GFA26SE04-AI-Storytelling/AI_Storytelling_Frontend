import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ start: vi.fn(), content: vi.fn(), signal: vi.fn(), progress: vi.fn() }));
vi.mock("@/app/services/childReadingService", () => ({ childReadingService: api, childNotebookService: {} }));
vi.mock("@/app/services/notificationRealtime", () => ({ subscribeChildActivity: () => () => {} }));
vi.mock("@/app/lib/useAuthedMediaUrl", () => ({ prefetchMedia: () => null }));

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
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
