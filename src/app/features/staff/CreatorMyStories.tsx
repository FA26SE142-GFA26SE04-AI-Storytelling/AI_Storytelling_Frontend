"use client";
import StoryHistory from "@/app/features/review/StoryHistory";

import { SeverityBadge, sortSafetyFirst } from './findingSeverity';
import "@/app/styles/features/library/library.css";
import "@/app/styles/features/created/created.css";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Eye, FilePen, Flag, Info, PencilLine, RefreshCw, Search, ShieldAlert, Sparkles, Star, Trash2, Undo2, WandSparkles, X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { usePageState } from "@/app/hooks/usePageState";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { purgeAllStories, purgeStory } from "@/app/features/trash/trashActions";
import { StarRating } from "@/app/components/StarRating";
import { storyRatingService } from "@/app/services/storyRatingService";
import StoryRatingDialog from "@/app/components/ratings/StoryRatingDialog";
import type { StoryAiBudgetDto } from "@/app/types/aiStory";
import type { StoryRatingSummaryDto } from "@/app/types/storyRating";
import CreatorPreview from "./CreatorPreview";
import CreatorModerationTimeline from "./CreatorModerationTimeline";
import { rejectionReasonLabel, violatedPartLabel } from "./ModerationStoryOutcomeFields";
import { CreatorFindingsEntry, RevisionBaseDialog, useRevisionFindings } from "./CreatorFindingsPanel";
import { FINDING_PART_LABELS, findingLocationLabel } from "./FindingVerdictsSection";
import RemovalReasonDialog from "./RemovalReasonDialog";
import RemovalRequestDialog from "./RemovalRequestDialog";
import { REVIEW } from "./CreatorPublication";
import { useAccessLookup, useAccessReady } from "./staffAccess";
import { creatorPublicationService } from "@/app/services/creatorPublicationService";
import type { CreatorPublicationStatus, CreatorTrashedStoryDto, ModerationFindingDto } from "@/app/types/backendContracts";
import Select from "@/app/components/Select";
import AsidePane, { AsideContext } from "@/app/components/shell/AsidePane";
import StoryDetailDock from "@/app/features/created/StoryDetailDock";
import StoryShelves from "@/app/features/created/StoryShelves";
import Frog from "@/app/components/brand/Frog";
import LoadError from "@/app/components/LoadError";
import { storyAiBudgetService } from "@/app/services/storyAiBudgetService";
import { notifyCreatorQuotaChanged } from "@/app/services/paymentService";
import { creditNote } from "@/app/features/story-workflow/useStoryAiBudget";
import { creatorService } from "@/app/services/creatorService";
import type { CreatorDraft } from "@/app/types/creator";
import { AGE_FILTER_OPTIONS, coverFor, genreFilterOptions, matchesAgeFilter, matchesGenreFilter, nextGenreFilter } from "@/app/lib/storyView";
import { archivedReasonLabel } from "@/app/lib/notifications";
import { genreGroupsFor, OUTPUT_MODE } from "@/app/lib/storyRules";
import { childProfileService } from "@/app/services/childProfileService";
import { StoryStatsBadge } from "@/app/components/StoryStatsBadge";
import { foldSearchText } from "@/app/lib/searchText";
import { fmt, loadErrorText } from "./ui";
import { creatorShelfOf, currentCreatorPublication, groupCreatorStories, resolveStoryDisplayState, type CreatorPublicationSnapshot } from "./creatorStoryShelves";
import type { CreatorPageProps } from "./CreatorStories";
import { canCreateRevisionFromPub, creatorPublicationState, isStoryLockedByModeration } from './creatorPublicationState';
import { canReuseStoryIdea, startIdeaReuseFlow } from './creatorIdeaReuse';
import CreatorTrashView from './CreatorTrashView';
import { filterActiveStories, restoreUntilNote } from './creatorTrash';

const AGE: Record<string, string> = { "6-8": "6–8 tuổi", "9-10": "9–10 tuổi" };
const MODE: Record<string, string> = { reading: "Đọc", listening: "Nghe", combined: "Đọc và nghe" };
const isAi = (s: CreatorDraft) => s.source?.toLowerCase() === "ai";
/** Câu về lượt trong hộp thoại bỏ truyện. Truyện tự viết thường không giữ lượt nào nên lỗi tải thì không nói gì. */
export const trashCreditNote = (ai: boolean, budget: { success: boolean; data: StoryAiBudgetDto | null }) =>
  ai || budget.success ? creditNote(budget.data, !budget.success) : null;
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
  metadata: "Thông tin chung & thể loại",
  scene_text: "Nội dung truyện",
  scene_image: "Tranh minh họa",
  scene_audio: FINDING_PART_LABELS.scene_audio,
  cover: "Ảnh bìa",
  vocabulary: "Từ vựng",
  quiz: "Câu hỏi ôn tập",
  listening: "Tương tác nghe",
  illustration: "Tranh minh họa",
  audio: "Giọng đọc",
};

type ParsedFeedback = {
  generalNote: string | null;
  rejectionReasons: string[];
  parts: Array<{ label: string; note: string; quote?: string; severity?: string; safetyReasons?: string[] }>;
};

