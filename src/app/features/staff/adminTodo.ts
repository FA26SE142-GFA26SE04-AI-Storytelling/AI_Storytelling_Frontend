"use client";

import { useEffect, useState } from "react";
import { subscribeActivity, subscribeNotifications } from "@/app/services/notificationRealtime";
import { adminBadgeService } from "@/app/services/badgeService";
import { adminCreatorService } from "@/app/services/adminCreatorService";
import { adminPaymentService } from "@/app/services/paymentService";
import { creatorAdminService } from "@/app/services/creatorAdminService";
import { parentIncomeAdminService } from "@/app/services/parentIncomeService";
import { staffService } from "@/app/services/staffService";

/** Số việc Admin đang phải xử lý; null là không tải được mục đó. */
export type AdminTodo = {
  pendingApplications: number | null;
  pendingParentIncome: number | null;
  mismatchedPayments: number | null;
  openReconciliations: number | null;
  payoutsDue: number | null;
  pendingInvites: number | null;
  pendingBadges: number | null;
};

const settle = <T,>(p: Promise<{ success: boolean; data: T | null }>, pick: (d: T) => number): Promise<number | null> =>
  p.then((r) => (r.success && r.data ? pick(r.data) : null), () => null);

/** Quyền cần cho từng số đếm; thiếu quyền thì không gọi API đó. */
export const TODO_PERMISSION: Record<keyof AdminTodo, string> = {
  pendingApplications: "creator.application.review",
  pendingParentIncome: "creator.application.review",
  mismatchedPayments: "payment.manage",
  openReconciliations: "payment.manage",
  payoutsDue: "creator.payout.manage",
  pendingInvites: "staff.account.manage",
  pendingBadges: "badge.approve",
};

/** Việc nằm ở tab phụ của trang thì phải mở đúng tab đó; không có ở đây là tab mặc định. */
const TODO_QUERY: Partial<Record<keyof AdminTodo, Record<string, string>>> = {
  pendingParentIncome: { kind: "parents" },
  openReconciliations: { tab: "rec" },
  payoutsDue: { tab: "payouts" },
};

export type GoTo = (page: string, target?: number | null, query?: Record<string, string | number>) => void;

/** Mở nơi xử lý một việc đang chờ. */
export function openTodo(go: GoTo, key: keyof AdminTodo, page: string) {
  const query = TODO_QUERY[key];
  if (query) go(page, null, query);
  else go(page);
}

export type Can = (permission: string) => boolean;
const ANY: Can = () => true;

async function fetchAdminTodo(can: Can): Promise<AdminTodo> {
  const when = (key: keyof AdminTodo, load: () => Promise<number | null>) => (can(TODO_PERMISSION[key]) ? load() : Promise.resolve(null));
  const [pendingApplications, pendingParentIncome, mismatchedPayments, openReconciliations, payoutsDue, pendingInvites, pendingBadges] = await Promise.all([
    when("pendingApplications", () => settle(adminCreatorService.applications({ status: "Pending", pageSize: 1 }), (d) => d.totalCount)),
    when("pendingParentIncome", () => settle(parentIncomeAdminService.applications({ status: "Pending", pageSize: 1 }), (d) => d.totalCount)),
    when("mismatchedPayments", () => settle(adminPaymentService.transactions({ pageIndex: 1, pageSize: 1, status: "MismatchAmount" }), (d) => d.totalCount)),
    when("openReconciliations", () => settle(adminPaymentService.reconciliation("Open", 1), (d) => d.totalCount)),
    // Chỉ đếm Creator chi được ngay; người chưa nhập thông tin nhận tiền vẫn hiện trong Danh sách chi nhưng chưa phải việc của Admin.
    when("payoutsDue", () => settle(creatorAdminService.payoutsDue(), (d) => d.filter((row) => row.hasPayoutAccount).length)),
    when("pendingInvites", () => settle(staffService.staff(), (d) => d.filter((s) => s.status === "invited").length)),
    when("pendingBadges", () => settle(adminBadgeService.list({ status: "PendingApproval", pageIndex: 1, pageSize: 1 }), (d) => d.totalCount)),
  ]);
  return { pendingApplications, pendingParentIncome, mismatchedPayments, openReconciliations, payoutsDue, pendingInvites, pendingBadges };
}

// Sidebar và trang Tổng quan cùng cần số liệu này khi mở trang: dùng chung một lượt gọi nếu hai bên hỏi gần nhau.
let shared: { at: number; key: string; promise: Promise<AdminTodo> } | null = null;
const SHARE_MS = 3000;

export function loadAdminTodo(now: number = Date.now(), can: Can = ANY): Promise<AdminTodo> {
  const key = todoKey(can);
  if (!shared || shared.key !== key || now - shared.at > SHARE_MS) shared = { at: now, key, promise: fetchAdminTodo(can) };
  return shared.promise;
}

/** Tập quyền ảnh hưởng tới số đếm: đổi quyền thì không dùng lại lượt gọi cũ. */
const todoKey = (can: Can) => Object.values(TODO_PERMISSION).map((code) => (can(code) ? "1" : "0")).join("");

/** Chỉ dùng trong test: bỏ lượt gọi đang dùng chung. */
export function resetAdminTodoCache() {
  shared = null;
}

const sum = (...values: (number | null)[]) => values.reduce<number>((total, v) => total + (v ?? 0), 0);

/** Số đếm trên menu: gộp theo trang nơi Admin xử lý việc đó. */
export function adminNavBadges(todo: AdminTodo | null): Record<string, number> {
  if (!todo) return {};
  const badges: Record<string, number> = {
    creators: sum(todo.pendingApplications, todo.pendingParentIncome, todo.payoutsDue),
    payments: sum(todo.mismatchedPayments, todo.openReconciliations),
    staff: sum(todo.pendingInvites),
    badges: sum(todo.pendingBadges),
  };
  return Object.fromEntries(Object.entries(badges).filter(([, n]) => n > 0));
}

/** Phát sau thao tác làm đổi số việc chờ (VD: duyệt huy hiệu) để menu cập nhật ngay, không chờ đổi trang. */
export const ADMIN_TODO_CHANGED = "admin-todo-changed";

/**
 * Tải lại khi đổi trang, quay lại tab trình duyệt, có thông báo mới (VD: Moderator vừa gửi huy hiệu chờ duyệt)
 * hoặc vừa xử lý xong một việc, để số đếm theo kịp.
 */
export function useAdminTodo(enabled: boolean, refreshKey: unknown, can: Can = ANY): AdminTodo | null {
  const [todo, setTodo] = useState<AdminTodo | null>(null);
  const key = todoKey(can);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const allowed = new Set(Object.values(TODO_PERMISSION).filter((_, i) => key[i] === "1"));
    const load = () => { void loadAdminTodo(Date.now(), (code) => allowed.has(code)).then((t) => { if (alive) setTodo(t); }); };
    const refreshFromRealtime = () => {
      resetAdminTodoCache();
      load();
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener(ADMIN_TODO_CHANGED, refreshFromRealtime);
    const unsubRealtime = subscribeActivity(["admin_todo", "moderation_queue", "events"], refreshFromRealtime);
    const unsubNotifications = subscribeNotifications(refreshFromRealtime);
    return () => {
      alive = false;
      unsubRealtime();
      unsubNotifications();
      window.removeEventListener(ADMIN_TODO_CHANGED, refreshFromRealtime);
      window.removeEventListener("focus", load);
    };
  }, [enabled, refreshKey, key]);
  return todo;
}
