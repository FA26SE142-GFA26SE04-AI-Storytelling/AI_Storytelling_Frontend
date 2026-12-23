import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getStorySummary: vi.fn(), getStories: vi.fn() }));
vi.mock("@/app/services/storyService", () => ({ storyService: api }));
vi.mock("@/app/services/childProfileService", () => ({ childProfileService: { getMyChildProfiles: async () => ({ success: true, message: "", data: [] }) } }));
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock("@/app/features/staff/staffAccess", () => ({ useAccessLookup: () => () => ({ state: "Enabled" }) }));

import { useWorkspaceData, WorkspaceDataProvider } from "@/app/context/WorkspaceDataContext";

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

const summary = (count: number) => ({ success: true, message: "", data: { groups: [{ status: "ContentReview", isPublished: false, source: "Ai", count }] } });
let data: ReturnType<typeof useWorkspaceData>;
let root: Root;
function Harness() {
  const current = useWorkspaceData();
  useEffect(() => { data = current; });
  return null;
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("HTMLIFrameElement", class {});
  api.getStories.mockReset();
  api.getStorySummary.mockReset().mockResolvedValue(summary(2));
  root = createRoot(new TestNode(1, "DIV") as unknown as Element);
  await act(async () => { root.render(<WorkspaceDataProvider><Harness /></WorkspaceDataProvider>); });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.unstubAllGlobals();
});

describe("số đếm truyện của khu phụ huynh", () => {
  it("vào khu phụ huynh chỉ tải số đếm, không tải danh sách truyện", () => {
    expect(api.getStorySummary).toHaveBeenCalledTimes(1);
    expect(api.getStories).not.toHaveBeenCalled();
    expect(data.storyCounts).toMatchObject({ total: 2, review: 2 });
    expect(data.error).toBeNull();
  });

  it("tải lại lỗi thì giữ số cũ và báo lỗi", async () => {
    api.getStorySummary.mockResolvedValue({ success: false, message: "Mất mạng", data: null });
    await act(async () => { await data.reload(); });
    expect(data.storyCounts.review).toBe(2);
    expect(data.error).toBe("Mất mạng");
  });

  it("kết quả của lần tải cũ về sau không đè lần mới", async () => {
    let late: (value: unknown) => void = () => {};
    api.getStorySummary.mockReturnValueOnce(new Promise((resolve) => { late = resolve; })).mockResolvedValueOnce(summary(5));
    await act(async () => {
      const first = data.reload();
      await data.reload();
      late(summary(9));
      await first;
    });
    expect(data.storyCounts.review).toBe(5);
  });
});
