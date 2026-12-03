import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import KidStoryPopup from "@/app/features/kid/KidStoryPopup";
import type { ChildStory } from "@/app/types/childReading";

const baseStory: ChildStory = {
  storyId: 1,
  title: "Chú ếch",
  coverImageUrl: null,
  description: null,
  source: "x",
};

describe("KidStoryPopup", () => {
  it("hiện Đọc từ đầu và Đọc tiếp khi đang đọc dở, không hiện Đọc truyện", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: true,
          lastPage: 3,
          totalPages: 8,
          completionPercent: 60,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain("Đọc từ đầu");
    expect(html).toContain("Đọc tiếp");
    expect(html).not.toContain("Đọc truyện");
  });

  it("chỉ hiện Đọc truyện và không có progressbar khi chưa đọc và completionPercent là null", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: false,
          completionPercent: null,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain("Đọc truyện");
    expect(html).not.toContain("Đọc từ đầu");
    expect(html).not.toContain('role="progressbar"');
  });

  it("hiện progressbar với aria-valuenow 40 khi completionPercent là 40", () => {
    const html = renderToStaticMarkup(
      <KidStoryPopup
        story={{
          ...baseStory,
          inProgress: false,
          completionPercent: 40,
        }}
        busy={false}
        onClose={() => {}}
        onRead={() => {}}
      />,
    );

    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="40"');
  });
});
