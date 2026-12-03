"use client";

import "@/app/styles/features/library/library.css";
import "@/app/styles/features/created/created.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Eye, Info, PencilLine, RefreshCw, Search, Star, Trash2, Undo2, WandSparkles, X } from "lucide-react";
import StoryTrashView from "@/app/features/trash/StoryTrashView";
import { moveStoryToTrash } from "@/app/features/trash/trashActions";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { Shelf, ShelfRow } from "@/app/features/library/Shelf";
import { StarRating } from "@/app/components/StarRating";
import { storyRatingService } from "@/app/services/storyRatingService";
import StoryRatingDialog from "@/app/components/ratings/StoryRatingDialog";
import type { StoryRatingSummaryDto } from "@/app/types/storyRating";
import CreatorPreview from "./CreatorPreview";
import RemovalRequestDialog from "./RemovalRequestDialog";
import { REVIEW } from "./CreatorPublication";
import { creatorPublicationService } from "@/app/services/creatorPublicationService";
import type { CreatorPublicationStatus } from "@/app/types/backendContracts";
import Select from "@/app/components/Select";
import AsidePane, { AsideContext } from "@/app/components/shell/AsidePane";
import Frog from "@/app/components/brand/Frog";
import { creatorService } from "@/app/services/creatorService";
import type { CreatorDraft } from "@/app/types/creator";
import { coverFor } from "@/app/lib/storyView";
import { archivedReasonLabel } from "@/app/lib/notifications";
import { showToast } from "@/app/lib/toast";
import { OUTPUT_MODE } from "@/app/lib/storyRules";
import { StoryStatsBadge } from "@/app/components/StoryStatsBadge";
import { fmt } from "./ui";
import { creatorShelfOf, currentCreatorPublication, groupCreatorStories, resolveStoryDisplayState, type CreatorPublicationSnapshot } from "./creatorStoryShelves";
import type { CreatorPageProps } from "./CreatorStories";
import { creatorPublicationState } from './creatorPublicationState';

const AGE: Record<string, string> = { "6-8": "6–8 tuổi", "9-10": "9–10 tuổi" };
const AGES_IN_BAND: Record<string, number[]> = { "6-8": [6, 7, 8], "9-10": [9, 10] };
const MODE: Record<string, string> = { reading: "Đọc", listening: "Nghe", combined: "Đọc và nghe" };
const isAi = (s: CreatorDraft) => s.source?.toLowerCase() === "ai";
/** Màu nhãn theo trạng thái Moderator duyệt phiên bản hiện tại. */
const REVIEW_TONE: Record<string, string> = { None: "draft", Pending: "wait", Approved: "ok", ChangesRequested: "wait", Rejected: "flag", Withdrawn: "draft" };
const SOURCES = [{ id: "all", label: "Tất cả" }, { id: "ai", label: "Do AI tạo" }, { id: "manual", label: "Thủ công" }];

/** Thẻ truyện trên trang "Truyện của tôi", kèm huy hiệu theo trạng thái biên soạn hoặc kiểm duyệt công khai. */
export function CreatorStoryCard({
  story,
  selected,
  onPick,
  stats,
}: {
  story: CreatorDraft;
  selected: boolean;
  onPick: () => void;
  stats?: { viewCount: number; favoriteCount: number } | null;
}) {
  const name = story.title || "Truyện chưa đặt tên";
  const shelf = creatorShelfOf(story);
  const state = creatorPublicationState(story);
  const badgeText = state?.kind.startsWith('removal_') ? state.label : shelf.badge;
  return (
    <button
      className={`bk${selected ? " on" : ""}`}
      onClick={onPick}
      aria-pressed={selected}
      aria-label={`Xem chi tiết truyện ${name}`}
    >
      <span className="bk-cover" style={{ background: coverFor(story.coverImageUrl) }}>
        <span className={`pill ${shelf.tone} bk-badge`} title={badgeText}>{badgeText}</span>
        <span className="bk-name display">{name}</span>
        {stats && <StoryStatsBadge viewCount={stats.viewCount} favoriteCount={stats.favoriteCount} belowPill />}
      </span>
      <span className="bk-title">{name}</span>
      <span className="bk-meta">{isAi(story) ? "Do AI tạo" : "Thủ công"}{story.age != null ? ` · ${story.age} tuổi` : ""}</span>
    </button>
  );
}

