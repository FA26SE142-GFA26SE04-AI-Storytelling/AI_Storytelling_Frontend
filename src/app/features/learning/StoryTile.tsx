"use client";

import { useRef } from "react";
import { bounce, jelly } from "@/app/lib/motion";
import { ChevronRight } from "lucide-react";
import type { ParentReadingFeedbackItem, ReadingFeedbackFilter } from "@/app/types/childReading";
import { shortDate } from "./learningData";
import { completionPill, feelingPill, quizPill } from "./resultPills";

export interface StoryTileProps {
  /** Các lần đọc của truyện nằm trong trang danh sách đang xem (có thể thiếu lần cũ ở trang sau). */
  items: ParentReadingFeedbackItem[];
  filter: ReadingFeedbackFilter;
  /** Giá trị CSS background của bìa (useStoryCovers), bìa mẫu khi chưa có. */
  cover: string;
  /** Bấm ô truyện: mở trang chi tiết truyện. */
  onOpen: () => void;
}

export default function StoryTile({ items, filter, cover, onOpen }: StoryTileProps) {
  const coverRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  if (!items.length) return null;

  const latest = items[0];
  const title = latest.title;
  // Lọc "Đã đọc xong" + "Tất cả" thì readCount từ API là tổng chính xác; còn lại đếm theo trang đang xem.
  const total = filter.status === "Completed" && filter.range === "all" ? Math.max(latest.readCount ?? 0, items.length) : items.length;
  /** Bấm cả ô (hoặc nút "N lần đọc"): nút rung kiểu thạch, bìa nảy nhẹ rồi mở chi tiết. */
  const open = () => {
    jelly(btnRef.current);
    bounce(coverRef.current);
    onOpen();
  };

  return (
    // Bấm chuột ở đâu trên ô cũng mở; bàn phím dùng nút "N lần đọc" (sự kiện click nổi lên ô).
    <div className="lr-story" onClick={open}>
      <div className="lr-story-main">
        <div ref={coverRef} className="lr-story-cover-wrap"><span className="lr-story-cover" role="img" aria-label={`Bìa truyện ${title}`} style={{ background: cover }} /></div>
        <h3 className="lr-story-title">{title}</h3>
        <div className="lr-pills">
          {/* shortcut: chỉ tính các lần đọc của trang danh sách đang xem; trang chi tiết truyện tải đủ nên số ở đó chính xác hơn. */}
          {completionPill(items)}
          {feelingPill(latest)}
          {quizPill(latest)}
        </div>
        <div className="lr-story-meta">
          Lần gần nhất {shortDate(latest.completedAt ?? latest.startedAt)}
        </div>
        <button ref={btnRef} type="button" className="btn btn-g lr-story-toggle">
          <span>{total} lần đọc</span>
          <ChevronRight className="ic lr-story-chev" aria-hidden />
        </button>
      </div>
    </div>
  );
}
