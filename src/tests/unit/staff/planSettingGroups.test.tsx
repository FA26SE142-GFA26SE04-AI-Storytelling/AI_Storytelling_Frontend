import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findPlanGroups, PLAN_SETTING_GROUPS } from "@/app/features/staff/plan-settings/planSettingGroups";
import { SETTINGS_KEYS, toDraft } from "@/app/features/staff/plan-settings/planSettingsDraft";
import { planSettings } from "@/tests/unit/helpers/planSettings";

describe("PLAN_SETTING_GROUPS", () => {
  it("mỗi số nằm ở đúng một nhóm", () => {
    const keys = PLAN_SETTING_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    expect(keys).toHaveLength(38);
    expect([...keys].sort()).toEqual([...SETTINGS_KEYS].sort());
  });

  it("đúng thứ tự và số ô", () => {
    expect(PLAN_SETTING_GROUPS.map((g) => [g.id, g.fields.length])).toEqual([
      ["free-benefits", 7], ["creator-quota", 6], ["author-income", 5], ["valid-reads", 4],
      ["partner-criteria", 5], ["ai-cost", 6], ["regeneration", 5],
    ]);
  });

  it.each(PLAN_SETTING_GROUPS.map((g) => [g.id, g] as const))("%s: tên ô để tìm có thật trong form", (_, group) => {
    const html = renderToStaticMarkup(<>{group.render(toDraft(planSettings), () => {})}</>);
    for (const { label } of group.fields) {
      // Hạn mức sáng tạo có hai khối cùng tên ô; tên để tìm thêm đuôi chỉ đối tượng.
      const shown = group.id === "creator-quota" ? label.replace(/ của (nhà sáng tạo|đối tác)$/, "") : label;
      expect(html).toContain(shown);
    }
  });
});

describe("findPlanGroups", () => {
  const found = (text: string) => findPlanGroups(text).map((m) => [m.group.id, m.fields.length]);
  it("tìm không dấu theo tên ô", () => { expect(found("quy tren goi doc")).toEqual([["author-income", 1]]); });
  it("khớp tên nhóm thì liệt kê mọi ô", () => { expect(found("sinh lại truyện")).toEqual([["regeneration", 5]]); });
  it("khớp vai trò thì liệt kê mọi ô", () => {
    expect(found("đối tác")).toEqual([["creator-quota", 6], ["partner-criteria", 5]]);
  });
  it.each(["", "   ", "khong co gi"])("%j không ra nhóm nào", (text) => { expect(findPlanGroups(text)).toEqual([]); });
});
