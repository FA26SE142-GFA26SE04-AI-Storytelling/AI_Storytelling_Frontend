import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { money } from "@/app/components/stats/statFormat";
import { CreatorAccountsTab } from "@/app/features/staff/CreatorAccountsTab";
import type { CreatorAccount } from "@/app/services/adminCreatorService";
import type { CreatorPayoutOverview } from "@/app/types/creatorAdmin";
import type { PagedResult } from "@/app/types/story";

const mocks = vi.hoisted(() => ({
  creators: vi.fn(),
  payoutOverview: vi.fn(),
  getCreators: vi.fn(),
  showToast: vi.fn(),
  payoutAccess: "Allowed",
  statsAccess: "Hidden",
  auditAccess: "Hidden",
  tierAccess: "Allowed",
  state: new Map<number, unknown>(),
  cursor: 0,
  effects: [] as (() => void | (() => void))[],
}));

// Vitest runs in Node. Drive state and mount effects around the server render.
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: <T,>(initial: T) => {
    const index = mocks.cursor++;
    if (!mocks.state.has(index)) mocks.state.set(index, initial);
    return [mocks.state.get(index) as T, (value: T) => mocks.state.set(index, value)] as const;
  },
  useEffect: (effect: () => void | (() => void)) => { mocks.effects.push(effect); },
}));
vi.mock("@/app/services/adminCreatorService", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/adminCreatorService")>(),
  adminCreatorService: { creators: mocks.creators },
}));
vi.mock("@/app/services/creatorAdminService", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/creatorAdminService")>(),
  creatorAdminService: { payoutOverview: mocks.payoutOverview },
}));
vi.mock("@/app/services/adminStatisticsService", () => ({ adminStatisticsService: { getCreators: mocks.getCreators } }));
vi.mock("@/app/lib/toast", () => ({ showToast: mocks.showToast }));
vi.mock("@/app/features/staff/staffAccess", () => ({
  useAccess: (code: string) => ({
    state: code === "creator.payout.manage" ? mocks.payoutAccess
      : code === "report.business.view" ? mocks.statsAccess
        : code === "audit.view" ? mocks.auditAccess
          : code === "creator.tier.manage" ? mocks.tierAccess : "Hidden",
  }),
}));
vi.mock("@/app/lib/motion", () => ({ useRiseIn: () => null }));
vi.mock("@/app/components/Select", () => ({ default: () => null }));
vi.mock("@/app/components/Dialog", () => ({
  default: ({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) =>
    <div role="dialog" aria-label={title}>
      <div className={wide ? "dlg wide" : "dlg"}>{children}</div>
    </div>,
}));

const accounts = ["Active", "Suspended", "AwaitingApproval", "Registered"].map(
  (status, index): CreatorAccount => ({
    id: index + 1,
    username: `creator${index}`,
    fullName: `Nhà sáng tạo ${index + 1}`,
    email: `creator${index}@example.test`,
    status,
    publishedStoryCount: 0,
    createdAt: "2026-12-01",
    lastLoginAt: null,
  }),
);
const [active, suspended, awaitingApproval, registered] = accounts;

type ElementProps = { 'aria-label'?: string; children?: ReactNode; onClick?: () => void };

function findElements(node: ReactNode, tag: string): ReactElement<ElementProps>[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<ElementProps>(child)) return [];
    if (child.type === tag) return [child];
    return findElements(child.props.children, tag);
  });
}

function buttonOf(tab: ReactNode, account: CreatorAccount, label: string) {
  const row = findElements(tab, "tr").find((element) =>
    findElements(element, "td").some((cell) => renderToStaticMarkup(<>{cell.props.children}</>).includes(account.fullName)),
  );
  expect(row, account.fullName).toBeDefined();
  // Nút cuối dòng chỉ có icon; tên nút nằm ở aria-label.
  return findElements(row, "button").find((button) =>
    button.props["aria-label"] === label || Children.toArray(button.props.children).includes(label),
  );
}
const payoutButton = (tab: ReactNode, account: CreatorAccount) => buttonOf(tab, account, "Thu nhập");

function renderTab() {
  mocks.cursor = 0;
  mocks.effects.length = 0;
  return CreatorAccountsTab();
}

async function loadAccounts() {
  renderTab();
  const cleanups = mocks.effects.splice(0).map((effect) => effect());
  await new Promise<void>((resolve) => setImmediate(resolve));
  cleanups.forEach((cleanup) => cleanup?.());
  return renderTab();
}

const statsRow = (creatorUserId: number, tier: string, estimatedEarningsVnd: number) => ({
  creatorUserId, tier, estimatedEarningsVnd, username: "", fullName: "", status: "Active", storiesCreated: 0,
  publishedStories: 0, views: 0, favorites: 0, completedReadings: 0, validReads: 0,
});

