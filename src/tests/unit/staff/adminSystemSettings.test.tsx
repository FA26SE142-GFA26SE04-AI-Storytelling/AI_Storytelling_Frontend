import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GroupScope, SettingList, filterSettings, operationalNav, splitDescription } from "@/app/features/staff/AdminSystemSettings";
import { HistoryTable, SystemSettingEditDialog, settingDraft } from "@/app/features/staff/SystemSettingDialogs";
import { SystemSettingsNav, resolveGroup } from "@/app/features/staff/SystemSettingsNav";
import { canOpenPage } from "@/app/features/staff/staffPageAccess";
import { auditActionLabel, auditEntityLabel } from "@/app/lib/auditLabels";
import { systemSettingService, type SystemSetting } from "@/app/services/systemSettingService";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/app/services/apiClient", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/apiClient")>(),
  apiRequest: request,
}));

const claim: SystemSetting = {
  key: "Moderation_ClaimTimeoutHours", group: "Moderation", groupLabel: "Hàng đợi kiểm duyệt", name: "Thời gian giữ mục đã nhận",
  description: "Quá thời gian thì mục tự trả về hàng đợi. Hiện tại: giữ được 2 giờ.", usedFor: "Nhận và xử lý mục trong hàng đợi",
  affectedRoles: [{ code: "MODERATOR", name: "Kiểm duyệt viên" }], dataType: "Integer", unit: "giờ",
  value: 2, defaultValue: 2, min: 1, max: 24, version: 1, historyCount: 1, updatedAt: "2026-12-25T01:00:00Z", updatedByName: null,
};
const appeal: SystemSetting = {
  ...claim, key: "Event_AppealWindowHours", group: "Event", groupLabel: "Sự kiện", name: "Hạn khiếu nại sự kiện", usedFor: "Khiếu nại kết quả",
  description: "Thời gian được gửi khiếu nại.", affectedRoles: [{ code: "USER", name: "Phụ huynh" }],
  value: 72, defaultValue: 48, max: 168, version: 3, historyCount: 3, updatedByName: "Admin Lan",
};
const noop = () => {};

describe("systemSettingService", () => {
  beforeEach(() => { request.mockReset(); });

  it("calls the three admin endpoints with the version being edited", () => {
    void systemSettingService.list();
    void systemSettingService.update(claim.key, { value: 4, version: 1, reason: "Thêm thời gian" });
    void systemSettingService.history(claim.key, 2);
    const calls = request.mock.calls.map(([path, , opts]) => [path, opts?.method ?? "GET", opts?.body]);
    expect(calls).toEqual([
      ["/admin/system-settings", "GET", undefined],
      ["/admin/system-settings/Moderation_ClaimTimeoutHours", "PUT", { value: 4, version: 1, reason: "Thêm thời gian" }],
      ["/admin/system-settings/Moderation_ClaimTimeoutHours/history?pageIndex=2&pageSize=10", "GET", undefined],
    ]);
  });
});

describe("filterSettings", () => {
  it.each([
    ["  ", 2], ["khieu nai", 1], ["KIỂM DUYỆT VIÊN", 1], ["event_appeal", 0], ["phu huynh", 1], ["không có", 0],
  ])("search %j keeps %i settings", (text, count) => {
    expect(filterSettings([claim, appeal], text)).toHaveLength(count);
  });
});

describe("SettingList", () => {
  const html = renderToStaticMarkup(<SettingList items={[claim, appeal]} onEdit={noop} onHistory={noop} />);

  it("shows value, purpose and affected role of every setting", () => {
    for (const text of ["Thời gian giữ mục đã nhận", "Hạn khiếu nại sự kiện", "Nhận và xử lý mục trong hàng đợi",
      "Kiểm duyệt viên", "Phụ huynh", "Admin Lan"]) expect(html).toContain(text);
    expect(html).toMatch(/<b>2<\/b>\s*<span>giờ<\/span>/);
    expect(html).toMatch(/<b>72<\/b>\s*<span>giờ<\/span>/);
  });

  it("never shows the technical key or an abbreviated version", () => {
    expect(html).not.toMatch(/Moderation_|Event_/);
    expect(html).not.toMatch(/>v\d/);
  });

  it("names the default only when the value differs, and says when nobody has edited yet", () => {
    expect(html).toContain("Mặc định 48 giờ");
    expect(html).not.toContain("Mặc định 2 giờ");
    expect(html).toContain("Đang dùng mặc định");
    expect(html).toContain("Chưa ai sửa");
  });
});

