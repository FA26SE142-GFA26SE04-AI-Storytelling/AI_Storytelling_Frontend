import { describe, expect, it } from "vitest";
import { countStories, EMPTY_STORY_COUNTS, toCard } from "@/app/lib/storyView";
import type { StoryDto } from "@/app/types/story";

const g = (status: string, count: number, extra = {}) => ({ status, isPublished: false, source: "Ai", count, ...extra });
// Tên trong enum StoryStatus của backend.
const STATUSES = ["Draft", "OutlineReview", "ContentReview", "Approved", "MediaProcessing", "Ready", "Rejected", "MediaReview"];

describe("countStories", () => {
  it("cộng theo tông màu của thẻ truyện", () => {
    expect(countStories([g("Ready", 3), g("ContentReview", 2), g("Generating", 1), g("Rejected", 1, { source: "Manual" }), g("Blocked", 4), g("LaLung", 1)]))
      .toEqual({ total: 12, ai: 11, ok: 3, wait: 3, draft: 2, review: 2 });
  });

  it("đã công khai thắng trạng thái", () => {
    expect(countStories([g("ContentReview", 2, { isPublished: true })])).toMatchObject({ ok: 2, wait: 0, review: 0 });
  });

  it("không có truyện", () => { expect(countStories([])).toEqual(EMPTY_STORY_COUNTS); });

  it.each(STATUSES)("%s đếm vào đúng tông màu của thẻ truyện", (status) => {
    const card = toCard({ id: 1, title: "T", status, isPublished: false, source: "Ai", createdAt: "" } as StoryDto);
    expect(card.tone).not.toBe("flag");
    expect(countStories([g(status, 5)])[card.tone as "ok" | "wait" | "draft"]).toBe(5);
  });
});
