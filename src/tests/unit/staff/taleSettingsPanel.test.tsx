import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingRows, operationalNav } from "@/app/features/staff/AdminSystemSettings";
import { SystemSettingsNav } from "@/app/features/staff/SystemSettingsNav";
import { TALE_GROUP, TaleHistory, TaleRows, TaleSwitchDialog, taleMatches } from "@/app/features/staff/TaleSettingsPanel";
import type { SystemSetting, SystemSettingHistory } from "@/app/services/systemSettingService";
import { taleOperationsService, type TaleOperations } from "@/app/services/taleOperationsService";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/app/services/apiClient", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/services/apiClient")>(), apiRequest: request,
}));
vi.mock("react-dom", async (importOriginal) => ({ ...await importOriginal<typeof import("react-dom")>(), createPortal: (node: unknown) => node }));

const running: TaleOperations = {
  state: "Running", enabled: true, version: 1, lastChange: null, period: "24h", turns: 312, answered: 284, medianReplyMs: 5240,
  unanswered: [{ reason: "NotReachedYet", count: 14 }, { reason: "NotInStory", count: 8 }, { reason: "AiFailed", count: 4 }, { reason: "Rejected", count: 1 }, { reason: "Other", count: 1 }],
};
const paused: TaleOperations = {
  ...running, state: "PausedByAdmin", enabled: false, version: 2,
  lastChange: { changedByName: "Admin Lan", changedAt: "2026-12-26T06:50:00Z", reason: "Tale đáp sai nhiều" },
};
const noop = () => {};

describe("taleOperationsService", () => {
  beforeEach(() => { request.mockReset(); });

  it("reads figures by period and switches Tale with the version being seen", () => {
    void taleOperationsService.get("7d");
    void taleOperationsService.setEnabled(false, 3, "Tale đáp sai nhiều");
    void taleOperationsService.setEnabled(true, 4, "Đã sửa");
    void taleOperationsService.history(2);
    expect(request.mock.calls.map(([path, , opts]) => [path, opts?.method ?? "GET", opts?.body])).toEqual([
      ["/admin/tale-operations?period=7d", "GET", undefined],
      ["/admin/system-settings/Tale_Enabled", "PUT", { value: 0, version: 3, reason: "Tale đáp sai nhiều" }],
      ["/admin/system-settings/Tale_Enabled", "PUT", { value: 1, version: 4, reason: "Đã sửa" }],
      ["/admin/system-settings/Tale_Enabled/history?pageIndex=2&pageSize=10", "GET", undefined],
    ]);
  });
});

