import { useRef, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoryCard } from "@/app/lib/storyView";
import LibraryStoriesView from "@/app/features/library/LibraryStoriesView";
import { useLibraryDiscovery } from "@/app/features/library/useLibraryDiscovery";

type PagerProps = { page: number; totalPages: number; hasPrev: boolean; hasNext: boolean; onPage: (page: number) => void };
const pager = vi.hoisted(() => ({ last: null as unknown }));
// Giữ Pager thật, chỉ ghi lại props để gọi được nút chuyển trang trong môi trường không có DOM.
vi.mock("@/app/components/Pager", async (importOriginal) => {
  const { default: RealPager } = await importOriginal<typeof import("@/app/components/Pager")>();
  return {
    default: (props: PagerProps) => {
      pager.last = props;
      return <RealPager {...props} />;
    },
  };
});

function makeStories(count: number): StoryCard[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Truyện số ${i + 1}.`,
    ageBand: "6-8",
    topic: "Khám phá",
    fromAi: true,
    words: 100,
    tone: "ok",
    statusLabel: "Đã xuất bản",
    by: "Tác giả",
    cover: "red",
    createdAt: new Date(Date.UTC(2020, 0, 1) - i * 86_400_000).toISOString(),
    creator: true,
    viewCount: 1000 - i,
    favoriteCount: 0,
    raw: {
      id: i + 1, title: `Truyện số ${i + 1}.`, content: "", ageBand: "6-8", status: "Ready", isPublished: true, source: "Ai",
      genre: "Khám phá", createdAt: "2020-01-01T00:00:00Z", authorUserId: 1, language: "vi", description: null, moralLesson: null, coverImageUrl: null,
    },
  }) as StoryCard);
}

const noop = () => {};
function renderView(count: number, overrides: Partial<ComponentProps<typeof LibraryStoriesView>> = {}) {
  const stories = makeStories(count);
  const html = renderToStaticMarkup(
    <LibraryStoriesView
      page={1} onPageChange={noop}
      authors={{ authors: [], author: "all", onAuthor: noop }}
      stories={stories} sorted={stories} results={stories}
      storiesLoading={false} error={null} focused={false} sort="recent" genreF="all"
      topicEntries={[]} activeChips={[]} favoritedCards={[]} activeSpotlight="views" spotlightCards={[]}
      recommended={[]} showRecommended={false} pickKidName={null} matchingRoadmapsCount={0}
      onGenreChange={noop} onSortChange={noop} onClearFilters={noop} onRetry={noop} onPickStory={noop} onJumpToRoadmaps={noop}
      {...overrides}
    />,
  );
  const grid = html.slice(html.indexOf('class="lib-grid"'));
  return { html, grid, cards: grid.match(/class="bk lib-card"/g)?.length ?? 0 };
}

beforeEach(() => { pager.last = null; });
afterEach(() => vi.unstubAllGlobals());

describe("LibraryStoriesView pagination", () => {
  it.each([false, true])("shows 24 stories per page and keeps the total (focused: %s)", (focused) => {
    const first = renderView(30, { focused });
    expect(first.cards).toBe(24);
    expect(first.grid).toContain("1/2");
    expect(first.html).toContain("30");

    const second = renderView(30, { focused, page: 2 });
    expect(second.cards).toBe(6);
    expect(second.grid).toContain("Truyện số 25.");
    expect(second.grid).not.toContain("Truyện số 24.");
    expect(second.grid).toContain("2/2");
  });

  it("keeps the full total in the all-stories heading", () => {
    expect(renderView(30, { page: 2 }).html).toMatch(/role="status">30 truyện</);
  });

  it("hides the pager when everything fits on one page", () => {
    const { html, cards } = renderView(24);
    expect(cards).toBe(24);
    expect(html).not.toContain('class="pager"');
  });

  it("falls back to the last page when the catalogue shrinks", () => {
    const { grid, cards } = renderView(30, { page: 3 });
    expect(cards).toBe(6);
    expect(grid).toContain("2/2");
  });

  it("continues ranks across pages", () => {
    const { grid } = renderView(30, { focused: true, sort: "views", page: 2 });
    expect(grid.match(/#\d+/g)).toEqual(["#25", "#26", "#27", "#28", "#29", "#30"]);
  });

  it.each([[false, "lib-all-heading"], [true, "lib-results-heading"]] as const)(
    "changes page and moves focus to the grid heading (focused: %s)",
    (focused, headingId) => {
      const heading = { focus: vi.fn(), scrollIntoView: vi.fn() };
      const getElementById = vi.fn(() => heading);
      const onPageChange = vi.fn();
      renderView(30, { focused, onPageChange });
      vi.stubGlobal("document", { getElementById });
      (pager.last as PagerProps).onPage(2);
      expect(onPageChange).toHaveBeenCalledWith(2);
      expect(getElementById).toHaveBeenCalledWith(headingId);
      expect(heading.focus).toHaveBeenCalledOnce();
      expect(heading.scrollIntoView).toHaveBeenCalledOnce();
    },
  );
});

type Discovery = ReturnType<typeof useLibraryDiscovery>;
/** Chạy lần lượt từng bước trên hook thật (setState trong lúc render) và trả về số trang sau mỗi bước. */
function pagesAfter(steps: ((d: Discovery) => void)[], storiesAt: (step: number) => StoryCard[]) {
  const pages: number[] = [];
  function Probe() {
    const step = useRef(0);
    const d = useLibraryDiscovery({ stories: storiesAt(step.current), templates: null, kids: [], pickKid: null, tab: "stories" });
    pages.push(d.page);
    const run = steps[step.current];
    if (run) {
      step.current += 1;
      run(d);
    }
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return pages;
}

describe("useLibraryDiscovery page", () => {
  const stories = makeStories(60);
  it.each<[string, (d: Discovery) => void]>([
    ["query", (d) => d.setQ("truyện")],
    ["status", (d) => d.setStatus("ready")],
    ["genre", (d) => d.setGenreF("Khám phá")],
    ["age", (d) => d.setAgeF("6-8")],
    ["source", (d) => d.setSrcF("ai")],
    ["duration", (d) => d.extraFilters.onDuration("short")],
    ["author", (d) => d.extraFilters.onAuthor("1")],
    ["sort", (d) => d.setSort("views")],
  ])("returns to page 1 when %s changes", (_name, change) => {
    expect(pagesAfter([(d) => d.setPage(2), change], () => stories)).toEqual([1, 2, 1]);
  });

  it("keeps the page when only the catalogue reloads", () => {
    const reloaded = makeStories(59);
    expect(pagesAfter([(d) => d.setPage(2), (d) => d.setPage(2)], (step) => (step < 2 ? stories : reloaded))).toEqual([1, 2, 2]);
  });
});
