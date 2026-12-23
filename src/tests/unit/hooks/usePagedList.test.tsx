import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({ ...(await original<object>()), ...(await import("../helpers/hookHost")).hooks }));

import { usePagedList } from "@/app/hooks/usePagedList";
import type { ApiResponse } from "@/app/types/auth";
import type { PagedResult } from "@/app/types/story";
import { createHost } from "../helpers/hookHost";

type Row = { id: number };
type Reply = ApiResponse<PagedResult<Row>>;

function pageOf(rows: Row[], pageIndex: number, pageSize = 2): Reply {
  const totalPages = Math.ceil(rows.length / pageSize);
  return {
    success: true, message: "",
    data: {
      items: rows.slice((pageIndex - 1) * pageSize, pageIndex * pageSize),
      totalCount: rows.length, pageIndex, pageSize, totalPages,
      hasPreviousPage: pageIndex > 1, hasNextPage: pageIndex < totalPages,
    },
  };
}
const rowsOf = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1 }));

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
let host: ReturnType<typeof createHost> | null = null;
const resetHost = () => { host?.unmount(); host = null; };
/** Dựng hook trong một component rỗng; mỗi lần gọi là một lượt render, trả về giá trị mới nhất. */
function probe<R>(useValue: () => R) {
  let value: R;
  function Probe() { value = useValue(); return null; }
  return () => {
    if (host) host.render();
    else host = createHost(() => <Probe />);
    return value;
  };
}

afterEach(resetHost);

describe("usePagedList", () => {
  it("tải trang 1, chuyển trang và giữ trang khi tải lại", async () => {
    const fetchPage = vi.fn(async (page: number) => pageOf(rowsOf(5), page));
    const run = probe(() => usePagedList(fetchPage, "a"));
    expect(run().loaded).toBe(false);
    await flush();
    expect(run()).toMatchObject({ items: [{ id: 1 }, { id: 2 }], totalCount: 5, page: 1, totalPages: 3, hasPrev: false, hasNext: true, loaded: true });
    run().setPage(2);
    await flush();
    expect(run()).toMatchObject({ items: [{ id: 3 }, { id: 4 }], page: 2, hasPrev: true });
    run().reload();
    await flush();
    expect(fetchPage).toHaveBeenLastCalledWith(2);
  });

  it("trang rỗng sau khi xóa mục cuối thì lùi về trang cuối còn dữ liệu", async () => {
    let rows = rowsOf(5);
    const run = probe(() => usePagedList(async (page: number) => pageOf(rows, page), "a"));
    run();
    await flush();
    run().setPage(3);
    await flush();
    rows = rowsOf(4);
    run().reload();
    await flush();
    expect(run()).toMatchObject({ page: 2, items: [{ id: 3 }, { id: 4 }] });
  });

  it("đổi khóa thì bỏ dữ liệu cũ, về trang 1 và bỏ qua phản hồi đến muộn", async () => {
    const waiting: ((reply: Reply) => void)[] = [];
    const slow = () => new Promise<Reply>((resolve) => waiting.push(resolve));
    let key = "a";
    let fetchPage: (page: number) => Promise<Reply> = async (page) => pageOf(rowsOf(5), page);
    const run = probe(() => usePagedList(fetchPage, key));
    run();
    await flush();
    fetchPage = slow;
    run();
    run().setPage(2);
    key = "b";
    fetchPage = async () => pageOf([{ id: 90 }], 1);
    expect(run()).toMatchObject({ items: [], totalCount: 0 });
    await flush();
    waiting[0](pageOf(rowsOf(5), 2));
    await flush();
    expect(run()).toMatchObject({ items: [{ id: 90 }], page: 1, totalCount: 1 });
  });

  it("lỗi thì giữ dữ liệu đang có, tải lại thành công thì xóa lỗi", async () => {
    let fail = false;
    const run = probe(() => usePagedList(
      async (page: number): Promise<Reply> => fail ? { success: false, message: "Mất mạng", data: null } : pageOf(rowsOf(5), page), "a"));
    run();
    await flush();
    fail = true;
    run().setPage(2);
    await flush();
    expect(run()).toMatchObject({ error: "Mất mạng", page: 1, items: [{ id: 1 }, { id: 2 }] });
    fail = false;
    run().reload();
    await flush();
    expect(run()).toMatchObject({ error: null, page: 2 });
  });

  it("chỉ tải khi được gọi nếu auto là false, và không tải khi bị tắt", async () => {
    const fetchPage = vi.fn(async (page: number) => pageOf(rowsOf(1), page));
    const manual = probe(() => usePagedList(fetchPage, "a", { auto: false }));
    manual();
    await flush();
    expect(fetchPage).not.toHaveBeenCalled();
    manual().reload();
    await flush();
    expect(manual().totalCount).toBe(1);
    resetHost();
    fetchPage.mockClear();
    const off = probe(() => usePagedList(fetchPage, "a", { enabled: false }));
    off();
    off().reload();
    await flush();
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
