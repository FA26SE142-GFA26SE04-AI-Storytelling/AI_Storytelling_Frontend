import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type * as B from "@/app/types/backendContracts";
import ParentOutlineAiTab, { addAssistanceRef } from "@/app/features/authoring/ParentOutlineAiTab";
import { normalizeOutline } from "@/app/features/authoring/outlineModel";

const story = { storyId: 140, revisionToken: "rev", selectedVersionId: 3 };
const render = (patch: Partial<Parameters<typeof ParentOutlineAiTab>[0]> = {}) => renderToStaticMarkup(
  <ParentOutlineAiTab story={story} snapshot={{ title: "Thỏ Bông", content: "Sáng sớm." }} selection={null}
    canUseAi aiUnavailableReason={null} disabled={false} onApply={() => {}} {...patch} />,
);

describe("ParentOutlineAiTab", () => {
  it("hiện câu nhắc, nút Lập dàn ý và panel 'AI viết đoạn từ dàn ý'", () => {
    const html = render();
    expect(html).toContain("Lập dàn ý");
    expect(html).toContain("AI viết đoạn từ dàn ý");
    expect(html).toContain("Không ghi tên thật");
    expect(html).not.toContain("notice warn");
  });

  it("canUseAiAssistance=false: hiện lý do bằng tiếng Việt và khoá nút 'Viết đoạn này'", () => {
    const html = render({ canUseAi: false, aiUnavailableReason: "RECIPIENT_SELECTION_REQUIRED" });
    expect(html).toContain("Chọn bé nhận truyện trước khi nhờ AI viết.");
    expect(html).not.toContain("RECIPIENT_SELECTION_REQUIRED");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Viết đoạn này/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Lập dàn ý/);
  });

  it("các mã không dùng được AI khác cũng có câu tiếng Việt", () => {
    expect(render({ canUseAi: false, aiUnavailableReason: "TARGET_CHILD_REQUIRED" })).toContain("AI chỉ viết được khi truyện dành cho một bé");
    expect(render({ canUseAi: false, aiUnavailableReason: "CHILD_REFERENCE_UNAVAILABLE" })).toContain("Không đọc được hồ sơ bé");
  });
});

describe("addAssistanceRef", () => {
  const ref = (taskId: number): B.AssistanceReference => ({ taskId, stepId: 0, usage: "SectionDraftUsed" });
  it("gom các đoạn AI đã chèn để gửi kèm lần lưu, không trùng", () => {
    const list = addAssistanceRef(addAssistanceRef([], ref(1)), ref(2));
    expect(addAssistanceRef(list, ref(1))).toEqual([ref(1), ref(2)]);
    expect(list.every((r) => r.usage === "SectionDraftUsed")).toBe(true);
  });
});

describe("dàn ý tự nhập", () => {
  it("dòng mới có key rỗng vẫn được gửi với key khớp ^[a-z_]+$ và không trùng", () => {
    const outline: B.OutlineInput = { templateId: null, catalogVersion: null, sections: [
      { supportGroup: "ending", title: "Kết thúc", lines: [{ key: "", label: "", value: "Hai bạn cười" }, { key: "", label: "", value: "Trời tạnh" }] },
      { supportGroup: "events", title: "Diễn biến", lines: [{ key: "", label: "", value: "Trời mưa" }] },
    ] };
    const keys = normalizeOutline(outline).sections.flatMap((s) => s.lines.map((l) => l.key));
    expect(keys.every((k) => /^[a-z_]+$/.test(k))).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
