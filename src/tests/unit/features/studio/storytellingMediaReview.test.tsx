import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import StorytellingMediaReview from "@/app/features/studio/StorytellingMediaReview";
import { groupStorytellingItems, isDeletableStorytellingItem, storytellingReviewRules } from "@/app/features/studio/useStorytellingPackage";
import StorytellingFactsSection, { factCategoryLabel } from "@/app/features/studio/StorytellingFactsSection";
import type { StorytellingFactDto, StorytellingPackageDto } from "@/app/types/aiStory";

const fact = (over: Partial<StorytellingFactDto> = {}): StorytellingFactDto => ({
  factId: "f1",
  category: "Cause",
  title: "Vì sao Miu buồn",
  statement: "Miu buồn vì làm gãy cây bút màu vàng.",
  keywords: ["Miu", "buồn"],
  evidenceSegmentIds: [101],
  sourceMatches: true,
  isApproved: true,
  approvedByUserId: 1,
  approvedAt: "2026-12-09T00:00:00Z",
  origin: "ai",
  ...over,
});

const item = (over: Partial<StorytellingPackageDto["items"][number]> = {}): StorytellingPackageDto["items"][number] => ({
  itemId: "s0-invite", sceneId: 1, sceneIndex: 0, partKey: "st:invite", kind: "Invitation", text: "Em có muốn nghe tiếp không?",
  triggerRatio: 0.55, timeoutMs: 7000, audioStatus: "Ready", audioUrl: "https://media.test/a.wav", sourceMatches: true, ...over,
});
const pack = (over: Partial<StorytellingPackageDto> = {}): StorytellingPackageDto => ({
  storyVersionId: 10, packageRevision: 2, isConfirmed: false, canConfirm: true, items: [item()], ...over,
});

