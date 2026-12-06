import { describe, expect, it } from "vitest";
import type { AuthoringGuide } from "@/app/types/backendContracts";
import { diffGuides, groupGuides, nextGuideId, swapWithNeighbour } from "@/app/features/staff/guideDiff";

const g = (patch: Partial<AuthoringGuide> & { id: string }): AuthoringGuide => ({
  audienceRole: "Parent", purposes: ["free"], supportGroup: "events", itemType: "question",
  title: "Tiêu đề", instruction: "Gợi ý", example: null, templateText: null, placeholderDefinitions: [], order: 1, ...patch,
});

describe("diffGuides", () => {
  it("nhận ra mục mới, đã sửa, không đổi và bị xóa theo id", () => {
    const published = [g({ id: "a" }), g({ id: "b", title: "Cũ" }), g({ id: "c" })];
    const draft = [g({ id: "a" }), g({ id: "b", title: "Mới sửa" }), g({ id: "d" })];
    const r = diffGuides(published, draft);
    expect(r.byId).toEqual({ a: "unchanged", b: "edited", d: "new" });
    expect(r.removed.map(x => x.id)).toEqual(["c"]);
  });
  it("đổi thứ tự hoặc nhóm cũng là đã sửa; mảng purposes cùng nội dung khác thứ tự thì không", () => {
    const r = diffGuides(
      [g({ id: "a", order: 1 }), g({ id: "b", purposes: ["free", "message"] })],
      [g({ id: "a", order: 2 }), g({ id: "b", purposes: ["message", "free"] })],
    );
    expect(r.byId).toEqual({ a: "edited", b: "unchanged" });
  });
  it("chưa có bản đang dùng thì mọi mục là mới", () => {
    expect(diffGuides([], [g({ id: "a" })]).byId).toEqual({ a: "new" });
  });
});

describe("groupGuides", () => {
  it("gom theo nhóm hỗ trợ và sắp theo order rồi id", () => {
    const r = groupGuides([g({ id: "x", order: 2 }), g({ id: "y", supportGroup: "ending", order: 1 }), g({ id: "w", order: 1 })]);
    expect(r.events.map(i => i.id)).toEqual(["w", "x"]);
    expect(r.ending.map(i => i.id)).toEqual(["y"]);
  });
});

describe("nextGuideId", () => {
  it("sinh id nhóm_loại_số, bỏ qua số đã dùng", () => {
    const items = [g({ id: "events_template_01" }), g({ id: "events_template_03" })];
    expect(nextGuideId("events", "template", items)).toBe("events_template_04");
    expect(nextGuideId("ending", "question", items)).toBe("ending_question_01");
  });
});

describe("swapWithNeighbour", () => {
  const list = [g({ id: "a", order: 1 }), g({ id: "b", order: 2 }), g({ id: "c", order: 3 })];
  it("đổi order với mục liền kề", () => {
    const r = swapWithNeighbour(list, "b", "up");
    expect(r?.map(i => [i.id, i.order])).toEqual([["b", 1], ["a", 2]]);
    const d = swapWithNeighbour(list, "b", "down");
    expect(d?.map(i => [i.id, i.order])).toEqual([["b", 3], ["c", 2]]);
  });
  it("hai mục trùng order vẫn tách được", () => {
    const r = swapWithNeighbour([g({ id: "a", order: 5 }), g({ id: "b", order: 5 })], "b", "up");
    expect(r?.map(i => [i.id, i.order])).toEqual([["b", 5], ["a", 6]]);
  });
  it("ở đầu/cuối thì không đổi", () => {
    expect(swapWithNeighbour(list, "a", "up")).toBeNull();
    expect(swapWithNeighbour(list, "c", "down")).toBeNull();
  });
});
