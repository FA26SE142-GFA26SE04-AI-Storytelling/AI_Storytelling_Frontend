import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({ ...(await original<object>()), ...(await import("../helpers/hookHost")).hooks }));
const auth = vi.hoisted(() => ({ user: { id: 1, role: "User" }, accessToken: "t" }));
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/app/services/notificationRealtime", () => ({ subscribeNotifications: () => () => {} }));

vi.mock("@/app/lib/notifications", async (original) => ({
  ...(await original<object>()),
  notificationText: (n: { id: number }) => `#${n.id}`,
}));

import NotificationBell from "@/app/components/shell/NotificationBell";
import { guardianService } from "@/app/services/guardianService";
import type { AppNotification } from "@/app/types/progress";
import { createHost } from "../helpers/hookHost";

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
let host: ReturnType<typeof createHost>;
const settle = async () => { await flush(); host.render(); await flush(); host.render(); };
const mount = async () => { host = createHost(() => <NotificationBell />); await settle(); };
const bell = () => host.button("Thông báo, 37 chưa đọc");
const click = async (name: string) => { host.button(name)!.onClick(); await settle(); };
const toggle = async () => { bell()!.onClick(); await settle(); };
/** Các thông báo đang hiện: chữ của mỗi mục là `#<mã>`. */
const rows = () => host.text().match(/#\d+/g) ?? [];

/** `document` tối thiểu: đổi trạng thái ẩn/hiện của tab và phát `visibilitychange`. */
let listeners: Map<string, Set<() => void>>;
const page = {
  visibilityState: "visible",
  addEventListener: (type: string, fn: () => void) => { listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)); },
  removeEventListener: (type: string, fn: () => void) => { listeners.get(type)?.delete(fn); },
};
const show = async (state: "visible" | "hidden") => {
  page.visibilityState = state;
  listeners.get("visibilitychange")?.forEach((fn) => fn());
  await settle();
};

let store: AppNotification[];
let fail: boolean;

beforeEach(() => {
  listeners = new Map();
  page.visibilityState = "visible";
  vi.stubGlobal("document", page);
  fail = false;
  store = Array.from({ length: 45 }, (_, i) => ({
    id: 45 - i, type: "SupervisionInvite", payload: null, status: "Unread", readAt: null, createdAt: "2026-12-22T00:00:00Z",
  }));
  vi.spyOn(guardianService, "notificationsPage").mockImplementation(async (pageIndex, { pageSize = 20 } = {}) => {
    if (fail) return { success: false, message: "Mất mạng", data: null };
    const totalPages = Math.ceil(store.length / pageSize);
    return { success: true, message: "", data: {
      items: store.slice((pageIndex - 1) * pageSize, pageIndex * pageSize), totalCount: store.length, pageIndex, pageSize, totalPages,
      hasPreviousPage: pageIndex > 1, hasNextPage: pageIndex < totalPages } };
  });
  vi.spyOn(guardianService, "unreadNotificationCount").mockImplementation(async () => 37);
  vi.spyOn(guardianService, "deleteNotification").mockImplementation(async (n) => {
    store = store.filter((item) => item.id !== n.id);
    return { success: true, message: "", data: null };
  });
});
afterEach(() => { host.unmount(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("NotificationBell phân trang", () => {
  it("xem được hết 45 thông báo qua 3 trang, số chưa đọc lấy từ API", async () => {
    await mount();
    await toggle();
    expect(bell()).toBeDefined();
    const seen = [...rows()];
    expect(seen).toHaveLength(20);
    await click("Trang sau");
    seen.push(...rows());
    await click("Trang sau");
    seen.push(...rows());
    expect(seen).toHaveLength(45);
    expect(new Set(seen).size).toBe(45);
    expect(host.button("Trang sau")?.disabled).toBe(true);
  });

  it("xóa mục cuối cùng của trang cuối thì lùi về trang trước", async () => {
    store = store.slice(0, 21);
    await mount();
    await toggle();
    await click("Trang sau");
    expect(rows()).toHaveLength(1);
    await click("Xoá thông báo");
    expect(rows()).toHaveLength(20);
  });

  it("đóng rồi mở lại chuông thì về trang 1", async () => {
    await mount();
    await toggle();
    await click("Trang sau");
    expect(host.button("Trang trước")?.disabled).toBe(false);
    await toggle();
    await toggle();
    expect(host.button("Trang trước")?.disabled).toBe(true);
  });

  it("tải lỗi thì báo lỗi và cho thử lại, không nói là chưa có thông báo", async () => {
    fail = true;
    await mount();
    await toggle();
    expect(host.text()).toContain("Không tải được thông báo.");
    expect(host.text()).not.toContain("Chưa có thông báo.");
    fail = false;
    await click("Thử lại");
    expect(rows()).toHaveLength(20);
    expect(host.text()).not.toContain("Không tải được thông báo.");
  });
});

describe("NotificationBell khi ẩn tab", () => {
  const counts = () => vi.mocked(guardianService.unreadNotificationCount).mock.calls.length;
  const lists = () => vi.mocked(guardianService.notificationsPage).mock.calls.length;
  const pass = async (seconds: number) => { vi.advanceTimersByTime(seconds * 1000); await settle(); };
  // Chỉ giả đồng hồ của vòng hỏi; `flush` vẫn chờ bằng setTimeout thật.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] }); });

  it("tab đang hiện thì hỏi mỗi phút", async () => {
    await mount();
    const before = counts();
    await pass(60);
    expect(counts()).toBe(before + 1);
  });

  it("tab ẩn thì không hỏi định kỳ", async () => {
    await mount();
    await show("hidden");
    const before = counts();
    await pass(180);
    expect(counts()).toBe(before);
  });

  it("mở lại tab thì hỏi ngay, số tăng thì tải lại danh sách", async () => {
    await mount();
    await show("hidden");
    vi.mocked(guardianService.unreadNotificationCount).mockImplementation(async () => 38);
    const [count, list] = [counts(), lists()];
    await show("visible");
    expect(counts()).toBe(count + 1);
    expect(lists()).toBe(list + 1);
    expect(host.button("Thông báo, 38 chưa đọc")).toBeDefined();
  });

  it("mở lại tab mà số không đổi thì không tải lại danh sách", async () => {
    await mount();
    await show("hidden");
    const [count, list] = [counts(), lists()];
    await show("visible");
    expect(counts()).toBe(count + 1);
    expect(lists()).toBe(list);
  });

  it("mở lại tab mà API đếm lỗi thì giữ số cũ", async () => {
    await mount();
    await show("hidden");
    vi.mocked(guardianService.unreadNotificationCount).mockImplementation(async () => null);
    const list = lists();
    await show("visible");
    expect(bell()).toBeDefined();
    expect(lists()).toBe(list);
  });

  it("dựng khi tab đang ẩn vẫn tải số chưa đọc lần đầu", async () => {
    page.visibilityState = "hidden";
    await mount();
    expect(counts()).toBe(1);
    expect(bell()).toBeDefined();
  });

  it("gỡ chuông thì gỡ listener và ngừng hỏi", async () => {
    await mount();
    const before = counts();
    host.unmount();
    expect(listeners.get("visibilitychange")?.size).toBe(0);
    vi.advanceTimersByTime(60_000);
    await flush();
    expect(counts()).toBe(before);
  });
});
