import type { WorkspaceId } from "@/app/components/shell/nav";
import type { AppNotification } from "@/app/types/progress";

/**
 * Luồng 1 Phụ lục A — thông báo trong app.
 * Chuẩn hóa tên loại thông báo từ backend:
 * mọi chỗ so sánh đều đi qua `notificationKey`.
 */
export const notificationKey = (type: string) => type.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** Theo enum NotificationType của backend. Các loại giám sát cũ không còn được tạo mới nhưng giữ chữ để thông báo cũ vẫn đọc được. */
const TEXT: Record<string, string> = {
  supervision_invite: "Bạn được mời cùng giám sát một bé",
  supervision_invite_result: "Lời mời giám sát đã được trả lời",
  supervision_revoked: "Bạn đã bị gỡ khỏi hồ sơ một bé",
  permission_request: "Có yêu cầu cấp thêm quyền",
  permission_request_result: "Yêu cầu cấp quyền đã được xử lý",
  ownership_transfer_request: "Có đề nghị chuyển quyền quản lý chính",
  ownership_transfer_result: "Đề nghị chuyển quyền đã được xử lý",
  account_security_changed: "Bảo mật tài khoản vừa thay đổi",
  admin_role_changed: "Quyền quản trị của bạn vừa thay đổi",
  staff_invite: "Bạn được mời làm thành viên vận hành",
  story_summary_sent: "Bé vừa gửi tóm tắt sau khi đọc truyện",
  story_moderation_result: "Truyện đã được kiểm duyệt an toàn",
  content_revision_due_soon: "Truyện của bạn sắp hết hạn sửa",
  content_revision_expired_unpublished: "Truyện của bạn đã bị gỡ vì quá hạn sửa",
  content_moderation_result: "Nội dung đã được kiểm duyệt",
  story_archived_by_moderation: "Một truyện đã bị lưu trữ sau kiểm duyệt",
  roadmap_story_added: "Có truyện mới trong lộ trình của con",
  roadmap_story_removed: "Một truyện đã được gỡ khỏi lộ trình",
  roadmap_completed: "Con đã đọc hết truyện trong lộ trình",
  content_reported: "Có báo cáo nội dung mới chờ bạn xử lý",
  content_report_resolved: "Báo cáo nội dung đã được xử lý",
  badge_approval_requested: "Có huy hiệu mới chờ bạn duyệt",
  badge_approval_decided: "Huy hiệu bạn gửi đã được xử lý",
  content_report_escalated: "Một báo cáo nội dung được chuyển lên quản trị viên",
  community_library_reviewed: "Truyện nộp thư viện cộng đồng đã được duyệt",
  creator_content_flagged: "Nội dung bạn tạo vừa bị gắn cờ",
  creator_content_reported: "Truyện của bạn vừa bị báo cáo, đang chờ kiểm duyệt",
  moderation_sla_warning: "Có mục kiểm duyệt sắp quá hạn xử lý",
  roadmap_template_review_requested: "Có lộ trình mẫu mới chờ bạn duyệt",
  payment_confirmed: "Thanh toán thành công, gói đã được áp",
  event_award_approved: "Bạn đã trúng giải sự kiện",
  event_ended: "Sự kiện bạn tham gia đã khép lại",
  event_result_published: "Kết quả sự kiện đã được công bố",
  event_award_revoked: "Một suất giải thưởng của bạn đã bị thu hồi",
  event_appeal_accepted: "Đơn khiếu nại sự kiện của bạn đã được chấp nhận",
  subscription_expiring: "Gói của bạn sắp hết hạn, hãy gia hạn để không gián đoạn",
  creator_application_approved: "Đơn nhà sáng tạo đã được duyệt",
  creator_application_rejected: "Đơn nhà sáng tạo bị từ chối",
  creator_tier_changed: "Cấp nhà sáng tạo của bạn vừa thay đổi",
  creator_payout_paid: "Bạn vừa được chi trả thu nhập",
  creator_payout_cancelled: "Một lần chi trả đã bị huỷ, số dư được cộng lại",
  creator_period_earning_credited: "Thu nhập kỳ vừa chốt đã được cộng vào số dư",
  creator_earning_period_closed: "Một kỳ thu nhập nhà sáng tạo vừa được chốt",
  parent_income_enrollment_required: "Tính năng chia sẻ truyện lên cộng đồng đã ngừng, bạn không cần đăng ký nữa",
  parent_income_approved: "Bạn đã được duyệt nhận thu nhập",
  parent_income_rejected: "Đơn nhận thu nhập chưa được duyệt",
  parent_income_suspended: "Thu nhập từ truyện chia sẻ đang tạm dừng",
  parent_income_resumed: "Bạn được tính thu nhập trở lại",
  creator_payout_account_required: "Hãy bổ sung thông tin nhận tiền để được chi trả",
  story_credit_released: "Lượt AI giữ cho một truyện bỏ dở đã được trả lại",
  credit_adjusted: "Quản trị viên vừa điều chỉnh lượt tạo truyện AI của bạn",
  story_rating_published: "Truyện của bạn vừa có đánh giá mới từ phụ huynh",
  story_rating_moderated: "Đánh giá của bạn đã được kiểm duyệt",
  child_aged_up: "Bé vừa lên tuổi mới, hồ sơ đã được cập nhật",
  child_badge_earned: "Bé vừa nhận một huy hiệu mới",
  child_age_range_exceeded: "Bé đã quá 10 tuổi, hồ sơ tiếp tục dùng nội dung của tuổi 10",
};

