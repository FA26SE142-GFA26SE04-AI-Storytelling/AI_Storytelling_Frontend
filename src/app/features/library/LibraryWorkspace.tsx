"use client";

import "@/app/styles/features/library/library.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import { useAuth } from "@/app/context/AuthContext";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { backToLearning, takeLibraryPick, type LibraryPick } from "@/app/features/learning/learningIntent";
import { useRoadmapTemplates } from "@/app/features/roadmap/roadmapData";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { eventService } from "@/app/services/eventService";
import type * as B from "@/app/types/backendContracts";
import type { EventSummaryDto } from "@/app/types/event";
import type { RoadmapTemplate } from "@/app/types/progress";
import { Shelf, ShelfRow } from "./LibraryCards";
import LibraryDialogs, { type LibraryDialogKind } from "./LibraryDialogs";
import type { EventStoryShelfItem } from "./LibraryEventStoriesSection";
import LibraryFilterSidebar from "./LibraryFilterSidebar";
import LibraryHeader from "./LibraryHeader";
import LibraryRoadmapsView from "./LibraryRoadmapsView";
import LibraryStoriesView from "./LibraryStoriesView";
import EventHighlightBanner from "@/app/features/events/EventHighlightBanner";
import { eventScheduleWindow } from "@/app/features/events/eventTime";
import { useEventListDetails } from "@/app/features/events/useEventListDetails";
import { statusOf } from "./libraryFilters";
import { Preview, type PreviewStory } from "./StoryPreviewDialog";
import { useLibraryCatalog } from "./useLibraryCatalog";
import { useLibraryDiscovery } from "./useLibraryDiscovery";
import { queryId, useUrlQuery } from "@/app/lib/urlQuery";

export { Preview, type PreviewStory, Shelf, ShelfRow };

