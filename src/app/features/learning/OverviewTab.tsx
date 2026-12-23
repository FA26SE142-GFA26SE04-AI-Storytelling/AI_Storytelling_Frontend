"use client";

import SafeImage from "@/app/components/SafeImage";
import { Award, BookOpen, BookOpenCheck, ChevronRight, Mic, Route } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import Meter from "@/app/components/Meter";
import { fmtDate } from "@/app/lib/guardian";
import type { ChildProfile } from "@/app/types/childProfile";
import type { RoadmapItem } from "@/app/types/progress";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { useStoryCovers } from "@/app/features/roadmap/roadmapData";
import { badgeShelf, shortDate, splitRoadmap, useChildBadges, useReadingFeedback, useStorySummaries } from "./learningData";
import { feelingPill, quizPill } from "./resultPills";
import type { LearningTabId } from "./LearningWorkspace";

/** Tab "Tổng quan": bé đang đọc gì, đã đọc bao nhiêu, kết quả gần đây và việc bố mẹ cần xem. */
export default function OverviewTab({ child, items, counts, onTab }: {
  child: ChildProfile;
  items: RoadmapItem[] | undefined;
  counts?: { completed: number; total: number };
  onTab: (t: LearningTabId) => void;
}) {
  const { open, opens, queued, total, doneCount } = splitRoadmap(items, counts);
  const canFeedback = useAccessLookup()("parent.feedback.manage").state !== "Hidden";
  const feedback = useReadingFeedback(child.id, 1, 3, undefined, canFeedback);
  const summaries = useStorySummaries(child.id, 1, 1, canFeedback);
  const badges = useChildBadges(child.id, canFeedback);
  const shelf = badgeShelf(badges.data);
  const next = queued.slice(0, 3);
  const cover = useStoryCovers([...(open ? [open] : []), ...next].map((i) => i.storyId));

  const tiles: { id: LearningTabId; icon: typeof Route; label: string; value: string; alert?: boolean }[] = [
    { id: "roadmap", icon: Route, label: "Lộ trình", value: items === undefined ? "…" : `${doneCount}/${total}` },
    { id: "results", icon: BookOpenCheck, label: "Đã đọc xong", value: feedback.data ? String(feedback.data.totalCount) : "…" },
    { id: "results", icon: Mic, label: "Bé kể lại", value: summaries.data ? String(summaries.data.totalCount) : "…" },
  ];

  return (
    <>
      <div className="lr-tiles lr-summary">
        {tiles.filter((t) => canFeedback || t.id === "roadmap").map((t) => (
          <button key={t.label} className={`lr-tile${t.alert ? " alert" : ""}`} onClick={() => onTab(t.id)}>
            <t.icon className="ic" aria-hidden />
            <b className="display">{t.value}</b>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <section className="lr-card lr-card-now">
        <div className="lr-card-h">
          <h3 className="display"><BookOpen className="ic lr-h-ic" aria-hidden />Đang đọc</h3>
          <button className="btn btn-g" onClick={() => onTab("roadmap")}>Xem lộ trình<ChevronRight className="ic" /></button>
        </div>
        {items === undefined ? <p className="sub">Đang tải…</p> : !open ? (
          <div className="lr-empty">
            <Frog size={72} mood="think" />
            <b>{total ? `${child.nickname} đã đọc hết lộ trình` : "Lộ trình đang trống"}</b>
            <button className="btn btn-p" onClick={() => onTab("roadmap")}><Route className="ic" />Thêm truyện</button>
          </div>
        ) : (
          <div className="lr-now">
            <span className="lr-now-cover" style={{ background: cover(open.storyId) }} aria-hidden />
            <div className="lr-now-body">
              <b className="display lr-now-title">{open.title}</b>
              {opens.length > 1 && <span className="sub">+{opens.length - 1} truyện cùng chặng</span>}
              <div className="lr-pills">
                <span className="pill wait"><BookOpen className="ic" aria-hidden />Đang đọc</span>
                {open.dueAt && <span className={`pill ${Date.parse(open.dueAt) < Date.now() ? "flag" : "draft"}`}>Hạn {fmtDate(open.dueAt)}</span>}
              </div>
              <Meter value={doneCount} max={total} label="Tiến độ lộ trình" />
              {next.length > 0 && (
                <div className="lr-next" aria-label="Truyện tiếp theo">
                  {next.map((n) => (
                    <span key={n.id} className="lr-next-item" title={n.title}>
                      <span className="rm-step-cover" style={{ background: cover(n.storyId) }} aria-hidden />
                      <span>{n.title}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {canFeedback && !badges.missing && <section className="lr-card" aria-labelledby="lr-badges-h">
        <div className="lr-card-h">
          <h3 id="lr-badges-h" className="display"><Award className="ic lr-h-ic" aria-hidden />Huy hiệu</h3>
          {shelf.earned.length > 0 && <span className="pill ok">{shelf.earned.length} huy hiệu</span>}
        </div>
        {/* Chỉ hiện huy hiệu bé đã đạt, mới nhận trước. */}
        {!badges.data ? <p className="sub">{badges.error || "Đang tải…"}</p>
          : shelf.earned.length === 0 ? <p className="rm-empty">{child.nickname} chưa nhận huy hiệu nào. Đọc thêm truyện để nhận nhé!</p>
          : (
            <ul className="lr-medals">
              {shelf.earned.map((b) => (
                <li key={b.code} className="lr-medal" title={b.description}>
                  <span className="lr-medal-icon" aria-hidden>{b.iconUrl ? <SafeImage loading="lazy" src={b.iconUrl} alt="" /> : <Award />}</span>
                  <span className="lr-medal-text">
                    <b>{b.name}</b>
                    <small>Nhận ngày {fmtDate(b.earnedAt)}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
      </section>}

      {canFeedback && <section className="lr-card">
        <div className="lr-card-h">
          <h3 className="display"><BookOpenCheck className="ic lr-h-ic" aria-hidden />Mới đọc xong</h3>
          {!!feedback.data?.items.length && <button className="btn btn-g" onClick={() => onTab("results")}>Xem tất cả<ChevronRight className="ic" /></button>}
        </div>
        {!feedback.data ? <p className="sub">{feedback.error || "Đang tải…"}</p>
          : feedback.data.items.length === 0 ? <p className="rm-empty">{child.nickname} chưa đọc xong truyện nào.</p>
          : (
            <ul className="lr-list">
              {feedback.data.items.map((i) => (
                <li key={i.sessionId} className="lr-result">
                  <div className="lr-result-h">
                    <b className="grow">{i.title}</b>
                    {feelingPill(i)}
                    {quizPill(i)}
                    <span className="pill draft">{shortDate(i.completedAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>}
    </>
  );
}
