"use client";

import { RevisionDueBanner, START_REVISION_WARNING } from './findingSeverity';
import "@/app/styles/features/library/library.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, FilePen, PencilLine, ShieldAlert, Sparkles, WandSparkles } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import { useAuth } from "@/app/context/AuthContext";
import { LibraryDetailShell } from "@/app/features/library/LibraryDetailDialog";
import LibraryFilterSidebar from "@/app/features/library/LibraryFilterSidebar";
import LibraryHeader from "@/app/features/library/LibraryHeader";
import LibraryStoriesView from "@/app/features/library/LibraryStoriesView";
import { Preview } from "@/app/features/library/StoryPreviewDialog";
import { clearLibraryCatalogCache, useLibraryCatalog } from "@/app/features/library/useLibraryCatalog";
import { useLibraryDiscovery } from "@/app/features/library/useLibraryDiscovery";
import { confirmDialog } from "@/app/lib/confirm";
import type { StoryCard } from "@/app/lib/storyView";
import { showToast } from "@/app/lib/toast";
import { creatorPublicationService } from "@/app/services/creatorPublicationService";
import type { CreatorPublicationStatus } from "@/app/types/backendContracts";
import type { ChildProfile } from "@/app/types/childProfile";
import type { CreatorDraft } from "@/app/types/creator";
import { CreatorModerationNotice } from "./CreatorMyStories";
import { canReuseStoryIdea, startIdeaReuseFlow } from "./creatorIdeaReuse";
import { canCreateRevisionFromPub, isStoryLockedByModeration } from "./creatorPublicationState";
import RemovalReasonDialog from "./RemovalReasonDialog";
import type { CreatorPageProps } from "./CreatorStories";

const NO_KIDS: ChildProfile[] = [];
const noop = () => {};

/**
 * Trang "Thư viện" của Content Creator: cùng dữ liệu và giao diện Thư viện phụ huynh, nhưng chỉ có truyện cộng đồng đã công khai
 * (GET /Story/community). Truyện của chính Creator (authorUserId trùng tài khoản đang đăng nhập) có thêm nút "Mở để soạn tiếp".
 */
