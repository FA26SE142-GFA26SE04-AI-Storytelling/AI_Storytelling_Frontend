"use client";

import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { confirmDialog } from "@/app/lib/confirm";

/** Trả false để ở lại trang (người dùng chọn giữ thay đổi chưa lưu). */
export type LeaveGuard = () => Promise<boolean> | boolean;

const LeaveGuardContext = createContext<(guard: LeaveGuard | null) => void>(() => {});
export const LeaveGuardProvider = LeaveGuardContext.Provider;

/** Đăng ký câu hỏi trước khi điều hướng sang trang nhân viên khác. `guard` cần giữ nguyên tham chiếu (useCallback). */
export function useLeaveGuard(guard: LeaveGuard) {
  const register = useContext(LeaveGuardContext);
  useEffect(() => {
    register(guard);
    return () => register(null);
  }, [register, guard]);
}

/**
 * Hỏi `message` trước khi bỏ nội dung chưa lưu: khi điều hướng trong khu nhân viên, và khi tải lại hoặc đóng tab.
 * Chỉ đăng ký lúc `dirty`, nên trang cha và trang con dùng chung được miễn là không cùng có thay đổi.
 */
export function useUnsavedGuard(dirty: boolean, message: string) {
  const register = useContext(LeaveGuardContext);
  const asking = useRef(false);
  const leaving = useRef(false);
  const guard = useCallback(async () => {
    // Escape trên hộp xác nhận cũng tới hộp thoại bên dưới: không hỏi chồng thêm lần nữa.
    if (asking.current) return false;
    asking.current = true;
    leaving.current = await confirmDialog(message);
    asking.current = false;
    return leaving.current;
  }, [message]);
  useEffect(() => {
    if (!dirty) return;
    leaving.current = false;
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault(); };
    register(guard);
    window.addEventListener("beforeunload", warn);
    return () => { register(null); window.removeEventListener("beforeunload", warn); };
  }, [dirty, guard, register]);
}

/** Điều hướng này có dựng lại trang đang mở không (đổi trang, đổi truyện, hoặc bỏ ý tưởng đang dùng lại). */
export const remountsView = (now: { pageId: string; target: number | null; reuseFrom: number | null }, pageId: string, target: number | null) =>
  pageId !== now.pageId || target !== now.target || now.reuseFrom !== null;
