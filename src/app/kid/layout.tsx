"use client";

import "@/app/styles/features/kid/kid.css";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { childAccessService, type StoredChildSession } from "@/app/services/childAccessService";
import { childProfileService } from "@/app/services/childProfileService";
import KidApp from "@/app/features/kid/KidApp";
import KidEntry from "@/app/features/kid/KidEntry";
import ParentalGate from "@/app/features/kid/ParentalGate";
import PondBackdrop from "@/app/components/brand/PondBackdrop";
import Frog from "@/app/components/brand/Frog";
import { useClickRipple } from "@/app/lib/motion";
import { parseKidRoute, takeKidReturn } from "./kidRoute";

const OPENING = <div className="splash">Đang mở góc của bé…</div>;

function KidHost() {
  useClickRipple();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user, isLoading } = useAuth();
  const code = params.get("code") ?? params.get("kid") ?? "";
  // undefined = chưa đọc (đọc sau khi gắn, tránh lệch với HTML dựng sẵn). Giữ trong state: phiên hết hạn giữa chừng vẫn hiện màn "đã kết thúc" của KidApp.
  const [session, setSession] = useState<StoredChildSession | null | undefined>(undefined);
  // Cổng người lớn khi thoát: mặc định bật, chỉ tắt khi cài đặt an toàn của bé nói rõ là tắt.
  const [gateOn, setGateOn] = useState(true);
  const [gateOpen, setGateOpen] = useState(false);

  useEffect(() => {
    if (!code) setSession(childAccessService.readSession());
  }, [code]);

  const viaParent = session?.via === "profile_switcher";
  const childId = session?.childProfileId;
  useEffect(() => {
    if (!viaParent || childId == null || isLoading || !user) return;
    let alive = true;
    void childProfileService.getSafetyPolicy(childId).then((r) => { if (alive) setGateOn(r.data?.parentalGateEnabled ?? true); });
    return () => { alive = false; };
  }, [viaParent, childId, isLoading, user]);

  // Phiên do phụ huynh mở nhưng phụ huynh không còn đăng nhập: không ai xác nhận được việc thoát, đóng phiên.
  useEffect(() => {
    if (!viaParent || isLoading || user) return;
    childAccessService.clearSession();
    router.replace("/");
  }, [viaParent, isLoading, user, router]);

  const route = session ? parseKidRoute(pathname, params.get("family") === "1") : null;
  useEffect(() => {
    if (session && !route) router.replace("/kid");
  }, [session, route, router]);

  if (code) return <KidEntry code={code} onReady={() => router.replace("/kid")} onExit={() => router.replace("/")} />;
  if (session === undefined) return OPENING;
  if (session === null) {
    return (
      <div className="kid" role="main" aria-label="Chế độ của bé">
        <PondBackdrop />
        <div className="kpane">
          <div className="kcard" style={{ alignItems: "center", textAlign: "center" }}>
            <Frog size={120} mood="think" />
            <h2 className="display">Phiên của bé đã hết</h2>
            <p className="sub" style={{ fontSize: "var(--fs-md)" }}>Bé nhờ bố mẹ mở lại nhé.</p>
            <button className="btn btn-p" onClick={() => router.replace("/")}>Về trang chủ</button>
          </div>
        </div>
      </div>
    );
  }
  if (!route) return OPENING;

  const leave = () => { childAccessService.clearSession(); router.replace(takeKidReturn()); };
  const exit = () => {
    if (!viaParent) { childAccessService.clearSession(); router.replace("/"); return; }
    if (!user) { childAccessService.clearSession(); router.replace("/"); return; }
    if (gateOn) setGateOpen(true); else leave();
  };

  return (
    <>
      <KidApp childId={session.childProfileId} onExit={exit} route={route} />
      {gateOpen && user && <ParentalGate email={user.email} onPass={leave} onCancel={() => setGateOpen(false)} />}
    </>
  );
}

// children (page.tsx) luôn null: KidHost đọc đường dẫn và giữ KidApp sống qua các lần đổi URL.
export default function KidLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={OPENING}>
      <KidHost />
      {children}
    </Suspense>
  );
}