function parseReviewFeedback(raw: string | null | undefined): ParsedFeedback {
  if (!raw) return { generalNote: null, rejectionReasons: [], parts: [] };
  try {
    const doc: unknown = JSON.parse(raw);
    if (!doc || typeof doc !== "object") return { generalNote: null, rejectionReasons: [], parts: [] };
    const obj = doc as Record<string, unknown>;
    const generalRaw = typeof obj.generalNote === "string" ? obj.generalNote.trim()
      : typeof obj.reason === "string" ? obj.reason.trim() : "";
    const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
    const parts: ParsedFeedback['parts'] = [];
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
      const quote = typeof item.quote === "string" ? item.quote.trim() : "";
      parts.push({ label, note, quote, severity: item.severity === "Safety" ? "Safety" : "Minor",
        safetyReasons: Array.isArray(item.safetyReasons) ? item.safetyReasons.filter((x): x is string => typeof x === "string") : [] });
    }
    const rejectionReasons = Array.isArray(obj.rejectionReasons)
      ? obj.rejectionReasons.filter((r): r is string => typeof r === "string") : [];
    return { generalNote: generalRaw || null, rejectionReasons, parts };
  } catch {
    return { generalNote: null, rejectionReasons: [], parts: [] };
  }
}

/** Khung "Cần sửa n chỗ": mỗi chỗ ghi rõ ở đâu và sửa gì; ai yêu cầu, lúc nào gom một dòng cuối, lịch sử cũ hơn thì gập lại. */
function CreatorFixRequest({ title, parts, findings, violatedParts, generalNote, versionNo, decidedAt, pub, children }: {
  title: string;
  parts: ParsedFeedback["parts"];
  findings: readonly ModerationFindingDto[];
  violatedParts: readonly string[];
  generalNote: string | null;
  versionNo: number | null;
  decidedAt?: string | null;
  pub: CreatorPublicationStatus;
  children?: ReactNode;
}) {
  // Mục lỗi có số cảnh và phản hồi; chưa tải được thì dùng góp ý kèm theo quyết định.
  const items = sortSafetyFirst<ParsedFeedback["parts"][number] & { done: boolean }>(findings.length > 0
    ? findings.map((f) => ({ label: findingLocationLabel(f), note: f.note, quote: f.quote ?? undefined, severity: f.severity, safetyReasons: f.safetyReasons, done: !!f.creatorResponse }))
    : parts.map((part) => ({ ...part, done: false })));
  const note = items.some((item) => item.note.trim() === generalNote) ? null : generalNote;
  const history = pub.removalHistory ?? [];
  const reviewer = [...history].sort((a, b) => Date.parse(b.decidedAt) - Date.parse(a.decidedAt))[0]?.decidedByName;
  const meta = [reviewer, versionNo != null && `Bản V${versionNo}`, decidedAt && fmt(decidedAt)].filter(Boolean).join(" · ");
  const rounds = history.length + (pub.priorApprovals?.length ?? 0);
  return (
    <div className="notice warn creator-fix">
      <b className="creator-fix-title">{title}{items.length > 0 ? `: ${items.length} chỗ` : ""}</b>
      {items.length > 0 ? (
        <ol className="ce-todo">
          {items.map((item, idx) => (
            <li key={`${item.label}-${idx}`} className={item.done ? "done" : undefined}>
              <b>{item.label}</b>
              {item.severity === "Safety" && <> <SeverityBadge severity={item.severity} reasons={item.safetyReasons} /></>}
              <p>{item.note}</p>
              {item.quote && <blockquote>“{item.quote}”</blockquote>}
            </li>
          ))}
        </ol>
      ) : violatedParts.length > 0 && (
        <div className="creator-fix-parts">{violatedParts.map((part) => <span key={part} className="pill wait">{violatedPartLabel(part)}</span>)}</div>
      )}
      {note && <p><span className="sub">Ghi chú chung:</span> {note}</p>}
      {children}
      {meta && <small className="sub">{meta}</small>}
      {rounds > 1 && (
        <details>
          <summary>Lịch sử kiểm duyệt ({rounds} lần)</summary>
          <CreatorModerationTimeline priorApprovals={pub.priorApprovals} removalHistory={pub.removalHistory} compact />
        </details>
      )}
    </div>
  );
}

