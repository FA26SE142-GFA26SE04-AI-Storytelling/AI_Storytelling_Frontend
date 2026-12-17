import { Children, isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dialog from "@/app/components/Dialog";
import { AdminCreatorPayouts } from "@/app/features/staff/AdminCreatorPayouts";
import { formatVnd } from "@/app/services/creatorAdminService";
import type { CreatorPayoutDue } from "@/app/types/creatorAdmin";

const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  let mounted = false;

  return {
    payoutsDue: vi.fn(),
    markPaid: vi.fn(),
    begin() { cursor = 0; },
    reset() { state.length = 0; mounted = false; },
    useState<T>(initial: T) {
      const index = cursor++;
      if (index === state.length) state.push(initial);
      return [state[index] as T, (value: T | ((previous: T) => T)) => {
        state[index] = typeof value === "function" ? (value as (previous: T) => T)(state[index] as T) : value;
      }] as const;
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
  creatorAdminService: { payoutsDue: host.payoutsDue, markPaid: host.markPaid },
}));

type Props = {
  children?: ReactNode;
  className?: string;
  "data-inline-notice"?: boolean;
  disabled?: boolean;
  title?: string;
  type?: string;
  value?: string;
  onClick?: () => void;
  onChange?: (event: { target: { value: string } }) => void;
};

function find(tree: ReactNode, match: (type: unknown, props: Props) => boolean): Props | undefined {
  for (const child of Children.toArray(tree)) {
    if (!isValidElement<Props>(child)) continue;
    if (match(child.type, child.props)) return child.props;
    const result = find(child.props.children, match);
    if (result) return result;
  }
}

function render() {
  host.begin();
  return AdminCreatorPayouts();
}

function dialog(tree: ReactNode) {
  return find(tree, (type) => type === Dialog)?.children;
}

function payButton(tree: ReactNode, label: string) {
  return find(tree, (type, props) => type === "button" && Children.toArray(props.children).includes(label));
}

function input(tree: ReactNode, date = false) {
  return find(tree, (type, props) => type === "input" && (props.type === "date") === date);
}

function accountNotice(tree: ReactNode) {
  return find(tree, (_, props) => props.className?.split(" ").includes("notice") === true
    && typeof props.children === "string" && props.children.startsWith("Thông tin nhận tiền vừa thay đổi."));
}

const creator: CreatorPayoutDue = {
  creatorUserId: 42,
  username: "creator",
  fullName: "Nhà sáng tạo A",
  balanceVnd: 125000,
  hasPayoutAccount: true,
  bankName: " Ngân hàng A ",
  accountNumber: "001234",
  accountHolderName: " TÊN CHỦ TÀI KHOẢN ",
};
const transactionCode = "TX-123";
const transferredOn = "2026-01-02";
const holdUntil = "2026-12-06T08:00:00Z";
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

async function submit() {
  render();
  await settle();
  const open = payButton(render(), "Đã chi");
  expect(open?.onClick).toBeDefined();
  open?.onClick?.();

  const form = dialog(render());
  expect(form).toBeDefined();
  input(form)?.onChange?.({ target: { value: transactionCode } });
  input(form, true)?.onChange?.({ target: { value: transferredOn } });
  const confirm = payButton(dialog(render()), "Xác nhận Đã chi");
  expect(confirm?.disabled).toBe(false);
  expect(confirm?.onClick).toBeDefined();
  confirm?.onClick?.();
  await settle();
  expect(host.payoutsDue).toHaveBeenCalledTimes(2);
  return render();
}

