"use client";

import { requestPackageUpgrade } from "@/app/features/story-workflow/storyStudioSession";
import "@/app/styles/features/library/library.css";
import "@/app/styles/features/created/created.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appWorkspaceRoute } from "@/app/lib/workspaceLocation";
import { useUrlQuery } from "@/app/lib/urlQuery";
import { BookOpen, Eye, ImagePlus, Info, PencilLine, RefreshCw, Route, Search, Send, SquarePen, Trash2, WandSparkles, X } from "lucide-react";
import { usePageState } from "@/app/hooks/usePageState";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { moveStoryToTrash, purgeAllStories, purgeStory } from "@/app/features/trash/trashActions";
import Select from "@/app/components/Select";
import AsidePane, { AsideContext } from "@/app/components/shell/AsidePane";
import Frog from "@/app/components/brand/Frog";
import LoadError from "@/app/components/LoadError";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import { useAuth } from "@/app/context/AuthContext";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { storyService } from "@/app/services/storyService";
import { childProfileService } from "@/app/services/childProfileService";
import { genreGroupsFor } from "@/app/lib/storyRules";
import { parentAuthoringService } from "@/app/services/parentAuthoringService";
import { parentPackageService } from "@/app/services/parentPackageService";
import { STALE_PACKAGE_STATUSES } from "@/app/features/authoring/packageReselect";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import { Preview } from "@/app/features/library/StoryPreviewDialog";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { showToast } from "@/app/lib/toast";
import { foldSearchText } from "@/app/lib/searchText";
import { loadErrorText } from "@/app/features/staff/ui";
import EditStoryDialog, { type StoryInfoEdit } from "./EditStoryDialog";
import StoryDetailDock from "./StoryDetailDock";
import StoryShelves from "./StoryShelves";
import CoverPickerDialog, { prefetchCoverPictures } from "./CoverPickerDialog";
import AddToRoadmapDialog from "@/app/features/roadmap/AddToRoadmapDialog";
import StoryHandoverButton from "@/app/features/kid/StoryHandoverButton";
import { AGE_FILTER_OPTIONS, familyToCard, genreFilterOptions, matchesAgeFilter, matchesGenreFilter, nextGenreFilter, storyAgeLabel, statusKey, toCard, type StoryCard } from "@/app/lib/storyView";
import CreatorTrashView from "@/app/features/staff/CreatorTrashView";
import type { CreatorTrashedStoryDto } from "@/app/types/backendContracts";

/** Nhóm trạng thái hiển thị trên trang (cũng là thứ tự các kệ, "Đã xong" đứng đầu): gom các trạng thái chi tiết của backend thành vài nhóm dễ hiểu. */
const GROUPS: { id: string; label: string; keys: string[] }[] = [
  { id: "done", label: "Đã xong", keys: ["ready", "published"] },
  { id: "review", label: "Chờ bạn duyệt", keys: ["content_review"] },
  { id: "doing", label: "Đang soạn", keys: ["draft", "input_accepted", "generating", "outline_review", "moderation_review"] },
  { id: "media", label: "Đang chuẩn bị", keys: ["approved", "media_processing", "media_review"] },
  { id: "other", label: "Bị chặn / từ chối", keys: ["blocked", "rejected", "archived"] },
];
const groupOf = (s: StoryCard) => s.deliveredCount ? "done" : GROUPS.find((g) => g.keys.includes(statusKey(s.raw)))?.id ?? "doing";
/** Truyện AI viết chung cho nhóm bé: gói, xem trước và giao đều nằm trong màn soạn, không dùng các nút của truyện một bé. */
const isFamilyAi = (s: StoryCard) => !!s.raw.familyChildProfileIds?.length;
const when = (iso: string) => new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const SOURCES = [{ id: "all", label: "Tất cả" }, { id: "ai", label: "Do AI tạo" }, { id: "manual", label: "Thủ công" }];