describe("SystemSettingsNav", () => {
  it("lists each group once with its count and marks the open one", () => {
    const groups = operationalNav([claim, { ...claim, key: "Moderation_ReviewViewHours" }, appeal]);
    expect(groups.map((g) => [g.label, g.count])).toEqual([["Hàng đợi kiểm duyệt", 2], ["Sự kiện", 1]]);
    const html = renderToStaticMarkup(<SystemSettingsNav sections={[{ label: "Vận hành", groups }, { label: "Gói", groups: [] }]} active="Event" onPick={noop} />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*Sự kiện/);
    expect(html.match(/sys-nav-title/g)).toHaveLength(1);
  });

  it("marks the group being edited", () => {
    const groups = operationalNav([claim]).map((g) => ({ ...g, mark: "dirty" as const }));
    const html = renderToStaticMarkup(<SystemSettingsNav sections={[{ label: "Vận hành", groups }]} active={null} onPick={noop} />);
    expect(html).toContain('aria-label="có thay đổi chưa lưu"');
  });

  it.each([
    ["b", ["a"], ["b"], "b"], ["a", ["a"], ["b"], "a"], [null, ["a"], ["b"], "a"], ["x", ["a"], ["b"], "a"],
    ["a", null, ["b"], null], ["b", null, ["b"], "b"], [null, [], ["b"], "b"], [null, [], [], null],
  ])("opens the right group for ?group=%s", (wanted, operational, plan, expected) => {
    expect(resolveGroup(wanted, operational, plan)).toBe(expected);
  });

  it("gives the story and subscription groups their own icons", () => {
    const groups = operationalNav([{ ...claim, group: "Story", groupLabel: "Truyện" }, { ...claim, group: "Subscription", groupLabel: "Gói dịch vụ" }]);
    const html = renderToStaticMarkup(<SystemSettingsNav sections={[{ label: "Vận hành", groups }]} active="Story" onPick={noop} />);
    expect(html).toContain("lucide-book-open");
    expect(html).toContain("lucide-package");
    expect(html).not.toContain("lucide-sliders-horizontal");
  });
});

describe("GroupScope", () => {
  it("says which AI step each retry limit covers, and that media is not covered", () => {
    const html = renderToStaticMarkup(<GroupScope group="AiRetry" />);
    const rows = [...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [m[1], m[2]]);
    expect(rows.map(([step]) => step)).toEqual(["Dàn ý, viết truyện", "Học liệu, sửa độ dễ đọc", "Ảnh, giọng đọc"]);
    expect(rows[0][1]).toContain("lỗi liên tiếp");
    expect(rows[1][1]).toContain("đếm chung");
    expect(rows[2][1]).toContain("Không áp dụng");
  });

  it("adds nothing to the other groups", () => {
    expect(renderToStaticMarkup(<GroupScope group="Moderation" />)).toBe("");
  });
});

describe("splitDescription", () => {
  it("separates the explanation from the current effect", () => {
    expect(splitDescription(claim.description)).toEqual(["Quá thời gian thì mục tự trả về hàng đợi.", "Hiện tại: giữ được 2 giờ."]);
    expect(splitDescription("Không có ví dụ.")).toEqual(["Không có ví dụ.", ""]);
  });
});

