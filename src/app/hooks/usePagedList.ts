"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiResponse } from "@/app/types/auth";
import type { PagedResult } from "@/app/types/story";

type Key = string | number | null;

type PageState<T> = {
  key: Key;
  items: T[];
  totalCount: number;
  page: number;
  totalPages: number;
  loading: boolean;
  loaded: boolean;
  error: string | null;
};

const emptyState = <T,>(key: Key): PageState<T> => ({
  key, items: [], totalCount: 0, page: 1, totalPages: 0, loading: false, loaded: false, error: null,
});

export type PagedList<T> = Omit<PageState<T>, "key"> & {
  hasPrev: boolean;
  hasNext: boolean;
  setPage: (page: number) => void;
  /** Tải lại trang đang xem (hoặc trang vừa tải lỗi). */
  reload: () => void;
};

/** Phần phân trang của danh sách, không kèm các mục. */
export type ListPaging = Omit<PagedList<unknown>, "items">;

/**
 * Danh sách phân trang ở server (`PagedResult`). Đổi `resetKey` thì bỏ dữ liệu cũ và về trang 1;
 * tải lỗi thì giữ dữ liệu đang có. `auto: false`: chỉ tải khi gọi `reload` hoặc `setPage`.
 */
export function usePagedList<T>(
  fetchPage: (page: number) => Promise<ApiResponse<PagedResult<T>>>,
  resetKey: Key,
  { enabled = true, auto = true }: { enabled?: boolean; auto?: boolean } = {},
): PagedList<T> {
  const [state, setState] = useState<PageState<T>>(() => emptyState(resetKey));
  const fetchRef = useRef(fetchPage);
  const request = useRef(0);
  const wanted = useRef(1);

  useEffect(() => {
    fetchRef.current = fetchPage;
  }, [fetchPage]);

  const load = useCallback(async (page: number) => {
    if (!enabled) return;
    const id = ++request.current;
    let target = Math.max(1, page);
    setState((current) => ({ ...(current.key === resetKey ? current : emptyState<T>(resetKey)), loading: true }));
    for (;;) {
      wanted.current = target;
      const res = await fetchRef.current(target);
      if (id !== request.current) return;
      const data = res.success ? res.data : null;
      if (!data) {
        setState((current) => ({ ...current, loading: false, error: res.message || "Không tải được danh sách." }));
        return;
      }
      // Mục cuối của trang vừa bị xóa hoặc xử lý xong: lùi về trang cuối còn dữ liệu.
      if (data.items.length === 0 && data.totalPages > 0 && target > data.totalPages) {
        target = data.totalPages;
        continue;
      }
      setState({
        key: resetKey, items: data.items, totalCount: data.totalCount, page: target, totalPages: data.totalPages,
        loading: false, loaded: true, error: null,
      });
      return;
    }
  }, [enabled, resetKey]);

  useEffect(() => {
    // Bỏ qua phản hồi của khóa trước, kể cả khi danh sách này không tự tải.
    request.current++;
    wanted.current = 1;
    if (auto) void load(1);
  }, [auto, load]);

  const setPage = useCallback((page: number) => void load(page), [load]);
  const reload = useCallback(() => void load(wanted.current), [load]);

  const { items, totalCount, page, totalPages, loading, loaded, error } =
    enabled && state.key === resetKey ? state : emptyState<T>(resetKey);
  return {
    items, totalCount, page, totalPages, loading, loaded, error,
    hasPrev: page > 1, hasNext: page < totalPages, setPage, reload,
  };
}