describe("CreatorAccountsTab earnings", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.state.clear();
    mocks.payoutAccess = "Allowed";
    mocks.statsAccess = "Hidden";
    mocks.auditAccess = "Hidden";
    mocks.tierAccess = "Allowed";
    mocks.creators.mockResolvedValue({
      success: true,
      data: {
        items: accounts, totalCount: accounts.length, pageIndex: 1, pageSize: 20,
        totalPages: 1, hasPreviousPage: false, hasNextPage: false,
      } satisfies PagedResult<CreatorAccount>,
    });
    mocks.payoutOverview.mockResolvedValue({
      success: true,
      data: {
        creatorUserId: active.id, username: active.username, fullName: active.fullName,
        balanceVnd: 0, minimumPayoutVnd: 100_000, periodCloseDay: 5,
        hasPayoutAccount: false, reminder: null, payoutAccount: null, payouts: [], earnings: [],
      } satisfies CreatorPayoutOverview,
    });
  });

  it("shows Thu nhập only for Active and Suspended creators with payout access", async () => {
    const tab = await loadAccounts();

    expect(payoutButton(tab, active)).toBeDefined();
    expect(payoutButton(tab, suspended)).toBeDefined();
    expect(payoutButton(tab, awaitingApproval)).toBeUndefined();
    expect(payoutButton(tab, registered)).toBeUndefined();
  });

  it("opens the earnings dialog and requests the selected Active creator's overview", async () => {
    const tab = await loadAccounts();
    const button = payoutButton(tab, active);
    expect(button?.props.onClick).toBeTypeOf("function");
    button?.props.onClick?.();

    const openedTab = renderTab();
    mocks.effects.length = 0;
    const html = renderToStaticMarkup(openedTab);
    mocks.effects.splice(0).forEach((effect) => effect());

    expect(mocks.payoutOverview).toHaveBeenCalledExactlyOnceWith(active.id);
    expect(html).toContain(`role="dialog" aria-label="Thu nhập · ${active.fullName}"`);
    expect(html).toContain('class="dlg wide"');
  });

  it("hides Thu nhập on every row when neither payout nor stats access is allowed", async () => {
    mocks.payoutAccess = "Hidden";
    const tab = await loadAccounts();

    for (const account of accounts) {
      expect(payoutButton(tab, account)).toBeUndefined();
    }
    expect(mocks.getCreators).not.toHaveBeenCalled();
  });

  it("keeps Thu nhập for stats-only access without asking for payout data", async () => {
    mocks.payoutAccess = "Hidden";
    mocks.statsAccess = "Allowed";
    mocks.getCreators.mockResolvedValue({ success: true, status: 200, data: { creators: { items: [] } } });
    const tab = await loadAccounts();

    payoutButton(tab, active)?.props.onClick?.();
    mocks.effects.length = 0;
    renderToStaticMarkup(renderTab());
    mocks.effects.splice(0).forEach((effect) => effect());

    expect(payoutButton(tab, active)).toBeDefined();
    expect(mocks.payoutOverview).not.toHaveBeenCalled();
  });

  it("shows Cấp đối tác only with the tier permission", async () => {
    expect(buttonOf(await loadAccounts(), active, "Cấp đối tác")).toBeDefined();
    mocks.tierAccess = "Hidden";
    expect(buttonOf(renderTab(), active, "Cấp đối tác")).toBeUndefined();
  });

  it("adds the monthly earnings column and Partner pill, matching rows by creator id", async () => {
    mocks.statsAccess = "Allowed";
    mocks.getCreators.mockResolvedValue({
      success: true, status: 200,
      data: { creators: { items: [statsRow(active.id, "Partner", 125_000), statsRow(suspended.id, "Standard", 0)] } },
    });
    const html = renderToStaticMarkup(await loadAccounts());

    expect(mocks.getCreators).toHaveBeenCalledOnce();
    expect(html).toContain("Thu nhập tháng này");
    expect(html).toContain(money(125_000));
    expect(html).toContain(money(0));
    expect(html.match(/Đối tác/g)).toHaveLength(1);
    // Hai dòng không có số hiện dấu gạch.
    expect(html.match(/<td data-label="Thu nhập tháng này">—<\/td>/g)).toHaveLength(2);
  });

  it("hides the earnings column without a toast when the stats API answers 403", async () => {
    mocks.statsAccess = "Allowed";
    mocks.getCreators.mockResolvedValue({ success: false, status: 403, message: "Bạn không có quyền.", data: null });
    const html = renderToStaticMarkup(await loadAccounts());

    expect(html).not.toContain("Thu nhập tháng này");
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it("shows the deactivation info button only for Suspended creators with audit access", async () => {
    mocks.auditAccess = "Allowed";
    const tab = await loadAccounts();
    const infoOf = (account: CreatorAccount) => findElements(
      findElements(tab, "tr").find((row) => findElements(row, "td").some((cell) => renderToStaticMarkup(<>{cell.props.children}</>).includes(account.fullName))),
      "button",
    ).find((button) => (button.props as { "aria-label"?: string })["aria-label"] === "Xem lý do vô hiệu hoá");

    expect(infoOf(suspended)).toBeDefined();
    expect(infoOf(active)).toBeUndefined();
  });
});