describe("settingDraft", () => {
  it.each([
    ["2", "", false, false],
    ["4", "Thêm thời gian", true, true],
    ["1", "x", true, true],
    ["24", "x", true, true],
    ["0", "x", true, false],
    ["25", "x", true, false],
    ["2.5", "x", true, false],
    ["", "x", true, false],
    ["4", "   ", true, false],
    ["4", "a".repeat(500), true, true],
    ["4", "a".repeat(501), true, false],
  ])("value %j: changed %s, valid %s", (value, reason, changed, valid) => {
    expect(settingDraft(claim, value, reason)).toMatchObject({ changed, valid });
  });

  it("explains an out-of-range value with the range and unit", () => {
    expect(settingDraft(claim, "25", "x").error).toBe("Nhập số nguyên từ 1 đến 24 giờ.");
    expect(settingDraft(claim, "4", "").error).toBeNull();
  });
});

describe("dialogs", () => {
  it("edit dialog shows range and default, and hides Lưu until something changes", () => {
    const html = renderToStaticMarkup(<SystemSettingEditDialog setting={claim} note={null} busy={false} onClose={noop} onSave={noop} />);
    expect(html).toContain("Từ 1 đến 24 giờ");
    expect(html).toContain("Mặc định 2 giờ");
    expect(html).not.toContain("Moderation_");
    expect(html).not.toContain(">Lưu<");
  });

  it("edit dialog keeps the backend error beside the form", () => {
    const html = renderToStaticMarkup(
      <SystemSettingEditDialog setting={claim} note={{ ok: false, text: "Cấu hình vừa được người khác thay đổi." }} busy={false} onClose={noop} onSave={noop} />);
    expect(html).toContain("Cấu hình vừa được người khác thay đổi.");
  });

  it("history shows old and new value, and names system-created versions", () => {
    const html = renderToStaticMarkup(<HistoryTable unit="giờ" rows={[
      { version: 2, oldValue: 48, newValue: 72, reason: "Thêm thời gian", changedByName: "Admin Lan", changedAt: "2026-12-25T02:00:00Z" },
      { version: 1, oldValue: null, newValue: 48, reason: null, changedByName: null, changedAt: "2026-12-25T01:00:00Z" },
    ]} />);
    for (const text of ["48 giờ", "72 giờ", "Thêm thời gian", "Admin Lan", "Hệ thống", "Giá trị ban đầu"]) expect(html).toContain(text);
    expect(html).not.toMatch(/>v\d/);
  });
});

describe("wiring", () => {
  it("opens with either settings permission", () => {
    expect(canOpenPage("Administrator", "system-settings", new Set(["system.setting.manage"]))).toBe(true);
    expect(canOpenPage("Administrator", "system-settings", new Set(["payment.manage"]))).toBe(true);
    expect(canOpenPage("Administrator", "system-settings", new Set(["permission.manage"]))).toBe(false);
  });

  it("has Vietnamese audit labels", () => {
    expect(auditActionLabel("SystemSettingUpdated", "")).toBe("Đổi cấu hình hệ thống");
    expect(auditEntityLabel("SystemSetting")).toBe("Cấu hình hệ thống");
  });

  it("screens no longer promise numbers the Admin can change", () => {
    const read = (path: string) => readFileSync(path, "utf8");
    expect(read("app/features/staff/moderationConfig.ts")).not.toContain("tối đa 2 giờ");
    expect(read("app/features/studio/StageProgress.tsx")).not.toContain("24 giờ");
    expect(read("app/features/library/LibraryDetailDialog.tsx")).not.toContain("24 giờ");
    expect(read("app/features/staff/admin-statistics/statLabels.ts")).not.toContain("7 ngày");
    expect(read("app/features/staff/RoadmapAuthoringWorkspace.tsx")).toContain("const MAX_CATEGORIES = 10;");
    for (const path of ["trash/trashActions.ts", "trash/StoryTrashView.tsx", "staff/CreatorMyStories.tsx", "staff/CreatorTrashView.tsx",
      "staff/creatorPublicationState.ts", "authoring/ParentAuthoringWorkspace.tsx"]) expect(read(`app/features/${path}`)).not.toContain("15 ngày");
    expect(read("app/lib/backendMessages.ts")).not.toContain("15 ngày");
    expect(read("app/features/trash/StoryTrashView.tsx")).not.toContain("RETENTION_DAYS");
  });
});
