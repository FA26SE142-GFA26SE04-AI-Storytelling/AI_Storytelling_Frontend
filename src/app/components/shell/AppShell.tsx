"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/app/context/ThemeContext";
import { visibleWorkspaces, type WorkspaceEntry, type WorkspaceId } from "./nav";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import AccountMenu from "./AccountMenu";
import NavMenuButton from "./NavMenuButton";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { circleReveal, useRiseIn } from "@/app/lib/motion";
import Frog from "@/app/components/brand/Frog";
import NotificationBell from "./NotificationBell";
import KidButton from "./KidButton";
import PondBackdrop from "@/app/components/brand/PondBackdrop";
import type { AppNotification } from "@/app/types/progress";

type Props = {
  ws: WorkspaceId;
  onWs: (id: WorkspaceId) => void;
  onSelectNotification?: (n: AppNotification) => boolean | void;
  onKid: (childId: number) => void;
  children: React.ReactNode;
};

/** Các nút điều hướng; dùng chung cho thanh ngang trên header (máy tính) và thanh tab ở đáy (điện thoại). */
function NavButtons({ pages, ws, onWs, reviewCount, upward }: { pages: WorkspaceEntry[]; ws: WorkspaceId; onWs: (id: WorkspaceId) => void; reviewCount: number; upward?: boolean }) {
  // Mục có `under` gom vào menu của nút cha; chỉ nút cha (id trùng `under`) hiện trên thanh.
  return pages.filter((w) => !w.inMenu && (!w.under || w.under === w.id)).map((entry) => {
    const { id, label, icon: Icon, sep } = entry;
    const group = pages.filter((w) => w.under === id);
    return (
      <div key={id} style={{ display: "contents" }}>
        {sep && <div className="sep" />}
        {group.length > 0 ? <NavMenuButton entry={entry} items={group} ws={ws} onWs={onWs} upward={upward} /> : (
          <button className={ws === id ? "on" : ""} data-tip={label} title={label} aria-label={label} aria-current={ws === id ? "page" : undefined} onClick={() => onWs(id)}>
            <Icon />
            <span className="nav-txt">{entry.short ?? label}</span>
            {id === "created" && reviewCount > 0 && <span className="badge">{reviewCount}</span>}
          </button>
        )}
      </div>
    );
  });
}

export default function AppShell({ ws, onWs, onSelectNotification, onKid, children }: Props) {
  const navRef = useRiseIn<HTMLElement>("button", [], { delay: 40, distance: 10 });
  const { theme, toggleTheme } = useTheme();
  const { reviewQueue, error } = useWorkspaceData();
  const access = useAccessLookup();
  const pages = visibleWorkspaces((code) => access(code).state !== "Hidden");
  // Nhóm trang trong menu avatar (khai báo trong nav.ts với inMenu): tài khoản rồi tới hồ sơ bé.
  const menuGroups = [pages.filter((w) => w.inMenu === "account"), pages.filter((w) => w.inMenu === "kids")];

  return (
    <div className="shell no-status top-nav">
      <PondBackdrop rich />
      {/* Ba cột: logo | điều hướng | các nút. Hai cột bên rộng bằng nhau nên thanh điều hướng nằm đúng giữa trang. */}
      <header className="top hdr-center">
        <div className="hdr-l">
          <button type="button" className="brand-home" onClick={() => onWs("library")} aria-label="Taletale, về Thư viện truyện" title="Về Thư viện truyện">
            <span className="logo" aria-hidden><Frog variant="face" size={46} /></span>
            <b className="display">Taletale</b>
          </button>
        </div>

        <nav ref={navRef} className="topnav" aria-label="Không gian làm việc">
          <NavButtons pages={pages} ws={ws} onWs={onWs} reviewCount={reviewQueue.length} />
        </nav>
        <div className="top-gap" />

        <div className="hdr-r">
        {/* Chỉ hiện khi có chuyện cần biết: mất kết nối. */}
        {error && <span className="top-note err" role="status" title={error}>Lỗi kết nối</span>}
        <button className="btn btn-g" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); circleReveal(r.left + r.width / 2, r.top + r.height / 2, toggleTheme); }} aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"} title={theme === "dark" ? "Giao diện sáng" : "Giao diện tối"}>{theme === "dark" ? <Sun className="ic" /> : <Moon className="ic" />}</button>
        <NotificationBell onOpen={onWs} onSelect={onSelectNotification} />
        {access("child.profile.manage").state !== "Hidden" && <KidButton onKid={onKid} />}
        <AccountMenu ws={ws} onWs={onWs} groups={menuGroups} />
        </div>
      </header>

      {/* Điện thoại: header không đủ chỗ nên điều hướng nằm ở thanh tab dưới đáy. */}
      <nav className="rail rail-mobile" aria-label="Không gian làm việc">
        <NavButtons pages={pages} ws={ws} onWs={onWs} reviewCount={reviewQueue.length} upward />
      </nav>

      <main className="stage">{children}</main>
    </div>
  );
}
