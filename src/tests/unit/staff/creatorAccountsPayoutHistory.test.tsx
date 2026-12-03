import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CreatorAccountsTab } from "@/app/features/staff/CreatorAccountsTab";
import type { CreatorAccount } from "@/app/services/adminCreatorService";
import type { CreatorPayoutOverview } from "@/app/types/creatorAdmin";
import type { PagedResult } from "@/app/types/story";

const mocks = vi.hoisted(() => ({
  creators: vi.fn(),
  payoutOverview: vi.fn(),
  payoutAccess: "Allowed",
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
vi.mock("@/app/features/staff/staffAccess", () => ({
  useAccess: (code: string) => ({
    state: code === "creator.payout.manage" ? mocks.payoutAccess : "Hidden",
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

type ElementProps = { children?: ReactNode; onClick?: () => void };

function findElements(node: ReactNode, tag: string): ReactElement<ElementProps>[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<ElementProps>(child)) return [];
    if (child.type === tag) return [child];
    return findElements(child.props.children, tag);
  });
}

function payoutButton(tab: ReactNode, account: CreatorAccount) {
  const row = findElements(tab, "tr").find((element) =>
    findElements(element, "td").some((cell) => cell.props.children === account.fullName),
  );
  expect(row, account.fullName).toBeDefined();
  return findElements(row, "button").find((button) =>
    Children.toArray(button.props.children).includes("Chi trả"),
  );
}

function renderTab() {
  mocks.cursor = 0;
  mocks.effects.length = 0;
  return CreatorAccountsTab();
}

async function loadAccounts() {
  renderTab();
  const cleanups = mocks.effects.splice(0).map((effect) => effect());
  await Promise.resolve();
  cleanups.forEach((cleanup) => cleanup?.());
  return renderTab();
}

describe("CreatorAccountsTab payout history", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.state.clear();
    mocks.payoutAccess = "Allowed";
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

  it("shows Chi trả only for Active and Suspended creators with payout access", async () => {
    const tab = await loadAccounts();

    expect(payoutButton(tab, active)).toBeDefined();
    expect(payoutButton(tab, suspended)).toBeDefined();
    expect(payoutButton(tab, awaitingApproval)).toBeUndefined();
    expect(payoutButton(tab, registered)).toBeUndefined();
  });

  it("opens payout history and requests the selected Active creator's overview", async () => {
    const tab = await loadAccounts();
    const button = payoutButton(tab, active);
    expect(button?.props.onClick).toBeTypeOf("function");
    button?.props.onClick?.();

    const openedTab = renderTab();
    mocks.effects.length = 0;
    const html = renderToStaticMarkup(openedTab);
    mocks.effects.splice(0).forEach((effect) => effect());

    expect(mocks.payoutOverview).toHaveBeenCalledExactlyOnceWith(active.id);
    expect(html).toContain(`role="dialog" aria-label="Chi trả · ${active.fullName}"`);
    expect(html).toContain('class="dlg wide"');
  });

  it("hides Chi trả on every row when payout access is Hidden", async () => {
    mocks.payoutAccess = "Hidden";
    const tab = await loadAccounts();

    for (const account of accounts) {
      expect(payoutButton(tab, account)).toBeUndefined();
    }
  });
});
