"use client";

import "@/app/styles/features/events/events.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Trophy } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import Select from "@/app/components/Select";
import { useAuth } from "@/app/context/AuthContext";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import { HandoverDialog } from "@/app/features/kid/StoryHandoverButton";
import { usePagedList } from "@/app/hooks/usePagedList";
import { loadAllPages, MAX_PAGE_SIZE } from "@/app/lib/loadAllPages";
import { eventService } from "@/app/services/eventService";
import {
  EVENT_STATUS_LABEL,
  isNewEvent,
  type EventAppealDto,
  type EventAwardSlotDto,
  type EventDetailDto,
  type EventMissionDashboardDto,
  type EventParticipationDto,
  type EventReportSummaryDto,
  type EventStoryLibraryItemDto,
  type EventSummaryDto,
  type MyEventResultDto,
  type PublicEventResultsDto,
} from "@/app/types/event";
import CreateEventModal from "./CreateEventModal";
import EventActivityParticipantView from "./EventActivityParticipantView";
import EventCreatorView from "./EventCreatorView";
import EventMissionView from "./EventMissionView";
import EventModeratorPanel from "./EventModeratorPanel";
import EventDetailHero from "./EventDetailHero";
import EventListView from "./EventListView";
import { eventSelectionHref, readEventResultNavigation, type EventResultTarget } from "./eventNavigation";