const ARCHIVED_REASON_LABELS: Record<string, string> = {
  safetyconcern: "vi phạm an toàn nội dung",
  copyright: "vi phạm bản quyền",
  inappropriate: "nội dung không phù hợp",
  supervisorpreference: "theo yêu cầu quản lý",
};

/** Nhãn tiếng Việt dễ hiểu cho enum ArchivedReason từ backend. */
export function archivedReasonLabel(raw?: string | null): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
  return ARCHIVED_REASON_LABELS[normalized] ?? null;
}

function parsePayload(payload: string | null | undefined): Record<string, unknown> | null {
  if (!payload) return null;
  try {
    const parsed: unknown = JSON.parse(payload);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function payloadId(n: AppNotification, field: string): number | null {
  const id = parsePayload(n.payload)?.[field];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
}

function payloadString(n: AppNotification, field: string): string | null {
  const value = parsePayload(n.payload)?.[field];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Lấy `storyId` từ payload thông báo nếu có và hợp lệ. */
export const notificationStoryId = (n: AppNotification) => payloadId(n, "storyId");

/** Lấy `eventId` từ payload thông báo sự kiện (Backend gửi kèm mọi loại event_*). */
export const notificationEventId = (n: AppNotification) => payloadId(n, "eventId");

/** Bé liên quan: trường `childProfileId` của thông báo, không có thì lấy trong payload (bé lên tuổi). */
export const notificationChildId = (n: AppNotification) =>
  n.childProfileId && n.childProfileId > 0 ? n.childProfileId : payloadId(n, "childProfileId");

/** Thông báo tiền của tác giả: chi trả, cộng số dư, nhắc thông tin nhận tiền, đơn nhận thu nhập của phụ huynh (thông báo cũ). */
const isEarningKey = (key: string) =>
  key.startsWith("creator_payout_") || key.startsWith("parent_income_") || key === "creator_period_earning_credited";

const SHARE_ITEM_TYPES = new Set(["PublicStoryReview", "PublicStoryRemoval", "ContentReport"]);

/** Thông báo cũ về bản phụ huynh từng chia sẻ lên cộng đồng (tính năng đã ngừng), khác truyện riêng của gia đình. */
const isOldShareNotice = (n: AppNotification) => {
  const key = notificationKey(n.type);
  return key.startsWith("creator_content_") || key.startsWith("content_revision_")
    || (key === "content_moderation_result" && SHARE_ITEM_TYPES.has(payloadString(n, "itemType") ?? ""));
};

/** Query mở đúng bé và đúng tab ở Hồ sơ bé / Học tập (khu phụ huynh); null = chỉ mở trang. */
export function notificationQuery(n: AppNotification): Record<string, string> | null {
  const target = notificationTarget(n);
  const childId = notificationChildId(n);
  if (!childId || (target !== "children" && target !== "roadmap")) return null;
  const key = notificationKey(n.type);
  const tab = key === "story_summary_sent" ? "results" : key.startsWith("roadmap_") ? "roadmap" : null;
  return tab ? { childId: String(childId), tab } : { childId: String(childId) };
}

const storyTitleOf = (p: Record<string, unknown> | null): string => {
  if (!p) return "";
  if (typeof p.storyTitle === "string" && p.storyTitle.trim()) return p.storyTitle.trim();
  if (typeof p.title === "string" && p.title.trim()) return p.title.trim();
  return "";
};

const childName = (p: Record<string, unknown>) => (typeof p.nickname === "string" && p.nickname.trim() ? p.nickname.trim() : "Bé");

const vnd = (value: unknown) => (typeof value === "number" ? `${value.toLocaleString("vi-VN")} đ` : "");
/** "2026-12-01" → "01/12/2026"; tách chuỗi để không lệch múi giờ. Sai định dạng trả null. */
const dayVn = (value: unknown) => {
  const m = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
};

const PERIOD_PAYOUT_SUFFIX: Record<string, (p: Record<string, unknown>) => string> = {
  Due: () => " Quản trị viên sẽ chuyển khoản cho bạn.",
  BelowMinimum: (p) => ` Chưa đủ mức chi tối thiểu ${vnd(p.minimumPayoutVnd)}, số dư được cộng dồn sang kỳ sau.`,
  MissingPayoutAccount: () => " Bạn chưa có thông tin nhận tiền, hãy cập nhật để được chi trả.",
};

const quoted = (value: unknown) => (typeof value === "string" && value.trim() ? ` “${value.trim()}”` : "");

/** Câu chi tiết cho các thông báo có payload (Luồng 2, Luồng 5); trả null thì dùng câu chung. */
function detailedText(key: string, p: Record<string, unknown>): string | null {
  const storyTitle = storyTitleOf(p);
  const titleQuoted = storyTitle ? ` “${storyTitle}”` : "";
  switch (key) {
    case "account_security_changed": {
      if (p.change !== "PayoutAccountChanged" || typeof p.bankName !== "string" || typeof p.accountNumber !== "string") return null;
      const deadline = typeof p.holdUntil === "string" && p.holdUntil ? new Date(p.holdUntil) : null;
      const holdText = deadline && Number.isFinite(deadline.getTime())
        ? ` Các lần chi tạm giữ đến ${deadline.toLocaleString("vi-VN", {
          day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
        })}.`
        : "";
      return `Thông tin nhận tiền vừa được đổi sang ${p.bankName} · ${p.accountNumber}.${holdText} Nếu không phải bạn, hãy liên hệ quản trị viên.`;
    }
    case "roadmap_template_review_requested":
      return `Lộ trình${quoted(p.roadmapName)} đang chờ bạn duyệt`;
    case "badge_approval_requested":
      return `Huy hiệu${quoted(p.name)} đang chờ bạn duyệt`;
    case "badge_approval_decided":
      return p.approved === true
        ? `Huy hiệu${quoted(p.name)} đã được duyệt, bé đạt điều kiện sẽ bắt đầu nhận`
        // Bỏ dấu câu cuối lý do để không thành "xoá.. Hãy sửa".
        : `Huy hiệu${quoted(p.name)} bị từ chối${typeof p.reason === "string" && p.reason.trim() ? `: ${p.reason.trim().replace(/[.!?。…\s]+$/u, "")}` : ""}. Hãy sửa rồi gửi lại`;
    case "public_story_review_requested":
      return `Truyện${quoted(p.storyTitle)} ${p.isResubmission === true ? "được gửi duyệt lại" : "đang chờ bạn duyệt"}`;
    case "child_aged_up":
      return `${childName(p)} vừa tròn ${typeof p.age === "number" ? `${p.age} tuổi` : "tuổi mới"}.${p.ageBandChanged === true ? " Nhóm tuổi đã đổi, bạn nên xem lại chủ đề chặn và chế độ đọc của bé." : ""}`;
    case "child_badge_earned":
      return typeof p.badgeName === "string" && p.badgeName.trim()
        ? `${childName(p)} vừa nhận huy hiệu${quoted(p.badgeName)}`
        : `${childName(p)} vừa nhận một huy hiệu mới`;
    case "child_age_range_exceeded":
      return `${childName(p)} đã quá 10 tuổi. Hồ sơ vẫn dùng nội dung của tuổi 10, bạn nên xem lại cài đặt cho bé.`;
    case "creator_tier_changed":
      if (p.tier === "Partner") return "Chúc mừng! Bạn đã lên nhà sáng tạo đối tác";
      if (p.reason === "revoked_by_admin") return "Quản trị viên đã thu hồi cấp nhà sáng tạo đối tác của bạn";
      if (p.reason === "story_removed_for_violation") return "Bạn mất cấp nhà sáng tạo đối tác vì có truyện bị gỡ do vi phạm";
      return "Bạn đã về cấp nhà sáng tạo thường vì chưa đạt tiêu chí đối tác 2 tháng liên tiếp";
    case "creator_payout_paid":
      return p.amountVnd != null ? `Bạn vừa được chi trả ${vnd(p.amountVnd)}` : null;
    case "creator_payout_cancelled":
      return p.amountVnd != null ? `Lần chi ${vnd(p.amountVnd)} đã bị huỷ, số dư được cộng lại` : null;
    case "creator_period_earning_credited": {
      const start = dayVn(p.periodStart);
      const end = dayVn(p.periodEnd);
      if (!start || !end || typeof p.amountVnd !== "number") return null;
      const suffix = typeof p.payoutStatus === "string" ? PERIOD_PAYOUT_SUFFIX[p.payoutStatus]?.(p) ?? "" : "";
      return `Thu nhập kỳ ${start}–${end} đã vào số dư: +${vnd(p.amountVnd)}. Số dư hiện tại ${vnd(p.balanceVnd)}.${suffix}`;
    }
    case "creator_earning_period_closed": {
      const start = dayVn(p.periodStart);
      const end = dayVn(p.periodEnd);
      if (!start || !end || typeof p.distributedVnd !== "number") return null;
      const name = typeof p.closedByName === "string" ? p.closedByName.trim() : "";
      const who = p.closedBy === "Auto" || !name ? "tự động" : name;
      const due = typeof p.dueCreators === "number" && p.dueCreators > 0
        ? `${p.dueCreators} nhà sáng tạo chờ chi, tổng ${vnd(p.dueTotalVnd)}.`
        : "Không có nhà sáng tạo nào cần chi.";
      const missing = typeof p.missingAccountCreators === "number" && p.missingAccountCreators > 0
        ? ` ${p.missingAccountCreators} nhà sáng tạo chưa có thông tin nhận tiền (${vnd(p.missingAccountTotalVnd)}).`
        : "";
      return `Đã chốt kỳ ${start}–${end} (${who}): chia ${vnd(p.distributedVnd)} cho ${p.creditedCreators} nhà sáng tạo. ${due}${missing}`;
    }
    case "creator_payout_account_required": {
      const start = dayVn(p.periodStart);
      const end = dayVn(p.periodEnd);
      if (!start || !end || typeof p.balanceVnd !== "number") return null;
      return `Kỳ ${start}–${end} đã chốt. Bạn đang có ${vnd(p.balanceVnd)} chờ chi nhưng chưa có thông tin nhận tiền. Hãy nhập ngân hàng, số tài khoản và tên chủ tài khoản ngay để được chi trả.`;
    }
    case "story_credit_released":
      return `Đã trả lại ${typeof p.credits === "number" ? p.credits : 1} lượt AI của truyện${quoted(p.title ?? p.storyTitle)} vì bị bỏ dở; làm tiếp truyện sẽ giữ lại lượt`;
    case "credit_adjusted": {
      if (typeof p.amount !== "number" || p.amount === 0) return null;
      const change = p.amount > 0 ? `cấp thêm ${p.amount} lượt tạo truyện AI cho bạn` : `trừ ${-p.amount} lượt tạo truyện AI của bạn`;
      const left = typeof p.totalRemaining === "number" ? ` Sau điều chỉnh còn ${p.totalRemaining} lượt.` : "";
      const reason = typeof p.reason === "string" && p.reason.trim() ? ` Lý do: ${p.reason.trim()}` : "";
      return `Quản trị viên đã ${change}.${left}${reason}`;
    }
    case "story_rating_published":
      return typeof p.rating === "number"
        ? `Truyện${titleQuoted || " của bạn"} vừa nhận đánh giá ${p.rating} sao từ phụ huynh`
        : storyTitle
          ? `Truyện${titleQuoted} vừa có đánh giá mới từ phụ huynh`
          : null;
    case "story_rating_moderated":
      if (p.decision === "Hidden") return `Đánh giá của bạn đã bị ẩn${typeof p.reason === "string" && p.reason.trim() ? `. Lý do: ${p.reason.trim()}` : ""}`;
      return p.decision === "Approved" ? "Đánh giá của bạn đã được duyệt và đang hiển thị" : null;
    case "event_ended":
      return `Sự kiện${quoted(p.eventTitle)} đã khép lại! Kết quả sẽ sớm được công bố`;
    case "event_result_published":
      return `Kết quả sự kiện${quoted(p.eventTitle)} đã được công bố`;
    case "event_award_revoked":
      return `Suất giải thưởng của sự kiện${quoted(p.eventTitle)} đã bị thu hồi${typeof p.reason === "string" && p.reason.trim() ? `. Lý do: ${p.reason.trim()}` : ""}`;
    case "event_appeal_accepted":
      return `Khiếu nại của bạn tại sự kiện${quoted(p.eventTitle)} đã được chấp nhận${typeof p.resolutionNote === "string" && p.resolutionNote.trim() ? `: ${p.resolutionNote.trim()}` : ""}`;
    case "content_revision_due_soon": {
      const due = typeof p.revisionDueAt === "string" && Number.isFinite(Date.parse(p.revisionDueAt))
        ? new Date(p.revisionDueAt).toLocaleDateString("vi-VN") : "";
      return `Truyện${titleQuoted || " của bạn"} sắp hết hạn sửa${due ? ` (hạn ${due})` : ""}, hãy gửi lại bản sửa`;
    }
    case "content_revision_expired_unpublished":
      return `Truyện${titleQuoted || " của bạn"} đã bị gỡ khỏi thư viện vì quá hạn sửa`;
    case "content_moderation_result": {
      const itemType = typeof p.itemType === "string" ? p.itemType : "";
      const decision = typeof p.decision === "string" ? p.decision.trim().toLowerCase() : "";
      if (itemType === "ContentReport") {
        if (decision === "dismissed") return `Báo cáo về truyện${titleQuoted || " của bạn"} đã được xem xét: không vi phạm`;
        if (decision === "changes_requested") return `Truyện${titleQuoted || " của bạn"} bị báo cáo và cần chỉnh sửa theo kiểm duyệt viên`;
      }
      if (itemType === "PublicStoryRemoval") {
        if (decision === "approved") return `Yêu cầu gỡ truyện${titleQuoted || " của bạn"} đã được chấp thuận`;
        if (decision === "rejected") return `Yêu cầu gỡ truyện${titleQuoted || " của bạn"} đã bị từ chối`;
      }
      if (itemType === "PublicStoryReview" || decision === "approved" || decision === "rejected" || decision === "changes_requested") {
        if (decision === "approved") return `Truyện${titleQuoted || " của bạn"} đã được phê duyệt công khai`;
        if (decision === "rejected") return `Truyện${titleQuoted || " của bạn"} đã bị từ chối duyệt`;
        if (decision === "changes_requested") return `Truyện${titleQuoted || " của bạn"} cần chỉnh sửa theo góp ý kiểm duyệt`;
      }
      if (itemType === "GrayZoneStory" || decision === "clear" || decision === "block") {
        if (decision === "clear") return `Truyện${titleQuoted || " của bạn"} đã qua kiểm duyệt vùng xám`;
        if (decision === "block") return `Truyện${titleQuoted || " của bạn"} đã bị chặn sau kiểm duyệt vùng xám`;
      }
      return storyTitle ? `Truyện${titleQuoted} đã có kết quả kiểm duyệt` : null;
    }
    case "content_reported":
      return storyTitle ? `Truyện${titleQuoted} vừa bị báo cáo, đang chờ bạn xử lý` : null;
    case "creator_content_reported":
      return `Truyện${titleQuoted || " của bạn"} vừa bị báo cáo và đang chờ kiểm duyệt viên xem xét`;
    case "creator_content_flagged":
    case "story_archived_by_moderation": {
      const reasonText = archivedReasonLabel(typeof p.reason === "string" ? p.reason : null);
      const prefix = storyTitle ? `Truyện${titleQuoted}` : "Truyện của bạn";
      return reasonText ? `${prefix} đã bị gỡ (${reasonText})` : `${prefix} đã bị gỡ sau kiểm duyệt`;
    }
    case "content_report_resolved":
      return storyTitle ? `Báo cáo về truyện${titleQuoted} đã được xử lý` : null;
    default:
      return null;
  }
}

export const notificationText = (n: AppNotification) => {
  const key = notificationKey(n.type);
  const p = parsePayload(n.payload);
  if (p) {
    const text = detailedText(key, p);
    if (text) return text;
  }
  return TEXT[key] ?? "Bạn có thông báo mới";
};

/** Backend dùng trạng thái `Unread` / `Read`. */
export const isUnread = (n: AppNotification) => !n.readAt && n.status.toLowerCase() !== "read";

const CREATOR_STORY_NOTIFICATION_KEYS = new Set([
  "content_revision_due_soon",
  "content_revision_expired_unpublished",
  "content_moderation_result",
  "creator_content_flagged",
  "story_archived_by_moderation",
  "story_rating_published",
  "story_credit_released",
]);

/** Thông báo về tài khoản của chính nhân viên: mở trang Thông tin cá nhân (mọi vai trò đều có). */
const STAFF_ACCOUNT_NOTIFICATION_KEYS = new Set([
  "staff_invite",
  "admin_role_changed",
  "account_security_changed",
  "creator_application_approved",
  "creator_application_rejected",
]);

/** Đích điều hướng khi nhấn thông báo ở khu vực Staff / ContentCreator; page là id trong PAGES của StaffApp theo vai trò. */
export function staffNotificationAction(
  n: AppNotification,
  role?: string | null,
): { page: string; target?: number | null; eventId?: number; query?: Record<string, string | number> } | null {
  const key = notificationKey(n.type);
  if (key === "roadmap_template_review_requested") return { page: "templates" };
  if (key === "badge_approval_requested" || key === "badge_approval_decided") {
    const badgeId = payloadId(n, "badgeId");
    return badgeId ? { page: "badges", query: { badgeId } } : { page: "badges" };
  }
  if (key.startsWith("event_")) {
    const eventId = notificationEventId(n);
    return eventId ? { page: "events", eventId } : { page: "events" };
  }
  if (STAFF_ACCOUNT_NOTIFICATION_KEYS.has(key)) return { page: "account" };
  const payout = key.startsWith("creator_payout_") || key === "creator_tier_changed";
  // Mục sắp quá hạn: hàng đợi tự chọn lại mục theo ?itemId=.
  const itemId = payloadId(n, "itemId");
  const slaQueue = itemId ? { page: "queue", query: { itemId } } : { page: "queue" };
  if (role === "Administrator") {
    // Hàng đợi dự phòng của Admin nhận các mục bị chuyển lên hoặc sắp quá hạn.
    if (key === "moderation_sla_warning") return slaQueue;
    if (key === "content_report_escalated") return { page: "queue" };
    // Kỳ vừa chốt: mở thẳng tab Chi trả để chi tiền.
    if (key === "creator_earning_period_closed") return { page: "creators", query: { tab: "payouts" } };
    if (payout) return { page: "creators" };
  }
  if (role === "Moderator") {
    if (key === "moderation_sla_warning" || key === "public_story_review_requested") return slaQueue;
    if (key.startsWith("content_report")) {
      // Mở thẳng hồ sơ của báo cáo; thiếu mã hồ sơ thì chỉ mở trang.
      const reportItemId = payloadId(n, "moderationItemId");
      return reportItemId ? { page: "content-reports", query: { itemId: reportItemId } } : { page: "content-reports" };
    }
  }
  if (role === "ContentCreator") {
    // Mọi thông báo liên quan báo cáo nội dung mở tab Báo cáo nội dung của Creator.
    if (key === "creator_content_reported" || key === "creator_content_flagged"
      || (key === "content_moderation_result" && payloadString(n, "itemType") === "ContentReport")) {
      const reportId = payloadId(n, "contentReportId");
      return reportId ? { page: "content-reports", query: { reportId } } : { page: "content-reports" };
    }
    if (CREATOR_STORY_NOTIFICATION_KEYS.has(key) || key === "community_library_reviewed") {
      const storyId = notificationStoryId(n);
      return storyId !== null ? { page: "my-stories", target: storyId } : { page: "my-stories" };
    }
    // Chi trả mở thẳng tab Nhận tiền của Thống kê; đổi cấp thì mở Tổng quan.
    if (isEarningKey(key)) return { page: "stats", query: { tab: "payouts" } };
    if (payout) return { page: "stats" };
    if (key === "payment_confirmed" || key === "subscription_expiring") return { page: "account-plan" };
  }
  return null;
}

/** Màn mở khi bấm vào thông báo (khu phụ huynh). Nhóm theo `NotificationGroups` và loại thông báo của backend. */
export function notificationTarget(n: AppNotification): WorkspaceId | null {
  const key = notificationKey(n.type);
  if (key.startsWith("event_")) return "events";
  // Huy hiệu của bé xem ở Học tập › Tổng quan.
  if (key.startsWith("roadmap_") || key === "story_summary_sent" || key === "child_badge_earned") return "roadmap";
  // Số dư còn lại xem ở thẻ Số dư thu nhập trong Thông tin cá nhân.
  if (isEarningKey(key)) return "account";
  if (key === "story_archived_by_moderation" || key === "content_moderation_result" || isOldShareNotice(n)) return "created";
  if (key === "payment_confirmed" || key === "subscription_expiring" || key === "story_credit_released" || key === "credit_adjusted") return "account-payment";
  if (key.startsWith("child_")) return "children";
  if (key.startsWith("story_rating_") || key.startsWith("content_report")) return "library";
  switch (n.group) {
    case "supervisors":
    case "children": return "children";
    case "stories": return "library";
    case "account": return "account";
    default: return null;
  }
}

/** Truyện cần chọn sẵn khi thông báo mở Truyện của tôi; null = chỉ mở trang. Bản từng chia sẻ không có trong danh sách đó. */
export const createdStoryTarget = (n: AppNotification): number | null =>
  notificationTarget(n) === "created" && !isOldShareNotice(n) ? notificationStoryId(n) : null;
