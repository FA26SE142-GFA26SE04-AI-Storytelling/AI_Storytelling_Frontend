"use client";

import { useCallback, useEffect, useLayoutEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { childAccessService } from "@/app/services/childAccessService";
import AppShell from "@/app/components/shell/AppShell";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { visibleWorkspaces, WORKSPACES, type WorkspaceId, type WorkspaceProps } from "@/app/components/shell/nav";
import { appWorkspaceRoute, DEFAULT_WORKSPACE, takesStoryId } from "@/app/lib/workspaceLocation";
import StudioWorkspace from "@/app/features/studio/StudioWorkspace";
import AuthoringWorkspace from "@/app/features/authoring/AuthoringWorkspace";
import LibraryWorkspace from "@/app/features/library/LibraryWorkspace";
import CreatedStories from "@/app/features/created/CreatedStories";
import ReportWorkspace from "@/app/features/report/ReportWorkspace";
import KidMode from "@/app/features/kid/KidMode";
import ChildrenWorkspace from "@/app/features/children/ChildrenWorkspace";
import AccountWorkspace from "@/app/features/account/AccountWorkspace";
import LearningWorkspace from "@/app/features/learning/LearningWorkspace";
import EventsWorkspace from "@/app/features/events/EventsWorkspace";
import EventResultPopupHost from "@/app/features/events/EventResultPopup";
import { eventResultHref } from "@/app/features/events/eventNavigation";
import { transitionWorkspace } from "@/app/lib/motion";
import { notificationEventId, notificationQuery, notificationStoryId, notificationTarget } from "@/app/lib/notifications";
import { useAccessLookup, useAccessReady } from "@/app/features/staff/staffAccess";
import "@/app/styles/mobile.css";

const VIEWS: Record<WorkspaceId, ComponentType<WorkspaceProps>> = {
  children: ChildrenWorkspace,
  studio: StudioWorkspace,
  authoring: AuthoringWorkspace,
  library: LibraryWorkspace,
  created: CreatedStories,
  roadmap: LearningWorkspace,
  events: (props) => <EventsWorkspace onKid={props.onKid} />,
  report: ReportWorkspace,
  account: () => <AccountWorkspace page="profile" />,
  "account-payment": () => <AccountWorkspace page="payment" />,
  "account-activity": () => <AccountWorkspace page="activity" />,
};

export function resolveWorkspaceId(raw: string | undefined): WorkspaceId {
  return WORKSPACES.find((w) => w.id === raw)?.id ?? DEFAULT_WORKSPACE;
}

export default function ParentShell({
  workspace,
  storyId = null,
}: {
  workspace: WorkspaceId;
  storyId?: number | null;
}) {
  const router = useRouter();
  const { children: kids, childrenLoading } = useWorkspaceData();
  const [kid, setKid] = useState<{ id: number; storyId: number | null; familyStoryId?: number | null; resume?: boolean; onReturn?: () => void } | null>(null);
  const openKid = useCallback((id: number, targetStoryId: number | null = null, onReturn?: () => void, familyStoryId: number | null = null) =>
    setKid({ id, storyId: targetStoryId, familyStoryId, onReturn }), []);

  useLayoutEffect(() => {
    const s = childAccessService.readSession();
    if (s?.via === "profile_switcher") setKid({ id: s.childProfileId, storyId: null, resume: true });
  }, []);

  const closeKid = () => {
    setKid(null);
    kid?.onReturn?.();
  };
  const View = VIEWS[workspace];
  const access = useAccessLookup();
  const accessReady = useAccessReady();
  const allowed = visibleWorkspaces((code) => access(code).state !== "Hidden").some((w) => w.id === workspace);

  const go = useCallback<WorkspaceProps["go"]>((id, target) => transitionWorkspace(() => {
    router.push(appWorkspaceRoute(id, takesStoryId(id) ? target?.storyId ?? null : null));
  }), [router]);

  const kidChild = kids.find((k) => k.id === kid?.id) ?? null;
  const kidPending = !!kid && !kidChild && childrenLoading;
  const kidOpen = !!kidChild || kidPending;

  useEffect(() => {
    if (kid && !kidChild && !childrenLoading) {
      childAccessService.clearSession();
      setKid(null);
    }
  }, [kid, kidChild, childrenLoading]);

  return (
    <>
      <div inert={kidOpen} style={{ display: "contents" }}>
        <AppShell
          ws={workspace}
          onWs={go}
          onSelectNotification={(n) => {
            const wsTarget = notificationTarget(n);
            if (!wsTarget) return false;
            // Thông báo sự kiện mở thẳng sự kiện đó (cùng đường với popup kết quả sự kiện).
            const eventId = wsTarget === "events" ? notificationEventId(n) : null;
            if (eventId) { router.push(eventResultHref("/app/events", { eventId }), { scroll: false }); return true; }
            // Thông báo của một bé mở đúng bé (và đúng tab) ở Hồ sơ bé / Học tập.
            const query = notificationQuery(n);
            if (query) { transitionWorkspace(() => router.push(`${appWorkspaceRoute(wsTarget)}?${new URLSearchParams(query)}`)); return true; }
            const targetStoryId = wsTarget === "created" ? notificationStoryId(n) : null;
            go(wsTarget, targetStoryId ? { storyId: targetStoryId } : undefined);
            return true;
          }}
          onKid={(id) => openKid(id)}
        >
          {childrenLoading || !accessReady
            ? <div className="splash">Đang tải hồ sơ bé…</div>
            : !allowed ? (
              <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
                <div className="pane"><div className="empty">
                  <b className="display">Bạn không có quyền dùng trang này</b>
                  <span>Quản trị viên đã tắt quyền cần cho trang này. Hãy chọn mục khác trên menu.</span>
                </div></div>
              </section>
            ) : <View key={takesStoryId(workspace) && workspace !== "created" ? `${workspace}:${storyId ?? "new"}` : workspace} go={go} resumeStoryId={storyId} onKid={openKid} />
            /* "created" tự theo resumeStoryId và tự ghi ?storyId= khi chọn truyện: dựng lại sẽ mất ô tìm kiếm và bộ lọc. */}
        </AppShell>
      </div>
      {kidPending && <div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé"><div className="splash">Đang mở…</div></div>}
      {kidChild && <KidMode child={kidChild} storyId={kid?.storyId} familyStoryId={kid?.familyStoryId} resume={kid?.resume} onExit={closeKid} />}
      {!kidOpen && (
        <EventResultPopupHost
          onNavigateToEvent={(eventId, claimAwardId) => {
            router.push(eventResultHref("/app/events", { eventId, claimAwardId }), { scroll: false });
          }}
        />
      )}
    </>
  );
}
