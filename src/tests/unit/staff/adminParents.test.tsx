import { Children, isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Pager from "@/app/components/Pager";
import { canOpenPage, visibleNav } from "@/app/features/staff/staffPageAccess";
import { STAFF_STATUS } from "@/app/features/staff/ui";
import type { ParentAccountDetailDto, ParentCycleDto } from "@/app/types/backendContracts";

const { service, confirm, hooks } = vi.hoisted(() => ({
  service: { list: vi.fn(), get: vi.fn(), lock: vi.fn(), unlock: vi.fn() },
  confirm: vi.fn(),
  hooks: {
    query: new URLSearchParams(),
    cursor: 0,
    state: [] as unknown[],
    effects: new Map<number, { deps: unknown[]; cleanup?: () => void }>(),
  },
}));

vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState<T>(initial: T) {
    const index = hooks.cursor++;
    if (index >= hooks.state.length) hooks.state[index] = initial;
    return [hooks.state[index] as T, (next: T | ((current: T) => T)) => {
      hooks.state[index] = typeof next === "function" ? (next as (current: T) => T)(hooks.state[index] as T) : next;
    }];
  },
  useEffect(effect: () => void | (() => void), deps: unknown[]) {
    const index = hooks.cursor++;
    const previous = hooks.effects.get(index);
    if (previous && deps.length === previous.deps.length && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
    previous?.cleanup?.();
    hooks.effects.set(index, { deps, cleanup: effect() || undefined });
  },
}));
vi.mock("@/app/services/adminParentService", () => ({ adminParentService: service }));
vi.mock("@/app/lib/urlQuery", () => ({
  useUrlQuery: () => [hooks.query, (patch: Record<string, string | null>) => {
    for (const [key, value] of Object.entries(patch)) { if (value) hooks.query.set(key, value); else hooks.query.delete(key); }
  }],
}));
vi.mock("@/app/lib/confirm", () => ({ confirmDialog: confirm }));

const detail = {
  id: 7, fullName: "Nguyễn An", username: "an", email: "an@example.test", status: "Active",
  createdAt: "2026-10-01T00:00:00Z", lastLoginAt: null, currentPlanType: "Reading",
  currentPlanName: "Gói Đọc", currentCycleEndAt: "2026-11-30T17:00:00Z",
  childProfileCount: 3, activeChildProfileCount: 2,
  currentCycle: {
    subscriptionId: 1, planName: "Gói Đọc", planType: "Reading", status: "Active",
    startAt: "2026-10-31T17:00:00Z", endAt: "2026-11-30T17:00:00Z",
    paymentId: 1, newLibraryStoriesLimit: 24,
  },
  libraryStories: {
    limit: 24, used: 5, period: "Cycle",
    periodStart: "2026-10-31T17:00:00Z", resetsAt: "2026-11-30T17:00:00Z",
  },
  aiCredits: { plan: null, nextPlan: null, trialCredits: 0, cycleCredits: 2, addOnCredits: 0, otherCredits: 0, totalRemaining: 2 },
  upcomingCycles: [], cycleHistory: [], recentPayments: [], lockReason: null, lockedAt: null,
} satisfies ParentAccountDetailDto;

const suspended = { ...detail, status: "Suspended", lockReason: "Vi phạm", lockedAt: "2026-11-28T18:15:00Z" };
const ok = <T,>(data: T) => ({ success: true, message: "", data });

type Props = {
  children?: ReactNode;
  "aria-label"?: string;
  ariaLabel?: string;
  label?: string;
  disabled?: boolean;
  onClick?: () => void | Promise<void>;
  onChange?: (value: string | { target: { value: string } }) => void;
  onPage?: (page: number) => void;
  title?: string;
  cycles?: ParentCycleDto[];
};

function content(node: ReactNode): string {
  return Children.toArray(node).map((child) => isValidElement<Props>(child) ? content(child.props.children) : String(child)).join("");
}

function find(node: ReactNode, match: (type: unknown, props: Props) => boolean): Props | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<Props>(child)) continue;
    if (match(child.type, child.props)) return child.props;
    const nested = find(child.props.children, match);
    if (nested) return nested;
  }
}

const button = (tree: ReactNode, text: string) => find(tree, (type, props) => type === "button" && content(props.children) === text);

async function mount() {
  const { AdminParents } = await import("@/app/features/staff/AdminParents");
  const render = () => {
    hooks.cursor = 0;
    return AdminParents();
  };
  render();
  await Promise.resolve();
  return render;
}

async function openDetail() {
  const render = await mount();
  await button(render(), "Nguyễn An")?.onClick?.();
  render();
  await Promise.resolve();
  return render;
}

beforeEach(() => {
  vi.useFakeTimers();
  service.list.mockResolvedValue(ok({
    items: [detail], pageIndex: 1, pageSize: 20, totalCount: 1, totalPages: 1,
    hasPreviousPage: false, hasNextPage: false,
  }));
  service.get.mockResolvedValue(ok(detail));
  service.lock.mockResolvedValue(ok(suspended));
  service.unlock.mockResolvedValue(ok(detail));
});