/** Hộp thông tin lý do phê duyệt / từ chối / yêu cầu sửa / gỡ truyện trong cột Chi tiết. `children` là phần xác nhận đã sửa. */
export function CreatorModerationNotice({
  story,
  pub,
  findings = [],
  children,
}: {
  story: CreatorDraft;
  pub: CreatorPublicationStatus | null;
  findings?: readonly ModerationFindingDto[];
  children?: ReactNode;
}) {
  if (!pub) return <>{children}</>;
  const feedback = parseReviewFeedback(pub.reviewFeedback);
  const decType = pub.latestDecisionType;
  const decStatus = pub.latestDecisionStatus;
  const decWhen = pub.archivedAt ?? pub.latestDecidedAt;
  const reasonNote = pub.latestDecisionReason?.trim() || feedback.generalNote;
  const lockedByModeration = isStoryLockedByModeration(pub) || isStoryLockedByModeration(story);
  const violatedParts = (pub.violatedParts?.length ? pub.violatedParts : story.violatedParts) ?? [];
  const targetVersionNo = pub.targetVersionNo ?? story.targetVersionNo ?? null;

  let tone = "notice";
  let heading = "";
  let reasonTitle = "Lý do";
  let mainReason: string | null = reasonNote ?? null;
  let archiveTypeText: string | null = null;
  let fixTitle: string | null = null;

  const currentVersionId = pub.versionId ?? story.selectedVersionId ?? null;
  const targetVerId = pub.targetVersionId ?? story.targetVersionId ?? null;
  const targetsCurrent = targetVerId == null || currentVersionId == null || currentVersionId === targetVerId;
  const isPendingRequestEdit =
    pub.moderationOutcome === "RequestEditAndResubmit"
    && targetsCurrent
    && pub.allowedActions?.canCreateRevision !== false;

  if (lockedByModeration) {
    tone = "notice err";
    heading = "Truyện đã bị gỡ sau kiểm duyệt (Đã khóa)";
    const reasonLabel = archivedReasonLabel(pub.archivedReason);
    archiveTypeText = reasonLabel ? reasonLabel.charAt(0).toUpperCase() + reasonLabel.slice(1) : null;
    reasonTitle = "Chi tiết từ kiểm duyệt viên";
  } else if (isPendingRequestEdit || (decType === "PublicStoryReview" && decStatus === "ChangesRequested") || (!decType && (pub.reviewStatus === "ChangesRequested" || story.reviewStatus === "ChangesRequested"))) {
    fixTitle = "Cần sửa";
  } else if (pub.moderationOutcome === "RequestEditAndResubmit" && !targetsCurrent && pub.reviewStatus !== "Pending" && pub.reviewStatus !== "Approved") {
    fixTitle = "Góp ý từ lần duyệt trước";
  } else if (decType === "PublicStoryReview" && decStatus === "Rejected" || (!decType && (pub.reviewStatus === "Rejected" || story.reviewStatus === "Rejected"))) {
    tone = "notice err";
    heading = "Truyện đã bị từ chối duyệt";
    reasonTitle = "Lý do từ chối";
    mainReason = mainReason || "Không có ghi chú cụ thể.";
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
    return <>{children}</>;
  }

  if (fixTitle) return (
    <CreatorFixRequest title={fixTitle} parts={feedback.parts} findings={findings} violatedParts={violatedParts} generalNote={reasonNote || null}
      versionNo={targetVersionNo} decidedAt={decWhen} pub={pub}>{children}</CreatorFixRequest>
  );
  return (<>
    <div className={tone} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <b>{heading}</b>
      {targetVersionNo != null && <span>Phiên bản áp dụng: <b>V{targetVersionNo}</b></span>}
      {archiveTypeText && <span>Nhóm vi phạm: <b>{archiveTypeText}</b></span>}
      {violatedParts.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          <span>Phần vi phạm:</span>
          {violatedParts.map((part) => (
            <span key={part} className={lockedByModeration ? "pill flag" : "pill wait"}>{violatedPartLabel(part)}</span>
          ))}
        </div>
      )}
      {feedback.rejectionReasons.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          <span>Lý do từ chối:</span>
          {feedback.rejectionReasons.map((code) => (
            <span key={code} className="pill flag">{rejectionReasonLabel(code)}</span>
          ))}
        </div>
      )}
      {mainReason && <span>{reasonTitle}: {mainReason}</span>}
      {feedback.parts.length > 0 && (<>
        <b>Góp ý chi tiết ({feedback.parts.length} mục)</b>
        <ol className="ce-todo" style={{ marginTop: 4, fontSize: "inherit" }}>
          {sortSafetyFirst(feedback.parts).map((part, idx) => (
            <li key={`${part.label}-${idx}`}>
              <SeverityBadge severity={part.severity} reasons={part.safetyReasons} />{" "}
              <b>{part.label}:</b> {part.note}
              {part.quote && <blockquote className="sub" style={{ margin: "2px 0 0", paddingLeft: 8, borderLeft: "2px solid var(--line)" }}>“{part.quote}”</blockquote>}
            </li>
          ))}
        </ol>
      </>)}
      {decWhen && <small style={{ opacity: 0.85 }}>Thời điểm: {fmt(decWhen)}</small>}
      <CreatorModerationTimeline priorApprovals={pub.priorApprovals} removalHistory={pub.removalHistory} compact />
    </div>
    {children}
  </>);
}

