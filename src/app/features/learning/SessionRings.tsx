"use client";

import type { ParentReadingFeedbackItem } from "@/app/types/childReading";
import { useDrawDonut } from "@/app/lib/motion";
import { listeningOutcomeOf } from "./listeningLabels";

interface Seg {
  key: string;
  label: string;
  count: number;
  color: string;
}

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
  const ref = useDrawDonut<SVGSVGElement>([total, shown.map((s) => s.count).join(",")]);
  let acc = 0;
  return (
    <div className="lr-ring">
      <div className="lr-ring-wrap">
        <svg ref={ref} viewBox="0 0 42 42" className="lr-ring-svg" role="img" aria-label={aria}>
          <circle cx="21" cy="21" r="15.9" fill="none" strokeWidth="5" style={{ stroke: "var(--line)" }} />
          {shown.map((s) => {
            const len = (s.count / total) * 100;
            const d = `${shown.length > 1 ? Math.max(len - 1, 0.1) : len} ${101 - len}`;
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

/** Vòng phần trăm của một lần đọc: Đọc, Tương tác khi nghe, Đọc to. Không có số liệu thì không hiện. */
export default function SessionRings({ item }: { item: ParentReadingFeedbackItem }) {
  const { pagesCompleted, totalPages, readAloud } = item;

  const outcomes = (item.listeningInteractions ?? []).map(listeningOutcomeOf).filter((o) => o != null);
  const count = (tone: string) => outcomes.filter((o) => o.tone === tone).length;
  const segs: Seg[] = [
    { key: "ok", label: "Đúng ngay", count: count("ok"), color: "var(--primary)" },
    { key: "wait", label: "Đúng sau", count: count("wait"), color: "var(--gold)" },
    { key: "draft", label: "Xem đáp án", count: count("draft"), color: "var(--muted)" },
  ];
  const listenPct = outcomes.length > 0 ? Math.round(((segs[0].count + segs[1].count) / outcomes.length) * 100) : 0;

  const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
  const readPct = totalPages > 0 ? clamp((pagesCompleted / totalPages) * 100) : 0;
  const goodPct = readAloud ? clamp(readAloud.goodPercent) : 0;

  if (totalPages <= 0 && outcomes.length === 0 && !readAloud) return null;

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
      {outcomes.length > 0 && (
        <Ring
          title="Tương tác khi nghe"
          total={outcomes.length}
          percent={listenPct}
          segs={segs}
          aria={`Tương tác khi nghe: ${segs[0].count} đúng ngay, ${segs[1].count} đúng sau, ${segs[2].count} xem đáp án, ${listenPct}% đúng`}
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
    </div>
  );
}