const PART_LABELS: Record<string, string> = {
  metadata: "Thông tin chung & nhãn",
  scene_text: "Nội dung truyện",
  vocabulary: "Từ vựng",
  quiz: "Câu hỏi ôn tập",
  listening: "Tương tác nghe",
  illustration: "Tranh minh họa",
  audio: "Giọng đọc",
};

type ParsedFeedback = {
  generalNote: string | null;
  parts: Array<{ label: string; note: string }>;
};

function parseReviewFeedback(raw: string | null | undefined): ParsedFeedback {
  if (!raw) return { generalNote: null, parts: [] };
  try {
    const doc: unknown = JSON.parse(raw);
    if (!doc || typeof doc !== "object") return { generalNote: null, parts: [] };
    const obj = doc as Record<string, unknown>;
    const generalRaw = typeof obj.generalNote === "string" ? obj.generalNote.trim()
      : typeof obj.reason === "string" ? obj.reason.trim() : "";
    const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
    const parts: Array<{ label: string; note: string }> = [];
    for (const part of rawParts) {
      if (!part || typeof part !== "object") continue;
      const item = part as Record<string, unknown>;
      const note = typeof item.note === "string" ? item.note.trim()
        : typeof item.comment === "string" ? item.comment.trim() : "";
      if (!note) continue;
      const partKey = typeof item.partType === "string" ? item.partType : "";
      const label = typeof item.label === "string" && item.label.trim()
        ? item.label.trim()
        : (PART_LABELS[partKey] ?? (partKey || "Nội dung"));
      parts.push({ label, note });
    }
    return { generalNote: generalRaw || null, parts };
  } catch {
    return { generalNote: null, parts: [] };
  }
}

/** Hộp thông tin lý do phê duyệt / từ chối / yêu cầu sửa / gỡ truyện trong cột Chi tiết. */
export function CreatorModerationNotice({
  story,
  pub,
}: {
  story: CreatorDraft;
  pub: CreatorPublicationStatus | null;
}) {
  if (!pub) return null;
  const feedback = parseReviewFeedback(pub.reviewFeedback);
  const decType = pub.latestDecisionType;
  const decStatus = pub.latestDecisionStatus;
  const decWhen = pub.archivedAt ?? pub.latestDecidedAt;
  const reasonNote = pub.latestDecisionReason?.trim() || feedback.generalNote;

  let tone = "notice";
  let heading = "";
  let reasonTitle = "Lý do";
  let mainReason: string | null = reasonNote ?? null;
  let archiveTypeText: string | null = null;

  if (pub.isArchived) {
    tone = "notice err";
    heading = "Truyện đã bị gỡ sau kiểm duyệt";
    const reasonLabel = archivedReasonLabel(pub.archivedReason);
    archiveTypeText = reasonLabel ? reasonLabel.charAt(0).toUpperCase() + reasonLabel.slice(1) : null;
    reasonTitle = "Chi tiết từ kiểm duyệt viên";
  } else if (decType === "PublicStoryReview" && decStatus === "Rejected" || (!decType && (pub.reviewStatus === "Rejected" || story.reviewStatus === "Rejected"))) {
    tone = "notice err";
    heading = "Truyện đã bị từ chối duyệt";
    reasonTitle = "Lý do từ chối";
    mainReason = mainReason || "Không có ghi chú cụ thể.";
  } else if (decType === "PublicStoryReview" && decStatus === "ChangesRequested" || (!decType && (pub.reviewStatus === "ChangesRequested" || story.reviewStatus === "ChangesRequested"))) {
    tone = "notice warn";
    heading = "Kiểm duyệt viên yêu cầu chỉnh sửa";
    reasonTitle = "Góp ý chung";
  } else if (decType === "PublicStoryRemoval" && decStatus === "Approved") {
    tone = "notice warn";
    heading = "Yêu cầu gỡ truyện đã được chấp thuận";
    reasonTitle = "Ghi chú";
  } else if (decType === "PublicStoryRemoval" && decStatus === "Rejected") {
    tone = "notice";
    heading = "Yêu cầu gỡ truyện đã bị từ chối";
    reasonTitle = "Lý do";
  } else if (pub.isPublished || (decType === "PublicStoryReview" && decStatus === "Approved")) {
    tone = "notice ok";
    heading = "Truyện đã được phê duyệt công khai";
    reasonTitle = "Ghi chú kiểm duyệt";
  } else {
    return null;
  }

  return (
    <div className={tone} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <b>{heading}</b>
      {archiveTypeText && <span>Nhóm vi phạm: <b>{archiveTypeText}</b></span>}
      {mainReason && <span>{reasonTitle}: {mainReason}</span>}
      {feedback.parts.length > 0 && (
        <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
          {feedback.parts.map((part, idx) => (
            <li key={`${part.label}-${idx}`}><b>{part.label}:</b> {part.note}</li>
          ))}
        </ul>
      )}
      {decWhen && <small style={{ opacity: 0.85 }}>Thời điểm: {fmt(decWhen)}</small>}
    </div>
  );
}