afterEach(() => {
  hooks.effects.forEach(({ cleanup }) => cleanup?.());
  hooks.effects.clear();
  hooks.state.length = 0;
  hooks.query = new URLSearchParams();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("lists parents and applies search, status and plan filters", async () => {
  const render = await mount();
  expect(content(render())).toContain("Nguyễn An");
  expect(service.list).toHaveBeenCalledWith({ search: "", status: undefined, plan: undefined, pageIndex: 1, pageSize: 20 });

  find(render(), (_, props) => props["aria-label"] === "Tìm phụ huynh")?.onChange?.({ target: { value: " An " } });
  render();
  await vi.advanceTimersByTimeAsync(400);
  find(render(), (_, props) => props.ariaLabel === "Lọc trạng thái")?.onChange?.("Active");
  find(render(), (_, props) => props.ariaLabel === "Lọc gói")?.onChange?.("Reading");
  render();
  expect(service.list).toHaveBeenLastCalledWith({ search: "An", status: "Active", plan: "Reading", pageIndex: 1, pageSize: 20 });
});

it("opens with the status filter from the URL and ignores unknown values", async () => {
  hooks.query = new URLSearchParams("status=Suspended");
  await mount();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "Suspended" }));
  hooks.query = new URLSearchParams("status=abc");
  await mount();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined }));
});

it("opens with the children filter from the URL and lets the admin clear it", async () => {
  hooks.query = new URLSearchParams("children=yes");
  const render = await mount();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ hasChildren: true }));
  const filter = () => find(render(), (_, props) => props.ariaLabel === "Lọc hồ sơ bé");
  filter()?.onChange?.("no");
  render();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ hasChildren: false }));
  filter()?.onChange?.("");
  render();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ hasChildren: undefined }));
});

it("detail lists each child by age and status, without names", async () => {
  service.get.mockResolvedValue(ok({ ...detail, childProfiles: [
    { age: 8, ageBand: "Age_6_8", status: "Active" }, { age: null, ageBand: "Age_9_10", status: "Archived" },
  ] }));
  const render = await openDetail();
  const text = content(render());
  expect(text).toContain("Bé 18 tuổi");
  expect(text).toContain("Bé 29–10 tuổi");
  expect(text).toContain("Đang hoạt động");
  expect(text).toContain("Đã lưu trữ");
});

it("detail says so when the parent has no child, and hides the list for an older backend", async () => {
  service.get.mockResolvedValue(ok({ ...detail, childProfiles: [] }));
  expect(content((await openDetail())())).toContain("Chưa có hồ sơ bé.");
  hooks.state.length = 0;
  hooks.effects.clear();
  service.get.mockResolvedValue(ok(detail));
  expect(content((await openDetail())())).not.toContain("Chưa có hồ sơ bé.");
});

it("shows a Vietnamese label for accounts waiting for a password reset", () => {
  expect(STAFF_STATUS.PasswordResetPending?.[1]).toBe("Chờ đặt lại mật khẩu");
});

it.each([24, null])("detail shows cycle limit %s and the corresponding usage", async (limit) => {
  service.get.mockResolvedValue(ok({
    ...detail,
    currentCycle: { ...detail.currentCycle, newLibraryStoriesLimit: limit },
    libraryStories: { ...detail.libraryStories, limit },
  }));
  const render = await openDetail();
  const text = content(render());
  expect(text).toContain("01/11/2026 – 01/12/2026");
  expect(text).toContain(limit === null ? "Không giới hạn" : "Truyện thư viện mới: 5/24 trong chu kỳ · làm mới ngày 01/12/2026");
  expect(text).toContain("3 hồ sơ, 2 đang hoạt động");
});

it("admin parents shows rule-aware limit and cycle column", async () => {
  const readsCycle = { ...detail.currentCycle, libraryLimitRule: "Reads" as const, newLibraryStoriesLimit: 60 };
  const legacyCycle = { ...detail.currentCycle, subscriptionId: 2, libraryLimitRule: "NewStories" as const };
  const unlimitedCycle = { ...readsCycle, subscriptionId: 3, newLibraryStoriesLimit: null };
  const readsUsage = { ...detail.libraryStories, rule: "Reads" as const, used: 12, limit: 60 };
  service.get.mockResolvedValue(ok({
    ...detail,
    currentCycle: readsCycle,
    libraryStories: readsUsage,
    cycleHistory: [readsCycle, legacyCycle, unlimitedCycle],
  }));
  const render = await openDetail();
  const tree = render();
  expect(content(tree)).toContain("Lượt đọc thư viện: 12/60 trong chu kỳ · làm mới ngày 01/12/2026");

  const cycleTable = find(tree, (type, props) => {
    if (typeof type !== "function" || props.cycles?.length !== 3) return false;
    const table = (type as (props: Props) => ReactNode)(props);
    expect(content(table)).toContain("Hạn mức đã chốt");
    for (const limit of ["60 lượt đọc", "24 truyện mới", "Không giới hạn"]) {
      expect(find(table, (tag, cell) => tag === "td" && content(cell.children) === limit)).toBeDefined();
    }
    return true;
  });
  expect(cycleTable).toBeDefined();
});

