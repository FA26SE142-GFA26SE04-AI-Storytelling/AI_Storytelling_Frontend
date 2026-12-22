import type { ApiResponse } from "@/app/types/auth";
import type { PagedResult } from "@/app/types/story";

/** Cỡ trang lớn nhất backend cho phép. */
export const MAX_PAGE_SIZE = 100;

/** Tải lần lượt mọi trang. Một trang lỗi thì báo lỗi cho cả lần tải, không trả danh sách thiếu. */
export async function loadAllPages<T extends { id: number }>(
  fetchPage: (pageIndex: number) => Promise<ApiResponse<PagedResult<T>>>,
): Promise<ApiResponse<T[]>> {
  // Có mục mới giữa hai lần tải thì các mục dịch xuống, nên cùng một mục có thể về hai lần.
  const byId = new Map<number, T>();
  for (let pageIndex = 1; ; pageIndex++) {
    const res = await fetchPage(pageIndex);
    if (!res.success || !res.data) return { ...res, success: false, data: null };
    for (const item of res.data.items) if (!byId.has(item.id)) byId.set(item.id, item);
    if (!res.data.hasNextPage || res.data.items.length === 0) return { ...res, data: [...byId.values()] };
  }
}
