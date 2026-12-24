"use client";

import "./parentStyles";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { childAccessService } from "@/app/services/childAccessService";
import AppShell from "@/app/components/shell/AppShell";
import ScreenBoundary from "@/app/components/ScreenBoundary";
import ScreenLoading from "@/app/components/ScreenLoading";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { visibleWorkspaces, WORKSPACES, type WorkspaceId, type WorkspaceProps } from "@/app/components/shell/nav";
import { appWorkspaceRoute, DEFAULT_WORKSPACE, takesStoryId } from "@/app/lib/workspaceLocation";
import { transitionWorkspace } from "@/app/lib/motion";
import { notificationQuery, notificationStoryId, notificationTarget } from "@/app/lib/notifications";
import { LeaveGuardProvider, type LeaveGuard } from "@/app/lib/leaveGuard";
import { useAccessLookup, useAccessReady } from "@/app/features/staff/staffAccess";

/** Lớp phủ của khu bé khi đang chờ: hiện ngay để không lộ khu phụ huynh phía sau. */
const KidOpening = () => <div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé"><div className="splash">Đang mở…</div></div>;

// Mỗi màn là một chunk riêng, chỉ tải khi mở. Khung trang không import tĩnh thứ gì từ file của một màn.
const StudioWorkspace = dynamic(() => import("@/app/features/studio/StudioWorkspace"), { loading: ScreenLoading });
const AuthoringWorkspace = dynamic(() => import("@/app/features/authoring/AuthoringWorkspace"), { loading: ScreenLoading });
const LibraryWorkspace = dynamic(() => import("@/app/features/library/LibraryWorkspace"), { loading: ScreenLoading });
const CreatedStories = dynamic(() => import("@/app/features/created/CreatedStories"), { loading: ScreenLoading });
const CommunityShareWorkspace = dynamic(() => import("@/app/features/community-share/CommunityShareWorkspace"), { loading: ScreenLoading });
const ReportWorkspace = dynamic<WorkspaceProps>(() => import("@/app/features/report/ReportWorkspace"), { loading: ScreenLoading });
const ChildrenWorkspace = dynamic(() => import("@/app/features/children/ChildrenWorkspace"), { loading: ScreenLoading });
const AccountWorkspace = dynamic(() => import("@/app/features/account/AccountWorkspace"), { loading: ScreenLoading });
const LearningWorkspace = dynamic(() => import("@/app/features/learning/LearningWorkspace"), { loading: ScreenLoading });
const EventsWorkspace = dynamic(() => import("@/app/features/events/EventsWorkspace"), { loading: ScreenLoading });
const KidMode = dynamic(() => import("@/app/features/kid/KidMode"), { loading: KidOpening });

const VIEWS: Record<WorkspaceId, ComponentType<WorkspaceProps>> = {
  children: ChildrenWorkspace,
  studio: StudioWorkspace,
  authoring: AuthoringWorkspace,
  library: LibraryWorkspace,
  created: CreatedStories,
  "community-share": CommunityShareWorkspace,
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
  const [kid, setKid] = useState<{ id: number; storyId: number | null; familyStoryId?: number | null } | null>(null);
  // onReturn không còn dùng: phụ huynh quay về bằng đường dẫn đã lưu, trang tự tải lại dữ liệu. Giữ tham số vì WorkspaceProps["onKid"].
  const openKid = useCallback((id: number, targetStoryId: number | null = null, _onReturn?: () => void, familyStoryId: number | null = null) =>
    setKid({ id, storyId: targetStoryId, familyStoryId }), []);

  // Phiên của bé còn lưu (bé tải lại hoặc gõ thẳng /app/...): đưa về khu của bé, không để bé sang khu người lớn.
  const [toKid, setToKid] = useState(false);
  useLayoutEffect(() => {
    if (childAccessService.readSession()?.via !== "profile_switcher") return;
    setToKid(true);
    router.replace("/kid");
  }, [router]);

  const closeKid = () => setKid(null);
  const View = VIEWS[workspace];
  const access = useAccessLookup();
  const accessReady = useAccessReady();
  const allowed = visibleWorkspaces((code) => access(code).state !== "Hidden").some((w) => w.id === workspace);

  // Màn đang có chữ chưa lưu đăng ký câu hỏi ở đây; chọn ở lại thì không chuyển trang.
  const leaveGuard = useRef<LeaveGuard | null>(null);
  const registerGuard = useCallback((guard: LeaveGuard | null) => { leaveGuard.current = guard; }, []);
  const leave = useCallback((run: () => void) => {
    const guard = leaveGuard.current;
    if (!guard) { run(); return; }
    void Promise.resolve(guard()).then((ok) => { if (ok) run(); });
  }, []);
  const go = useCallback<WorkspaceProps["go"]>((id, target) => {
    const nextStory = takesStoryId(id) ? target?.storyId ?? null : null;
    const open = () => transitionWorkspace(() => router.push(appWorkspaceRoute(id, nextStory)));
    // Bấm lại đúng trang đang mở thì trang không dựng lại, không mất chữ nên không hỏi.
    if (id === workspace && nextStory === storyId) open(); else leave(open);
  }, [router, leave, workspace, storyId]);

  const kidChild = kids.find((k) => k.id === kid?.id) ?? null;
  const kidPending = !!kid && !kidChild && childrenLoading;
  const kidOpen = !!kidChild || kidPending;

  useEffect(() => {
    if (kid && !kidChild && !childrenLoading) {
      childAccessService.clearSession();
      setKid(null);
    }
  }, [kid, kidChild, childrenLoading]);

  if (toKid) return <div className="splash">Đang mở góc của bé…</div>;

  return (
    <>
      <div inert={kidOpen} style={{ display: "contents" }}>
        <AppShell
          ws={workspace}
          onWs={go}
          onSelectNotification={(n) => {
            const wsTarget = notificationTarget(n);
            if (!wsTarget) return false;
            // Sự kiện đang ẩn với phụ huynh: thông báo sự kiện không mở trang nào.
            if (wsTarget === "events") return false;
            // Thông báo của một bé mở đúng bé (và đúng tab) ở Hồ sơ bé / Học tập.
            const query = notificationQuery(n);
            if (query) { leave(() => transitionWorkspace(() => router.push(`${appWorkspaceRoute(wsTarget)}?${new URLSearchParams(query)}`))); return true; }
            const targetStoryId = wsTarget === "created" || wsTarget === "community-share" ? notificationStoryId(n) : null;
            go(wsTarget, targetStoryId ? { storyId: targetStoryId } : undefined);
            return true;
          }}
          onKid={(id) => leave(() => openKid(id))}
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
            ) : <LeaveGuardProvider value={registerGuard}><ScreenBoundary key={workspace}><View key={takesStoryId(workspace) && workspace !== "created" ? `${workspace}:${storyId ?? "new"}` : workspace} go={go} resumeStoryId={storyId} onKid={openKid} /></ScreenBoundary></LeaveGuardProvider>
            /* "created" tự theo resumeStoryId và tự ghi ?storyId= khi chọn truyện: dựng lại sẽ mất ô tìm kiếm và bộ lọc. */}
        </AppShell>
      </div>
      {kidPending && <KidOpening />}
      {kidChild && <ScreenBoundary onExit={closeKid}><KidMode child={kidChild} storyId={kid?.storyId} familyStoryId={kid?.familyStoryId} onExit={closeKid} /></ScreenBoundary>}
    </>
  );
}
