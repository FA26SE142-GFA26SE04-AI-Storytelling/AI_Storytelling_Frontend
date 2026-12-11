import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  confirmBlockers, generateMode, nextPendingFactId, parsePhrases, questionKindLabel, storytellingErrorText, storytellingProgress, type StorytellingConversation,
} from "@/app/features/studio/useStorytellingPackage";
import StorytellingWorkspace, { StorytellingSummary } from "@/app/features/studio/StorytellingWorkspace";
import { factDraftChanged, factDraftOf } from "@/app/features/studio/StorytellingFactsSection";
import type { StorytellingFactDto, StorytellingPackageDto } from "@/app/types/aiStory";

type Item = StorytellingPackageDto["items"][number];

const fact = (id: string, over: Partial<StorytellingFactDto> = {}): StorytellingFactDto => ({
  factId: id, category: "Character", title: `Dữ kiện ${id}`, statement: "Tàu có thân màu đỏ cam.", keywords: ["Tàu", "đỏ cam"],
  evidenceSegmentIds: [207], sourceMatches: true, isApproved: false, approvedByUserId: null, approvedAt: null, origin: "ai", ...over,
});
const item = (id: string, over: Partial<Item> = {}): Item => ({
  itemId: id, sceneId: 1, sceneIndex: 0, partKey: "st:recap", kind: "Response", text: "Tàu đón Sao Nhỏ.", triggerRatio: null, timeoutMs: null,
  audioStatus: "Ready", audioUrl: "https://media.test/a.wav", sourceMatches: true, origin: "ai", ...over,
});
const pack = (over: Partial<StorytellingPackageDto> = {}): StorytellingPackageDto => ({
  storyVersionId: 197, packageRevision: 4, isConfirmed: false, canConfirm: false, items: [item("a")], facts: [fact("f1")],
  segments: [{ segmentId: 207, sceneId: 4, sceneIndex: 3, segmentOrder: 1, text: "Thân tàu màu đỏ cam rực rỡ." }], ...over,
});
const conversation = (data: StorytellingPackageDto | undefined, over: Partial<StorytellingConversation> = {}): StorytellingConversation => ({
  storyId: 106, pack: data, action: null, error: null, reviewed: false, disabled: false, canReopen: true,
  setReviewed: vi.fn(), run: vi.fn(async () => true), ...over,
});

describe("quy tắc của tab Hội thoại", () => {
  it("đếm câu đã có giọng đọc đúng nội dung và dữ kiện đã duyệt còn khớp truyện", () => {
    const data = pack({
      items: [item("a"), item("b", { audioStatus: "Failed" }), item("c", { sourceMatches: false })],
      facts: [fact("f1", { isApproved: true }), fact("f2"), fact("f3", { isApproved: true, sourceMatches: false })],
    });
    expect(storytellingProgress(data)).toEqual({ readyItems: 1, totalItems: 3, approvedFacts: 1, totalFacts: 3 });
  });

  it("duyệt xong thì sang dữ kiện chờ duyệt kế tiếp, hết danh sách thì quay lại đầu", () => {
    const facts = [fact("f1"), fact("f2", { isApproved: true }), fact("f3"), fact("f4")];
    expect(nextPendingFactId(facts, "f1")).toBe("f3");
    expect(nextPendingFactId(facts, "f4")).toBe("f1");
    expect(nextPendingFactId([fact("f1")], "f1")).toBeNull();
  });

  it("nói rõ còn thiếu gì trước khi xác nhận", () => {
    expect(confirmBlockers(pack({ items: [], facts: [] }))).toEqual(["Chưa có lời mời và lời đáp."]);
    expect(confirmBlockers(pack({ items: [item("a"), item("b", { audioStatus: "Failed" })] })))
      .toEqual(["Còn 1 câu chưa có giọng đọc.", "Còn 1 dữ kiện chưa duyệt."]);
    expect(confirmBlockers(pack({ canConfirm: true, facts: [fact("f1", { isApproved: true })] }))).toEqual([]);
    expect(confirmBlockers(pack({ canConfirm: false, facts: [fact("f1", { isApproved: true })] }))).toHaveLength(1);
  });

  it("phân biệt tạo lần đầu, thử lại câu lỗi và soạn lại toàn bộ", () => {
    expect(generateMode(pack({ items: [] }))).toBe("create");
    expect(generateMode(pack({ items: [item("a"), item("b", { audioStatus: "Failed" })] }))).toBe("retry");
    expect(generateMode(pack({ items: [item("a", { sourceMatches: false }), item("b", { audioStatus: "Failed" })] }))).toBe("rewrite");
    expect(generateMode(pack())).toBe("rewrite");
  });

  it("chỉ coi là có sửa khi người dùng thật sự đổi nội dung", () => {
    const many = fact("f1", { title: " Tàu ", keywords: ["a", "b", "c", "d", "e", "f", "g"] });
    expect(factDraftChanged(factDraftOf(many), many)).toBe(false);
    expect(factDraftChanged({ ...factDraftOf(many), statement: "Khác" }, many)).toBe(true);
    expect(factDraftChanged({ ...factDraftOf(many), evidenceSegmentIds: [207, 208] }, many)).toBe(true);
  });
});

