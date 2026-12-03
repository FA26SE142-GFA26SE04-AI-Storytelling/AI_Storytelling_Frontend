import { describe, expect, it } from "vitest";
import { notificationText } from "@/app/lib/notifications";

const holdUntil = "2026-12-06T08:00:00Z";
const accountChanged = { change: "PayoutAccountChanged", bankName: "Ngân hàng A", accountNumber: "****1234" };
const leading = "Thông tin nhận tiền vừa được đổi sang Ngân hàng A · ****1234.";
const advice = "Nếu không phải bạn, hãy liên hệ quản trị viên.";

function securityText(payload: Record<string, unknown>) {
  return notificationText({
    id: 1,
    type: "account_security_changed",
    payload: JSON.stringify(payload),
    status: "Unread",
    readAt: null,
    createdAt: "2026-12-03T08:00:00Z",
  });
}

describe("security notification text", () => {
  it("includes the hold deadline for a changed payout account", () => {
    const date = new Date(holdUntil).toLocaleString("vi-VN", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    expect(securityText({ ...accountChanged, holdUntil }))
      .toBe(`${leading} Các lần chi tạm giữ đến ${date}. ${advice}`);
  });

  it.each([accountChanged, { ...accountChanged, holdUntil: null }])(
    "omits the hold sentence when there is no deadline (%j)",
    (payload) => expect(securityText(payload)).toBe(`${leading} ${advice}`),
  );

  it("keeps the generic text for password changes", () => {
    expect(securityText({ change: "PasswordChanged" })).toBe("Bảo mật tài khoản vừa thay đổi");
  });
});