it("admin parents shows Opens as reads in usage and cycle history", async () => {
  const currentCycle = { ...detail.currentCycle, libraryLimitRule: "Opens" as const, newLibraryStoriesLimit: 60 };
  service.get.mockResolvedValue(ok({
    ...detail,
    currentCycle,
    libraryStories: { ...detail.libraryStories, rule: "Opens" as const, used: 12, limit: 60 },
    cycleHistory: [currentCycle],
  }));

  const render = await openDetail();
  const tree = render();
  const cycleTable = find(tree, (type, props) => {
    if (typeof type !== "function" || props.cycles?.length !== 1) return false;
    const table = (type as (props: Props) => ReactNode)(props);
    expect(find(table, (tag, cell) => tag === "td" && content(cell.children) === "60 lượt đọc")).toBeDefined();
    return true;
  });
  expect(cycleTable).toBeDefined();
  expect(content(tree)).toContain("Lượt đọc thư viện: 12/60 trong chu kỳ · làm mới ngày 01/12/2026");
});

it("lock requires a reason and sends it", async () => {
  const render = await openDetail();
  await button(render(), "Khóa tài khoản")?.onClick?.();
  expect(content(render())).toContain("Phụ huynh và các con sẽ bị đăng xuất và không đăng nhập được cho tới khi mở khóa. Chu kỳ gói vẫn tính tiếp.");
  expect(button(render(), "Khóa tài khoản")?.disabled).toBe(true);
  find(render(), (_, props) => props.label === "Lý do khóa")?.onChange?.(" Vi phạm ");
  service.get.mockResolvedValue(ok(suspended));
  await button(render(), "Khóa tài khoản")?.onClick?.();
  expect(service.lock).toHaveBeenCalledWith(7, "Vi phạm");
  render();
  expect(service.get).toHaveBeenCalledTimes(2);
  expect(service.list).toHaveBeenCalledTimes(2);
});

it("unlock asks for confirmation then calls unlock", async () => {
  service.get.mockResolvedValue(ok(suspended));
  const render = await openDetail();
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await button(render(), "Mở khóa")?.onClick?.();
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Nguyễn An"));
  expect(service.unlock).not.toHaveBeenCalled();
  await button(render(), "Mở khóa")?.onClick?.();
  expect(service.unlock).toHaveBeenCalledWith(7);
});

it("returns to the last available page when locking removes the final page of results", async () => {
  const pageResult = (pageIndex: number, totalPages: number, items: ParentAccountDetailDto[]) => ok({
    items, pageIndex, pageSize: 20, totalCount: totalPages === 2 ? 21 : 20, totalPages,
    hasPreviousPage: pageIndex > 1, hasNextPage: pageIndex < totalPages,
  });
  service.list.mockResolvedValueOnce(pageResult(1, 2, []))
    .mockResolvedValueOnce(pageResult(2, 2, [detail]))
    .mockResolvedValueOnce(pageResult(2, 1, []))
    .mockResolvedValueOnce(pageResult(1, 1, [{ ...detail, id: 8, fullName: "Lê Bình" }]));

  const render = await mount();
  find(render(), (type) => type === Pager)?.onPage?.(2);
  render();
  await Promise.resolve();
  await button(render(), "Nguyễn An")?.onClick?.();
  render();
  await Promise.resolve();
  await button(render(), "Khóa tài khoản")?.onClick?.();
  find(render(), (_, props) => props.label === "Lý do khóa")?.onChange?.("Vi phạm");
  service.get.mockResolvedValue(ok(suspended));
  await button(render(), "Khóa tài khoản")?.onClick?.();

  render();
  await Promise.resolve();
  render();
  await Promise.resolve();
  expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ pageIndex: 1 }));
  expect(content(render())).toContain("Lê Bình");
});

it("suspended account shows lock reason and time in Vietnam", async () => {
  service.get.mockResolvedValue(ok(suspended));
  const render = await openDetail();
  expect(content(render())).toContain("Lý do khóa: Vi phạm");
  expect(content(render())).toContain("Thời điểm khóa: 29/11/2026 01:15:00");
});

it("hides parents from the admin menu without parent.account.manage", () => {
  const nav = [{ label: "Người dùng", items: ["parents"] }];
  const visible = (granted: Set<string>) => visibleNav(nav, (id) => canOpenPage("Administrator", id, granted));
  expect(visible(new Set(["creator.account.manage"]))).toEqual([]);
  expect(visible(new Set(["parent.account.manage"]))).toEqual(nav);
});
