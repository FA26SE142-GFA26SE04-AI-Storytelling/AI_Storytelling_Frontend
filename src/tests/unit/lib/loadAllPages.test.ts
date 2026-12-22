import { describe, expect, it, vi } from "vitest";
import { loadAllPages } from "@/app/lib/loadAllPages";

const page = (ids: number[], pageIndex: number, totalPages: number) => ({
  success: true, message: "",
  data: { items: ids.map((id) => ({ id })), totalCount: 0, pageIndex, pageSize: 100, totalPages, hasPreviousPage: pageIndex > 1, hasNextPage: pageIndex < totalPages },
});

describe("loadAllPages", () => {
  it("gộp mọi trang và bỏ mục trùng", async () => {
    const fetchPage = vi.fn(async (index: number) => page(index === 1 ? [3, 2] : [2, 1], index, 2));
    expect((await loadAllPages(fetchPage)).data).toEqual([{ id: 3 }, { id: 2 }, { id: 1 }]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("một trang lỗi thì báo lỗi, không trả danh sách thiếu", async () => {
    const result = await loadAllPages(async (index: number) =>
      index === 1 ? page([1], 1, 2) : { success: false, message: "Mất mạng", data: null });
    expect(result).toMatchObject({ success: false, message: "Mất mạng", data: null });
  });
});