describe("AdminCreatorPayouts", () => {
  beforeEach(() => {
    host.reset();
    vi.resetAllMocks();
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [creator] });
    host.markPaid.mockResolvedValue({ success: false, message: "Không ghi nhận được lần chi." });
  });

  it("blocks payment only for the held row and keeps its history available", async () => {
    host.payoutsDue.mockReset().mockResolvedValue({
      success: true,
      data: [{ ...creator, holdUntil }, { ...creator, creatorUserId: 43, holdUntil: null }],
    });
    render();
    await settle();
    const [held, available] = Children.toArray(find(render(), (type) => type === "tbody")?.children);
    expect(find(held, (_, props) => props.className === "pill wait")?.children)
      .toEqual(["Chờ xác minh đến ", expect.any(String)]);
    expect(payButton(held, "Đã chi")?.disabled).toBe(true);
    expect(payButton(held, "Đã chi")?.title).toContain("Creator vừa đổi thông tin nhận tiền");
    expect(payButton(held, "Lịch sử")?.onClick).toBeDefined();
    expect(payButton(held, "Lịch sử")?.disabled).toBeFalsy();
    expect(payButton(available, "Đã chi")?.disabled).toBe(false);
    payButton(available, "Đã chi")?.onClick?.();
    expect(dialog(render())).toBeDefined();
  });

  it("keeps payment available for older responses without holdUntil", async () => {
    render();
    await settle();
    const tree = render();
    expect(find(tree, (_, props) => props.className === "pill wait")).toBeUndefined();
    expect(payButton(tree, "Đã chi")?.disabled).toBe(false);
  });

  it("closes the payment dialog when the refreshed row is held", async () => {
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [{ ...creator, holdUntil }] });
    expect(dialog(await submit())).toBeUndefined();
  });

  it("sends the displayed bank details verbatim when marking a payout paid", async () => {
    host.markPaid.mockResolvedValueOnce({ success: true });
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [] });

    expect(dialog(await submit())).toBeUndefined();
    expect(host.markPaid).toHaveBeenCalledWith(creator.creatorUserId, {
      amountVnd: creator.balanceVnd,
      bankTransactionCode: transactionCode,
      transferredOn,
      expectedBankName: creator.bankName,
      expectedAccountNumber: creator.accountNumber,
      expectedAccountHolderName: creator.accountHolderName,
    });
  });

  it("shows the new account and keeps the transfer fields after a failed payout", async () => {
    const accountNumber = "009876";
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [{ ...creator, accountNumber }] });

    const form = dialog(await submit());
    expect(form).toBeDefined();
    expect(find(form, (type, props) => type === "b" && props.children === accountNumber)).toBeDefined();
    expect(accountNotice(form)?.["data-inline-notice"]).toBe(true);
    expect(input(form)?.value).toBe(transactionCode);
    expect(input(form, true)?.value).toBe(transferredOn);
  });

  it("closes the dialog if the creator is no longer due a payout", async () => {
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [] });

    expect(dialog(await submit())).toBeUndefined();
  });

  it("lists a creator without payout details but blocks payment and keeps history", async () => {
    const missing: CreatorPayoutDue = {
      ...creator, creatorUserId: 44, balanceVnd: 7169, hasPayoutAccount: false,
      bankName: null, accountNumber: null, accountHolderName: null, holdUntil: null,
    };
    host.payoutsDue.mockReset().mockResolvedValue({ success: true, data: [{ ...creator, balanceVnd: 945 }, missing] });
    render();
    await settle();
    const tree = render();
    const [, row] = Children.toArray(find(tree, (type) => type === "tbody")?.children);
    expect(find(row, (_, props) => props.className === "pill wait")?.children).toBe("Chưa có thông tin nhận tiền");
    expect(payButton(row, "Đã chi")?.disabled).toBe(true);
    expect(payButton(row, "Đã chi")?.title)
      .toBe("Nhà sáng tạo chưa nhập thông tin nhận tiền; hệ thống đã nhắc họ bổ sung khi chốt kỳ.");
    expect(payButton(row, "Lịch sử")?.disabled).toBeFalsy();
    for (const label of ["Ngân hàng", "Số tài khoản", "Chủ tài khoản"]) {
      expect(find(row, (type, props) => type === "td" && (props as { "data-label"?: string })["data-label"] === label)?.children)
        .toBe("—");
    }
    const summary = find(tree, (type, props) => type === "span" && props.className === "sub")?.children;
    expect(summary).toBe(`1 nhà sáng tạo có thể chi · tổng ${formatVnd(945)} · 1 chờ bổ sung thông tin nhận tiền (${formatVnd(7169)})`);
  });

  it("summarises only the payable part when every creator has payout details", async () => {
    render();
    await settle();
    expect(find(render(), (type, props) => type === "span" && props.className === "sub")?.children)
      .toBe(`1 nhà sáng tạo có thể chi · tổng ${formatVnd(creator.balanceVnd)}`);
  });

  it("closes the payment dialog when the refreshed row has lost its payout details", async () => {
    host.payoutsDue.mockResolvedValueOnce({
      success: true,
      data: [{ ...creator, hasPayoutAccount: false, bankName: null, accountNumber: null, accountHolderName: null }],
    });
    expect(dialog(await submit())).toBeUndefined();
  });

  it("shows the refreshed balance without an account notice when the account is unchanged", async () => {
    const balanceVnd = 150000;
    host.payoutsDue.mockResolvedValueOnce({ success: true, data: [{ ...creator, balanceVnd }] });

    const form = dialog(await submit());
    expect(form).toBeDefined();
    expect(find(form, (type, props) => type === "b" && props.children === formatVnd(balanceVnd))).toBeDefined();
    expect(accountNotice(form)).toBeUndefined();
  });
});
