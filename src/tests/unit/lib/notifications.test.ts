import { describe, expect, it } from "vitest";
import { staffNotificationAction, notificationQuery, notificationTarget, notificationText } from "@/app/lib/notifications";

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

describe("bé nhận huy hiệu (gửi phụ huynh)", () => {
  const badge = (payload: Record<string, unknown>) => ({
    id: 9, type: "ChildBadgeEarned", group: "children", childProfileId: 12,
    payload: JSON.stringify(payload), status: "Unread", readAt: null, createdAt: "2026-12-12T08:00:00Z",
  });
  const earned = badge({ childProfileId: 12, nickname: "Bé Bình", badgeCode: "BOOKWORM", badgeName: "Mọt sách" });

  it("nêu tên bé và tên huy hiệu", () => {
    expect(notificationText(earned)).toBe("Bé Bình vừa nhận huy hiệu “Mọt sách”");
  });

  it("thiếu tên vẫn đọc được", () => {
    expect(notificationText(badge({ childProfileId: 12 }))).toBe("Bé vừa nhận một huy hiệu mới");
  });

  it("mở trang Học tập đúng bé, tab Tổng quan", () => {
    expect(notificationTarget(earned)).toBe("roadmap");
    expect(notificationQuery(earned)).toEqual({ childId: "12" });
  });
});

it('describes minor-revision reminder and expiry notifications and routes the creator to the story', () => {
  const base = { id: 1, status: 'Unread', group: 'stories', createdAt: '2026-12-20T00:00:00Z', readAt: null } as const;
  const due = { ...base, type: 'ContentRevisionDueSoon', payload: JSON.stringify({ storyId: 7, storyTitle: 'Chú mèo', moderationItemId: 3, revisionDueAt: '2026-12-23T00:00:00Z' }) };
  const gone = { ...base, type: 'ContentRevisionExpiredUnpublished', payload: JSON.stringify({ storyId: 7, storyTitle: 'Chú mèo', moderationItemId: 3, revisionDueAt: '2026-12-23T00:00:00Z' }) };
  expect(notificationText(due)).toContain('Chú mèo');
  expect(notificationText(gone)).toContain('đã bị gỡ');
  expect(staffNotificationAction(gone, 'ContentCreator')).toEqual({ page: 'my-stories', target: 7 });
});