/** Bảng thuộc tính trong cột Chi tiết của một truyện Creator, đồng bộ nhãn trạng thái với section. */
export function CreatorStoryDetailMeta({
  story,
  pub,
}: {
  story: CreatorDraft;
  pub: CreatorPublicationStatus | null;
}) {
  const merged = resolveStoryDisplayState(story, pub);
  const shelf = creatorShelfOf(merged);
  const state = creatorPublicationState(merged);
  const reviewKey = merged.reviewStatus ?? (shelf.id === "rejected" ? "Rejected" : null);
  const reviewLabel = state?.label ?? (reviewKey && (REVIEW[reviewKey] ?? reviewKey));
  const isLocked = shelf.id === "removed_locked";
  const reviewTone = isLocked ? shelf.tone : REVIEW_TONE[reviewKey ?? ""] ?? "draft";
  const published = merged.isPublished;
  const modeInfo = merged.outputMode ? OUTPUT_MODE[merged.outputMode as keyof typeof OUTPUT_MODE] : undefined;
  return (
    <div className="meta">
      <span>Cách tạo</span><b>{isAi(merged) ? "Do AI tạo" : "Thủ công"}</b>
      <span>Độ tuổi</span><b>{merged.age != null ? `${merged.age} tuổi` : AGE[merged.ageBand] ?? merged.ageBand}</b>
      {merged.readingLevel != null && <><span>Mức đọc</span><b>Mức {merged.readingLevel}</b></>}
      <span>Chủ đề</span><b>{merged.genre || "Khác"}</b>
      <span>{modeInfo ? "Kiểu truyện" : "Trải nghiệm"}</span><b>{modeInfo ? modeInfo.label : MODE[merged.experienceMode] ?? merged.experienceMode}</b>
      <span>Phiên bản</span><b>{merged.lastVersionNo ? `V${merged.lastVersionNo}` : "Chưa lưu"}</b>
      <span>Tạo lúc</span><b>{fmt(merged.createdAt)}</b>
      {merged.updatedAt && <><span>Cập nhật</span><b>{fmt(merged.updatedAt)}</b></>}
      <span>Trạng thái</span><span className={`pill ${shelf.tone}`} style={{ width: "fit-content" }}>{shelf.title}</span>
      <span>Kiểm duyệt</span>{reviewLabel ? <span className={`pill ${reviewTone}`} style={{ width: "fit-content" }}>{reviewLabel}</span> : <b>…</b>}
      {state?.hint && <><span>Hướng xử lý</span><span>{state.hint}</span></>}
      <span>Công khai</span>{published !== undefined ? <span className={`pill ${published ? "ok" : "flag"}`} style={{ width: "fit-content" }}>{published ? "Đã công khai" : isLocked ? "Không công khai" : "Chưa công khai"}</span> : <b>…</b>}
    </div>
  );
}