/** Bảng thuộc tính trong cột Chi tiết của một truyện Creator, đồng bộ nhãn trạng thái với section. */
export function CreatorStoryDetailMeta({
  story,
  pub,
  onAgeChange,
}: {
  story: CreatorDraft;
  pub: CreatorPublicationStatus | null;
  /** Có thì cho chọn tuổi cụ thể trong nhóm tuổi của truyện (chỉ truyện chế độ đọc; truyện có bộ nghe riêng theo tuổi thì tuổi đã cố định). */
  onAgeChange?: (age: number) => void;
}) {
  const merged = resolveStoryDisplayState(story, pub);
  const shelf = creatorShelfOf(merged);
  const reviewKey = pub?.reviewStatus ?? merged.reviewStatus ?? (shelf.id === "rejected" ? "Rejected" : null);
  const published = pub ? pub.isPublished : merged.isPublished;
  const state = creatorPublicationState(merged);
  const modeInfo = merged.outputMode ? OUTPUT_MODE[merged.outputMode as keyof typeof OUTPUT_MODE] : undefined;
  return (
    <div className="meta">
      <span>Cách tạo</span><b>{isAi(merged) ? "Do AI tạo" : "Thủ công"}</b>
      <span>Độ tuổi</span>
      {onAgeChange && merged.experienceMode === "reading" && AGES_IN_BAND[merged.ageBand] ? (
        <Select
          ariaLabel="Độ tuổi của truyện"
          portal
          value={merged.age != null ? String(merged.age) : ""}
          placeholder={AGE[merged.ageBand] ?? merged.ageBand}
          options={AGES_IN_BAND[merged.ageBand].map((age) => ({ value: String(age), label: `${age} tuổi` }))}
          onChange={(value) => onAgeChange(Number(value))}
        />
      ) : (
        <b>{merged.age != null ? `${merged.age} tuổi` : AGE[merged.ageBand] ?? merged.ageBand}</b>
      )}
      {merged.readingLevel != null && <><span>Mức đọc</span><b>Mức {merged.readingLevel}</b></>}
      <span>Thể loại</span><b>{merged.genre || "Khác"}</b>
      <span>{modeInfo ? "Kiểu truyện" : "Trải nghiệm"}</span><b>{modeInfo ? modeInfo.label : MODE[merged.experienceMode] ?? merged.experienceMode}</b>
      <span>Phiên bản</span><b>{merged.lastVersionNo ? `V${merged.lastVersionNo}` : "Chưa lưu"}</b>
      <span>Tạo lúc</span><b>{fmt(merged.createdAt)}</b>
      {merged.updatedAt && <><span>Cập nhật</span><b>{fmt(merged.updatedAt)}</b></>}
      <span>Trạng thái</span><span className={`pill ${shelf.tone}`} style={{ width: "fit-content" }}>{shelf.title}</span>
      <span>Kiểm duyệt</span>{reviewKey ? <span className={`pill ${REVIEW_TONE[reviewKey] ?? "draft"}`} style={{ width: "fit-content" }}>{state?.label ?? REVIEW[reviewKey] ?? reviewKey}</span> : <b>…</b>}
      {state?.hint && <><span>Hướng xử lý</span><span>{state.hint}</span></>}
      <span>Công khai</span>{published !== undefined ? <span className={`pill ${published ? "ok" : "flag"}`} style={{ width: "fit-content" }}>{published ? "Đã công khai" : "Chưa công khai"}</span> : <b>…</b>}
    </div>
  );
}

