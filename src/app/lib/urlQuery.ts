'use client';
import { useCallback, useReducer } from 'react';
import { useSearchParams } from 'next/navigation';

type QueryPatch = Record<string, string | number | null | undefined>;

/**
 * Lựa chọn trong trang (bé đang chọn, tab, mục đang mở) giữ trên URL để tải lại hoặc mở link vẫn về đúng chỗ.
 * Ghi bằng `history.replaceState` (Next đồng bộ với useSearchParams): không thêm lịch sử, không cuộn, không dựng lại trang.
 * Giá trị null/rỗng thì xoá tham số. Ngoài Next router (test) thì đọc thẳng `location.search`.
 */
export function useUrlQuery(): [URLSearchParams, (patch: QueryPatch) => void] {
  const nextParams = useSearchParams();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const params = new URLSearchParams(nextParams?.toString() ?? (typeof window === 'undefined' ? '' : window.location.search));
  const setQuery = useCallback((patch: QueryPatch) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '') url.searchParams.delete(key);
      else url.searchParams.set(key, String(value));
    }
    if (url.href === window.location.href) return;
    window.history.replaceState(null, '', url);
    rerender();
  }, []);
  return [params, setQuery];
}

/** Số nguyên dương từ query (id), sai thì null. */
export function queryId(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
