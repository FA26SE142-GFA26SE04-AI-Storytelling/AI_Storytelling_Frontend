"use client";

import type { ParentReadingFeedbackItem } from "@/app/types/childReading";
import { useDrawDonut } from "@/app/lib/motion";
import { PER_CARD, listeningOutcomeOf } from "./listeningLabels";

interface Seg {
  key: string;
  label: string;
  count: number;
  color: string;
  /** Phần để trống của vòng: có dòng chú thích nhưng không vẽ cung. */
  track?: boolean;
}

// --lr-track: --line ở theme sáng, đậm hơn ở theme tối (learning.css) để vòng trống vẫn thấy được.
const TRACK = "var(--lr-track)";

function Ring({ title, segs, total, percent, aria, caption, legend }: {
  title: string;
  segs: Seg[];
  total: number;
  percent: number;
  aria: string;
  caption?: string;
  legend?: boolean;
}) {
  const shown = segs.filter((s) => s.count > 0);
  const arcs = shown.filter((s) => !s.track);
  const ref = useDrawDonut<SVGSVGElement>([total, shown.map((s) => s.count).join(",")]);
  let acc = 0;
  return (
    <div className="lr-ring">
      <div className="lr-ring-wrap">
        <svg ref={ref} viewBox="0 0 42 42" className="lr-ring-svg" role="img" aria-label={aria}>
          <circle cx="21" cy="21" r="15.9" fill="none" strokeWidth="5" style={{ stroke: TRACK }} />
          {arcs.map((s) => {
            const len = (s.count / total) * 100;
            const d = `${arcs.length > 1 ? Math.max(len - 1, 0.1) : len} ${101 - len}`;
            const offset = acc;
            acc += len;
            return (
              <circle key={s.key} cx="21" cy="21" r="15.9" fill="none" strokeWidth="5"
                style={{ stroke: s.color }} data-d={d} strokeDasharray={d} strokeDashoffset={-offset} />
            );
          })}
        </svg>
        <b className="lr-ring-pct">{percent}%</b>
      </div>
      <b className="display lr-ring-h">{title}</b>
      {caption && <span className="lr-ring-cap">{caption}</span>}
      {legend && (
        <ul className="lr-ring-legend">
          {shown.map((s) => (
            <li key={s.key}>
              <i style={{ background: s.color }} />
              <span>{s.label}</span>
              <b>{`${s.count}/${total} câu`}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Số liệu các vòng của một lần đọc; dùng chung để dòng tóm tắt khớp với vòng. */
export function ringStats(item: ParentReadingFeedbackItem) {
  const { pagesCompleted, totalPages, readAloud } = item;
  const outcomes = (item.listeningInteractions ?? []).map(listeningOutcomeOf).filter((o) => o != null);
  const count = (tone: string) => outcomes.filter((o) => o.tone === tone).length;
  const segs: Seg[] = [
    { key: "ok", label: "Đúng ngay", count: count("ok"), color: "var(--primary)" },
    { key: "wait", label: "Đúng sau", count: count("wait"), color: "var(--gold)" },
    { key: "draft", label: "Xem đáp án", count: count("draft"), color: "var(--muted)" },
  ];
  // Cùng luật với listeningOutcomeOf để mẫu số khớp: chỉ tính tương tác có chấm và không chấm theo từng thẻ.
  const skipped = (item.skippedListeningInteractions ?? []).filter((s) => s.graded && !PER_CARD.has(s.type)).length;
  segs.push({ key: "todo", label: "Chưa làm", count: skipped, color: TRACK, track: true });
  const listenTotal = outcomes.length + skipped;
  return {
    segs, skipped, listenTotal,
    listenPct: listenTotal > 0 ? Math.round(((segs[0].count + segs[1].count) / listenTotal) * 100) : 0,
    readPct: totalPages > 0 ? clamp((pagesCompleted / totalPages) * 100) : 0,
    goodPct: readAloud ? clamp(readAloud.goodPercent) : 0,
  };
}

/** Lần đọc tốt nhất: trung bình các vòng phần trăm đang có cao nhất; bằng nhau thì lấy lần mới hơn (đứng trước); không lần nào có điểm trung bình > 0 thì trả null (lần 0% không bao giờ là "tốt nhất"). */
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

/** Vòng phần trăm của một lần đọc: Đọc, Tương tác khi nghe, Đọc to (và Câu đố của truyện khi có `quiz`). Không có số liệu thì không hiện. */
export default function SessionRings({ item, quiz }: { item: ParentReadingFeedbackItem; quiz?: { percent: number; runs: number } }) {
  const { pagesCompleted, totalPages, readAloud } = item;
  const { segs, skipped, listenTotal, listenPct, readPct, goodPct } = ringStats(item);
  const quizPct = quiz ? clamp(quiz.percent) : 0;

  if (totalPages <= 0 && listenTotal === 0 && !readAloud && !quiz) return null;

  return (
    <div className="lr-rings">
      {totalPages > 0 && (
        <Ring
          title="Đọc"
          total={100}
          percent={readPct}
          segs={[{ key: "read", label: "Đã đọc", count: readPct, color: "var(--primary)" }]}
          aria={`Đọc ${pagesCompleted} trên ${totalPages} trang, ${readPct}%`}
          caption={`${pagesCompleted}/${totalPages} trang`}
        />
      )}
      {listenTotal > 0 && (
        <Ring
          title="Tương tác khi nghe"
          total={listenTotal}
          percent={listenPct}
          segs={segs}
          aria={`Tương tác khi nghe: ${segs[0].count} đúng ngay, ${segs[1].count} đúng sau, ${segs[2].count} xem đáp án, ${skipped} chưa làm, ${listenPct}% đúng`}
          legend
        />
      )}
      {readAloud && (
        <Ring
          title="Đọc to"
          total={100}
          percent={goodPct}
          segs={[{ key: "good", label: "Đọc tốt", count: goodPct, color: "var(--primary)" }]}
          aria={`Đọc to: ${goodPct}% chữ đọc tốt`}
          caption="chữ đọc tốt"
        />
      )}
      {quiz && (
        <Ring
          title="Câu đố"
          total={100}
          percent={quizPct}
          segs={[{ key: "quiz", label: "Tốt nhất", count: quizPct, color: "var(--gold)" }]}
          aria={`Câu đố: tốt nhất ${quizPct}% sau ${quiz.runs} lần làm`}
          caption={`Tốt nhất · ${quiz.runs} lần làm`}
        />
      )}
    </div>
  );
}
