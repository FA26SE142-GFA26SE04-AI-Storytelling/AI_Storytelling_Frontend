"use client";

import "@/app/styles/features/kid/kid.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { childAccessService } from "@/app/services/childAccessService";
import type { ChildProfile } from "@/app/types/childProfile";
import PondBackdrop from "@/app/components/brand/PondBackdrop";
import Frog from "@/app/components/brand/Frog";
import { kidReadHref, saveKidReturn } from "@/app/kid/kidRoute";

/** Xin phiên của bé: giao máy cho truyện cụ thể hoặc giám sát. */
function enterKid(child: ChildProfile, storyId: number | null | undefined) {
  return storyId ? childAccessService.startStoryHandover(child.id, storyId) : childAccessService.startSupervisedSession(child.id);
}

/**
 * "Cho bé đọc" (Luồng 1 Bước 1.10, Luồng 3 Bước 3.0): mở phiên riêng của bé bằng mã giao máy (handover).
 * Thành công thì lưu nơi phụ huynh đang đứng rồi chuyển sang /kid... (khu của bé là đường dẫn riêng, thoát qua cổng người lớn ở đó); lỗi thì báo tại chỗ.
 */
export default function KidMode({ child, storyId, familyStoryId, onExit }: { child: ChildProfile; /** Truyện tự viết đã giao cho bé: mở thẳng truyện này. */ familyStoryId?: number | null; /** Có thì mở thẳng truyện này (Luồng 1c). */ storyId?: number | null; onExit: () => void }) {
  const router = useRouter();
  const [entry, setEntry] = useState<{ message?: string } | null>(null);

  // Giữ yêu cầu đang chạy theo (bé, truyện): React (dev) chạy effect hai lần lúc mở, không giữ thì gửi giao máy hai lần, tạo hai phiên.
  const request = useRef<{ key: string; result: ReturnType<typeof enterKid> } | null>(null);

  useEffect(() => {
    if (!child) return;
    let alive = true;
    const key = `${child.id}:${storyId ?? ""}`;
    if (request.current?.key !== key) request.current = { key, result: enterKid(child, storyId) };
    void request.current.result.then((s) => {
      if (!alive) return;
      if (s.success && s.data) {
        childAccessService.saveSession(s.data, "profile_switcher");
        saveKidReturn(window.location.pathname + window.location.search);
        router.push(storyId ? kidReadHref(storyId) : familyStoryId ? kidReadHref(familyStoryId, true) : "/kid");
      } else setEntry({ message: s.message });
    });
    return () => { alive = false; };
    // familyStoryId, router: chỉ dùng lúc chuyển trang; không xin lại phiên khi chúng đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [child, storyId]);

  const leave = () => { childAccessService.clearSession(); onExit(); };

  if (!child || !entry) {
    return <div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé"><PondBackdrop /><div className="kpane"><div className="kcard"><h2 className="display">Đang mở…</h2></div></div></div>;
  }

  return (
    <div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé">
      <PondBackdrop />
      <div className="kpane">
        <div className="kcard" style={{ alignItems: "center", textAlign: "center" }}>
          <Frog size={120} mood="think" />
          <h2 className="display">{child.nickname} chưa vào đọc được lúc này</h2>
          <p className="sub" style={{ fontSize: "var(--fs-md)" }}>{child.status === "Active" ? entry.message : "Hồ sơ của bé chưa được kích hoạt. Hãy hoàn tất hồ sơ ở mục Hồ sơ bé."}</p>
          <button className="btn btn-p" onClick={leave}><ArrowLeft className="ic" />Về khu người lớn</button>
        </div>
      </div>
    </div>
  );
}
