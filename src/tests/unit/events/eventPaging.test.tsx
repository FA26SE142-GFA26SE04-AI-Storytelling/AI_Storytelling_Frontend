import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import EventModeratorPanel from "@/app/features/events/EventModeratorPanel";
import { loadEventPopups } from "@/app/features/events/useEventResultPopups";
import { eventService } from "@/app/services/eventService";
import { guardianService } from "@/app/services/guardianService";
import type { EventAppealDto, EventDetailDto, EventSubmissionDto } from "@/app/types/event";
import type { AppNotification } from "@/app/types/progress";

vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1, role: "Moderator" } }) }));
afterEach(() => vi.restoreAllMocks());

const detail = {
  id: 1, title: "Sự kiện", slug: "su-kien", description: "", mainCategoryId: 1, targetAgeBands: "6-8", status: "Published",
  budgetVnd: 0, tracks: [], eventStoriesCount: 0, configVersion: "ActivityBased", canManageEvent: true,
  resultsPublishedAt: "2026-11-01T00:00:00Z", resultsFinalizedAt: "2026-11-01T00:00:00Z", appealWindowEndsAt: "2026-11-02T00:00:00Z",
  awards: [{ id: 401, eventActivityId: 10, resultSource: "SubmissionScore", targetAudience: "Creator", rankOrTier: "Giải Nhất", slotIndex: 1,
    rewardType: "PhysicalGift", rewardName: "Cúp", unitValueVnd: 0, creditGrantAmount: 0, participationId: 1, winnerName: "A", status: "AppealHold" }],
} as unknown as EventDetailDto;
const appeal = (id: number, status: EventAppealDto["status"]): EventAppealDto => ({
  id, eventId: 1, participationId: id, appellantUserId: 9, reasonText: `Đơn ${id}`, kind: "Verification", status, createdAt: "2026-11-01T00:00:00Z",
});
const paging = (totalCount: number, error: string | null = null) => ({
  totalCount, page: 1, totalPages: Math.ceil(totalCount / 10), hasPrev: false, hasNext: totalCount > 10,
  loading: false, loaded: true, error, setPage: () => {}, reload: () => {},
});

describe("Phân trang bảng điều phối sự kiện", () => {
  it("tiêu đề dùng tổng thật; đơn mở nằm ở trang sau vẫn cho thu hồi giải", () => {
    const html = (openAppeals: EventAppealDto[]) => renderToStaticMarkup(
      <EventModeratorPanel detail={detail} isAdmin={false} appeals={[appeal(1, "Rejected")]} appealsPaging={paging(13)}
        openAppeals={openAppeals} summary={null} onRefresh={() => {}} />);
    expect(html([appeal(12, "Open")])).toContain("Đơn khiếu nại xác minh (13) · 1 đơn chờ xử lý");
    expect(html([appeal(12, "Open")])).toContain(">Thu hồi</button>");
    expect(html([appeal(12, "Open")])).toContain('aria-label="Trang sau"');
    expect(html([])).not.toContain(">Thu hồi</button>");
    expect(html([])).not.toContain("đơn chờ xử lý");
  });

  it("danh sách chấm điểm và bài chờ duyệt có tổng, trang và lỗi riêng", () => {
    const scoring = { ...detail, configVersion: "LegacyRoleBased", scoringMode: "Rubric", awards: [] } as unknown as EventDetailDto;
    const submission = { id: 5, eventId: 1, storyId: 7, status: "Approved" } as EventSubmissionDto;
    const html = renderToStaticMarkup(
      <EventModeratorPanel detail={scoring} isAdmin={false} appeals={[]} submissions={[submission]} submissionsPaging={paging(45)}
        summary={null} onRefresh={() => {}} />);
    expect(html).toContain("Chấm điểm bài dự thi Creator (45)");
    const failed = renderToStaticMarkup(
      <EventModeratorPanel detail={scoring} isAdmin={false} appeals={[]} appealsPaging={paging(0, "Mất mạng")}
        summary={null} onRefresh={() => {}} />);
    expect(failed).toContain("Mất mạng");
    expect(failed).toContain(">Thử lại</button>");
  });
});

describe("Pop-up kết quả sự kiện", () => {
  it("vẫn thấy tin thu hồi giải nằm sau 100 thông báo chưa đọc khác", async () => {
    const list: AppNotification[] = Array.from({ length: 130 }, (_, i) => ({
      id: 200 - i, type: i === 120 ? "EventAwardRevoked" : "SupervisionInvite", payload: '{"eventId":1}', status: "Unread", readAt: null, createdAt: "2026-12-22T00:00:00Z",
    }));
    vi.spyOn(eventService, "myResults").mockResolvedValue({ success: true, message: "", data: [] });
    const spy = vi.spyOn(guardianService, "notificationsPage").mockImplementation(async (pageIndex, { pageSize = 20 } = {}) => ({
      success: true, message: "", data: { items: list.slice((pageIndex - 1) * pageSize, pageIndex * pageSize), totalCount: 130, pageIndex, pageSize,
        totalPages: 2, hasPreviousPage: pageIndex > 1, hasNextPage: pageIndex < 2 } }));
    const popups = await loadEventPopups(new AbortController().signal);
    expect(popups.map((popup) => popup.kind)).toEqual(["revoked"]);
    expect(spy).toHaveBeenCalledWith(1, { unreadOnly: true, pageSize: 100 });
  });
});
