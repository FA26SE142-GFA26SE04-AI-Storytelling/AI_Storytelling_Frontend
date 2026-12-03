"use client";

import { useEffect } from "react";
import { BookOpenCheck, Clock, Smile, Sparkles, Star } from "lucide-react";
import Meter from "@/app/components/Meter";
import { useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import type { ReadingFeedbackFilter } from "@/app/types/childReading";
import { EMOTION_FACE, EMOTION_KEYS, EMOTION_LABEL, FEELING_FACE, useReadingOverview } from "./learningData";

const FEELING_KEYS = ["VeryLike", "Like", "Neutral", "Dislike"] as const;
/** Tổng quan chỉ trả mã mức thích, nên nhãn đặt ở đây (giống EMOTION_LABEL). */
const FEELING_LABEL: Record<(typeof FEELING_KEYS)[number], string> = { VeryLike: "Rất thích", Like: "Thích", Neutral: "Bình thường", Dislike: "Không thích" };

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
          {feelings.map(({ key, count }) => (
            <span key={key} className="pill draft">
              {FEELING_FACE[key]} {FEELING_LABEL[key]} <b>{count}</b>
            </span>
          ))}
          {emotions.length === 0 ? (
            feelings.length === 0 &&
            <span className="sub">Bé chưa chọn cảm xúc nào</span>
          ) : (
            emotions.map(({ k, n }) => (
              <span key={k} className="pill wait">{EMOTION_FACE[k]} {EMOTION_LABEL[k]} <b>{n}</b></span>
            ))
          )}
        </div>
      )}
    </div>
  );
}
