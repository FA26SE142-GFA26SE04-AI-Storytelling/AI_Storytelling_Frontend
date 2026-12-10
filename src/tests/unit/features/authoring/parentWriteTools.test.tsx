import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ParentDraftDto } from "@/app/types/backendContracts";
import ParentSetupPanel, { MODES, PURPOSES, setupSummary } from "@/app/features/authoring/ParentSetupPanel";
import WriteToolTabs, { ToolPanel } from "@/app/features/authoring/WriteToolTabs";

const draft = { purpose: "family_memory", story: { experienceMode: "listening", language: "vi" } } as unknown as ParentDraftDto;

describe("setupSummary", () => {
  it("ghép mục đích, cách bé tiếp nhận và ngôn ngữ thành một dòng", () => {
    expect(setupSummary("free", "reading", "vi")).toBe("Tự do · Bé đọc · Tiếng Việt");
    expect(setupSummary("family_memory", "combined", "en")).toBe("Kỷ niệm gia đình · Đọc và nghe · Tiếng Anh");
  });
  it("giá trị lạ vẫn hiện nguyên văn thay vì trống", () => {
    expect(setupSummary("x", "y", "fr")).toBe("x · y · fr");
  });
});

describe("lựa chọn thiết lập", () => {
  it("đúng bốn mục đích mà backend nhận và ba cách tiếp nhận", () => {
    expect(PURPOSES.map(p => p.id)).toEqual(["free", "family_memory", "understanding", "message"]);
    expect(MODES.map(m => m.id)).toEqual(["reading", "listening", "combined"]);
    expect([...PURPOSES, ...MODES].every(o => o.hint.length > 0)).toBe(true);
  });
  it("Nghe và Vừa đọc vừa nghe ghi rõ cần chuẩn bị giọng đọc ở bước sau", () => {
    expect(MODES.find(m => m.id === "listening")?.hint).toContain("chuẩn bị giọng đọc");
    expect(MODES.find(m => m.id === "combined")?.hint).toContain("chuẩn bị giọng đọc");
  });
});

describe("ParentSetupPanel", () => {
  it("mặc định chỉ hiện dòng tóm tắt và nút Chỉnh sửa, chưa hiện các thẻ chọn", () => {
    const html = renderToStaticMarkup(<ParentSetupPanel draft={draft} disabled={false} onSave={() => {}} />);
    expect(html).toContain("Thiết lập bài");
    expect(html).toContain("Kỷ niệm gia đình · Bé nghe · Tiếng Việt");
    expect(html).toContain("Chỉnh sửa");
    expect(html).not.toContain("Truyện này để làm gì?");
  });
  it("khoá toàn bộ khi đang bị vô hiệu", () => {
    const html = renderToStaticMarkup(<ParentSetupPanel draft={draft} disabled onSave={() => {}} />);
    expect(html).toMatch(/<fieldset[^>]*disabled/);
  });
});

describe("WriteToolTabs", () => {
  const tabs = (
    <WriteToolTabs tools={[{ id: "outline", label: "Mẫu dàn ý" }, { id: "guides", label: "Hỗ trợ diễn đạt" }]}>
      <ToolPanel id="outline"><p>nội dung mẫu</p></ToolPanel>
      <ToolPanel id="guides"><p>nội dung gợi ý</p></ToolPanel>
    </WriteToolTabs>
  );
  it("tab đầu được chọn, các panel còn lại chỉ bị ẩn chứ vẫn nằm trong trang (không mất trạng thái)", () => {
    const html = renderToStaticMarkup(tabs);
    expect(html).toMatch(/id="pa-tool-tab-outline"[^>]*aria-selected="true"/);
    expect(html).toMatch(/id="pa-tool-tab-guides"[^>]*aria-selected="false"/);
    expect(html).toMatch(/id="pa-tool-outline"(?![^>]*hidden)/);
    expect(html).toMatch(/id="pa-tool-guides"[^>]*hidden/);
    expect(html).toContain("nội dung gợi ý");
  });
  it("chỉ có hai tab hỗ trợ viết thủ công", () => {
    const html = renderToStaticMarkup(tabs);
    expect(html).toContain("Mẫu dàn ý");
    expect(html).toContain("Hỗ trợ diễn đạt");
    expect(html).not.toContain("Phiên bản");
    expect(html).not.toContain("AI gợi ý");
  });
});
