"use client";

import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import Pager from "@/app/components/Pager";
import { jumpToSection } from "@/app/features/library/LibraryDiscoveryHighlights";
import { Shelf, ShelfRow } from "@/app/features/library/Shelf";
import { paginate } from "@/app/lib/paginate";

const PAGE_SIZE = 24;
/** Số truyện vẽ trong hàng ngang khi chưa mở kệ; xem đủ thì bấm "Xem tất cả". */
const ROW_LIMIT = 12;
const OPEN_SHELF_ID = "created-open-shelf";

type StoryShelf<T> = { id: string; title: string; accent?: boolean; items: T[] };

/** Các kệ truyện của trang "Truyện đã tạo" (phụ huynh) và "Truyện của tôi" (Creator); kệ đang mở thì hiện dạng lưới có phân trang. */
export default function StoryShelves<T>({ shelves, openId, onOpen, page, onPage, idOf, card }: {
  shelves: StoryShelf<T>[];
  openId: string | null;
  onOpen: (id: string | null) => void;
  /** Trang do trang cha giữ, vì màn đọc thử thay cả cây giao diện này. */
  page: number;
  onPage: (page: number) => void;
  idOf: (story: T) => number;
  card: (story: T) => ReactNode;
}) {
  const ids = (items: T[]) => items.map((story) => ({ id: idOf(story) }));
  const open = shelves.find((shelf) => shelf.id === openId);
  if (open) {
    const paged = paginate(open.items, page, PAGE_SIZE);
    return (
      <div id={OPEN_SHELF_ID} tabIndex={-1} className="created-open-shelf">
        <Shelf title={open.title} sub={`${open.items.length} truyện`} items={ids(paged.items)}>
          <button className="shelf-back" onClick={() => onOpen(null)}><ChevronLeft className="ic" />Quay lại</button>
          <div className="created-grid">{paged.items.map(card)}</div>
          <Pager page={paged.page} totalPages={paged.totalPages} hasPrev={paged.page > 1} hasNext={paged.page < paged.totalPages}
            onPage={(next) => { onPage(next); jumpToSection(OPEN_SHELF_ID); }} />
        </Shelf>
      </div>
    );
  }
  return shelves.map((shelf) => {
    const row = shelf.items.slice(0, ROW_LIMIT);
    return (
      <Shelf key={shelf.id} accent={shelf.accent} title={shelf.title} sub={`${shelf.items.length} truyện`} items={ids(row)}
        onAll={shelf.items.length > 5 ? () => onOpen(shelf.id) : undefined}>
        <ShelfRow>{row.map(card)}</ShelfRow>
      </Shelf>
    );
  });
}
