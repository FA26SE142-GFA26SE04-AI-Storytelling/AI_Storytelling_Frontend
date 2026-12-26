"use client";

import "@/app/styles/features/library/library.css";
import "@/app/styles/features/created/created.css";
import "@/app/styles/features/trash/trash.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, Clock, RefreshCw, RotateCcw, Search, Trash2, X } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import { coverFor } from "@/app/lib/storyView";
import { storyTrashService, type TrashedStoryDto, type TrashRole } from "@/app/services/storyTrashService";
import { subscribeActivity } from "@/app/services/notificationRealtime";
import { retentionDays } from "@/app/features/staff/creatorTrash";
import { purgeStory, restoreStory } from "./trashActions";

const SOON_DAYS = 3;
const DAY_MS = 86_400_000;
const FILTERS = [{ id: "all", label: "Tất cả" }, { id: "soon", label: "Sắp hết hạn" }] as const;
type FilterId = (typeof FILTERS)[number]["id"];

/** Số ngày còn lại trước khi truyện bị xóa hẳn (tối thiểu 0). */
const daysLeft = (iso: string, now: number) => Math.max(0, Math.ceil((new Date(iso).getTime() - now) / DAY_MS));
const trashedDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const KIND: Record<string, { label: string; tone: string }> = {
  UnsentDraft: { label: "Bản nháp chưa gửi", tone: "draft" },
  RemovedAndLocked: { label: "Đã gỡ và khóa", tone: "flag" },
};