/** Trang "Truyện đã tạo": mọi truyện phụ huynh đã tạo (AI và thủ công), kể cả bản nháp chưa vào Thư viện. */
export default function CreatedStories({ go, onKid, resumeStoryId = null }: Pick<WorkspaceProps, "go" | "onKid" | "resumeStoryId">) {
  const { user } = useAuth();
  const { children: kids } = useWorkspaceData();
  const canKids = useAccessLookup()("child.profile.manage").state !== "Hidden";
  const [ai, setAi] = useState<StoryCard[]>([]);
  const [manual, setManual] = useState<StoryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Nhóm đang mở "Xem tất cả" (lưới đầy đủ); null là xem các kệ.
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
  const [query, setQuery] = useUrlQuery();
  const tab: "active" | "trash" = query.get("tab") === "trash" ? "trash" : "active";
  const setTab = useCallback((t: "active" | "trash") => setQuery({ tab: t === "active" ? null : t }), [setQuery]);
  const [trashItems, setTrashItems] = useState<CreatorTrashedStoryDto[]>([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashError, setTrashError] = useState("");
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [purging, setPurging] = useState(false);
  const trashLoadSequence = useRef(0);

  // silent: tải ngầm khi nhận tín hiệu realtime, giữ danh sách đang hiện để trang không nháy.
  const loadTrash = async (silent = false) => {
    const sequence = ++trashLoadSequence.current;
    if (!silent) { setTrashLoading(true); setTrashError(""); }
    const items: CreatorTrashedStoryDto[] = [];
    for (let page = 1; page <= 50; page++) {
      const r = await parentAuthoringService.trash(page);
      if (sequence !== trashLoadSequence.current) return;
      if (!r.success) { setTrashError(loadErrorText(r, "Không tải được thùng rác.")); setTrashLoading(false); return; }
      items.push(...(r.data?.items ?? []));
      if (!r.data?.hasNextPage) break;
    }
    setTrashItems(items);
    setTrashError("");
    setTrashLoading(false);
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(""); }
    // Nguồn nào tải lỗi thì giữ danh sách đang có của nguồn đó, không thay bằng danh sách rỗng hoặc thiếu.
    let mineError = "";
    let familyError = "";
    const mine: StoryCard[] = [];
    // Truyện AI: lấy từ GET /Story (tối đa 100 truyện mỗi trang) rồi chỉ giữ truyện của chính phụ huynh.
    for (let pageIndex = 1; pageIndex <= 50; pageIndex++) {
      const r = await storyService.getStories({ pageIndex, pageSize: 100, isDescending: true });
      if (!r.success) { mineError = loadErrorText(r, "Không tải được truyện do AI tạo."); break; }
      const items = r.data?.items ?? [];
      mine.push(...items.filter((s) => s.authorUserId === user?.id).map(toCard));
      if (items.length === 0 || pageIndex * 100 >= (r.data?.totalCount ?? 0)) break;
    }
    // Truyện thủ công không có trong GET /Story nên tải riêng từ GET /parent/stories.
    const family: StoryCard[] = [];
    for (let page = 1; page <= 50; page++) {
      const r = await parentAuthoringService.mine(page, 100);
      if (!r.success) { familyError = loadErrorText(r, "Không tải được truyện thủ công."); break; }
      family.push(...(r.data?.items ?? []).map(familyToCard));
      if (!r.data?.hasNextPage) break;
    }
    if (!mineError) setAi(mine);
    if (!familyError) setManual(family);
    setError(mineError || familyError);
    setLoading(false);
  }, [user?.id]);
  useEffect(() => { void load(); }, [load]);
  // Mở thẳng ?tab=trash thì tải thùng rác ngay (bình thường chỉ tải khi bấm tab).
  useEffect(() => { if (tab === "trash") void loadTrash(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Tab/thiết bị khác chuyển truyện vào/ra thùng rác, khôi phục hoặc xóa ngay; hoặc moderator vừa duyệt/từ chối truyện (creator_stories): tải ngầm lại cả hai danh sách, không nháy.
  useRealtimeActivity(["parent_stories", "creator_stories"], () => { void load(true); void loadTrash(true); });

  const all = useMemo(() => {
    const seen = new Set(manual.map((s) => s.id));
    return [...manual, ...ai.filter((s) => !seen.has(s.id))].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [ai, manual]);
  const needle = foldSearchText(q.trim());
  const genreValues = genres.length ? genres : [""];
  const genreOptions = useMemo(() => genreFilterOptions(catalog, all.map((s) => s.raw.genre)), [catalog, all]);
  const shown = all.filter((s) => (source === "all" || (source === "ai" ? s.fromAi : !!s.family))
    && matchesGenreFilter(s.raw.genre, genres) && matchesAgeFilter(s.raw, age)
    && (!needle || foldSearchText(s.title || "").includes(needle)));
  // Mỗi nhóm trạng thái là một kệ; nhóm không có truyện thì ẩn.
  const shelves = GROUPS.map((g) => ({ id: g.id, title: g.label, accent: g.id === "review", items: shown.filter((s) => groupOf(s) === g.id) })).filter((g) => g.items.length > 0);
  const [page, setPage] = usePageState(JSON.stringify([expanded, needle, source, genres, age]));

  // Khung Chi tiết bên phải thu gọn được; mới vào thì thu gọn, bấm vào một truyện hoặc mở từ ?storyId= sẽ tự mở.
  const [selected, setSelected] = useState<number | null>(resumeStoryId);
  const [collapsed, setCollapsed] = useState(resumeStoryId === null);
  const [reading, setReading] = useState(false);
  // id trên URL do chính trang ghi khi chọn truyện: không mở lại từ đầu (giữ ô tìm kiếm, bộ lọc, kệ đang mở).
  const urlStoryId = useRef(resumeStoryId);
  useEffect(() => {
    if (resumeStoryId == null || resumeStoryId === urlStoryId.current) return;
    urlStoryId.current = resumeStoryId;
    setTab("active");
    setSelected(resumeStoryId);
    setCollapsed(false);
    setExpanded(null);
    setQ("");
    setSource("all");
  }, [resumeStoryId, setTab]);
  const aside = useMemo(() => ({ collapsed, toggle: () => setCollapsed((v) => !v) }), [collapsed, setCollapsed]);
  const sel = all.find((s) => s.id === selected) ?? null;
  const pick = (s: StoryCard) => {
    setSelected(s.id); if (collapsed) setCollapsed(false);
    // Giữ ?storyId= đúng truyện đang chọn để tải lại không mở nhầm truyện cũ; replace để nút Back không đi qua từng truyện.
    urlStoryId.current = s.id;
    window.history.replaceState(null, "", appWorkspaceRoute("created", s.id));
  };
  // Bé mà truyện dành cho: danh sách truyện không trả hồ sơ bé, nên lấy từ chi tiết bản nháp (truyện thủ công, GET /parent/stories/{id})
  // hoặc từ tiến trình dàn ý (truyện AI, GET outline; backend trả childProfileId cho người có quyền xem truyện).
  // Truyện giao nhiều bé (gói riêng từng bé) không có một childProfileId; khi đó lấy các bé có gói còn hiệu lực.
  // Truyện AI viết chung thì danh sách truyện đã kèm sẵn các bé trong nhóm.
  const [kidOf, setKidOf] = useState<Record<number, number[]>>({});
  // Truyện thủ công chỉ tới tay bé qua bước "Chuẩn bị và giao" (xác nhận gia đình): các bé đã được giao truyện này.
  const [grantedTo, setGrantedTo] = useState<Record<number, number[]>>({});
  const [legacyGrant, setLegacyGrant] = useState<Record<number, boolean>>({});
  useEffect(() => {
    if (!sel?.family || sel.id in grantedTo) return;
    let alive = true;
    void parentAuthoringService.workflow(sel.id).then((r) => {
      if (!alive) return;
      const ids = (r.data ?? []).filter((o) => o.kind === "FamilyConfirmation" && !o.revokedAt)
        .map((o) => (o.result as { childProfileId?: number } | null)?.childProfileId).filter((x): x is number => typeof x === "number");
      setGrantedTo((m) => ({ ...m, [sel.id]: [...new Set(ids)] }));
      // Giao theo cách cũ (không qua gói) thì bé đọc không có tương tác; cho chuyển sang gói.
      setLegacyGrant((m) => ({ ...m, [sel.id]: (r.data ?? []).some((o) => o.kind === "FamilyConfirmation" && !o.revokedAt
        && (o.result as { parentStoryPackageId?: number | null } | null)?.parentStoryPackageId == null) }));
    });
    return () => { alive = false; };
  }, [sel, grantedTo]);
  useEffect(() => {
    if (!sel || isFamilyAi(sel) || sel.id in kidOf) return;
    let alive = true;
    const done = (ids: number[]) => { if (alive) setKidOf((m) => ({ ...m, [sel.id]: ids })); };
    const lookup = sel.family ? parentAuthoringService.get(sel.id) : aiStoryCreationService.getOutline(sel.id);
    void lookup.then(async (r) => {
      const single = r.data?.childProfileId;
      if (single != null) return done([single]);
      if (!sel.family) return done([]);
      const pk = await parentPackageService.list(sel.id);
      const live = (pk.data ?? []).filter((p) => !(STALE_PACKAGE_STATUSES as readonly string[]).includes(p.status));
      done([...new Set(live.map((p) => p.childProfileId))]);
    });
    return () => { alive = false; };
  }, [sel, kidOf]);
  const kidIds = !sel ? undefined : isFamilyAi(sel) ? sel.raw.familyChildProfileIds! : kidOf[sel.id];
  const kidList = kidIds ? kidIds.map((id) => kids.find((k) => k.id === id)).filter((k): k is NonNullable<typeof k> => !!k) : [];
  const kid = kidList.length === 1 ? kidList[0] : undefined;
  const kidName = !sel ? "" : !kidIds ? "Đang tải…" : kidList.length ? kidList.map((k) => k.nickname).join(", ") : "Chưa có thông tin";
  // Tuổi cụ thể của truyện, không có thì tuổi của bé được tạo truyện; không rõ tuổi thì không hiện (không ghi nhóm tuổi).
  const ageText = !sel ? "" : storyAgeLabel(sel.raw) || (kid?.age ? `${kid.age} tuổi` : "");
  const card = (s: StoryCard) => (
    <button className={`bk${selected === s.id ? " on" : ""}`} key={`${s.family ? "m" : "a"}${s.id}`} onClick={() => pick(s)} aria-pressed={selected === s.id} aria-label={`Xem chi tiết truyện ${s.title}`}>
      <span className="bk-cover" style={{ background: s.cover }}>
        <span className={`pill ${s.tone} bk-badge`}>{s.statusLabel}</span>
        <span className="bk-name display">{s.title}</span>
      </span>
      <span className="bk-title">{s.title}</span>
      <span className="bk-meta">{[s.family ? "Thủ công" : "Do AI tạo", storyAgeLabel(s.raw)].filter(Boolean).join(" · ")}</span>
    </button>
  );
  const doneAlone = !!sel && groupOf(sel) === "done" && !isFamilyAi(sel);
  const open = (s: StoryCard) => (s.family ? go("authoring", { storyId: s.id }) : go("studio", { storyId: s.id }));

  // Sửa thông tin chung (tên, mô tả, thể loại): backend chỉ cho sửa truyện AI một bé của chính phụ huynh
  // (truyện tự soạn và truyện AI viết chung dùng luồng biên tập riêng để không lệch dấu vân tay gói).
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const canEdit = (s: StoryCard) => !s.family && !isFamilyAi(s);
  // Đổi ảnh bìa: chọn một tranh minh họa của chính truyện (PUT /stories/{id}/cover), nên chỉ mở khi truyện AI đã xong phần tranh.
  const [pickingCover, setPickingCover] = useState(false);
  const [addingToRoadmap, setAddingToRoadmap] = useState(false);
  const saveInfo = async (s: StoryCard, v: StoryInfoEdit) => {
    if (saving) return;
    setSaving(true);
    const r = await storyService.updateStoryInfo(s.raw, v);
    setSaving(false);
    if (!r.success) { showToast(r.message || "Không lưu được thông tin truyện.", "err"); return; }
    setEditing(false); showToast("Đã lưu thông tin truyện.");
    await load();
  };

  const [deleting, setDeleting] = useState(false);
  const canDelete = (s: StoryCard) => !s.raw.isPublished && !["media_processing", "published"].includes(statusKey(s.raw));
  const remove = async (s: StoryCard) => {
    if (deleting) return;
    setDeleting(true);
    const moved = await moveStoryToTrash("parent", s.id, s.title);
    setDeleting(false);
    if (!moved) return;
    if (urlStoryId.current === s.id) {
      urlStoryId.current = null;
      window.history.replaceState(null, "", appWorkspaceRoute("created"));
      setSelected(null);
      setReading(false);
      setCollapsed(true);
      setEditing(false);
      setPickingCover(false);
    }
    await load();
  };

  // Xóa ngay khỏi thùng rác (không khôi phục được); backend cảnh báo thêm nếu bé đã đọc truyện.
  const purge = async (item: CreatorTrashedStoryDto) => {
    if (restoringId != null) return;
    setRestoringId(item.storyId);
    setPurging(true);
    const done = await purgeStory("parent", item.storyId, item.title);
    setRestoringId(null);
    setPurging(false);
    if (done) setTrashItems((items) => items.filter((entry) => entry.storyId !== item.storyId));
  };

  // Xóa ngay toàn bộ thùng rác; dùng busyId = -1 để khóa các nút trong lúc đang xóa.
  const purgeAll = async () => {
    if (restoringId != null || trashItems.length === 0) return;
    setRestoringId(-1);
    const done = await purgeAllStories("parent", trashItems);
    setRestoringId(null);
    if (done) await loadTrash(true);
  };

  const restore = async (item: CreatorTrashedStoryDto) => {
    if (restoringId != null) return;
    setRestoringId(item.storyId);
    const r = await parentAuthoringService.restoreFromTrash(item.storyId);
    setRestoringId(null);
    if (!r.success) { showToast(r.message || "Không khôi phục được truyện.", "err"); return; }
    setTrashItems((items) => items.filter((entry) => entry.storyId !== item.storyId));
    showToast("Đã khôi phục truyện.");
    await Promise.all([load(), loadTrash()]);
  };

  if (sel && reading && doneAlone) return <Preview story={sel} onClose={() => setReading(false)} />;

  return (
    <AsideContext.Provider value={aside}>
    <StoryDetailDock collapsed={collapsed} onCollapsedChange={setCollapsed} showDetails={tab === "active"}>
      <div className="pane"><div className="lib-scroll created">
        <div className="created-bar">
          <div className="seg created-view-tabs" role="tablist" aria-label="Danh mục truyện">
            <button type="button" role="tab" aria-selected={tab === "active"} className={tab === "active" ? "on" : ""} onClick={() => setTab("active")}>Truyện của tôi</button>
            <button type="button" role="tab" aria-selected={tab === "trash"} className={tab === "trash" ? "on" : ""} onClick={() => { setTab("trash"); void loadTrash(); }}>Thùng rác</button>
          </div>
          {tab === "active" && <label className="lsearch created-search">
            <Search className="ic" aria-hidden />
            <input className="inp grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên truyện" aria-label="Tìm theo tên truyện" style={{ border: 0, background: "none" }} />
            {q && <button className="btn btn-g icon-only" aria-label="Xoá tìm kiếm" onClick={() => setQ("")}><X className="ic" /></button>}
          </label>}
          <div className="created-actions">
            {tab === "active" && <>
              <Select<string> className="created-select" ariaLabel="Lọc theo nguồn" value={source} options={SOURCES.map((s) => ({ value: s.id, label: s.label }))} onChange={setSource} />
              <Select<string> className="created-select created-topic-select" multiple searchable searchPlaceholder="Tìm chủ đề" ariaLabel="Lọc theo chủ đề" values={genreValues} options={genreOptions} onChangeValues={(v) => setGenres(nextGenreFilter(genreValues, v))} />
              <Select<string> className="created-select" ariaLabel="Lọc theo độ tuổi" value={age} options={AGE_FILTER_OPTIONS} onChange={setAge} />
              <button className="btn btn-g" onClick={() => void load()} disabled={loading} aria-label="Tải lại" title="Tải lại"><RefreshCw className="ic" /></button>
            </>}
            <button className="btn btn-s" onClick={() => go("authoring")}><PencilLine className="ic" />Tự viết</button>
            <button className="btn btn-gold" onClick={() => go("studio")}><WandSparkles className="ic" />Viết bằng AI</button>
          </div>
        </div>

        {tab === "trash" ? <CreatorTrashView parent items={trashItems} loading={trashLoading} error={trashError} busyId={restoringId} purging={purging} onReload={() => void loadTrash()} onRestore={(item) => void restore(item)} onPurge={(item) => void purge(item)} onPurgeAll={() => void purgeAll()} /> : <>
        {error && <LoadError title="Chưa tải được truyện của bạn" message={error} stale={all.length > 0} busy={loading} onRetry={() => void load()} />}
        {loading && !all.length && <p className="sub" role="status">Đang tải truyện đã tạo…</p>}

        {shelves.length > 0 ? (
          <StoryShelves shelves={shelves} openId={expanded} onOpen={setExpanded} page={page} onPage={setPage} idOf={(s) => s.id} card={card} />
        ) : !loading && (all.length > 0 || !error) && (
          <div className="empty">
            <Frog size={110} mood="think" />
            <b className="display">{all.length ? "Không có truyện phù hợp" : "Bạn chưa tạo truyện nào"}</b>
            <span>{all.length ? "Thử đổi từ khoá hoặc nguồn truyện." : "Tạo truyện bằng AI hoặc tự viết, truyện sẽ nằm ở đây."}</span>
          </div>
        )}
        </>}
      </div></div>

      {tab === "active" && <AsidePane title="Chi tiết" icon={Info}>
        {sel ? (
          <>
            <div className="cover cover-portrait" style={{ background: sel.cover }} />
            <h3 className="display" style={{ fontSize: "var(--fs-xl)", margin: 0, lineHeight: 1.2 }}>{sel.title || "Truyện chưa đặt tên"}</h3>
            {sel.raw.description && <p className="sub">{sel.raw.description}</p>}
            <div className="meta">
              <span>Cách tạo</span><b>{sel.family ? "Thủ công" : "Do AI tạo"}</b>
              <span>Dành cho bé</span><b>{kidName}</b>
              {ageText && <><span>Độ tuổi</span><b>{ageText}</b></>}
              <span>Chủ đề</span><b>{sel.topic}</b>
              {sel.words > 0 && <><span>Độ dài</span><b>khoảng {sel.words} từ</b></>}
              <span>Tạo lúc</span><b>{when(sel.createdAt)}</b>
              {sel.raw.updatedAt && <><span>Cập nhật</span><b>{when(sel.raw.updatedAt)}</b></>}
              <span>Trạng thái</span><span className={`pill ${sel.tone}`} style={{ width: "fit-content" }}>{sel.statusLabel}</span>
            </div>
            {canKids && doneAlone && !sel.family && <StoryHandoverButton storyId={sel.id} title={sel.title || "truyện này"} onKid={onKid} />}
            {canKids && groupOf(sel) === "done" && sel.family && sel.id in grantedTo && (grantedTo[sel.id].length > 0
              ? grantedTo[sel.id].map((cid) => <button key={cid} className="btn btn-gold btn-c" onClick={() => onKid?.(cid, null, undefined, sel.id)}><BookOpen className="ic" />Cho {kids.find((k) => k.id === cid)?.nickname ?? "bé"} đọc ngay</button>)
              : <button className="btn btn-gold btn-c" title="Truyện tự viết cần xác nhận giao ở bước Chuẩn bị và giao trước khi bé đọc được." onClick={() => open(sel)}><Send className="ic" />Giao cho bé</button>)}
            {canKids && groupOf(sel) === "done" && sel.family && legacyGrant[sel.id] && <button className="btn btn-c" title="Truyện này giao theo cách cũ nên bé đọc chưa có câu hỏi nghe, từ vựng, quiz. Tạo gói để bé đọc đầy đủ." onClick={() => { requestPackageUpgrade(sel.id); open(sel); }}><Send className="ic" />Thêm tương tác cho bé</button>}
            {doneAlone && <button className="btn btn-s btn-c" onClick={() => setReading(true)}><Eye className="ic" />Xem trước</button>}
            {canKids && doneAlone && <button className="btn btn-s btn-c" onClick={() => setAddingToRoadmap(true)}><Route className="ic" />Thêm vào lộ trình</button>}
            {canEdit(sel) && <button className="btn btn-s btn-c" onClick={() => setEditing(true)}><SquarePen className="ic" />Sửa thông tin</button>}
            {doneAlone && <button className="btn btn-s btn-c" onPointerEnter={() => prefetchCoverPictures(sel.id)} onFocus={() => prefetchCoverPictures(sel.id)} onClick={() => setPickingCover(true)}><ImagePlus className="ic" />{sel.raw.coverImageUrl ? "Đổi ảnh bìa" : "Chọn ảnh bìa"}</button>}
            <button className="btn btn-p btn-c" onClick={() => open(sel)}>{sel.family ? <PencilLine className="ic" /> : <WandSparkles className="ic" />}{groupOf(sel) === "review" ? "Mở để duyệt" : isFamilyAi(sel) && groupOf(sel) === "done" ? "Mở để giao và quản lý" : "Mở để soạn tiếp"}</button>
            {canDelete(sel) && <button className="btn btn-no btn-c" disabled={deleting} onClick={() => void remove(sel)}><Trash2 className="ic" />{deleting ? "Đang chuyển…" : "Chuyển vào thùng rác"}</button>}
          </>
        ) : <p className="sub">Chọn một truyện để xem chi tiết.</p>}
      </AsidePane>}
      {sel && editing && canEdit(sel) && <EditStoryDialog key={sel.id} story={sel.raw} saving={saving} onSave={(v) => void saveInfo(sel, v)} onClose={() => setEditing(false)} />}
      {sel && addingToRoadmap && <AddToRoadmapDialog key={sel.id} story={{ storyId: sel.id, title: sel.title || "Truyện chưa đặt tên", ageBand: sel.ageBand, length: sel.words }}
        onClose={() => setAddingToRoadmap(false)} />}
      {sel && pickingCover && <CoverPickerDialog key={sel.id} storyId={sel.id} cover={sel.raw.coverImageUrl} onClose={() => setPickingCover(false)} onSaved={() => void load()} />}
    </StoryDetailDock>
    </AsideContext.Provider>
  );
}
