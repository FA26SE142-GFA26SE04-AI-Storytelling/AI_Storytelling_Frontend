"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import Pager from "@/app/components/Pager";
import { usePagedList } from "@/app/hooks/usePagedList";
import { guardianService } from "@/app/services/guardianService";
import type { AppNotification } from "@/app/types/progress";
import type { WorkspaceId } from "@/app/components/shell/nav";
import { fmtDateTime } from "@/app/lib/guardian";
import { isUnread, notificationTarget, notificationText } from "@/app/lib/notifications";
import { subscribeNotifications } from '@/app/services/notificationRealtime';
import { useAuth } from '@/app/context/AuthContext';

/**
 * Chuông thông báo (Luồng 1 Phụ lục A, Luồng 4), 20 mục mỗi trang. Hỏi số chưa đọc mỗi phút; số tăng thì tải lại trang đang xem,
 * mở chuông thì về trang 1. Tab ẩn thì ngừng hỏi, hiện lại thì hỏi ngay.
 * `onOpen` (khu phụ huynh): bấm thông báo thì đánh dấu đã đọc và mở màn liên quan.
 */
export default function NotificationBell({
  onOpen,
  onSelect,
}: {
  onOpen?: (ws: WorkspaceId) => void;
  onSelect?: (n: AppNotification) => boolean | void;
}) {
  const {user,accessToken}=useAuth();
  const list = usePagedList(guardianService.notificationsPage, user?.id ?? null, { enabled: Boolean(user) });
  const { reload, setPage } = list;
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(-1);

  const loadCount = useCallback(async () => {
    const n = await guardianService.unreadNotificationCount();
    if (n === null) return null;
    const increased = n > lastCount.current;
    lastCount.current = n;
    setCount(n);
    return increased;
  }, []);

  const load = useCallback(() => {
    reload();
    void loadCount();
  }, [reload, loadCount]);

  const poll = useCallback(async () => {
    if (await loadCount()) reload();
  }, [loadCount, reload]);
  useEffect(()=>{
    if(!user||!accessToken)return;
    return subscribeNotifications(load);
  },[user?.id,accessToken,load,user]);

  useEffect(() => {
    void loadCount();
    const pollIfShown = () => { if (document.visibilityState !== "hidden") void poll(); };
    const t = setInterval(pollIfShown, 60_000);
    document.addEventListener("visibilitychange", pollIfShown);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", pollIfShown);
    };
  }, [loadCount, poll]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = async (n: AppNotification) => {
    if (isUnread(n)) await guardianService.markNotificationRead(n);
    if (onSelect && onSelect(n) !== false) {
      setOpen(false);
    } else {
      const target = notificationTarget(n);
      if (onOpen && target) { setOpen(false); onOpen(target); }
    }
    load();
  };

  const remove = async (n: AppNotification) => {
    const r = await guardianService.deleteNotification(n);
    if (r.success) load();
  };

  const toggle = () => {
    setOpen(!open);
    if (open) return;
    setPage(1);
    void loadCount();
  };

  const goToPage = (page: number) => {
    panelRef.current?.scrollTo({ top: 0 });
    setPage(page);
  };

  return (
    <div className="notif" ref={boxRef}>
      <button className="btn btn-g" aria-label={`Thông báo${count ? `, ${count} chưa đọc` : ""}`} aria-expanded={open} onClick={toggle}>
        <Bell className="ic" />
      </button>
      {/* Nằm ngoài nút: nút có overflow hidden và bo góc nên sẽ cắt méo chấm số nếu để bên trong. */}
      {count > 0 && <span className="notif-dot" aria-hidden>{count > 9 ? "9+" : count}</span>}
      {open && (
        <div className="notif-panel" ref={panelRef} role="dialog" aria-label="Thông báo">
          <div className="row"><b className="grow">Thông báo</b>{count > 0 && <button className="btn btn-g" onClick={() => void guardianService.markAllNotificationsRead().then(load)}>Đọc hết</button>}</div>
          {list.error && (
            <div className="row">
              <p className="sub grow">Không tải được thông báo.</p>
              <button className="btn btn-s" onClick={load}>Thử lại</button>
            </div>
          )}
          {list.loaded && !list.error && list.items.length === 0 && <p className="sub">Chưa có thông báo.</p>}
          <ul>
            {list.items.map((n) => (
              <li key={`${n.id}-${n.createdAt}`} className={isUnread(n) ? "unread" : ""}>
                <button onClick={() => void pick(n)}>
                  <span>{notificationText(n)}</span><small>{fmtDateTime(n.createdAt)}</small>
                </button>
                <button className="notif-del" aria-label="Xoá thông báo" title="Xoá" onClick={() => void remove(n)}><X size={14} /></button>
              </li>
            ))}
          </ul>
          <Pager page={list.page} totalPages={list.totalPages} hasPrev={list.hasPrev} hasNext={list.hasNext} onPage={goToPage} />
        </div>
      )}
    </div>
  );
}
