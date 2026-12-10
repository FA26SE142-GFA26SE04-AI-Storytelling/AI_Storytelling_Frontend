"use client";

import type { ParentReadingFeedbackItem } from "@/app/types/childReading";
import Meter from "@/app/components/Meter";
import { PER_CARD, listeningOutcomeOf } from "./listeningLabels";

interface Seg {
  key: string;
  label: string;
  count: number;
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Số liệu các vòng của một lần đọc; dùng chung để dòng tóm tắt khớp với vòng. */
export function ringStats(item: ParentReadingFeedbackItem) {
  const { pagesCompleted, totalPages, readAloud } = item;
  const outcomes = (item.listeningInteractions ?? []).map(listeningOutcomeOf).filter((o) => o != null);
  const count = (tone: string) => outcomes.filter((o) => o.tone === tone).length;
  const segs: Seg[] = [
    { key: "ok", label: "Tự tìm ra", count: count("ok") },
    { key: "wait", label: "Tìm ra sau", count: count("wait") },
    { key: "draft", label: "Xem gợi ý", count: count("draft") },
  ];
  // Cùng luật với listeningOutcomeOf để mẫu số khớp: chỉ tính tương tác có chấm và không chấm theo từng thẻ.
  const skipped = (item.skippedListeningInteractions ?? []).filter((s) => s.graded && !PER_CARD.has(s.type)).length;
  segs.push({ key: "todo", label: "Bé bỏ qua", count: skipped });
  const listenTotal = outcomes.length + skipped;
  return {
    segs, skipped, listenTotal,
    listenPct: listenTotal > 0 ? Math.round(((segs[0].count + segs[1].count) / listenTotal) * 100) : 0,
    readPct: totalPages > 0 ? clamp((pagesCompleted / totalPages) * 100) : 0,
    goodPct: readAloud ? clamp(readAloud.goodPercent) : 0,
  };
}

/**
 * % hoàn thành của truyện: trung bình các phần có số liệu, mỗi phần lấy lần cao nhất: Đọc (trang), Tương tác (đã làm / tổng),
 * Câu đố (đã làm ít nhất một lần). Chỉ đo tiến độ, không đo độ đúng (Plan lộ trình mục 5.3). Đủ cả là 100%; không phần nào có số liệu thì null.
 * Phải khớp Backend StoryCompletionCalculator.
 */
export function storyCompletion(items: ParentReadingFeedbackItem[]): number | null {
  const parts: number[][] = [[], [], []];
  for (const i of items) {
    const s = ringStats(i);
    if (i.totalPages > 0) parts[0].push(s.readPct);
    if (s.listenTotal > 0) parts[1].push(Math.round(((s.listenTotal - s.skipped) / s.listenTotal) * 100));
    if (i.quizTotalQuestions > 0) parts[2].push(i.quizBestPercent != null ? 100 : 0);
  }
  const best = parts.filter((p) => p.length > 0).map((p) => Math.max(...p));
  return best.length ? Math.round(best.reduce((a, b) => a + b, 0) / best.length) : null;
}

/** Lần đọc tốt nhất:trung bình các vòng phần trăm đang có cao nhất; bằng nhau thì lấy lần mới hơn (đứng trước); không lần nào có điểm trung bình > 0 thì trả null (lần 0% không bao giờ là "tốt nhất"). */
export function bestReading(items: ParentReadingFeedbackItem[]): ParentReadingFeedbackItem | null {
  let best: ParentReadingFeedbackItem | null = null;
  let bestAvg = 0;
  for (const i of items) {
    const s = ringStats(i);
    const pcts = [i.totalPages > 0 && s.readPct, s.listenTotal > 0 && s.listenPct, i.readAloud != null && s.goodPct].filter((v) => v !== false);
    if (pcts.length === 0) continue;
    const avg = pcts.reduce((a, b) => a + b, 0) / pcts.length;
    if (avg > bestAvg) { best = i; bestAvg = avg; }
  }
  return best;
}

function Row({ metric, title, caption, pct, aria }: { metric: string; title: string; caption?: string; pct: number; aria: string }) {
  return (
    <div className="lr-meter-row" data-metric={metric}>
      <span className="lr-meter-name"><b>{title}</b>{caption && <small>{caption}</small>}</span>
      <Meter value={pct} max={100} label={aria} text={`${pct}%`} thin />
    </div>
  );
}

/** Thanh đo phần trăm của một lần đọc: Đọc, Tương tác khi nghe, Đọc to (và Câu đố của truyện khi có `quiz`). Không có số liệu thì không hiện. */
export default function SessionRings({ item, quiz, completion = null }: { item: ParentReadingFeedbackItem; quiz?: { percent: number; runs: number }; completion?: number | null }) {
  const { pagesCompleted, totalPages, readAloud } = item;
  const { segs, skipped, listenTotal, listenPct, readPct, goodPct } = ringStats(item);
  const quizPct = quiz ? clamp(quiz.percent) : 0;

  if (totalPages <= 0 && listenTotal === 0 && !readAloud && !quiz) return null;

  return (
    <div className="lr-meters">
      {completion != null && (
        <Row metric="done" title="Hoàn thành" caption="Đọc · Tương tác · Câu đố" pct={completion} aria={`Hoàn thành truyện ${completion}%`} />
      )}
      {totalPages > 0 && (
        <Row metric="read" title="Đọc" caption={`${pagesCompleted}/${totalPages} trang`} pct={readPct} aria={`Đọc ${pagesCompleted} trên ${totalPages} trang, ${readPct}%`} />
      )}
      {listenTotal > 0 && (
        <div className="lr-meter-row" data-metric="listen">
          <span className="lr-meter-name"><b>Tương tác khi nghe</b></span>
          <div className="lr-seg-wrap">
            <div className="lr-seg" role="img" aria-label={`Tương tác khi nghe: ${segs[0].count} tự tìm ra, ${segs[1].count} tìm ra sau, ${segs[2].count} xem gợi ý, ${skipped} bé bỏ qua, ${listenPct}% đúng`}>
              {segs.filter((s) => s.count > 0 && s.key !== "todo").map((s) => <i key={s.key} style={{ flexGrow: s.count }} className={`lr-seg-${s.key}`} />)}
              {skipped > 0 && <i className="lr-seg-todo" style={{ flexGrow: skipped }} />}
            </div>
            <b>{listenPct}%</b>
          </div>
          <ul className="lr-seg-legend">
            {segs.filter((s) => s.count > 0).map((s) => (
              <li key={s.key}><i className={`lr-seg-${s.key}`} /><span>{s.label}</span><b>{`${s.count}/${listenTotal} câu`}</b></li>
            ))}
          </ul>
        </div>
      )}
      {readAloud && (
        <Row metric="aloud" title="Đọc to" caption="chữ đọc tốt" pct={goodPct} aria={`Đọc to: ${goodPct}% chữ đọc tốt`} />
      )}
      {quiz && (
        <Row metric="quiz" title="Câu đố" caption={`Tốt nhất · ${quiz.runs} lần làm`} pct={quizPct} aria={`Câu đố: tốt nhất ${quizPct}% sau ${quiz.runs} lần làm`} />
      )}
    </div>
  );
}
