import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import AdminOverview from "@/app/features/staff/AdminOverview";

const todo = { pendingApplications: 1, pendingParentIncome: 1, mismatchedPayments: 1, openReconciliations: 1, payoutsDue: 1, pendingInvites: 1, pendingBadges: 1 };

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useEffect: () => undefined,
  useState: (initial: unknown) => [initial, () => undefined],
}));
vi.mock("@/app/lib/motion", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/lib/motion")>(),
  useRiseIn: () => null,
}));
vi.mock("@/app/features/staff/AdminSystem", () => ({ Payer: () => null, PayPill: () => null }));
vi.mock("@/app/features/staff/adminTodo", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/features/staff/adminTodo")>(),
  useAdminTodo: () => todo,
}));
vi.mock("@/app/features/staff/staffAccess", () => ({
  useAccessReady: () => true,
  useAccessLookup: () => () => ({ state: "Allowed" }),
}));

type Node = ReactElement<{ children?: ReactNode; onClick?: () => void }>;
const text = (node: ReactNode): string => Children.toArray(node)
  .map((c) => (isValidElement<{ children?: ReactNode }>(c) ? text(c.props.children) : String(c))).join("");
const buttons = (node: ReactNode): Node[] => Children.toArray(node).flatMap((c) => {
  if (!isValidElement(c)) return [];
  const el = c as Node;
  return el.type === "button" ? [el] : buttons(el.props.children);
});
const click = (tree: ReactNode, label: string) => {
  const found = buttons(tree).filter((b) => text(b.props.children).includes(label));
  expect(found).toHaveLength(1);
  found[0].props.onClick?.();
};

const go = vi.fn();
const screens: [string, () => ReactNode][] = [
  ["Tổng quan", () => AdminOverview({ go, target: null })],
];

beforeEach(() => go.mockClear());

it.each(screens)("%s: việc nằm ở tab phụ thì mở đúng tab đó", (_, render) => {
  click(render(), "Giao dịch chờ áp gói");
  expect(go).toHaveBeenLastCalledWith("payments", null, { tab: "rec" });
  click(render(), "Đơn nhận thu nhập của phụ huynh chờ duyệt");
  expect(go).toHaveBeenLastCalledWith("creators", null, { kind: "parents" });
  click(render(), "Tác giả đến hạn chi trả");
  expect(go).toHaveBeenLastCalledWith("creators", null, { tab: "payouts" });
});

it.each(screens)("%s: việc nằm ở tab mặc định thì chỉ mở trang", (_, render) => {
  click(render(), "Giao dịch sai số tiền");
  expect(go).toHaveBeenLastCalledWith("payments");
  click(render(), "Đơn đăng ký Creator chờ duyệt");
  expect(go).toHaveBeenLastCalledWith("creators");
});
