import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());
vi.mock("@/app/services/childReadingService", () => ({ childNotebookService: { list } }));
vi.mock("@/app/lib/toast", () => ({ showToast }));

import { useNotebookEntries } from "@/app/features/kid/useNotebookEntries";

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

type State = ReturnType<typeof useNotebookEntries>;
type Reply = { success: boolean; message: string; data: { entryId: number }[] | null };
let root: Root;
/** Mọi lần vẽ, kể cả lần đầu trước khi effect chạy. */
let renders: State[];
let replies: { resolve: (r: Reply) => void; signal: AbortSignal }[];

function Harness({ enabled, revision }: { enabled: boolean; revision: number }) {
  const current = useNotebookEntries("token", enabled, revision);
  useEffect(() => { renders.push(current); });
  return null;
}
const render = (enabled: boolean, revision = 0) => act(async () => { root.render(<Harness enabled={enabled} revision={revision} />); });
const reply = (index: number, ids: number[]) =>
  act(async () => { replies[index].resolve({ success: true, message: "", data: ids.map((entryId) => ({ entryId })) }); });
const ids = () => renders.at(-1)!.entries.map((e) => e.entryId);

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", testDocument);
  vi.stubGlobal("HTMLIFrameElement", class {});
  renders = [];
  replies = [];
  showToast.mockReset();
  list.mockReset().mockImplementation((_token: string, signal: AbortSignal) =>
    new Promise<Reply>((resolve) => { replies.push({ resolve, signal }); }));
  root = createRoot(new TestNode(1, "DIV") as unknown as Element);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.unstubAllGlobals();
});

describe("useNotebookEntries", () => {
  it("chưa bật: không tải", async () => {
    await render(false);
    await render(false, 1);
    expect(list).not.toHaveBeenCalled();
    expect(renders.at(-1)).toEqual({ entries: [], loading: false });
  });

  it("bật: tải một lần, báo đang tải từ lần vẽ đầu", async () => {
    await render(true);
    expect(renders[0]).toEqual({ entries: [], loading: true });
    await reply(0, [7]);
    expect(list).toHaveBeenCalledTimes(1);
    expect(ids()).toEqual([7]);
    expect(renders.at(-1)!.loading).toBe(false);
  });

  it("đổi revision khi đang bật: tải lại", async () => {
    await render(true);
    await reply(0, [7, 8]);
    await render(true, 1);
    expect(renders.at(-1)).toEqual({ entries: [], loading: true });
    await reply(1, [8]);
    expect(list).toHaveBeenCalledTimes(2);
    expect(ids()).toEqual([8]);
  });

  it("tắt rồi bật lại khi request cũ chưa xong: bỏ phản hồi cũ", async () => {
    await render(true);
    await render(false);
    expect(replies[0].signal.aborted).toBe(true);
    await render(true);
    await reply(1, [2]);
    await reply(0, [1]);
    expect(ids()).toEqual([2]);
  });

  it("mở lại sau khi đã tải: lấy bản mới, không hiện bản cũ", async () => {
    await render(true);
    await reply(0, [1]);
    await render(false);
    renders = [];
    await render(true);
    expect(renders[0]).toEqual({ entries: [], loading: true });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("lỗi: báo toast và hết trạng thái đang tải", async () => {
    await render(true);
    await act(async () => { replies[0].resolve({ success: false, message: "Không tải được sổ tay.", data: null }); });
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith("Không tải được sổ tay.", "err");
    expect(renders.at(-1)).toEqual({ entries: [], loading: false });
  });
});
