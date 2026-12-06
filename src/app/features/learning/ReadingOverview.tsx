"use client";

import { useEffect } from "react";
import { BookOpenCheck, Clock, Smile, Sparkles, Star } from "lucide-react";
import Meter from "@/app/components/Meter";
import { useDrawDonut, useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import type { ReadingFeedbackFilter } from "@/app/types/childReading";
import { EMOTION_FACE, EMOTION_KEYS, EMOTION_LABEL, FEELING_FACE, useReadingOverview } from "./learningData";

const FEELING_KEYS = ["VeryLike", "Like", "Neutral", "Dislike"] as const;
/** Tổng quan chỉ trả mã mức thích, nên nhãn đặt ở đây (giống EMOTION_LABEL). */
const FEELING_LABEL: Record<(typeof FEELING_KEYS)[number], string> = { VeryLike: "Rất thích", Like: "Thích", Neutral: "Bình thường", Dislike: "Không thích" };

const PIE_COLORS = ["var(--primary)", "var(--gold)", "var(--rose)", "var(--sky)", "var(--mint)", "var(--gold-deep)", "var(--primary-strong)"];

type PieItem = { key: string; face: string; label: string; n: number };

/** Biểu đồ tròn: mỗi cung là một circle r=15.9 (chu vi ≈ 100) nên dasharray tính thẳng theo %. */
function EmotionPie({ title, items }: { title: string; items: PieItem[] }) {
  const total = items.reduce((s, i) => s + i.n, 0);
  const svgRef = useDrawDonut<SVGSVGElement>([total, items.length]);
  if (total === 0) return null;
  let acc = 0;
  return (
    <div className="lr-pie">
      <b className="lr-pie-h">{title}</b>
      <div className="lr-pie-body">
        <svg ref={svgRef} viewBox="0 0 42 42" className="lr-pie-svg" role="img" aria-label={`Biểu đồ tròn ${title.toLowerCase()}`}>
          {items.map((it, i) => {
            const len = (it.n / total) * 100;
            const dash = items.length > 1 ? `${Math.max(len - 0.6, 0.1)} ${100.6 - len}` : "100 0";
            const offset = acc;
            acc += len;
            return (
              <circle key={it.key} cx="21" cy="21" r="15.9" fill="none" strokeWidth="10" style={{ stroke: PIE_COLORS[i % PIE_COLORS.length] }}
                data-d={dash} strokeDasharray={dash} strokeDashoffset={-offset}>
                <title>{`${it.label}: ${it.n}`}</title>
              </circle>
            );
          })}
        </svg>
        <ul className="lr-pie-legend">
          {items.map((it, i) => (
            <li key={it.key}>
              <i style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
              <span>{it.face} {it.label}</span>
              <b>{it.n}</b>
              <em>{Math.round((it.n / total) * 100)}%</em>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function formatTime(sec: number): string {
  if (sec < 60) return "dưới 1 phút";
  if (sec < 3600) {
    const mins = Math.max(1, Math.floor(sec / 60));
    return `${mins} phút`;
  }
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
}

export default function ReadingOverview({
  childId,
  range,
}: {
  childId: number;
  range: ReadingFeedbackFilter["range"];
}) {
  const o = useReadingOverview(childId, range);
  const ref = useRiseIn<HTMLDivElement>(".lr-tile", [o.data]);

  useEffect(() => {
    if (o.error) showToast(o.error, "err");
  }, [o.error]);

  const d = o.data;
  const feelings = d ? FEELING_KEYS.map((key) => ({ key, count: d.feelingCounts[key] ?? 0 })).filter((f) => f.count > 0) : [];
  const emotions = d ? EMOTION_KEYS.map((k) => ({ k, n: d.emotionCounts?.[k] ?? 0 })).filter((e) => e.n > 0).sort((a, b) => b.n - a.n) : [];
  const r = d?.readAloudGoodPercent != null ? Math.round(d.readAloudGoodPercent) : null;

  return (
    <div ref={ref} className="lr-overview lr-summary">
      <div className="lr-tiles">
        <div className="lr-tile lr-tile-static">
          <BookOpenCheck className="ic" aria-hidden />
          <b className="display">{d ? d.completedSessions : "…"}</b>
          <span>Lần đọc xong</span>
        </div>

        <div className="lr-tile lr-tile-static">
          <Clock className="ic" aria-hidden />
          <b className="display">{d ? formatTime(d.totalTimeSpentSeconds) : "…"}</b>
          <span>Thời gian đọc</span>
        </div>

        <div className="lr-tile lr-tile-static">
          <Star className="ic" aria-hidden />
          <b className="display">
            {d
              ? d.averageQuizBestPercent != null
                ? `${Math.round(d.averageQuizBestPercent)}%`
                : "—"
              : "…"}
          </b>
          <span>Điểm câu đố TB</span>
          {d?.averageQuizBestPercent != null && (
            <Meter value={Math.round(d.averageQuizBestPercent)} max={100} label="Điểm câu đố trung bình" thin hideText />
          )}
        </div>

        <div className="lr-tile lr-tile-static">
          <Sparkles className="ic" aria-hidden />
          <b className="display">{d ? `+${d.expEarned}` : "…"}</b>
          <span>EXP nhận</span>
        </div>
      </div>

      {d && (
        <>
          <div className="lr-mini-tiles">
            <div className="lr-mini">
              <b>{d.wordsCollected}</b>
              <span>Từ mới</span>
            </div>
            <div className="lr-mini">
              <b>{d.retellCount}</b>
              <span>Lần kể lại</span>
            </div>
            <div className={`lr-mini${d.unfinishedStories > 0 ? " warn" : ""}`}>
              <b>{d.unfinishedStories}</b>
              <span>Truyện đang dở</span>
            </div>
          </div>
          {r != null && (
            <div className="lr-meter-row">
              <span className="lr-meter-name"><b>Đọc to tốt</b></span>
              <Meter value={r} max={100} text={`${r}%`} thin label="Tỉ lệ chữ đọc tốt" />
            </div>
          )}
        </>
      )}

      {d && (
        <div className="lr-emotions">
          <b className="lr-sum-h"><Smile className="ic" aria-hidden />Cảm xúc của bé</b>
          {feelings.length === 0 && emotions.length === 0 ? (
            <span className="sub">Bé chưa chọn cảm xúc nào</span>
          ) : (
            <div className="lr-pies">
              <EmotionPie title="Mức thích truyện" items={feelings.map(({ key, count }) => ({ key, face: FEELING_FACE[key], label: FEELING_LABEL[key], n: count }))} />
              <EmotionPie title="Cảm xúc sau khi đọc" items={emotions.map(({ k, n }) => ({ key: k, face: EMOTION_FACE[k], label: EMOTION_LABEL[k], n }))} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