/** Không gian Sự kiện & Chiến dịch Thưởng dùng chung theo vai trò (Parent / Creator / Moderator / Admin). */
export default function EventsWorkspace({ onKid }: Pick<WorkspaceProps, "onKid"> = {}) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const role = user?.role ?? "User";
  const isStaff = role === "Moderator" || role === "Administrator";
  const isModerator = role === "Moderator";

  const [events, setEvents] = useState<EventSummaryDto[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<EventDetailDto | null>(null);
  const [dashboard, setDashboard] = useState<EventMissionDashboardDto | null>(null);
  const [votingStories, setVotingStories] = useState<EventStoryLibraryItemDto[] | null>(null);
  const [openAppeals, setOpenAppeals] = useState<EventAppealDto[]>([]);
  const [openAppealsError, setOpenAppealsError] = useState<string | null>(null);
  const listsEnabled = isStaff && selectedId !== null;
  const appeals = usePagedList(
    (page) => eventService.appealsPage(selectedId ?? 0, page, 10), selectedId, { enabled: listsEnabled });
  const submissions = usePagedList(
    (page) => eventService.submissionsPage(selectedId ?? 0, page, 20), selectedId, { enabled: listsEnabled });
  const pendingSubmissions = usePagedList(
    (page) => eventService.submissionsPage(selectedId ?? 0, page, 10, true), selectedId, { enabled: listsEnabled && isModerator });
  const reloadStaffLists = () => {
    appeals.reload();
    submissions.reload();
    pendingSubmissions.reload();
  };
  const [summary, setSummary] = useState<EventReportSummaryDto | null>(null);
  const [myRewards, setMyRewards] = useState<EventAwardSlotDto[]>([]);
  const [myParticipations, setMyParticipations] = useState<EventParticipationDto[]>([]);
  const [myResults, setMyResults] = useState<MyEventResultDto[]>([]);
  const [publicResults, setPublicResults] = useState<PublicEventResultsDto | null>(null);
  const [resultTarget, setResultTarget] = useState<EventResultTarget | null>(null);
  const finishResultNavigation = useCallback((target: EventResultTarget) => {
    setResultTarget((current) => current === target ? null : current);
  }, []);
  const hasParentParticipation = role === "User" && myParticipations.some(
    (part) => part.eventId === selectedId && part.trackType === "Parent",
  );
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingDetail, setEditingDetail] = useState<EventDetailDto | null>(null);
  const [justCreatedIds, setJustCreatedIds] = useState<number[]>([]);
  const selectionRequest = useRef(0);
  const urlEventId = useRef<number | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [readingStory, setReadingStory] = useState<{ id: number; title: string } | null>(null);
  const onOpenStory = onKid ? (id: number, title: string) => setReadingStory({ id, title }) : undefined;
  const showNewBadge = (ev: EventSummaryDto) =>
    justCreatedIds.includes(ev.id) || isNewEvent(ev);

  const selectEvent = useCallback((id: number | null, target: EventResultTarget | null = null) => {
    setResultTarget(target);
    if (id === selectedId) return;
    selectionRequest.current++;
    setDetail(null);
    setDashboard(null);
    setVotingStories(null);
    setOpenAppeals([]);
    setOpenAppealsError(null);
    setSummary(null);
    setPublicResults(null);
    setDetailError(null);
    setSelectedId(id);
  }, [selectedId]);

  const openEvent = (id: number | null) => {
    const { href, pathname, search, hash } = window.location;
    const slug = events.find((event) => event.id === id)?.slug;
    const next = eventSelectionHref(href, id, slug);
    if (next !== pathname + search + hash) window.history.pushState(null, "", next);
    selectEvent(id);
  };

  const loadList = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await eventService.list(isStaff);
    if (res.success) {
      const list = res.data ?? [];
      setEvents(list);
      let requestedId: number | null = null;
      try {
        const raw = sessionStorage.getItem("taletale_selected_event_id");
        if (raw) {
          sessionStorage.removeItem("taletale_selected_event_id");
          const parsed = Number(raw);
          if (Number.isInteger(parsed) && list.some((e) => e.id === parsed)) requestedId = parsed;
        }
      } catch {
        /* ignore storage errors */
      }
      setSelectedId((cur) => cur ?? requestedId ?? (isStaff ? list[0]?.id ?? null : null));
    }
    if (!isStaff) {
      const [rw, parts, mRes] = await Promise.all([
        eventService.myRewards(),
        eventService.myParticipations(),
        eventService.myResults(),
      ]);
      if (rw.success) setMyRewards(rw.data ?? []);
      if (parts.success) setMyParticipations(parts.data ?? []);
      if (mRes.success) setMyResults(mRes.data ?? []);
    }
    setLoading(false);
  }, [isStaff]);

  const loadSelected = useCallback(async () => {
    const request = ++selectionRequest.current;
    if (!selectedId) {
      setDetail(null);
      return;
    }
    const det = await eventService.detail(selectedId);
    if (request !== selectionRequest.current) return;
    setDetailError(det.success ? null : det.message || "Không tải được chi tiết sự kiện.");
    setDetail(det.success ? det.data ?? null : null);
    if (det.success && det.data) {
      const { href, pathname, search, hash } = window.location;
      const navigation = readEventResultNavigation(href);
      const target = navigation?.target;
      if ((pathname === "/app/events" || pathname === "/staff/events") &&
          (!target || (target.eventId === selectedId && !target.claimAwardId && !target.focusResult))) {
        const next = eventSelectionHref(href, selectedId, det.data.slug);
        if (next !== pathname + search + hash) window.history.replaceState(null, "", next);
      }
    }

    if (isStaff) {
      // Bảng giải cần đủ mọi đơn đang mở, kể cả đơn nằm ở trang sau của danh sách khiếu nại.
      const [apRes, sumRes] = await Promise.all([
        loadAllPages((page) => eventService.appealsPage(selectedId, page, MAX_PAGE_SIZE, true)),
        eventService.summary(selectedId),
      ]);
      if (request !== selectionRequest.current) return;
      if (apRes.success) setOpenAppeals(apRes.data ?? []);
      setOpenAppealsError(apRes.success ? null : apRes.message || "Không tải được đơn khiếu nại đang mở.");
      setSummary(sumRes.success ? sumRes.data ?? null : null);
    } else if (det.success && det.data) {
      const pubPromise = det.data.configVersion === "ActivityBased" && det.data.resultsPublishedAt
        ? eventService.publicResults(selectedId)
        : Promise.resolve(null);
      const dashPromise = hasParentParticipation
        ? eventService.missionDashboard(selectedId)
        : Promise.resolve(null);
      const hasVoting = det.data.configVersion === "ActivityBased" &&
        (det.data.activities ?? []).some((a) => a.activityType === "Voting");
      const voteStoriesPromise = role === "User" && hasVoting
        ? eventService.votingStories(selectedId)
        : Promise.resolve(null);
      const [pubRes, dashRes, voteStoriesRes] = await Promise.all([pubPromise, dashPromise, voteStoriesPromise]);
      if (request !== selectionRequest.current) return;
      setPublicResults(pubRes && pubRes.success ? pubRes.data ?? null : null);
      setDashboard(dashRes && dashRes.success ? dashRes.data ?? null : null);
      setVotingStories(voteStoriesRes && voteStoriesRes.success ? voteStoriesRes.data ?? [] : null);
    } else {
      setPublicResults(null);
      setDashboard(null);
      setVotingStories(null);
    }
  }, [selectedId, isStaff, hasParentParticipation, role]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const { href, pathname, search, hash } = window.location;
    if (pathname !== "/app/events" && pathname !== "/staff/events") return;
    const navigation = readEventResultNavigation(href);
    const target = navigation?.target;
    const previousId = urlEventId.current;
    urlEventId.current = target?.eventId ?? null;
    if (target) {
      const hasResultAction = target.claimAwardId !== undefined || target.focusResult;
      if (target.eventId !== selectedId || hasResultAction) {
        selectEvent(target.eventId, hasResultAction ? target : null);
      }
    } else if (previousId !== null) {
      selectEvent(null);
    }
    if (navigation) {
      const slug = target && (detail?.id === target.eventId
        ? detail.slug
        : events.find((event) => event.id === target.eventId)?.slug);
      const next = target && slug ? eventSelectionHref(href, target.eventId, slug) : navigation.cleanHref;
      if (next !== pathname + search + hash) window.history.replaceState(null, "", next);
    }
  }, [searchParams, selectEvent, selectedId, detail, events]);

  useEffect(() => {
    void loadSelected();
  }, [loadSelected]);

  useRealtimeActivity(["events"], () => {
    void loadList(true);
    void loadSelected();
    reloadStaffLists();
  });

  return (
    <section className={`ws dock ev-ws${isStaff ? " ev-management" : " ev-detail-view"}`}>
      {isStaff && <aside className="pane">
        <div className="sec-h">
          <Trophy className="ic" aria-hidden="true" />
          <span className="grow">Sự kiện</span>
          {isModerator && (
            <button type="button" className="btn btn-p" onClick={() => setCreateOpen(true)}>
              <Plus className="ic" aria-hidden="true" />
              Tạo sự kiện
            </button>
          )}
        </div>
        <div className="pb">
          {loading ? (
            <p className="sub">Đang tải danh sách sự kiện…</p>
          ) : events.length === 0 ? (
            <div className="sec" style={{ alignItems: "center", textAlign: "center", padding: 16 }}>
              <Frog size={68} mood="idle" />
              <p className="sub">Chưa có sự kiện nào đang mở.</p>
            </div>
          ) : (
            <div className="ev-list">
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className={`ev-item${ev.id === selectedId ? " on" : ""}`}
                  onClick={() => openEvent(ev.id)}
                >
                  <div className="ev-item-head">
                    <span className="ev-item-title">{ev.title}</span>
                    {showNewBadge(ev) && <span className="ev-new-badge">Mới</span>}
                  </div>
                  <div className="ev-item-meta">
                    <span>{EVENT_STATUS_LABEL[ev.status]}</span>
                    <span>{ev.targetAgeBands} tuổi</span>
                    {ev.mainCategoryName && <span>{ev.mainCategoryName}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>}

      <main className="pane">
        <div className="pb">
          {!isStaff && selectedId !== null && (
            <div className="ev-detail-switch ev-detail-navigation">
              <button type="button" className="btn btn-g" onClick={() => openEvent(null)}>
                <ArrowLeft className="ic" aria-hidden="true" />Danh sách sự kiện
              </button>
              {events.length > 1 && (
              <Select ariaLabel="Chọn sự kiện" value={String(selectedId ?? "")}
                options={events.map((event) => ({
                  value: String(event.id),
                  label: showNewBadge(event) ? `${event.title} · Mới` : event.title,
                }))}
                onChange={(value) => openEvent(Number(value))} portal />
              )}
            </div>
          )}
          {!isStaff && selectedId === null ? (
            <EventListView events={events} loading={loading} participations={myParticipations} onSelect={openEvent} />
          ) : !detail ? (
            <div className="sec" style={{ alignItems: "center", padding: 32 }}>
              <Frog size={80} mood="think" />
              <p className="sub">{detailError || (selectedId !== null || loading ? "Đang tải sự kiện…" : "Chọn một sự kiện bên trái để xem chi tiết.")}</p>
              {detailError && <button type="button" className="btn btn-s" onClick={() => void loadSelected()}>Thử lại</button>}
            </div>
          ) : (
            <div className="sec ev-detail-content">
              {!isStaff ? <EventDetailHero detail={detail} /> : <div className="ev-banner">
                <div>
                  <div className="ev-hero-badges">
                    <span className="pill">{EVENT_STATUS_LABEL[detail.status]}</span>
                    {showNewBadge(detail) && <span className="ev-new-badge">Mới</span>}
                  </div>
                  <h2 className="display">{detail.title}</h2>
                  <p>{detail.description}</p>
                </div>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <span className="pill">Nhóm tuổi: {detail.targetAgeBands}</span>
                  {detail.mainCategoryName && <span className="pill">Chủ đề: {detail.mainCategoryName}</span>}
                  <span className="pill">{detail.eventStoriesCount} truyện sự kiện</span>
                  <span className="pill">{detail.budgetVnd > 0 ? `Ngân sách: ${detail.budgetVnd.toLocaleString("vi-VN")} đ` : "Thưởng quà / Lượt AI"}</span>
                </div>
              </div>}

              {isStaff ? (
                <EventModeratorPanel
                  key={detail.id}
                  detail={detail}
                  isAdmin={role === "Administrator"}
                  appeals={appeals.items}
                  appealsPaging={appeals}
                  openAppeals={openAppeals}
                  openAppealsError={openAppealsError}
                  submissions={submissions.items}
                  submissionsPaging={submissions}
                  pendingSubmissions={pendingSubmissions.items}
                  pendingPaging={pendingSubmissions}
                  summary={summary}
                  onEditDraft={() => {
                    setEditingDetail(detail);
                    setCreateOpen(true);
                  }}
                  onRefresh={() => {
                    void loadList();
                    void loadSelected();
                    reloadStaffLists();
                  }}
                  onDraftDeleted={(id) => {
                    setEvents((items) => items.filter((item) => item.id !== id));
                    setDetail((current) => current?.id === id ? null : current);
                    if (selectedId === id) openEvent(null);
                    void loadList();
                  }}
                />
              ) : detail.configVersion === "ActivityBased" ? (
                <EventActivityParticipantView
                  detail={detail}
                  dashboard={dashboard}
                  votingStories={votingStories}
                  myRewards={myRewards}
                  myResult={myResults.find((r) => r.eventId === detail.id) ?? null}
                  publicResults={publicResults}
                  resultTarget={resultTarget?.eventId === detail.id ? resultTarget : null}
                  onResultTargetHandled={finishResultNavigation}
                  onOpenStory={onOpenStory}
                  onRefresh={() => {
                    void loadList();
                    void loadSelected();
                  }}
                />
              ) : role === "ContentCreator" ? (
                <EventCreatorView
                  detail={detail}
                  myRewards={myRewards}
                  onRefresh={() => {
                    void loadList();
                    void loadSelected();
                  }}
                />
              ) : (
                <EventMissionView
                  detail={detail}
                  dashboard={dashboard}
                  myRewards={myRewards}
                  onOpenStory={onOpenStory}
                  onRefresh={() => {
                    void loadList();
                    void loadSelected();
                  }}
                />
              )}
            </div>
          )}
        </div>
      </main>

      {readingStory && onKid && <HandoverDialog
        storyId={readingStory.id}
        title={readingStory.title}
        onClose={() => setReadingStory(null)}
        onPick={(childId) => {
          setReadingStory(null);
          onKid(childId, readingStory.id, () => void loadSelected());
        }}
      />}
      {createOpen && <CreateEventModal
        key={editingDetail?.id ?? "new"}
        open={createOpen}
        initialDetail={editingDetail}
        onClose={() => {
          setCreateOpen(false);
          setEditingDetail(null);
        }}
        onCreated={(id) => {
          setEditingDetail(null);
          setJustCreatedIds((prev) => (prev.includes(id) ? prev : [id, ...prev]));
          openEvent(id);
          void loadList();
          if (id === selectedId) void loadSelected();
        }}
      />}
    </section>
  );
}