export function CreatorLibrary({ go }: CreatorPageProps) {
  const { user } = useAuth();
  const { stories, storiesLoading, error, retryStories } = useLibraryCatalog(user?.id, { communityOnly: true });
  const d = useLibraryDiscovery({ stories, templates: null, kids: NO_KIDS, pickKid: null, tab: "stories" });
  const [filterOpen, setFilterOpen] = useState(false);
  const closeFilter = useCallback(() => setFilterOpen(false), []);

  const [selected, setSelected] = useState<number | null>(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState<StoryCard | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [pubState, setPubState] = useState<{ storyId: number; data: CreatorPublicationStatus } | null>(null);
  const [removalReasonOpen, setRemovalReasonOpen] = useState(false);
  const [revising, setRevising] = useState(false);
  const [reusing, setReusing] = useState(false);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const pickStory = useCallback((storyId: number, button: HTMLButtonElement) => {
    returnFocus.current = button;
    setPreviewing(false);
    setRemovalReasonOpen(false);
    setSelected(storyId);
  }, []);
  const closeDetails = useCallback(() => {
    setSelected(null);
    setSelectedSnapshot(null);
    setPubState(null);
    setRemovalReasonOpen(false);
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
  }, []);

  const catalogSel = [...stories, ...d.viewedCards, ...d.favoritedCards].find((s) => s.id === selected) ?? null;
  useEffect(() => {
    if (catalogSel) setSelectedSnapshot(catalogSel);
  }, [catalogSel]);

  const sel = catalogSel ?? (selected !== null && selectedSnapshot?.id === selected ? selectedSnapshot : null);
  const mine = !!sel && user?.id !== undefined && sel.raw.authorUserId === user.id;
  const selId = sel?.id ?? null;

  useEffect(() => {
    if (!mine || selId === null) {
      setPubState(null);
      return;
    }
    const controller = new AbortController();
    void creatorPublicationService.status(selId, controller.signal).then((r) => {
      if (controller.signal.aborted || !r.success || !r.data) return;
      setPubState({ storyId: selId, data: r.data });
      if (!r.data.isPublished) {
        clearLibraryCatalogCache();
        retryStories();
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [mine, selId, retryStories]);

  const pub = pubState && sel && pubState.storyId === sel.id ? pubState.data : null;
  const lockedByModeration = isStoryLockedByModeration(pub);
  const matchesTargetVersion = pub?.targetVersionId == null || pub.versionId === pub.targetVersionId;
  const canCreateRev = !!pub && !lockedByModeration && !pub.openItemId && (!pub.isPublished || !!pub.revisionDueAt)
    && (pub.reviewStatus === "ChangesRequested"
      || (pub.moderationOutcome === "RequestEditAndResubmit" && matchesTargetVersion)
      || pub.reviewStatus === "Approved")
    && canCreateRevisionFromPub(pub);

  const syntheticDraft: CreatorDraft | null = sel ? {
    storyId: sel.id,
    authorUserId: sel.raw.authorUserId ?? user?.id ?? 0,
    title: sel.title,
    description: sel.raw.description ?? "",
    language: sel.raw.language ?? "vi",
    ageBand: sel.raw.ageBand ?? "6-8",
    genre: sel.raw.genre ?? "",
    experienceMode: "reading",
    audienceRevision: 1,
    revisionToken: "",
    selectedVersionId: pub?.versionId ?? null,
    lastVersionNo: pub?.targetVersionNo ?? 0,
    coverImageUrl: sel.cover ?? null,
    createdAt: sel.raw.createdAt ?? "",
    updatedAt: sel.raw.updatedAt ?? null,
    source: sel.fromAi ? "Ai" : "Manual",
    status: sel.raw.status,
    isPublished: pub?.isPublished ?? true,
    reviewStatus: pub?.reviewStatus ?? null,
    isArchived: pub?.isArchived,
    moderationOutcome: pub?.moderationOutcome,
    violatedParts: pub?.violatedParts,
    targetVersionId: pub?.targetVersionId,
    targetVersionNo: pub?.targetVersionNo,
    isLocked: pub?.isLocked,
    allowedActions: pub?.allowedActions,
  } : null;

  const createRevisionAndOpen = async () => {
    if (!sel || !pub || revising) return;
    const sourceVersionId = pub.versionId;
    if (!(await confirmDialog(pub?.isPublished ? START_REVISION_WARNING : "Tạo bản chỉnh sửa mới từ phiên bản này? Bạn sẽ được chuyển sang Studio để chỉnh sửa và gửi duyệt lại."))) return;
    setRevising(true);
    const r = await creatorPublicationService.revision(sel.id, sourceVersionId);
    setRevising(false);
    if (!r.success) {
      showToast(r.message || "Không tạo được bản chỉnh sửa.", "err");
      return;
    }
    showToast("Đã tạo bản chỉnh sửa mới. Đang mở Studio…", "ok");
    go(sel.fromAi ? "create-ai" : "create-manual", sel.id);
  };
  const canReuse = !!mine && !!sel && !!pub && canReuseStoryIdea({
    ...pub,
    source: sel.fromAi ? "Ai" : "Manual",
  });
  const reuseIdea = async () => {
    if (!sel || reusing) return;
    setReusing(true);
    await startIdeaReuseFlow({
      storyId: sel.id,
      userId: user?.id,
      onNavigate: (pageId) => go(pageId),
      onDenied: () => {
        clearLibraryCatalogCache();
        retryStories();
      },
    });
    setReusing(false);
  };

  if (sel && previewing) return <Preview story={sel} onClose={() => setPreviewing(false)} />;

  return (
    <section className="ws dock lib lib-catalog">
      <div className="pane">
        <div className="lib-scroll">
          <div className="lib-community-layout">
            <LibraryFilterSidebar
              stories={stories}
              ages={d.ageOptions}
              topics={d.topicEntries}
              age={d.ageF}
              genre={d.genreF}
              source={d.srcF}
              status={d.status}
              extraFilters={d.extraFilters}
              community
              onAge={d.setAgeF}
              onGenre={d.setGenreF}
              onSource={d.setSrcF}
              onStatus={d.setStatus}
              onClear={d.clearStoryFilters}
            />
            <div className="lib-community-main">
              <LibraryHeader
                community
                pickKid={null}
                pickStage={undefined}
                tab="stories"
                storiesCount={stories.length}
                storiesLoading={storiesLoading}
                templatesCount={null}
                query={d.q}
                roadmapQuery=""
                filterOpen={filterOpen}
                stories={stories}
                ageOptions={d.ageOptions}
                status={d.status}
                age={d.ageF}
                source={d.srcF}
                popoverCount={d.popoverCount}
                filterCount={d.activeCount}
                extraFilters={d.extraFilters}
                onBackToLearning={noop}
                onDismissPickKid={noop}
                onTabChange={noop}
                onQueryChange={d.setQ}
                onRoadmapQueryChange={noop}
                onToggleFilter={() => setFilterOpen((v) => !v)}
                onCloseFilter={closeFilter}
                onStatusChange={d.setStatus}
                onAgeChange={d.setAgeF}
                onSourceChange={d.setSrcF}
                onClearPopover={d.clearPopoverFilters}
              />
              <LibraryStoriesView
                audience="creator"
                authors={d.extraFilters}
                stories={stories}
                sorted={d.sorted}
                results={d.results}
                page={d.page}
                onPageChange={d.setPage}
                storiesLoading={storiesLoading}
                error={error}
                focused={d.focused}
                sort={d.sort}
                genreF={d.genreF}
                ageF={d.ageF}
                ageOptions={d.ageOptions}
                topicEntries={d.topicEntries}
                activeChips={d.activeChips}
                favoritedCards={d.favoritedCards}
                activeSpotlight={d.activeSpotlight}
                spotlightCards={d.spotlightCards}
                recommended={[]}
                showRecommended={false}
                pickKidName={null}
                matchingRoadmapsCount={0}
                emptyState={
                  <div className="lib-empty-panel">
                    <Frog size={96} mood="idle" />
                    <h3 className="display">Thư viện chưa có truyện nào</h3>
                    <p>Truyện của các Creator sẽ hiện ở đây sau khi được kiểm duyệt và công khai.</p>
                    <div className="row lib-empty-actions">
                      <button type="button" className="btn btn-gold" onClick={() => go("create-ai")}><WandSparkles className="ic" aria-hidden="true" />Dùng AI tạo truyện</button>
                      <button type="button" className="btn btn-s" onClick={() => go("create-manual")}><PencilLine className="ic" aria-hidden="true" />Viết thủ công</button>
                    </div>
                  </div>
                }
                onGenreChange={d.setGenreF}
                onAgeChange={d.setAgeF}
                onSortChange={d.setSort}
                onClearFilters={d.clearStoryFilters}
                onRetry={retryStories}
                onPickStory={pickStory}
                onJumpToRoadmaps={noop}
              />
            </div>
          </div>
        </div>
      </div>

      {sel && (
        <LibraryDetailShell story={sel} onClose={closeDetails} rating={{ averageRating: sel.raw.averageRating ?? null, ratingCount: sel.raw.ratingCount ?? 0 }}>
          {mine && pub && syntheticDraft && (!pub.isPublished || lockedByModeration || pub.moderationOutcome === "RequestEditAndResubmit") && (
            <div style={{ width: "100%" }}>
              <CreatorModerationNotice story={syntheticDraft} pub={pub} />
              <RevisionDueBanner revisionDueAt={pub.revisionDueAt} isPublished={pub.isPublished} expired={pub.revisionExpiredUnpublished} />
            </div>
          )}
          {mine && (
            <div className="lib-detail-primary">
              {lockedByModeration ? (
                <button type="button" className="btn btn-p btn-c" onClick={() => setRemovalReasonOpen(true)}>
                  <ShieldAlert className="ic" aria-hidden="true" />
                  Xem lý do gỡ
                </button>
              ) : canCreateRev ? (
                <button type="button" className="btn btn-p btn-c" disabled={revising} onClick={() => void createRevisionAndOpen()}>
                  <FilePen className="ic" aria-hidden="true" />
                  {revising ? "Đang tạo bản chỉnh sửa…" : pub?.isPublished ? "Bắt đầu sửa" : "Tạo bản chỉnh sửa"}
                </button>
              ) : (
                <button type="button" className="btn btn-p btn-c" onClick={() => go(sel.fromAi ? "create-ai" : "create-manual", sel.id)}>
                  {sel.fromAi ? <WandSparkles className="ic" aria-hidden="true" /> : <PencilLine className="ic" aria-hidden="true" />}
                  Mở để soạn tiếp
                </button>
              )}
            </div>
          )}
          <div className="lib-detail-secondary">
            {canReuse && (
              <button type="button" className="btn btn-s" disabled={reusing} onClick={() => void reuseIdea()}>
                <Sparkles className="ic" aria-hidden="true" />
                {reusing ? "Đang tải ý tưởng…" : "Dùng lại ý tưởng"}
              </button>
            )}
            <button type="button" className="btn btn-s" onClick={() => setPreviewing(true)}>
              <Eye className="ic" aria-hidden="true" />
              Xem trước
            </button>
          </div>
        </LibraryDetailShell>
      )}
      {sel && removalReasonOpen && (
        <RemovalReasonDialog open={removalReasonOpen} title={sel.title} pub={pub} draft={syntheticDraft} canReuseIdea={canReuse} reusing={reusing} onReuseIdea={() => void reuseIdea()} onClose={() => setRemovalReasonOpen(false)} />
      )}
    </section>
  );
}