describe("giao diện tab Hội thoại", () => {
  const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}(?:(?!</button>).)*</button>`))?.[0] ?? "";

  it("hiện nguyên văn đoạn căn cứ, khoá nút Lưu khi chưa sửa và cho duyệt", () => {
    const html = renderToStaticMarkup(<StorytellingWorkspace conversation={conversation(pack())} />);
    expect(html).toContain("Thân tàu màu đỏ cam rực rỡ.");
    expect(button(html, "Lưu thay đổi")).toContain("disabled");
    expect(button(html, "Duyệt dữ kiện")).not.toContain("disabled");
    expect(html).not.toMatch(/L\?u|duy\?t/);
  });

  it("khoá thao tác và báo đang làm ngay tại nút khi đang duyệt", () => {
    const html = renderToStaticMarkup(<StorytellingWorkspace conversation={conversation(pack(), { action: "fact:f1:approve" })} />);
    expect(button(html, "Đang duyệt…")).toContain("disabled");
  });

  it("hiện lỗi của dữ kiện đang xem và không đẩy thành thông báo nổi", () => {
    const html = renderToStaticMarkup(
      <StorytellingWorkspace conversation={conversation(pack(), { error: { action: "fact:f1:approve", text: "Phiên đã hết hạn." } })} />);
    expect(html).toMatch(/data-inline-notice[^>]*>Phiên đã hết hạn\./);
  });

  it("không cho xác nhận khi còn thiếu hoặc chưa tích ô đã kiểm tra", () => {
    const ready = pack({ canConfirm: true, facts: [fact("f1", { isApproved: true })] });
    const render = (c: StorytellingConversation) => button(renderToStaticMarkup(<StorytellingWorkspace conversation={c} />), "Xác nhận gói hội thoại");
    expect(render(conversation(pack(), { reviewed: true }))).toContain("disabled");
    expect(render(conversation(ready))).toContain("disabled");
    expect(render(conversation(ready, { reviewed: true }))).not.toContain("disabled");
  });

  it("gói đã xác nhận có lối bổ sung câu hỏi, trừ gói đã giao cho bé trong gia đình", () => {
    const done = pack({ isConfirmed: true, canConfirm: true, facts: [], items: [item("q", { partKey: "st:qa1", matchPhrases: ["Tàu màu gì?"] })] });
    const html = renderToStaticMarkup(<StorytellingWorkspace conversation={conversation(done)} />);
    expect(button(html, "Bổ sung câu hỏi")).not.toContain("disabled");
    expect(html).not.toContain("Thêm câu hỏi");
    expect(renderToStaticMarkup(<StorytellingWorkspace conversation={conversation(done, { canReopen: false })} />)).not.toContain("Bổ sung câu hỏi");
  });

  it("gói đang bổ sung cho thêm câu, sửa cách hỏi và nói rõ bé vẫn dùng bản cũ", () => {
    const draft = pack({ hasLiveVersion: true, facts: [], items: [item("q", { partKey: "st:qa1", matchPhrases: ["Tàu màu gì?", "Thân tàu màu nào?"] })] });
    const html = renderToStaticMarkup(<StorytellingWorkspace conversation={conversation(draft)} />);
    expect(button(html, "Thêm câu hỏi")).not.toContain("disabled");
    expect(button(html, "AI soạn thêm câu hỏi")).not.toContain("disabled");
    expect(html).toContain("Tàu màu gì?\nThân tàu màu nào?</textarea>");
    expect(html).toContain("Bé vẫn đang dùng bản đã xác nhận trước");
  });

  it("đổi mã lỗi và loại câu hỏi thành lời dễ hiểu", () => {
    expect(storytellingErrorText("STALE_STORYTELLING_PACKAGE")).toContain("Tải lại");
    expect(storytellingErrorText("Câu trả lời quá dài.")).toBe("Câu trả lời quá dài.");
    expect(questionKindLabel("WHERE")).toBe("hỏi ở đâu");
    expect(questionKindLabel("LA")).toBe("câu hỏi khác");
    expect(parsePhrases(" Tàu màu gì? \n\nTàu màu gì?\nTàu đi đâu?")).toEqual(["Tàu màu gì?", "Tàu đi đâu?"]);
  });

  it("cột phải chỉ tóm tắt tiến độ và nút mở tab", () => {
    const html = renderToStaticMarkup(<StorytellingSummary conversation={conversation(pack())} onOpen={() => {}} />);
    expect(html).toContain("1/1");
    expect(html).toContain("0/1");
    expect(html).toContain("Mở tab Hội thoại");
    expect(html).not.toContain("Duyệt dữ kiện");
  });
});
