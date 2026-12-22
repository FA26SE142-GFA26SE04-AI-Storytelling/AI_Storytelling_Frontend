"use client";

import { useCallback, useState } from "react";

/** Số trang của một danh sách lọc phía client. `key` gộp mọi bộ lọc và cách sắp xếp: `key` đổi thì về trang 1 ngay trong lần vẽ đó. */
export function usePageState(key: string) {
  const [state, setState] = useState({ key, page: 1 });
  const setPage = useCallback((page: number) => setState({ key, page }), [key]);
  return [state.key === key ? state.page : 1, setPage] as const;
}