/** Trang "Truyện của tôi" của Content Creator: mọi truyện đã tạo (AI và thủ công), tách section kiểm duyệt và Bị từ chối, xem chi tiết rồi mở soạn tiếp. */
export function CreatorMyStories({ go, target, focusTick }: Pick<CreatorPageProps, "go" | "target" | "focusTick">) {
  const { user } = useAuth();
  const [list, setList] = useState<CreatorDraft[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Kệ đang mở "Xem tất cả" (lưới đầy đủ); null là xem các kệ.
  const [expanded, setExpanded] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [genres, setGenres] = useState<string[]>([]);
  const [age, setAge] = useState("");
  // Danh mục chủ đề đầy đủ cho ô lọc (bỏ chủ đề tắt và nhóm cảnh báo an toàn, như ô chọn khi tạo truyện).
  const [catalog, setCatalog] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    void childProfileService.getContentCategoriesCached().then((list) => { if (alive) setCatalog(genreGroupsFor(list, [], []).flatMap((g) => g.names)); });
    return () => { alive = false; };
  }, []);
  const [selected, setSelected] = useState<number | null>(target ?? null);
  const [reading, setReading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removalReasonOpen, setRemovalReasonOpen] = useState(false);
  const [revising, setRevising] = useState(false);
  /** Truyện đang chọn bản gốc để tạo bản chỉnh sửa (mặc định là phiên bản hiện tại hoặc bản bị yêu cầu sửa). */
  const [revisionFor, setRevisionFor] = useState<{ story: CreatorDraft; defaultVersionId: number } | null>(null);
  const [reusing, setReusing] = useState(false);
  const [query, setQuery] = useUrlQuery();
  const tab: "active" | "trash" = query.get("tab") === "trash" ? "trash" : "active";
  const setTab = (t: "active" | "trash") => setQuery({ tab: t === "active" ? null : t });
  const [trashItems, setTrashItems] = useState<CreatorTrashedStoryDto[]>([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashError, setTrashError] = useState("");
  const [trashing, setTrashing] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [purging, setPurging] = useState(false);
  const trashLoadSequence = useRef(0);
  /** Trạng thái phát hành của truyện đang chọn (đã công khai / đang chờ duyệt) để biết có khóa đổi ảnh bìa không. */
  const [publicationSnapshot, setPublicationSnapshot] = useState<CreatorPublicationSnapshot | null>(null);
  const [pubTick, setPubTick] = useState(0);
  const [pubError, setPubError] = useState("");
  const pub = currentCreatorPublication(publicationSnapshot, list, selected, pubTick);
  const accessReady = useAccessReady();
  const access = useAccessLookup();
  const canRate = accessReady && access("creator.rating.view_own").state !== "Hidden";
  const canStats = accessReady && access("creator.community.manage").state !== "Hidden";
  const [collapsed, setCollapsed] = useState(target == null);
  useEffect(() => {
    if (target == null) return;
    setSelected(target);
    setCollapsed(false);
    setExpanded(null);
    setQ("");
    setSource("all");
    setGenres([]);
    setAge("");
    setPubTick((n) => n + 1);
  }, [target, focusTick]);
  const aside = useMemo(() => ({ collapsed, toggle: () => setCollapsed((v) => !v) }), [collapsed, setCollapsed]);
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

    let failed = "";
    const loadDrafts = async () => {
      const all: CreatorDraft[] = [];
      for (let pageIndex = 1; pageIndex <= 50; pageIndex++) {
        if (signal?.aborted || !aliveRef.current) return null;
        const r = await creatorService.list(pageIndex, 100);
        if (signal?.aborted || !aliveRef.current) return null;
        if (!r.ok) { failed = loadErrorText(r, "Không tải được truyện."); return null; }
        all.push(...(r.data?.items ?? []));
        if (!r.data?.hasNextPage) break;
      }
      return all;
    };

    const loadStats = async () => {
      const map = new Map<number, { viewCount: number; favoriteCount: number }>();
      if (!canStats) return map;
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
    // Tải lỗi thì giữ danh sách đang có, không thay bằng danh sách rỗng hoặc thiếu.
    if (all !== null) setList(all);
    setError(failed);
    if (stats !== null) setStatsMap(stats);
    setLoading(false);
  }, [canStats]);

  const loadTrash = useCallback(async (signal?: AbortSignal, silent = false) => {
    const sequence = ++trashLoadSequence.current;
    const stale = () => signal?.aborted || !aliveRef.current || sequence !== trashLoadSequence.current;
    if (!silent) {
      setTrashLoading(true);
      setTrashError("");
    }
    const collected: CreatorTrashedStoryDto[] = [];
    for (let pageIndex = 1; pageIndex <= 20; pageIndex++) {
      if (stale()) return;
      const r = await creatorService.listTrash(pageIndex, 50);
      if (stale()) return;
      if (!r.ok) {
        setTrashError(loadErrorText(r, "Không tải được thùng rác."));
        setTrashLoading(false);
        return;
      }
      collected.push(...(r.data?.items ?? []));
      if (!r.data?.hasNextPage) break;
    }
    if (stale()) return;
    setTrashItems(collected);
    setTrashError("");
    setTrashLoading(false);
  }, []);

  // Chờ biết quyền rồi mới tải, để không tải danh sách hai lần.
  useEffect(() => {
    if (!accessReady) return;
    const c = new AbortController();
    void load(c.signal);
    void loadTrash(c.signal);
    return () => c.abort();
  }, [accessReady, load, loadTrash]);

  const silentReload = useCallback(() => {
    if (!accessReady) return;
    void load(undefined, true);
    void loadTrash(undefined, true);
    setPubTick((t) => t + 1);
  }, [accessReady, load, loadTrash]);

  useRealtimeActivity(["creator_stories", "community_library"], silentReload);

  const all = useMemo(() => filterActiveStories([...(list ?? [])]).sort((a, b) => new Date(b.updatedAt ?? b.createdAt).getTime() - new Date(a.updatedAt ?? a.createdAt).getTime()), [list]);
  const needle = foldSearchText(q.trim());
  const genreValues = genres.length ? genres : [""];
  const genreOptions = useMemo(() => genreFilterOptions(catalog, all.map((s) => s.genre)), [catalog, all]);
  const shown = all
    .filter((s) => (source === "all" || (source === "ai") === isAi(s))
      && matchesGenreFilter(s.genre, genres) && matchesAgeFilter({ targetAge: s.age, ageBand: s.ageBand }, age)
      && (!needle || foldSearchText(s.title || "").includes(needle)))
    .map((s) => resolveStoryDisplayState(s, pub));
  const shelves = groupCreatorStories(shown);
  const [page, setPage] = usePageState(JSON.stringify([expanded, needle, source, genres, age]));
  const rawSel = all.find((s) => s.storyId === selected) ?? null;
  const sel = rawSel ? resolveStoryDisplayState(rawSel, pub) : null;
  const revisionFindings = useRevisionFindings(sel?.storyId ?? 0, !!sel && (pub?.findingCount ?? 0) > 0, pubTick);
  const ratingEligible = canRate && sel?.isPublished === true;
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
  const pick = (s: CreatorDraft) => { setSelected(s.storyId); setRemovalReasonOpen(false); if (collapsed) setCollapsed(false); };
  useEffect(() => {
    setPublicationSnapshot(null);
    setPubError("");
    if (selected === null) return;
    const c = new AbortController();
    void creatorPublicationService.status(selected, c.signal).then((r) => {
      if (c.signal.aborted) return;
      if (r.success && r.data) setPublicationSnapshot({ list, revision: pubTick, data: r.data });
      else setPubError(loadErrorText(r, "Không tải được trạng thái kiểm duyệt."));
    }).catch(() => { if (!c.signal.aborted) setPubError("Không tải được trạng thái kiểm duyệt."); });
    return () => c.abort();
  }, [selected, pubTick, list]);
  const lockedByModeration = isStoryLockedByModeration(sel);
  const canRemove = !!pub && !pub.revisionDueAt && sel?.isPublished === true && !pub.openItemId && !lockedByModeration && !pub.hasOpenContentReport;
  const activeReviewStatus = pub?.reviewStatus ?? sel?.reviewStatus;
  const currentVersionId = pub?.versionId ?? sel?.selectedVersionId ?? null;
  const targetVerId = pub?.targetVersionId ?? sel?.targetVersionId ?? null;
  const matchesTargetVersion = targetVerId == null || currentVersionId == null || currentVersionId === targetVerId;
  const isRequestEditActive =
    (pub?.moderationOutcome ?? sel?.moderationOutcome) === "RequestEditAndResubmit"
    && matchesTargetVersion
    && (pub?.allowedActions?.canCreateRevision ?? sel?.allowedActions?.canCreateRevision) !== false;
  const needsRevision = !!sel && !lockedByModeration && !pub?.openItemId
    && (!(pub ? pub.isPublished : sel.isPublished) || (pub?.revisionDueAt && pub.allowedActions?.canCreateRevision))
    && (activeReviewStatus === "ChangesRequested"
      || isRequestEditActive
      || (activeReviewStatus === "Approved" && (pub ? !pub.isPublished : sel.isPublished === false)));
  const canCreateRev = !!sel && needsRevision && (pub ? canCreateRevisionFromPub(pub, sel.status) : sel.allowedActions?.canCreateRevision !== false);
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
  const createRevisionAndOpen = (s: CreatorDraft) => {
    if (revising) return;
    const isReqEdit = (pub?.moderationOutcome ?? s.moderationOutcome) === "RequestEditAndResubmit";
    const defaultVersionId = isReqEdit
      ? (pub?.versionId ?? s.selectedVersionId ?? null)
      : (s.selectedVersionId ?? pub?.versionId ?? null);
    if (!defaultVersionId) { open(s); return; }
    setRevisionFor({ story: s, defaultVersionId });
  };
  const confirmRevision = async (sourceVersionId: number) => {
    const s = revisionFor?.story;
    if (!s || revising) return;
    setRevising(true);
    const r = await creatorPublicationService.revision(s.storyId, sourceVersionId);
    setRevising(false);
    if (!r.success) {
      showToast(r.message || "Không tạo được bản chỉnh sửa.", "err");
      return;
    }
    setRevisionFor(null);
    showToast("Đã tạo bản chỉnh sửa mới. Đang mở Studio…", "ok");
    setPubTick((n) => n + 1);
    open(s);
  };

  const reuseIdea = async (s: CreatorDraft) => {
    if (reusing) return;
    setReusing(true);
    await startIdeaReuseFlow({
      storyId: s.storyId,
      userId: user?.id,
      onNavigate: (pageId) => go(pageId),
      onDenied: () => { setPubTick((n) => n + 1); void load(undefined, true); },
    });
    setReusing(false);
  };
  const canReuse = !!sel && canReuseStoryIdea({
    ...sel,
    hasSavedInput: pub?.allowedActions?.hasSavedInput ?? sel.hasSavedInput,
    canReuseIdea: pub?.allowedActions?.canReuseIdea ?? sel.canReuseIdea,
    allowedActions: pub?.allowedActions ?? sel.allowedActions,
  });
  const canMoveToTrash = !!sel && !sel.trashedAt && !sel.isTrashed && ((pub ? pub.allowedActions?.canMoveToTrash : sel.canMoveToTrash) === true);

  const moveToTrash = async (s: CreatorDraft) => {
    if (trashing) return;
    setTrashing(true);
    // Chờ tối đa 3 giây để báo trước về lượt; chậm hoặc lỗi thì vẫn hỏi với câu dự phòng.
    const credit = trashCreditNote(isAi(s), await storyAiBudgetService.get(s.storyId, AbortSignal.timeout(3000)));
    if (!(await confirmDialog(`Chuyển truyện này vào thùng rác? Bạn có thể khôi phục trước khi hết hạn lưu.${credit ? ` ${credit}` : ""}`))) {
      setTrashing(false);
      return;
    }
    const r = await creatorService.moveToTrash(s.storyId);
    setTrashing(false);
    if (r.ok) notifyCreatorQuotaChanged();
    if (!r.ok) {
      showToast(r.message || "Không chuyển được truyện vào thùng rác.", "err");
      setPubTick((n) => n + 1);
      return;
    }
    showToast(`Đã chuyển truyện vào thùng rác.${restoreUntilNote(r.data?.restoreDeadlineAt)}`, "ok");
    setList((cur) => cur ? cur.filter((x) => x.storyId !== s.storyId) : cur);
    if (selected === s.storyId) {
      setSelected(null);
      setCollapsed(true);
    }
    void loadTrash(undefined, true);
  };

  const restoreFromTrash = async (item: CreatorTrashedStoryDto) => {
    if (restoringId !== null) return;
    setRestoringId(item.storyId);
    const r = await creatorService.restoreFromTrash(item.storyId);
    setRestoringId(null);
    if (!r.ok || !r.data) {
      showToast(r.message || "Không khôi phục được truyện.", "err");
      void loadTrash();
      return;
    }
    const isRemoved = item.trashKind === "RemovedAndLocked" || isStoryLockedByModeration(r.data);
    showToast(isRemoved ? "Đã khôi phục ở trạng thái Đã gỡ & khóa" : "Đã khôi phục bản nháp để tiếp tục soạn", "ok");
    setTrashItems((cur) => cur.filter((x) => x.storyId !== item.storyId));
    void load(undefined, true);
    void loadTrash(undefined, true);
  };

  // Xóa ngay khỏi thùng rác (không khôi phục được).
  const purgeFromTrash = async (item: CreatorTrashedStoryDto) => {
    if (restoringId !== null) return;
    setRestoringId(item.storyId);
    setPurging(true);
    const done = await purgeStory("creator", item.storyId, item.title);
    setRestoringId(null);
    setPurging(false);
    if (done) {
      setTrashItems((cur) => cur.filter((x) => x.storyId !== item.storyId));
      void loadTrash(undefined, true);
    }
  };

  // Xóa ngay toàn bộ thùng rác; dùng busyId = -1 để khóa các nút trong lúc đang xóa.
  const purgeAllFromTrash = async () => {
    if (restoringId !== null || trashItems.length === 0) return;
    setRestoringId(-1);
    const done = await purgeAllStories("creator", trashItems);
    setRestoringId(null);
    if (done) void loadTrash(undefined, true);
  };

  if (sel && reading) return <CreatorPreview story={{ ...sel, hasSavedInput: pub?.allowedActions?.hasSavedInput ?? sel.hasSavedInput, canReuseIdea: pub?.allowedActions?.canReuseIdea ?? sel.canReuseIdea, allowedActions: pub?.allowedActions ?? sel.allowedActions }} onReuseIdea={canReuse ? () => void reuseIdea(sel) : undefined} onClose={() => setReading(false)} />;

  return (
    <AsideContext.Provider value={aside}>
      <StoryDetailDock collapsed={collapsed} onCollapsedChange={setCollapsed} showDetails={tab === "active"}>
        <div className="pane"><div className="lib-scroll created">
          <div className="created-bar">
            <div className="seg created-view-tabs" role="tablist" aria-label="Danh mục truyện">
              <button type="button" role="tab" aria-selected={tab === "active"} className={tab === "active" ? "on" : ""} onClick={() => setTab("active")}>
                Truyện của tôi
              </button>
              <button type="button" role="tab" aria-selected={tab === "trash"} className={tab === "trash" ? "on" : ""} onClick={() => { setTab("trash"); void loadTrash(); }}>
                Thùng rác{trashItems.length > 0 ? ` (${trashItems.length})` : ""}
              </button>
            </div>
            {tab === "active" && (
              <label className="lsearch created-search">
                <Search className="ic" aria-hidden />
                <input className="inp grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên truyện" aria-label="Tìm theo tên truyện" style={{ border: 0, background: "none" }} />
                {q && <button className="btn btn-g icon-only" aria-label="Xoá tìm kiếm" onClick={() => setQ("")}><X className="ic" /></button>}
              </label>
            )}
            <div className="created-actions">
              {tab === "active" && (
                <>
                  <Select<string> className="created-select" ariaLabel="Lọc theo nguồn" value={source} options={SOURCES.map((s) => ({ value: s.id, label: s.label }))} onChange={setSource} />
                  <Select<string> className="created-select created-topic-select" multiple searchable searchPlaceholder="Tìm chủ đề" ariaLabel="Lọc theo chủ đề" values={genreValues} options={genreOptions} onChangeValues={(v) => setGenres(nextGenreFilter(genreValues, v))} />
                  <Select<string> className="created-select" ariaLabel="Lọc theo độ tuổi" value={age} options={AGE_FILTER_OPTIONS} onChange={setAge} />
                  <button className="btn btn-g" onClick={() => void load()} disabled={loading} aria-label="Tải lại" title="Tải lại"><RefreshCw className="ic" /></button>
                </>
              )}
              <button className="btn btn-s" onClick={() => go("create-manual")}><PencilLine className="ic" />Tự viết</button>
              <button className="btn btn-p" onClick={() => go("create-ai")}><WandSparkles className="ic" />Viết bằng AI</button>
            </div>
          </div>

          {tab === "trash" ? (
            <CreatorTrashView
              items={trashItems}
              loading={trashLoading}
              error={trashError}
              busyId={restoringId}
              purging={purging}
              onReload={() => void loadTrash()}
              onRestore={(item) => void restoreFromTrash(item)}
              onPurge={(item) => void purgeFromTrash(item)}
              onPurgeAll={() => void purgeAllFromTrash()}
            />
          ) : (
            <>
              {error && <LoadError title="Chưa tải được truyện của bạn" message={error} stale={all.length > 0} busy={loading} onRetry={() => void load()} />}
              {loading && !all.length && <p className="sub" role="status">Đang tải truyện…</p>}

              {shelves.length > 0 ? (
                <StoryShelves shelves={shelves} openId={expanded} onOpen={setExpanded} page={page} onPage={setPage} idOf={(s) => s.storyId} card={card} />
              ) : !loading && (all.length > 0 || !error) && (
                <div className="empty">
                  <Frog size={110} mood="think" />
                  <b className="display">{all.length ? "Không có truyện phù hợp" : "Bạn chưa tạo truyện nào"}</b>
                  <span>{all.length ? "Thử đổi từ khoá hoặc nguồn truyện." : "Tạo truyện bằng AI hoặc tự viết, truyện sẽ nằm ở đây."}</span>
                </div>
              )}
            </>
          )}
        </div></div>

        {tab === "active" && <AsidePane title="Chi tiết" icon={Info}>
          {sel ? (
            <>
              <div className="cover cover-portrait" style={{ background: coverFor(sel.coverImageUrl) }} />
              <h3 className="display" style={{ fontSize: "var(--fs-xl)", margin: 0, lineHeight: 1.2 }}>{sel.title || "Truyện chưa đặt tên"}</h3>
              <StoryHistory actor="creator" storyId={sel.storyId}/>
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
              {pubError && (
                <div className="notice err" role="alert" data-inline-notice>
                  <span>{pubError} Một số nút có thể chưa hiện vì chưa rõ trạng thái kiểm duyệt.</span>
                  <button type="button" className="btn btn-s" onClick={() => setPubTick((n) => n + 1)}><RefreshCw className="ic" />Thử lại</button>
                </div>
              )}
              <CreatorModerationNotice story={sel} pub={pub} findings={revisionFindings}>
                <CreatorFindingsEntry publication={pub} revisionDueAt={pub?.revisionDueAt} isPublished={pub?.isPublished} expired={pub?.revisionExpiredUnpublished} storyId={sel.storyId} findingCount={pub?.findingCount} answeredFindingCount={pub?.answeredFindingCount} locked={!!pub?.openItemId} contentStep={sel.status === "ContentReview"} onChanged={() => setPubTick((n) => n + 1)} />
              </CreatorModerationNotice>
              {pub?.hasOpenContentReport && (
                <div className="notice" role="status" data-inline-notice>
                  <span>Truyện đang bị báo cáo và chờ kiểm duyệt viên xem xét. Bạn chưa thể yêu cầu gỡ hay tạo bản sửa cho tới khi có quyết định.</span>
                  <button type="button" className="btn btn-s" onClick={() => go("content-reports")}><Flag className="ic" />Xem báo cáo</button>
                </div>
              )}
              <CreatorStoryDetailMeta story={sel} pub={pub} />
              <button className="btn btn-s btn-c" onClick={() => setReading(true)}><Eye className="ic" />Xem trước</button>
              {ratingEligible && <button className="btn btn-s btn-c" onClick={() => setRatingOpen(true)}><Star className="ic" />Xem đánh giá</button>}
              {canReuse && <button className="btn btn-s btn-c" disabled={reusing} onClick={() => void reuseIdea(sel)}><Sparkles className="ic" />{reusing ? "Đang tải ý tưởng…" : "Dùng lại ý tưởng"}</button>}
              {canRemove && <button className="btn btn-no btn-c" onClick={() => setRemoving(true)}><Undo2 className="ic" />Yêu cầu gỡ</button>}
              {lockedByModeration ? (
                <button className="btn btn-p btn-c" onClick={() => setRemovalReasonOpen(true)}><ShieldAlert className="ic" />Xem lý do gỡ</button>
              ) : canCreateRev ? (
                <button className="btn btn-p btn-c" disabled={revising} onClick={() => createRevisionAndOpen(sel)}><FilePen className="ic" />{revising ? "Đang tạo bản chỉnh sửa…" : pub?.isPublished && pub.revisionDueAt ? "Bắt đầu sửa" : "Tạo bản chỉnh sửa"}</button>
              ) : (
                <button className="btn btn-p btn-c" onClick={() => open(sel)}>{isAi(sel) ? <WandSparkles className="ic" /> : <PencilLine className="ic" />}Mở để soạn tiếp</button>
              )}
              {canMoveToTrash && (
                <button className="btn btn-no btn-c" disabled={trashing} onClick={() => void moveToTrash(sel)}><Trash2 className="ic" />{trashing ? "Đang chuyển…" : "Chuyển vào thùng rác"}</button>
              )}
            </>
          ) : <p className="sub">Chọn một truyện để xem chi tiết.</p>}
        </AsidePane>}
        {sel && removing && <RemovalRequestDialog storyId={sel.storyId} title={sel.title} onClose={() => setRemoving(false)} onDone={() => { setPubTick((n) => n + 1); void load(); }} />}
        {sel && removalReasonOpen && <RemovalReasonDialog open={removalReasonOpen} title={sel.title} pub={pub} draft={sel} canReuseIdea={canReuse} reusing={reusing} onReuseIdea={() => void reuseIdea(sel)} onClose={() => setRemovalReasonOpen(false)} />}
        {revisionFor && <RevisionBaseDialog unpublish={pub?.isPublished} storyId={revisionFor.story.storyId} defaultVersionId={revisionFor.defaultVersionId} busy={revising} onClose={() => setRevisionFor(null)} onConfirm={(versionId) => void confirmRevision(versionId)} />}
        {canRate && sel && ratingOpen && <StoryRatingDialog storyId={sel.storyId} title={sel.title} mode="creator" onClose={() => setRatingOpen(false)} />}
      </StoryDetailDock>
    </AsideContext.Provider>
  );
}
