"use client";

import { useEffect, useId, useState } from "react";
import { Play, RotateCcw, X } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import type { ChildStory } from "@/app/types/childReading";
import { useDialog } from "./useDialog";
import "@/app/styles/features/kid/kid-lobby.css";
import "@/app/styles/features/kid/child-reading.css";

/** Cửa sổ xem nhanh tiến độ truyện của bé trước khi đọc hoặc đọc tiếp. */
export default function KidStoryPopup({
  story,
  busy,
  onClose,
  onRead,
}: {
  story: ChildStory;
  busy: boolean;
  onClose: () => void;
  onRead: (page?: number) => void;
}) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const titleId = useId();

  const showRoad = Boolean(story.inProgress && story.lastPage && story.totalPages);
  const total = story.totalPages ?? 0;
  const cur = story.lastPage ?? 0;

  const hasPct = story.completionPercent != null;
  const p = hasPct ? Math.min(100, Math.max(0, story.completionPercent ?? 0)) : 0;
  const [w, setW] = useState(0);

  useEffect(() => {
    if (!hasPct) return;
    const t = requestAnimationFrame(() => setW(p));
    return () => cancelAnimationFrame(t);
  }, [hasPct, p]);

  return (
    <div className="kid-quiz-backdrop" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="kid-quiz-modal kid-story-pop"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="kid-story-pop-head">
          <h2 id={titleId} className="display kid-story-pop-title">
            {story.title}
          </h2>
          <button
            type="button"
            className="kid-btn3d is-sky kid-btn-icon"
            aria-label="Đóng"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {showRoad && (
          <div className="kid-story-pop-row">
            <div className="kid-story-pop-road">
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className="kid-story-pop-seg"
                  style={{ background: i + 1 < cur ? "var(--primary)" : "var(--line)" }}
                />
              ))}
              <span
                className="kid-story-pop-frog"
                role="img"
                aria-label={`Đang ở trang ${cur} trên ${total}`}
                style={{ left: `${((cur - 0.5) / total) * 100}%` }}
              >
                <Frog mood="happy" size={34} />
              </span>
            </div>
            <span className="kid-story-pop-count">
              Trang {cur}/{total}
            </span>
          </div>
        )}

        {hasPct && (
          <div className="kid-story-pop-row">
            <div
              className="kid-story-pop-bar"
              role="progressbar"
              aria-label="Hoàn thành"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={p}
            >
              <span className="kid-story-pop-fill" style={{ width: `${w}%` }} />
            </div>
            <span className="kid-story-pop-pct">
              {p === 100 ? "⭐ " : ""}Hoàn thành {p}%
            </span>
          </div>
        )}

        <div className="kid-story-pop-actions">
          {story.inProgress ? (
            <>
              <button
                type="button"
                className="kid-btn3d is-sky"
                disabled={busy}
                onClick={() => onRead(1)}
              >
                <RotateCcw aria-hidden="true" />
                Đọc từ đầu
              </button>
              <button
                type="button"
                className="kid-btn3d is-gold"
                disabled={busy}
                onClick={() => onRead()}
              >
                <Play aria-hidden="true" />
                Đọc tiếp
              </button>
            </>
          ) : (
            <button
              type="button"
              className="kid-btn3d is-gold"
              disabled={busy}
              onClick={() => onRead()}
            >
              <Play aria-hidden="true" />
              Đọc truyện
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
