import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getSessionProfile: vi.fn(), session: { childProfileId: 1, accessToken: "token" } }));
vi.mock("@/app/services/childAccessService", () => ({ childAccessService: { getSessionProfile: api.getSessionProfile, readSession: () => api.session } }));

import { KID_STATUS_POLL_MS, useChildStatus, type ChildStatus } from "@/app/features/kid/useChildStatus";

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
  visibilityState: "visible",
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, "#text"),
});

const profile = (data: object = {}) => ({ success: true, message: "", data: { childProfileId: 1, nickname: "Bé Sen", disabledFeatures: ["child.notebook"], readingTime: { state: "Allowed" }, habit: null, ...data } });
const failed = { success: false, message: "Mất mạng", data: null };
let status: ChildStatus;
let root: Root;
function Harness({ childId }: { childId: number }) {
  const current = useChildStatus(childId);
  useEffect(() => { status = current; });
  return null;
}
const mount = (childId = 1) => act(async () => { root.render(<Harness childId={childId} />); });
const nextPoll = () => act(async () => { await vi.advanceTimersByTimeAsync(KID_STATUS_POLL_MS); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("HTMLIFrameElement", class {});
  api.session = { childProfileId: 1, accessToken: "token" };
  api.getSessionProfile.mockReset().mockResolvedValue(profile());
  root = createRoot(new TestNode(1, "DIV") as unknown as Element);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useChildStatus", () => {
  it("một lần gọi /me cho cả tên, chức năng bị tắt và giờ đọc", async () => {
    await mount();
    expect(api.getSessionProfile).toHaveBeenCalledTimes(1);
    expect(status).toMatchObject({ nickname: "Bé Sen", ready: true, error: null, readingTime: { state: "Allowed" } });
    expect([...status.disabledFeatures]).toEqual(["child.notebook"]);
  });

  it("lần đầu lỗi thì báo lỗi, lần sau được thì hết lỗi", async () => {
    api.getSessionProfile.mockResolvedValueOnce(failed);
    await mount();
    expect(status).toMatchObject({ ready: true, error: "Mất mạng", nickname: "" });
    expect(status.disabledFeatures.size).toBe(0);
    await nextPoll();
    expect(status).toMatchObject({ error: null, nickname: "Bé Sen" });
  });

  it("không nhận dữ liệu của bé khác", async () => {
    api.getSessionProfile.mockResolvedValue(profile({ childProfileId: 2 }));
    await mount();
    expect(status).toMatchObject({ ready: true, error: "Phiên của bé đã thay đổi.", nickname: "", readingTime: null });
    expect(status.disabledFeatures.size).toBe(0);
  });

  it("đã có dữ liệu thì lần sau lỗi vẫn giữ nguyên", async () => {
    await mount();
    const before = status;
    api.getSessionProfile.mockResolvedValue(failed);
    await nextPoll();
    expect(api.getSessionProfile).toHaveBeenCalledTimes(2);
    expect(status).toMatchObject({ nickname: "Bé Sen", ready: true, error: null, readingTime: before.readingTime });
    expect(status.disabledFeatures).toBe(before.disabledFeatures);
  });

  it("hỏi lại khi lần đầu chưa trả về: chờ lần mới, bỏ lần cũ", async () => {
    const answers: ((value: unknown) => void)[] = [];
    api.getSessionProfile.mockImplementation(() => new Promise((resolve) => { answers.push(resolve); }));
    await mount();
    await act(async () => { status.refresh(); });
    await act(async () => { answers[0](profile({ nickname: "Cũ" })); });
    expect(status).toMatchObject({ ready: false, nickname: "" });
    await act(async () => { answers[1](profile({ nickname: "Mới" })); });
    expect(status).toMatchObject({ ready: true, nickname: "Mới" });
  });

  it("cập nhật chức năng vừa bị tắt, giữ nguyên Set khi danh sách không đổi", async () => {
    await mount();
    const first = status.disabledFeatures;
    await nextPoll();
    expect(status.disabledFeatures).toBe(first);
    api.getSessionProfile.mockResolvedValue(profile({ disabledFeatures: ["child.notebook", "child.rewards"] }));
    await nextPoll();
    expect([...status.disabledFeatures]).toEqual(["child.notebook", "child.rewards"]);
  });

  it("đổi bé thì về trạng thái chưa tải", async () => {
    await mount();
    api.session = { childProfileId: 2, accessToken: "token-2" };
    api.getSessionProfile.mockReturnValue(new Promise(() => {}));
    await mount(2);
    expect(status).toMatchObject({ ready: false, nickname: "", readingTime: null, error: null });
    expect(status.disabledFeatures.size).toBe(0);
  });
});
