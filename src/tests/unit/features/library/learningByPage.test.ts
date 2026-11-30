import { describe, expect, it } from "vitest";
import { learningByPage } from "@/app/features/library/usePreviewLearning";
import type { ListeningInteractionDto } from "@/app/types/aiStory";

function makeItem(id: string, sceneIndex?: number | null): ListeningInteractionDto {
  return {
    id,
    type: "MULTIPLE_CHOICE",
    sceneIndex: sceneIndex ?? undefined,
  } as unknown as ListeningInteractionDto;
}

describe("learningByPage", () => {
  it("khớp sceneIndex với trang", () => {
    const pages = [{ sceneIndex: 0 }, { sceneIndex: 2 }, { sceneIndex: 5 }];
    const item0 = makeItem("item-0", 0);
    const item2 = makeItem("item-2", 2);

    const result = learningByPage(pages, [item0, item2]);

    for (let i = 0; i < pages.length; i++) {
      expect(result.has(i)).toBe(true);
    }

    expect(result.get(0)).toContain(item0);
    expect(result.get(1)).toContain(item2);
    expect(result.get(2)).toEqual([]);
  });

  it("truyện chỉ chữ dùng vị trí trang", () => {
    const pages = [{}, {}, {}];
    const item1 = makeItem("item-1", 1);

    const result = learningByPage(pages, [item1]);

    for (let i = 0; i < pages.length; i++) {
      expect(result.has(i)).toBe(true);
    }

    expect(result.get(1)).toContain(item1);
    expect(result.get(0)).toEqual([]);
    expect(result.get(2)).toEqual([]);
  });

  it("item lạc về trang cuối", () => {
    const pages = [{ sceneIndex: 0 }, { sceneIndex: 1 }];
    const itemLost = makeItem("item-lost", 99);
    const itemNull = makeItem("item-null", null);

    const result = learningByPage(pages, [itemLost, itemNull]);

    for (let i = 0; i < pages.length; i++) {
      expect(result.has(i)).toBe(true);
    }

    expect(result.get(1)).toContain(itemLost);
    expect(result.get(1)).toContain(itemNull);
    expect(result.get(0)).toEqual([]);

    const emptyResult = learningByPage([], [itemLost]);
    expect(emptyResult.size).toBe(0);
  });
});
