"use client";

import { Suspense, useCallback, useEffect, type ReactNode } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import CreatorApplicantScreen from "@/app/components/shell/CreatorApplicantScreen";
import StaffApp from "@/app/features/staff/StaffApp";
import { eventResultHref, type EventResultDestination } from "@/app/features/events/eventNavigation";
import { positiveStoryId } from "@/app/lib/workspaceLocation";
import { isStaffRole, type StaffRole } from "@/app/types/auth";
import { useClickRipple } from "@/app/lib/motion";

function StaffSectionInner({ section }: { section: string }) {
  useClickRipple();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();

  const target = positiveStoryId(searchParams.get("storyId"));
  const reuseFrom = positiveStoryId(searchParams.get("reuseFrom"));

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role === "ContentCreator" && user.status === "AwaitingApproval") return;
    if (!isStaffRole(user.role)) {
      router.replace("/app/library");
    }
  }, [isLoading, user, router]);

  const onNavigate = useCallback((nextSection: string, storyId: number | null, eventTarget?: EventResultDestination, query?: Record<string, string | number>) => {
    if (nextSection === "events" && eventTarget) {
      router.push(eventResultHref("/staff/events", eventTarget), { scroll: false });
      return;
    }
    // query: lựa chọn trong trang (tab, mục đang mở) mà trang tự đọc từ URL.
    const params = new URLSearchParams(Object.entries(query ?? {}).map(([k, v]) => [k, String(v)]));
    if (storyId) params.set("storyId", String(storyId));
    const q = params.toString();
    router.push(`/staff/${nextSection}${q ? `?${q}` : ""}`, { scroll: false });
  }, [router]);

  if (isLoading || !user) return <div className="splash">Đang kiểm tra phiên đăng nhập…</div>;
  if (user.role === "ContentCreator" && user.status === "AwaitingApproval") return <CreatorApplicantScreen />;
  if (!isStaffRole(user.role)) return <div className="splash">Đang chuyển về không gian phụ huynh…</div>;

  return (
    <StaffApp
      role={user.role as StaffRole}
      initialSection={section}
      initialTarget={target}
      initialReuseFrom={reuseFrom}
      onNavigate={onNavigate}
    />
  );
}

function StaffLayoutContent({ children }: { children: ReactNode }) {
  const params = useParams<{ section?: string }>();
  const section = Array.isArray(params?.section) ? params.section[0] : params?.section;

  return section ? <StaffSectionInner section={section} /> : children;
}

export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="splash">Đang mở khu vực vận hành…</div>}>
      <StaffLayoutContent>{children}</StaffLayoutContent>
    </Suspense>
  );
}