export default function LibraryWorkspace({ go, onKid }: Pick<WorkspaceProps, "go" | "onKid">) {
  const { user } = useAuth();
  const { children: kids } = useWorkspaceData();
  const access = useAccessLookup();
  const canCommunity = access("community.view").state !== "Hidden";
  const canRoadmaps = access("child.profile.manage").state !== "Hidden";
  const { stories, storiesLoading, error, retryStories } = useLibraryCatalog(user?.id, { community: canCommunity });

  const [libPick, setLibPick] = useState<LibraryPick | null>(null);
  useEffect(() => {
    setLibPick(takeLibraryPick());
  }, []);
  const pickKid = kids.find((k) => k.id === libPick?.childId) ?? null;
  const pickStage = pickKid ? (libPick?.stage ?? undefined) : undefined;
  const addedRef = useRef(false);
  const closeRoadmapDialog = useCallback(
    (close: () => void) => {
      const added = addedRef.current;
      addedRef.current = false;
      close();
      if (added && pickKid) {
        backToLearning(go, pickKid.id);
      }
    },
    [go, pickKid],
  );

  const [pickedTab, setTab] = useState<"stories" | "roadmaps">("stories");
  const tab = canRoadmaps ? pickedTab : "stories";
  const [filterOpen, setFilterOpen] = useState(false);
  const closeFilter = useCallback(() => setFilterOpen(false), []);

  const { templates, error: roadmapError, reload: reloadRoadmaps } = useRoadmapTemplates(canRoadmaps);
  const [openedTpl, setOpenedTpl] = useState<B.RoadmapLibraryItemDto | null>(null);
  const [addingTpl, setAddingTpl] = useState<RoadmapTemplate | null>(null);

  // Truyện đang mở xem nằm trên URL (?storyId=…): gửi link hoặc tải lại vẫn mở đúng truyện.
  const [query, setQuery] = useUrlQuery();
  const selected = queryId(query, "storyId");
  const [dialog, setDialog] = useState<LibraryDialogKind>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  const closeDetails = useCallback(() => {
    setQuery({ storyId: null });
    setDialog(null);
    if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
  }, [setQuery]);

  const pickStory = useCallback((storyId: number, button: HTMLButtonElement) => {
    returnFocus.current = button;
    setDialog(null);
    setQuery({ storyId });
  }, [setQuery]);

  const discovery = useLibraryDiscovery({ stories, templates, kids, pickKid, tab, community: canCommunity });

  const [publishedEvents, setPublishedEvents] = useState<EventSummaryDto[]>([]);
  const loadPublishedEvents = useCallback(async () => {
    const res = await eventService.list(false);
    if (!res.success || !res.data) return;
    setPublishedEvents(res.data.filter((ev) => ev.status === "Published"));
  }, []);
  useEffect(() => {
    let active = true;
    void eventService.list(false).then((res) => {
      if (!active || !res.success || !res.data) return;
      setPublishedEvents(res.data.filter((ev) => ev.status === "Published"));
    });
    return () => {
      active = false;
    };
  }, []);
  useRealtimeActivity(["events"], () => {
    void loadPublishedEvents();
  });

  const eventsNeedingDetails = useMemo(
    () =>
      publishedEvents.filter((ev) => {
        const { start, end } = eventScheduleWindow(ev);
        return start === null || end === null;
      }),
    [publishedEvents],
  );
  const { details: eventDetails } = useEventListDetails(eventsNeedingDetails);

  const eventStories = useMemo<EventStoryShelfItem[]>(() => {
    if (publishedEvents.length === 0 || stories.length === 0) return [];
    const now = Date.now();
    const tagsByStoryId = new Map<number, { id: number; title: string }[]>();
    for (const ev of publishedEvents) {
      const detail = eventDetails.get(ev.id);
      const { start, end } = eventScheduleWindow(ev, detail);
      if (start === null || end === null || now < start || now > end) continue;
      const storyIds = detail?.eventStoryIds ?? ev.eventStoryIds ?? [];
      for (const storyId of storyIds) {
        const list = tagsByStoryId.get(storyId) ?? [];
        if (!list.some((tag) => tag.id === ev.id)) {
          list.push({ id: ev.id, title: ev.title });
          tagsByStoryId.set(storyId, list);
        }
      }
    }
    if (tagsByStoryId.size === 0) return [];
    return stories
      .filter((story) => statusOf(story) === "ready" && tagsByStoryId.has(story.id))
      .map((story) => ({ story, eventTags: tagsByStoryId.get(story.id)! }));
  }, [publishedEvents, eventDetails, stories]);

  const sel =
    stories.find((s) => s.id === selected) ??
    discovery.viewedCards.find((s) => s.id === selected) ??
    discovery.favoritedCards.find((s) => s.id === selected) ??
    null;

  if (dialog === "preview" && sel) {
    return <Preview story={sel} onClose={() => setDialog(null)} />;
  }

  return (
    <section className="ws dock lib lib-catalog">
      <div className="pane">
        <div className="lib-scroll">
          <div className={tab === "stories" ? "lib-community-layout" : undefined}>
            {tab === "stories" && (
              <LibraryFilterSidebar
                stories={stories}
                ages={discovery.ageOptions}
                topics={discovery.topicEntries}
                age={discovery.ageF}
                genre={discovery.genreF}
                source={discovery.srcF}
                status={discovery.status}
                extraFilters={discovery.extraFilters}
                onAge={discovery.setAgeF}
                onGenre={discovery.setGenreF}
                onSource={discovery.setSrcF}
                onStatus={discovery.setStatus}
                onClear={discovery.clearStoryFilters}
              />
            )}
            <div className="lib-community-main">
              <LibraryHeader
                pickKid={pickKid}
                pickStage={pickStage}
                tab={tab}
                roadmaps={canRoadmaps}
                storiesCount={stories.length}
                storiesLoading={storiesLoading}
                templatesCount={templates !== null ? templates.length : null}
                query={discovery.q}
                roadmapQuery={discovery.roadmapQuery}
                filterOpen={filterOpen}
                stories={stories}
                ageOptions={discovery.ageOptions}
                status={discovery.status}
                age={discovery.ageF}
                source={discovery.srcF}
                popoverCount={discovery.popoverCount}
                filterCount={discovery.activeCount}
                extraFilters={discovery.extraFilters}
                onBackToLearning={() => pickKid && backToLearning(go, pickKid.id)}
                onDismissPickKid={() => setLibPick(null)}
                onTabChange={(nextTab) => {
                  setTab(nextTab);
                  setFilterOpen(false);
                }}
                onQueryChange={discovery.setQ}
                onRoadmapQueryChange={discovery.setRoadmapQuery}
                onToggleFilter={() => setFilterOpen((v) => !v)}
                onCloseFilter={closeFilter}
                onStatusChange={discovery.setStatus}
                onAgeChange={discovery.setAgeF}
                onSourceChange={discovery.setSrcF}
                onClearPopover={discovery.clearPopoverFilters}
              />

              {tab === "stories" ? (
                <LibraryStoriesView
                  eventBanner={<EventHighlightBanner role="Parent" initialEvents={publishedEvents} onOpenEvents={() => go("events")} />}
                  eventStories={eventStories}
                  onOpenEvents={() => go("events")}
                  stories={stories}
                  sorted={discovery.sorted}
                  results={discovery.results}
                  storiesLoading={storiesLoading}
                  error={error}
                  focused={discovery.focused}
                  sort={discovery.sort}
                  genreF={discovery.genreF}
                  ageF={discovery.ageF}
                  ageOptions={discovery.ageOptions}
                  topicEntries={discovery.topicEntries}
                  activeChips={discovery.activeChips}
                  favoritedCards={discovery.favoritedCards}
                  activeSpotlight={discovery.activeSpotlight}
                  spotlightCards={discovery.spotlightCards}
                  recommended={discovery.recommended}
                  showRecommended={discovery.showRecommended}
                  pickKidName={pickKid?.nickname ?? null}
                  authors={discovery.extraFilters}
                  matchingRoadmapsCount={discovery.matchingRoadmapsCount}
                  go={go}
                  onGenreChange={discovery.setGenreF}
                  onAgeChange={discovery.setAgeF}
                  onSortChange={discovery.setSort}
                  onClearFilters={discovery.clearStoryFilters}
                  onRetry={retryStories}
                  onPickStory={pickStory}
                  onJumpToRoadmaps={() => {
                    discovery.setRoadmapQuery(discovery.q.trim());
                    discovery.setRoadmapAge("all");
                    discovery.setQ("");
                    setTab("roadmaps");
                    setFilterOpen(false);
                  }}
                />
              ) : (
                <LibraryRoadmapsView
                  templates={templates}
                  roadmapResults={discovery.roadmapResults}
                  ageOptions={discovery.roadmapAgeOptions}
                  query={discovery.roadmapQuery}
                  age={discovery.roadmapAge}
                  error={roadmapError}
                  onAgeChange={discovery.setRoadmapAge}
                  onClearQuery={() => discovery.setRoadmapQuery("")}
                  onClearAll={discovery.clearRoadmapFilters}
                  onRetry={reloadRoadmaps}
                  onOpenTemplate={setOpenedTpl}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <LibraryDialogs
        selectedStory={sel}
        dialog={dialog}
        openedTpl={openedTpl}
        addingTpl={addingTpl}
        pickKid={pickKid}
        pickStage={pickStage}
        go={go}
        onKid={onKid}
        onCloseDetails={closeDetails}
        onDialogChange={setDialog}
        onCloseOpenedTpl={() => setOpenedTpl(null)}
        onStartAddingTpl={setAddingTpl}
        onMarkRoadmapAdded={() => {
          addedRef.current = true;
        }}
        onCloseAddingTpl={() => closeRoadmapDialog(() => setAddingTpl(null))}
        onCloseStoryRoadmap={() => closeRoadmapDialog(() => setDialog(null))}
      />
    </section>
  );
}
