import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

// Chạy state của form trong Node (dự án không dùng jsdom); effect đọc URL được thay bằng giá trị nhập tay.
const host = vi.hoisted(() => {
  const slots: unknown[] = [];
  let cursor = 0;
  return {
    activateStaff: vi.fn(),
    begin() { cursor = 0; },
    useState<T>(initial: T) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i] as T, (next: T | ((cur: T) => T)) => { slots[i] = typeof next === "function" ? (next as (cur: T) => T)(slots[i] as T) : next; }] as const;
    },
  };
});
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useState: host.useState, useEffect: () => {} }));
vi.mock("@/app/services/accountService", () => ({ accountService: { activateStaff: host.activateStaff } }));
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ backendOnline: true, backendStatusMessage: "" }) }));
vi.mock("@/app/lib/motion", () => ({ useRiseIn: () => ({ current: null }) }));

import LoginScreen from "@/app/components/shell/LoginScreen";

type Props = { children?: ReactNode; type?: string; autoComplete?: string; onChange?: (e: unknown) => void; onSubmit?: (e: unknown) => Promise<void> };
const render = () => { host.begin(); return LoginScreen({ initialMode: "activate" as "login" }); };
const flatten = (node: ReactNode): (ReactElement<Props> | string)[] =>
  Array.isArray(node) ? node.flatMap(flatten)
    : isValidElement<Props>(node) ? [node, ...flatten(node.props.children)]
      : typeof node === "string" ? [node] : [];
const find = (match: (p: Props) => boolean) => flatten(render()).filter((n): n is ReactElement<Props> => typeof n !== "string" && match(n.props));

afterEach(() => vi.unstubAllGlobals());

it("kích hoạt xong mời đăng nhập, không nhắc xác thực hai bước", async () => {
  vi.stubGlobal("window", { location: { href: "http://localhost/login", pathname: "/login", search: "", hash: "" } });
  host.activateStaff.mockResolvedValue({ success: true });
  for (const i of [0, 1]) find((p) => p.autoComplete === "new-password")[i].props.onChange!({ target: { value: "NewPass@123" } });
  find((p) => p.type === "checkbox")[0].props.onChange!({ target: { checked: true } });
  await find((p) => !!p.onSubmit)[0].props.onSubmit!({ preventDefault() {} });

  expect(host.activateStaff).toHaveBeenCalledWith(expect.objectContaining({ newPassword: "NewPass@123", commitmentAccepted: true }));
  const text = flatten(render()).filter((n) => typeof n === "string").join(" ");
  expect(text).toContain("Đã kích hoạt tài khoản. Bạn có thể đăng nhập.");
  expect(text).not.toContain("hai bước");
});