/** Thùng rác truyện dùng chung cho phụ huynh và Creator: giữ đến hạn của từng truyện, khôi phục hoặc xóa ngay. */
export default function StoryTrashView({ role, onBack, onChanged }: { role: TrashRole; onBack: () => void; onChanged?: () => void }) {
  const [items, setItems] = useState<TrashedStoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  // Mốc "bây giờ" lấy khi tải danh sách, để số ngày còn lại không đổi giữa các lần vẽ lại.
  const [now, setNow] = useState(0);

  // silent: tải ngầm khi nhận tín hiệu realtime, giữ nguyên danh sách đang hiện để trang không nháy.
  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(""); }
    const all: TrashedStoryDto[] = [];
    for (let pageIndex = 1; pageIndex <= 10; pageIndex++) {
      const r = await storyTrashService.list(role, pageIndex, 100);
      if (!r.success) { if (!silent) setError(r.message); return setLoading(false); }
      all.push(...(r.data?.items ?? []));
      if (!r.data?.hasNextPage) break;
    }
    setItems(all); setNow(Date.now()); setLoading(false);
  }, [role]);
  useEffect(() => { void load(); }, [load]);
  // Tab/thiết bị khác khôi phục hoặc xóa truyện: danh sách thùng rác tự cập nhật (phụ huynh: parent_stories, Creator: creator_stories).
  useEffect(() => subscribeActivity([role === "parent" ? "parent_stories" : "creator_stories"], () => { void load(true); }), [role, load]);

  const soon = useMemo(() => items.filter((s) => daysLeft(s.restoreDeadlineAt, now) <= SOON_DAYS), [items, now]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => {
    const base = filter === "soon" ? soon : items;
    if (!needle) return base;
    return base.filter((s) => (s.title || "").toLowerCase().includes(needle));
  }, [filter, items, needle, soon]);

  const act = async (s: TrashedStoryDto, run: () => Promise<boolean>) => {
    if (busyId !== null) return;
    setBusyId(s.storyId);
    const done = await run();
    setBusyId(null);
    if (done) { setItems((list) => list.filter((x) => x.storyId !== s.storyId)); onChanged?.(); }
  };

  return (
    <section className="ws dock lib lib-trash">
      <div className="pane"><div className="lib-scroll created trash">
        <div className="trash-head">
          <div className="trash-head-main">
            <button className="trash-back" onClick={onBack}><ChevronLeft className="ic" />Quay lại</button>
            <div className="trash-title-row">
              <span className="trash-icon-badge" aria-hidden><Trash2 className="ic" /></span>
              <div>
                <h2 className="sec-h display">Thùng rác</h2>
                <p className="trash-note">
                  <Clock className="ic" aria-hidden />
                  <span>Bạn có thể khôi phục truyện trước hạn của từng truyện.{role === "parent" ? " Bé không thấy truyện trong thùng rác." : ""}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="trash-toolbar">
            {items.length > 0 && (
              <label className="lsearch trash-search">
                <Search className="ic" aria-hidden />
                <input
                  className="inp grow"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm trong thùng rác"
                  aria-label="Tìm truyện trong thùng rác"
                  style={{ border: 0, background: "none" }}
                />
                {q && <button type="button" className="btn btn-g icon-only" aria-label="Xoá tìm kiếm" onClick={() => setQ("")}><X className="ic" /></button>}
              </label>
            )}
            <div className="created-actions">
              <div className="created-pills" role="group" aria-label="Lọc thùng rác">
                {FILTERS.map((f) => (
                  <button key={f.id} className={filter === f.id ? "on" : ""} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                    {f.label}<em>{f.id === "all" ? items.length : soon.length}</em>
                  </button>
                ))}
              </div>
              <button className={`btn btn-g trash-refresh${loading ? " spinning" : ""}`} onClick={() => void load()} disabled={loading} aria-label="Tải lại" title="Tải lại">
                <RefreshCw className="ic" />
              </button>
            </div>
          </div>
        </div>

        {error && <p className="notice err" role="alert">{error}</p>}
        {loading && !items.length && (
          <div className="trash-loading" role="status">
            <RefreshCw className="ic spin" aria-hidden />
            <span>Đang tải thùng rác…</span>
          </div>
        )}

        {shown.length > 0 ? (
          <div className="trash-grid">
            {shown.map((s) => {
              const left = daysLeft(s.restoreDeadlineAt, now);
              const low = left <= SOON_DAYS;
              const kind = KIND[s.trashKind];
              const busy = busyId === s.storyId;
              const deletedOn = trashedDate(s.trashedAt);
              const total = retentionDays(s.trashedAt, s.restoreDeadlineAt);
              const pct = total ? Math.max(4, Math.min(100, (left / total) * 100)) : 0;
              return (
                <article className="bk trash-card" key={s.storyId}>
                  <span className="bk-cover" style={{ background: coverFor(s.coverImageUrl) }}>
                    {kind && <span className={`pill ${kind.tone} bk-badge`}>{kind.label}</span>}
                    <span className={`trash-days-pill${low ? " low" : ""}`}>
                      {left > 0 ? `Còn ${left} ngày` : "Sắp bị xóa"}
                    </span>
                    <span className="bk-name display">{s.title || "Truyện chưa đặt tên"}</span>
                  </span>

                  <div className="trash-card-body">
                    <h3 className="bk-title" title={s.title}>{s.title || "Truyện chưa đặt tên"}</h3>
                    <p className="trash-meta" title={s.archivedReason ?? undefined}>
                      {deletedOn ? `Đã xóa ${deletedOn}` : ""}
                      {deletedOn && s.archivedReason ? " · " : ""}
                      {s.archivedReason || ""}
                    </p>
                    {total !== null && (
                      <div className="trash-meter" title={`Còn ${left}/${total} ngày để khôi phục`}>
                        <span className={`trash-left${low ? " low" : ""}`} aria-hidden>
                          <span style={{ width: `${pct}%` }} />
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="trash-acts">
                    <button
                      className="btn btn-s btn-c"
                      disabled={busy || !s.canRestore}
                      title={s.canRestore ? "Khôi phục truyện về danh sách" : "Truyện này không khôi phục được"}
                      onClick={() => void act(s, () => restoreStory(role, s.storyId))}
                    >
                      <RotateCcw className="ic" />
                      <span>Khôi phục</span>
                    </button>
                    <button
                      className="btn btn-no btn-c"
                      disabled={busy}
                      title="Xóa vĩnh viễn khỏi thùng rác"
                      onClick={() => void act(s, () => purgeStory(role, s.storyId, s.title))}
                    >
                      <Trash2 className="ic" />
                      <span>Xóa ngay</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : !loading && (
          <div className="empty trash-empty">
            <Frog size={110} mood="idle" />
            <b className="display">
              {needle
                ? "Không tìm thấy truyện phù hợp"
                : items.length
                  ? "Không có truyện sắp hết hạn"
                  : "Thùng rác đang trống"}
            </b>
            <span>
              {needle
                ? "Thử tìm với từ khóa khác hoặc xóa bộ lọc."
                : items.length
                  ? "Mọi truyện trong thùng rác vẫn còn nhiều ngày."
                  : "Truyện bạn xóa sẽ nằm ở đây cho đến khi hết hạn lưu."}
            </span>
            {(needle || (items.length > 0 && filter === "soon")) && (
              <button className="btn btn-s" onClick={() => { setQ(""); setFilter("all"); }}>
                Xem tất cả truyện trong thùng rác
              </button>
            )}
          </div>
        )}
      </div></div>
    </section>
  );
}
