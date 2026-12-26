import { Children, isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dialog from "@/app/components/Dialog";
import { CreatorPayoutsTab } from "@/app/features/staff/CreatorPayoutsTab";
import { CreatorPayoutTables } from "@/app/features/staff/CreatorPayoutTables";
import { PayoutSummary } from "@/app/features/staff/PayoutSummary";
import type { CreatorPayoutOverview } from "@/app/types/creatorAdmin";

const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  let mounted = false;

  return {
    payouts: vi.fn(),
    subscribe: vi.fn(),
    begin() { cursor = 0; },
    reset() { state.length = 0; mounted = false; },
    /** Chạy lại effect tải dữ liệu mà vẫn giữ state. */
    remount() { mounted = false; },
    useState<T>(initial: T) {
      const index = cursor++;
      if (index === state.length) state.push(initial);
      return [state[index] as T, (value: T) => { state[index] = value; }] as const;
    },
    useEffect(effect: () => void) {
      if (mounted) return;
      mounted = true;
      effect();
    },
  };
});

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: host.useState,
  useEffect: host.useEffect,
  useCallback: (callback: unknown) => callback,
}));

vi.mock("@/app/services/creatorAdminService", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/creatorAdminService")>(),
  creatorSelfService: { payouts: host.payouts },
}));

vi.mock("@/app/services/notificationRealtime", () => ({ subscribeActivity: host.subscribe }));

type Props = {
  children?: ReactNode;
  className?: string;
  "data-inline-notice"?: boolean;
  onClick?: () => void;
};

function find(tree: ReactNode, match: (type: unknown, props: Props) => boolean): Props | undefined {
  for (const child of Children.toArray(tree)) {
    if (!isValidElement<Props>(child)) continue;
    if (match(child.type, child.props)) return child.props;
    const result = find(child.props.children, match);
    if (result) return result;
  }
}

const account = {
  bankName: "Ngân hàng A", accountNumber: "001234", accountHolderName: "CHỦ TÀI KHOẢN",
  updatedAt: "2026-12-03T08:00:00Z",
};
const holdUntil = "2026-12-06T08:00:00Z";
const warn = "Đổi thông tin nhận tiền sẽ tạm giữ các lần chi trong 3 ngày.";

function overview(payoutAccount: CreatorPayoutOverview["payoutAccount"]): CreatorPayoutOverview {
  return {
    creatorUserId: 42, username: "creator", fullName: "Nhà sáng tạo A",
    balanceVnd: 125000, minimumPayoutVnd: 0, periodCloseDay: 8,
    hasPayoutAccount: payoutAccount !== null, reminder: null, payoutAccount, payouts: [], earnings: [],
  };
}

function render() {
  host.begin();
  return CreatorPayoutsTab();
}

async function load(data: CreatorPayoutOverview) {
  host.payouts.mockResolvedValue({ success: true, data });
  render();
  await new Promise<void>((resolve) => setImmediate(resolve));
  return render();
}

describe("creator payout holds", () => {
  beforeEach(() => {
    host.reset();
    host.payouts.mockReset();
  });

  it("shows an inline security notice and the deadline in the shared payout summary", async () => {
    const data = overview({ ...account, holdUntil });
    const tree = await load(data);
    const date = new Date(holdUntil).toLocaleString("vi-VN", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    const notice = find(tree, (_, props) => props.className === "notice");
    expect(notice?.["data-inline-notice"]).toBe(true);
    expect(Children.toArray(notice?.children).join("")).toContain(`các lần chi được tạm giữ đến ${date}.`);
    const summary = find(CreatorPayoutTables({ data }), (_, props) => props.className === "kv");
    expect(find(summary?.children, (type, props) => type === "small" && props.children === "Tạm giữ chi trả đến")).toBeDefined();
    expect(find(summary?.children, (type, props) => type === "b" && props.children === date)).toBeDefined();
  });

  it("hides the hold notice and summary field when the account has no deadline", async () => {
    const data = overview(account);
    expect(find(await load(data), (_, props) => props["data-inline-notice"] === true)).toBeUndefined();
    expect(find(CreatorPayoutTables({ data }), (_, props) => props.children === "Tạm giữ chi trả đến")).toBeUndefined();
  });

  it("nhà sáng tạo: có thẻ tóm tắt, bảng mở sẵn và không lặp số dư", async () => {
    const tree = await load(overview(account));
    expect(find(tree, (type) => type === PayoutSummary)).toBeDefined();
    expect(find(tree, (type) => type === "details")).toBeUndefined();
    expect(find(tree, (type) => type === CreatorPayoutTables)).toMatchObject({ hideSummary: true });
  });

  it.each([
    { payoutAccount: account, days: 3, label: "Sửa", shouldWarn: true },
    { payoutAccount: null, days: 3, label: "Nhập thông tin", shouldWarn: false },
    { payoutAccount: account, days: 0, label: "Sửa", shouldWarn: false },
    { payoutAccount: account, days: undefined, label: "Sửa", shouldWarn: false },
  ])("warns about $days hold days only when editing an existing account ($label)", async ({
    payoutAccount, days, label, shouldWarn,
  }) => {
    const tree = await load({ ...overview(payoutAccount), accountChangeHoldDays: days });
    const open = find(tree, (type, props) => type === "button" && Children.toArray(props.children).includes(label));
    expect(open?.onClick).toBeDefined();
    open?.onClick?.();
    const dialog = find(render(), (type) => type === Dialog);
    expect(dialog).toBeDefined();
    const warning = find(dialog?.children, (type, props) =>
      type === "p" && props.className === "sub" && Children.toArray(props.children).join("") === warn);
    expect(Boolean(warning)).toBe(shouldWarn);
  });
});

describe("creator payout load errors", () => {
  const message = "Không tải được số dư và lịch sử nhận tiền.";
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  const retryButton = (tree: ReactNode) => find(tree, (type, props) => type === "button" && props.children === "Thử lại");
  const alert = (tree: ReactNode) => find(tree, (type, props) => type === "p" && (props as { role?: string }).role === "alert");

  beforeEach(() => {
    host.reset();
    host.payouts.mockReset();
  });

  it("offers a retry when the first load fails, then shows the balance", async () => {
    host.payouts.mockResolvedValue({ success: false, message, data: null });
    render();
    await flush();
    const failed = render();
    expect(Children.toArray(alert(failed)?.children).join("")).toContain(message);
    expect(find(failed, (type) => type === CreatorPayoutTables)).toBeUndefined();

    host.payouts.mockResolvedValue({ success: true, data: overview(account) });
    retryButton(failed)?.onClick?.();
    await flush();
    const recovered = render();
    expect(alert(recovered)).toBeUndefined();
    expect(find(recovered, (type) => type === CreatorPayoutTables)).toBeDefined();
  });

  it("keeps the balance and the open form when a background reload fails", async () => {
    const tree = await load(overview(account));
    find(tree, (type, props) => type === "button" && Children.toArray(props.children).includes("Sửa"))?.onClick?.();

    // Tải lại cùng một component đang có dữ liệu, như khi có tin chốt kỳ.
    host.payouts.mockResolvedValue({ success: false, message, data: null });
    host.remount();
    render();
    await flush();
    const failed = render();

    expect(Children.toArray(alert(failed)?.children).join("")).toContain(message);
    expect(retryButton(failed)).toBeDefined();
    expect(find(failed, (type) => type === CreatorPayoutTables)).toBeDefined();
    expect(find(failed, (type) => type === Dialog)).toBeDefined();
  });
});
