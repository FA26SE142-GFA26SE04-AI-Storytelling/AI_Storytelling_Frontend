"use client";

import { ArrowLeft, ChevronRight, History, Trophy } from "lucide-react";
import { useRiseIn } from "@/app/lib/motion";
import type { ParentReadingFeedbackItem, ReadingFeedbackFilter } from "@/app/types/childReading";
import { shortDate, useReadingFeedback } from "./learningData";
import { feelingPill } from "./resultPills";
import SessionRings, { bestReading, ringStats, storyCompletion } from "./SessionRings";

export interface StoryDetailProps {
  storyId: number;
  /** Các lần đọc của truyện nằm trong trang danh sách đang xem, dùng tạm khi chưa tải đủ. */
  items: ParentReadingFeedbackItem[];
  childId: number;
  filter: ReadingFeedbackFilter;
  /** Giá trị CSS background của bìa (useStoryCovers). */
  cover: string;
  onBack: () => void;
  /** Bấm một lần đọc: mở trang chi tiết lần đọc đó. */
  onSelect: (item: ParentReadingFeedbackItem) => void;
}

/** Số liệu chính của một lần đọc, cùng cách tính với các vòng phần trăm. */
function runStats(i: ParentReadingFeedbackItem) {
  const s = ringStats(i);
  return [i.totalPages > 0 && `Đọc ${s.readPct}%`, s.listenTotal > 0 && `Tương tác ${s.listenPct}%`].filter(Boolean).join(" · ");
}

/** Trang chi tiết một truyện: vòng của lần đọc tốt nhất, câu đố tốt nhất và danh sách các lần đọc. */
export default function StoryDetail({ storyId, items: pageItems, childId, filter, cover, onBack, onSelect }: StoryDetailProps) {
  // Tải đủ các lần đọc của riêng truyện này (lọc storyId), không chỉ những lần nằm trong trang đang xem.
  // shortcut: chỉ lấy 50 lần mới nhất (pageSize tối đa của API), khi có bé đọc một truyện hơn 50 lần thì thêm phân trang trong danh sách.
  const runs = useReadingFeedback(childId, 1, 50, filter, true, storyId);
  const fetched = !runs.loading && runs.data?.items.length ? runs.data : null;
  const items = fetched?.items ?? pageItems;
  const ref = useRiseIn<HTMLElement>(".lr-sum-part", [storyId], { delay: 50, distance: 10 });

  const latest = items[0];
  if (!latest) return null;
  const best = bestReading(items);
  const shown = best ?? latest; // không có lần nào > 0% thì hiện lần gần nhất, không gắn "Tốt nhất"
  const total = fetched?.totalCount ?? items.length;
  const ordinalOf = (i: ParentReadingFeedbackItem, idx: number) => i.readOrdinal ?? items.length - idx;
  const latestDate = shortDate(latest.completedAt ?? latest.startedAt);
  const showQuiz = latest.quizTotalQuestions > 0 && latest.quizRunCount > 0 && latest.quizBestPercent != null;

  return (
    <section ref={ref} className="lr-card">
      <div className="lr-card-h">
        <button type="button" className="btn btn-g" onClick={onBack}>
          <ArrowLeft className="ic" aria-hidden />
          Kết quả đọc
        </button>
        <h3 className="display">{latest.title}</h3>
      </div>

      <div className="lr-sum-part lr-sd-top">
        <span className="lr-sd-cover" role="img" aria-label={`Bìa truyện ${latest.title}`} style={{ background: cover }} />
        <div className="lr-pills">
          <span className="pill ok">{total} lần đọc</span>
          <span className="pill draft">Lần gần nhất {latestDate}</span>
          {feelingPill(latest)}
        </div>
      </div>

      <div className="lr-sum-part">
        <b className="lr-sum-h">
          <Trophy className="ic" aria-hidden />
          {best ? "Lần tốt nhất" : "Lần gần nhất"} · Lần {ordinalOf(shown, items.indexOf(shown))} · {shortDate(shown.completedAt ?? shown.startedAt)}
        </b>
        <SessionRings item={shown} completion={storyCompletion(items)} quiz={showQuiz ? { percent: latest.quizBestPercent as number, runs: latest.quizRunCount } : undefined} />
      </div>

      <div className="lr-sum-part">
        <b className="lr-sum-h">
          <History className="ic" aria-hidden />
          Các lần đọc
        </b>
        <ul className="lr-runs">
          {items.map((i, idx) => (
            <li key={i.sessionId} style={{ "--i": Math.min(idx, 8) } as React.CSSProperties}>
              <button type="button" className="lr-run" onClick={() => onSelect(i)}>
                <span>
                  Lần {ordinalOf(i, idx)} · {shortDate(i.completedAt ?? i.startedAt)}
                  {i === best && items.length > 1 && <span className="pill gold-pill lr-run-best">Tốt nhất</span>}
                </span>
                <span className="lr-run-stats">{runStats(i)}</span>
                {i.status !== "Completed" && (
                  <span className="pill draft">{i.totalPages > 0 ? `Dừng ở ${i.pagesCompleted}/${i.totalPages} trang` : "Dừng giữa chừng"}</span>
                )}
                <ChevronRight className="ic" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