/** Trang "Truyện của tôi" của Content Creator: mọi truyện đã tạo (AI và thủ công), tách section kiểm duyệt và Bị từ chối, xem chi tiết rồi mở soạn tiếp. */
export function CreatorMyStories({ go, target, focusTick }: Pick<CreatorPageProps, "go" | "target" | "focusTick">) {
  const [list, setList] = useState<CreatorDraft[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Kệ đang mở "Xem tất cả" (lưới đầy đủ); null là xem các kệ.
  const [expanded, setExpanded] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [selected, setSelected] = useState<number | null>(target ?? null);
  const [reading, setReading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashing, setTrashing] = useState(false);
  /** Trạng thái phát hành của truyện đang chọn (đã công khai / đang chờ duyệt) để biết có khóa đổi ảnh bìa không. */
  const [publicationSnapshot, setPublicationSnapshot] = useState<CreatorPublicationSnapshot | null>(null);
  const [pubTick, setPubTick] = useState(0);
  const pub = currentCreatorPublication(publicationSnapshot, list, selected, pubTick);
  const [collapsed, setCollapsed] = useState(target == null);
  useEffect(() => {
    if (target == null) return;
    setSelected(target);
    setCollapsed(false);
    setExpanded(null);
    setQ("");
    setSource("all");
    setPubTick((n) => n + 1);
  }, [target, focusTick]);
  const aside = useMemo(() => ({ collapsed, toggle: () => setCollapsed((v) => !v) }), [collapsed]);
  const [statsMap, setStatsMap] = useState<Map<number, { viewCount: number; favoriteCount: number }>>(new Map());
  const [ratingSummary, setRatingSummary] = useState<StoryRatingSummaryDto | null>(null);
  const [ratingOpen, setRatingOpen] = useState(false);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }

    const loadDrafts = async () => {
      const all: CreatorDraft[] = [];
      for (let pageIndex = 1; pageIndex <= 50; pageIndex++) {
        if (signal?.aborted || !aliveRef.current) return null;
        const r = await creatorService.list(pageIndex, 100);
        if (signal?.aborted || !aliveRef.current) return null;
        if (!r.ok) { setError(r.message); break; }
        all.push(...(r.data?.items ?? []));
        if (!r.data?.hasNextPage) break;
      }
      return all;
    };

    const loadStats = async () => {
      const map = new Map<number, { viewCount: number; favoriteCount: number }>();
      try {
        for (let pageIndex = 1; pageIndex <= 50; pageIndex++) {
          if (signal?.aborted || !aliveRef.current) return null;
          const res = await creatorService.creatorPublishedStories({ pageIndex, pageSize: 100, isDescending: true });
          if (signal?.aborted || !aliveRef.current) return null;
          if (!res.success || !res.data) break;
          const items = res.data.items ?? [];
          for (const item of items) {
            const sid = item.id;
            if (sid) {
              map.set(sid, { viewCount: item.viewCount, favoriteCount: item.favoriteCount });
            }
          }
          if (items.length === 0 || res.data.hasNextPage === false || (res.data.totalPages && pageIndex >= res.data.totalPages)) break;
        }
      } catch {
        // Lỗi tải số liệu thì im lặng: không hiện toast, không hiện thông báo lỗi, không làm hỏng danh sách chính
      }
      return map;
    };

    const [all, stats] = await Promise.all([loadDrafts(), loadStats()]);
    if (signal?.aborted || !aliveRef.current) return;
    if (all !== null) setList(all);
    if (stats !== null) setStatsMap(stats);
    setLoading(false);
  }, []);
  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);

  const silentReload = useCallback(() => {
    void load(undefined, true);
    setPubTick((t) => t + 1);
  }, [load]);

  useRealtimeActivity(["creator_stories", "community_library"], silentReload);

  const all = useMemo(() => [...(list ?? [])].sort((a, b) => new Date(b.updatedAt ?? b.createdAt).getTime() - new Date(a.updatedAt ?? a.createdAt).getTime()), [list]);
  const needle = q.trim().toLowerCase();
  const shown = all
    .filter((s) => (source === "all" || (source === "ai") === isAi(s)) && (!needle || (s.title || "").toLowerCase().includes(needle)))
    .map((s) => resolveStoryDisplayState(s, pub));
  const shelves = groupCreatorStories(shown);
  const openShelf = shelves.find((g) => g.id === expanded) ?? null;
  const rawSel = all.find((s) => s.storyId === selected) ?? null;
  const sel = rawSel ? resolveStoryDisplayState(rawSel, pub) : null;
  const changeAge = async (age: number) => {
    if (!sel || age === sel.age) return;
    const r = await creatorService.setTargetAge(sel.storyId, age);
    if (!r.ok || !r.data) {
      showToast(/TARGET_AGE_LOCKED/.test(r.message) ? "Truyện đã có bộ nghe riêng theo tuổi nên không đổi được tuổi." : r.message || "Không đổi được độ tuổi của truyện.", "err");
      return;
    }
    const saved = r.data;
    setList((current) => current && current.map((s) => (s.storyId === saved.storyId ? { ...s, age: saved.age } : s)));
    showToast("Đã cập nhật độ tuổi của truyện.");
  };
  const ratingEligible = !!sel && (pub ? pub.isPublished : sel.isPublished);
  const ratingStoryId = sel?.storyId;
  useEffect(() => {
    if (!ratingEligible || ratingStoryId === undefined) {
      setRatingSummary(null);
      return;
    }
    setRatingSummary(null);
    const controller = new AbortController();
    void storyRatingService.listForCreator(ratingStoryId, { pageSize: 1 }, controller.signal).then((r) => {
      if (!controller.signal.aborted && r.success && r.data) setRatingSummary(r.data.summary);
    }).catch(() => {});
    return () => controller.abort();
  }, [ratingEligible, ratingStoryId]);
  const pick = (s: CreatorDraft) => { setSelected(s.storyId); if (collapsed) setCollapsed(false); };
  useEffect(() => {
    setPublicationSnapshot(null);
    if (selected === null) return;
    const c = new AbortController();
    void creatorPublicationService.status(selected, c.signal).then((r) => {
      if (!c.signal.aborted && r.success && r.data) setPublicationSnapshot({ list, revision: pubTick, data: r.data });
    }).catch(() => undefined);
    return () => c.abort();
  }, [selected, pubTick, list]);
  const canRemove = !!pub && pub.isPublished && !pub.openItemId;
  const card = (s: CreatorDraft) => (
    <CreatorStoryCard
      key={s.storyId}
      story={s}
      selected={selected === s.storyId}
      onPick={() => pick(s)}
      stats={statsMap.get(s.storyId)}
    />
  );
  const open = (s: CreatorDraft) => go(isAi(s) ? "create-ai" : "create-manual", s.storyId);

  // Chỉ truyện chưa công khai mới vào được thùng rác; backend còn kiểm tra đã gửi duyệt hay còn việc đang chạy.
  const canTrash = !!sel && !(pub ? pub.isPublished : sel.isPublished);
  const trashSel = async () => {
    if (!sel || trashing) return;
    setTrashing(true);
    const moved = await moveStoryToTrash("creator", sel.storyId, sel.title);
    setTrashing(false);
    if (!moved) return;
    setSelected(null);
    await load();
  };

  if (trashOpen) return <StoryTrashView role="creator" onBack={() => { setTrashOpen(false); void load(); }} />;
  if (sel && reading) return <CreatorPreview story={sel} onClose={() => setReading(false)} />;

  return (
    <AsideContext.Provider value={aside}>
      <section className="ws dock lib" data-aside={collapsed ? "collapsed" : undefined}>
        <div className="pane"><div className="lib-scroll created">
          <div className="created-bar">
            <label className="lsearch created-search">
              <Search className="ic" aria-hidden />
              <input className="inp grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên truyện" aria-label="Tìm theo tên truyện" style={{ border: 0, background: "none" }} />
              {q && <button className="btn btn-g icon-only" aria-label="Xoá tìm kiếm" onClick={() => setQ("")}><X className="ic" /></button>}
            </label>
            <div className="created-actions">
              <Select<string> className="created-select" ariaLabel="Lọc theo nguồn" value={source} options={SOURCES.map((s) => ({ value: s.id, label: s.label }))} onChange={setSource} />
              <button className="btn btn-g" onClick={() => void load()} disabled={loading} aria-label="Tải lại" title="Tải lại"><RefreshCw className="ic" /></button>
              <button className="btn btn-g" onClick={() => setTrashOpen(true)}><Trash2 className="ic" />Thùng rác</button>
              <button className="btn btn-s" onClick={() => go("create-manual")}><PencilLine className="ic" />Tự viết</button>
              <button className="btn btn-p" onClick={() => go("create-ai")}><WandSparkles className="ic" />Viết bằng AI</button>
            </div>
          </div>

          {error && <p className="notice err" role="alert">{error}</p>}
          {loading && !all.length && <p className="sub" role="status">Đang tải truyện…</p>}

          {openShelf ? (
            <Shelf title={openShelf.title} sub={`${openShelf.items.length} truyện`} items={openShelf.items.map((x) => ({ id: x.storyId }))}>
              <button className="shelf-back" onClick={() => setExpanded(null)}><ChevronLeft className="ic" />Quay lại</button>
              <div className="created-grid">{openShelf.items.map(card)}</div>
            </Shelf>
          ) : shelves.length > 0 ? (
            shelves.map((g) => (
              <Shelf key={g.id} title={g.title} sub={`${g.items.length} truyện`} items={g.items.map((x) => ({ id: x.storyId }))} onAll={g.items.length > 5 ? () => setExpanded(g.id) : undefined}>
                <ShelfRow>{g.items.map(card)}</ShelfRow>
              </Shelf>
            ))
          ) : !loading && (
            <div className="empty">
              <Frog size={110} mood="think" />
              <b className="display">{all.length ? "Không có truyện phù hợp" : "Bạn chưa tạo truyện nào"}</b>
              <span>{all.length ? "Thử đổi từ khoá hoặc nguồn truyện." : "Tạo truyện bằng AI hoặc tự viết, truyện sẽ nằm ở đây."}</span>
            </div>
          )}
        </div></div>

        <AsidePane title="Chi tiết" icon={Info}>
          {sel ? (
            <>
              <div className="cover cover-portrait" style={{ background: coverFor(sel.coverImageUrl) }} />
              <h3 className="display" style={{ fontSize: "var(--fs-xl)", margin: 0, lineHeight: 1.2 }}>{sel.title || "Truyện chưa đặt tên"}</h3>
              {ratingEligible && ratingSummary && (
                <button type="button" className="rating-line" onClick={() => setRatingOpen(true)}>
                  {ratingSummary.ratingCount > 0 && ratingSummary.averageRating != null ? (
                    <>
                      <StarRating value={ratingSummary.averageRating} size={16} />
                      <span>
                        {ratingSummary.averageRating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · {ratingSummary.ratingCount} đánh giá
                      </span>
                    </>
                  ) : (
                    <span>Chưa có đánh giá</span>
                  )}
                </button>
              )}
              {sel.description && <p className="sub">{sel.description}</p>}
              <CreatorModerationNotice story={sel} pub={pub} />
              <CreatorStoryDetailMeta story={sel} pub={pub} onAgeChange={(age) => void changeAge(age)} />
              <button className="btn btn-s btn-c" onClick={() => setReading(true)}><Eye className="ic" />Xem trước</button>
              {ratingEligible && <button className="btn btn-s btn-c" onClick={() => setRatingOpen(true)}><Star className="ic" />Xem đánh giá</button>}
              {canRemove && <button className="btn btn-no btn-c" onClick={() => setRemoving(true)}><Undo2 className="ic" />Yêu cầu gỡ</button>}
              {canTrash && <button className="btn btn-no btn-c" disabled={trashing} onClick={() => void trashSel()}><Trash2 className="ic" />{trashing ? "Đang chuyển…" : "Chuyển vào thùng rác"}</button>}
              <button className="btn btn-p btn-c" onClick={() => open(sel)}>{isAi(sel) ? <WandSparkles className="ic" /> : <PencilLine className="ic" />}Mở để soạn tiếp</button>
            </>
          ) : <p className="sub">Chọn một truyện để xem chi tiết.</p>}
        </AsidePane>
        {sel && removing && <RemovalRequestDialog storyId={sel.storyId} title={sel.title} onClose={() => setRemoving(false)} onDone={() => { setPubTick((n) => n + 1); void load(); }} />}
        {sel && ratingOpen && <StoryRatingDialog storyId={sel.storyId} title={sel.title} mode="creator" onClose={() => setRatingOpen(false)} />}
      </section>
    </AsideContext.Provider>
  );
}