describe("TaleRows", () => {
  const show = (data: TaleOperations) => renderToStaticMarkup(<TaleRows data={data} busy={false} onToggle={noop} onHistory={noop} />);

  it("shows the same rows the group counter promises, in the style of the other settings", () => {
    const html = show(running);
    expect(html.match(/<li class="sys-row"/g)).toHaveLength(TALE_GROUP.items.length);
    for (const { name } of TALE_GROUP.items) expect(html).toContain(name);
  });

  it("puts the number settings of the group right after the switch, with their own edit button", () => {
    const memory: SystemSetting = {
      key: "Tale_MemoryTurns", group: "Tale", groupLabel: "Trợ lý kể chuyện", name: "Số lượt Tale nhớ", description: "Không giới hạn số câu bé được hỏi. Hiện tại: nhớ 6 lượt gần nhất.",
      usedFor: "Tale hiểu câu hỏi nối tiếp của bé", affectedRoles: [{ code: "USER", name: "Phụ huynh" }], dataType: "Integer", unit: "lượt",
      value: 6, defaultValue: 6, min: 1, max: 10, version: 1, historyCount: 1, updatedAt: "2026-12-26T01:00:00Z", updatedByName: null,
    };
    const html = renderToStaticMarkup(
      <TaleRows data={running} busy={false} onToggle={noop} onHistory={noop}><SettingRows items={[memory]} onEdit={noop} onHistory={noop} /></TaleRows>);
    expect(html).toContain('aria-label="Sửa Số lượt Tale nhớ"');
    const order = ["Hoạt động của Tale", "Số lượt Tale nhớ", "Lượt nói với Tale"].map((name) => html.indexOf(`<h4>${name}`));
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]))).toBe(true);
  });

  it("says Tale is on and offers to turn it off", () => {
    expect(show(running)).toContain("Đang bật");
    expect(show(running)).toMatch(/>Tắt<\/button>/);
    expect(show(running)).toContain("Chưa ai sửa");
  });

  it("says who turned it off, why, and offers to turn it back on", () => {
    for (const text of ["Đang tắt", "Admin Lan", "Tale đáp sai nhiều", "Bật lại</button>"]) expect(show(paused)).toContain(text);
  });

  it("explains an undeployed Tale and offers no switch that could not work", () => {
    const html = show({ ...running, state: "NotDeployed" });
    expect(html).toContain("cấu hình deploy sau khi đủ xác nhận từ Google");
    expect(html).not.toMatch(/(Tắt|Bật lại)<\/button>/);
  });

  it("shows turns, answer rate, usual reply time and the reasons in words", () => {
    const html = show(running);
    for (const text of ["<b>312</b>", "<b>91%</b>", "<b>5,2</b>", "<b>28</b>", "Truyện chưa kể tới đoạn đó", "Truyện không nói tới", "Câu trả lời bị kiểm tra loại"])
      expect(html).toContain(text);
    expect(html).not.toMatch(/NotReachedYet|AiFailed/);
  });

  it("says there is no data instead of 0%", () => {
    const html = show({ ...running, turns: 0, answered: 0, medianReplyMs: null, unanswered: [] });
    expect(html.match(/Chưa có số liệu/g)).toHaveLength(4);
    expect(html).not.toContain("%");
  });

  it("lists no reasons when everything was answered", () => {
    const html = show({ ...running, turns: 2, answered: 2, medianReplyMs: null, unanswered: [] });
    expect(html).toContain("<b>100%</b>");
    expect(html).toContain("<b>0</b>");
    expect(html).not.toContain("ranked-bars");
  });
});

describe("place in the system settings page", () => {
  it("is found by name, with or without accents, but not by unrelated words", () => {
    for (const text of ["Trợ lý", "tro ly ke chuyen", "TALE", "phu huynh"]) expect(taleMatches(text), text).toBe(true);
    expect(taleMatches("hoàn tiền")).toBe(false);
  });

  it("has no menu page of its own", () => {
    expect(readFileSync("app/features/staff/StaffApp.tsx", "utf8")).not.toContain("tale-operations");
    const html = renderToStaticMarkup(<SystemSettingsNav active="Tale" onPick={noop}
      sections={[{ label: "Vận hành", groups: operationalNav([{ group: "Tale", groupLabel: "Trợ lý kể chuyện" } as SystemSetting]) }]} />);
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*Trợ lý kể chuyện.*6/);
    expect(html).toContain("lucide-message-circle");
  });
});

describe("TaleHistory", () => {
  const row = (version: number, oldValue: number | null, newValue: number, reason: string | null): SystemSettingHistory =>
    ({ version, oldValue, newValue, reason, changedByName: "Admin Lan", changedAt: "2026-12-26T06:50:00Z" }) as SystemSettingHistory;

  it("lists each switch and leaves out the row the system created", () => {
    const html = renderToStaticMarkup(<TaleHistory rows={[row(3, 0, 1, "Đã sửa"), row(2, 1, 0, "Đáp sai"), row(1, null, 1, null)]} />);
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toMatch(/Bật<\/span>.*Đã sửa.*Tắt<\/span>.*Đáp sai/);
    expect(renderToStaticMarkup(<TaleHistory rows={[row(1, null, 1, null)]} />)).toContain("Chưa ai bật hay tắt Tale");
  });
});

describe("TaleSwitchDialog", () => {
  it("asks for a reason before it can be confirmed", () => {
    vi.stubGlobal("document", { body: {} });
    const html = renderToStaticMarkup(<TaleSwitchDialog enabled note={null} busy={false} onClose={noop} onConfirm={noop} />);
    vi.unstubAllGlobals();
    expect(html).toContain("Tắt Tale?");
    expect(html).toContain("Truyện đang nghe vẫn kể tiếp");
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/);
  });
});