describe("StorytellingMediaReview rules (người tạo truyện duyệt gói hội thoại)", () => {
  it("cannot confirm until the creator ticks that they reviewed and listened to the package", () => {
    expect(storytellingReviewRules(pack(), false, false, false)).toMatchObject({ showConfirm: true, canSubmitConfirm: false });
    expect(storytellingReviewRules(pack(), false, false, true)).toMatchObject({ showConfirm: true, canSubmitConfirm: true });
  });

  it("cannot confirm when the server says the package is incomplete (missing or stale audio)", () => {
    expect(storytellingReviewRules(pack({ canConfirm: false }), false, false, true))
      .toMatchObject({ showConfirm: false, canSubmitConfirm: false });
  });

  it("locks every edit once the package is confirmed", () => {
    expect(storytellingReviewRules(pack({ isConfirmed: true }), false, false, true))
      .toMatchObject({ editable: false, canEditItem: false, showConfirm: false, canSubmitConfirm: false, showGenerate: false });
  });

  it("blocks item edits and asks to regenerate when the story text changed after generation", () => {
    const rules = storytellingReviewRules(pack({ items: [item({ sourceMatches: false })] }), false, false, true);
    expect(rules).toMatchObject({ staleSource: true, canEditItem: false, showGenerate: true });
  });

  it("offers (re)generation for any draft package and blocks everything while busy or disabled", () => {
    expect(storytellingReviewRules(pack({ items: [], canConfirm: false }), false, false, false).showGenerate).toBe(true);
    expect(storytellingReviewRules(pack(), false, false, false).showGenerate).toBe(true);
    expect(storytellingReviewRules(pack(), false, true, true)).toMatchObject({ editable: false, canSubmitConfirm: false });
    expect(storytellingReviewRules(pack(), true, false, true)).toMatchObject({ editable: false, canSubmitConfirm: false });
    expect(storytellingReviewRules(undefined, false, false, false)).toMatchObject({ showGenerate: false, showConfirm: false });
  });

  it("starts with only the load button before the package is fetched", () => {
    const html = renderToStaticMarkup(<StorytellingMediaReview storyId={1} disabled={false} />);
    expect(html).toContain("Xem gói hội thoại");
    expect(html).not.toContain("Xác nhận gói hội thoại");
  });

  it("groups items by scene then by group order and drops empty groups", () => {
    const groups = groupStorytellingItems([
      item({ itemId: "s1-recap", sceneIndex: 1, partKey: "st:recap", kind: "Response" }),
      item({ itemId: "s0-fallback", partKey: "st:fallback", kind: "Response" }),
      item({ itemId: "s0-char1", partKey: "st:char1", kind: "Response", matchPhrases: ["Pin Vuông"], origin: "ai" }),
      item({ itemId: "s0-qa1", partKey: "st:qa1", kind: "Response", matchPhrases: ["Pin Vuông định làm gì?"], origin: "ai" }),
      item({ itemId: "s0-invite" }),
    ]);
    expect(groups.map(g => g.sceneIndex)).toEqual([0, 1]);
    expect(groups[0].groups.map(g => g.label)).toEqual(["Lời mời", "Hỏi – đáp", "Nhân vật", "Lời đáp chung"]);
    expect(groups[1].groups.map(g => g.label)).toEqual(["Tóm tắt / Giải thích"]);
    expect(groups[0].groups[1].items.map(i => i.itemId)).toEqual(["s0-qa1"]);
  });

  it("only question and character items are deletable", () => {
    expect(isDeletableStorytellingItem("st:qa1")).toBe(true);
    expect(isDeletableStorytellingItem("st:char2")).toBe(true);
    expect(isDeletableStorytellingItem("st:recap")).toBe(false);
    expect(isDeletableStorytellingItem("st:invite")).toBe(false);
    expect(isDeletableStorytellingItem("st:fallback")).toBe(false);
  });

  it("blocks package confirmation when any fact is unapproved or stale after story edit", () => {
    const unapproved = storytellingReviewRules(pack({ facts: [fact({ isApproved: false })] }), false, false, true);
    expect(unapproved).toMatchObject({ unapprovedFactCount: 1, showConfirm: false, canSubmitConfirm: false });

    const stale = storytellingReviewRules(pack({ facts: [fact({ sourceMatches: false, isApproved: true })] }), false, false, true);
    expect(stale).toMatchObject({ staleSource: true, staleFactCount: 1, showConfirm: false, canSubmitConfirm: false });

    const ready = storytellingReviewRules(pack({ facts: [fact({ isApproved: true, sourceMatches: true })] }), false, false, true);
    expect(ready).toMatchObject({ unapprovedFactCount: 0, staleFactCount: 0, showConfirm: true, canSubmitConfirm: true });

    // Nếu nội dung truyện đổi sau khi gói từng được xác nhận, UI phải mở lại quyền sửa/duyệt lại thay vì khóa chết.
    const staleConfirmed = storytellingReviewRules(
      pack({ isConfirmed: true, canConfirm: false, facts: [fact({ sourceMatches: false, isApproved: false })] }),
      false, false, false,
    );
    expect(staleConfirmed).toMatchObject({ effectivelyConfirmed: false, editable: true, staleSource: true, showGenerate: true, showConfirm: false });
  });

  it("renders StorytellingFactsSection with all 5 Vietnamese categories and supporting segment evidence", () => {
    expect(factCategoryLabel("Character")).toBe("Nhân vật");
    expect(factCategoryLabel("Event")).toBe("Sự kiện");
    expect(factCategoryLabel("Cause")).toBe("Nguyên nhân");
    expect(factCategoryLabel("Effect")).toBe("Kết quả");
    expect(factCategoryLabel("Lesson")).toBe("Bài học");

    const html = renderToStaticMarkup(
      <StorytellingFactsSection
        facts={[fact({ isApproved: false }), fact({ factId: "f2", category: "Lesson", title: "Bài học sẻ chia", evidenceSegmentIds: [102], sourceMatches: false })]}
        segments={[
          { segmentId: 101, sceneId: 1, sceneIndex: 0, segmentOrder: 0, text: "Miu làm gãy cây bút màu vàng nên buồn." },
          { segmentId: 102, sceneId: 2, sceneIndex: 1, segmentOrder: 0, text: "Bông chia hộp bút màu cho Miu." },
        ]}
        isConfirmed={false}
        editable={true}
        onSuggest={() => {}}
        onAdd={async () => true}
        onUpdate={async () => true}
        onApprove={async () => true}
        onDelete={() => {}}
        confirmLeave={async () => true}
        onDirtyChange={() => {}}
      />,
    );
    expect(html).toContain("Đề xuất dữ kiện bằng AI");
    expect(html).toContain("<small>Nguyên nhân</small><b>Vì sao Miu buồn</b>");
    expect(html).toContain("<blockquote><b>Cảnh 1 · Đoạn 1</b>Miu làm gãy cây bút màu vàng nên buồn.</blockquote>");
    expect(html).not.toContain("<blockquote><b>Cảnh 2 · Đoạn 1</b>");
    expect(html).toContain("Cần duyệt lại");
  });
});
