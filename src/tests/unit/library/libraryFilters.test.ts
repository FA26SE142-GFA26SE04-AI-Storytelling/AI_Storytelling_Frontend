import { describe, expect, it } from "vitest";
import type { StoryCard } from "@/app/lib/storyView";
import type * as B from "@/app/types/backendContracts";
import {
  canonicalAgeLabel,
  collectAgeOptions,
  collectStoryAgeOptions,
  collectDurationOptions,
  collectLibraryAuthors,
  countActiveFilters,
  countPopoverFilters,
  displayAuthorOf,
  estimatedReadingMinutes,
  filterAndSortStories,
  filterRoadmaps,
  isFocusedCatalog,
  isNewStory,
  LIBRARY_PAGE_SIZE,
  normalizeAgeKey,
  paginateStories,
  rankForStory,
  recommendedStories,
  shouldShowRecommended,
  sortByNewest,
  sourceOf,
  statusOf,
  topicOf,
  genresOf,
  withExtraGenres,
  type LibraryFilterState,
} from "@/app/features/library/libraryFilters";

function makeCard(overrides: Partial<Omit<StoryCard, "raw">> & { raw?: Partial<StoryCard["raw"]> } = {}): StoryCard {
  const { raw: rawOverrides, ...rest } = overrides;
  return {
    id: 1,
    title: "Ếch con khám phá",
    ageBand: "6-8",
    topic: "Khám phá",
    fromAi: true,
    words: 120,
    tone: "ok",
    statusLabel: "Đã xuất bản",
    by: "Bạn",
    cover: 'center / cover no-repeat url("/default-cover.svg")',
    createdAt: "2026-11-10T00:00:00Z",
    ...rest,
    raw: {
      id: rest.id ?? 1,
      title: rest.title ?? "Ếch con khám phá",
      content: "Nội dung mẫu.",
      ageBand: rest.ageBand ?? "6-8",
      status: "Ready",
      isPublished: true,
      source: "Ai",
      genre: rest.topic ?? "Khám phá",
      createdAt: rest.createdAt ?? "2026-11-10T00:00:00Z",
      authorUserId: 1,
      language: "vi",
      description: "Mô tả mẫu",
      moralLesson: "Biết giúp đỡ bạn bè",
      coverImageUrl: null,
      ...rawOverrides,
    },
  };
}

const DEFAULT_FILTERS: LibraryFilterState = {
  query: "",
  status: "all",
  genre: "all",
  age: "all",
  source: "all",
  duration: "all",
  author: "all",
  sort: "recent",
};

describe("libraryFilters", () => {
  it("buckets estimated reading times at the exact boundaries and ignores missing content", () => {
    const stories = [0, 599, 600, 1199, 1200, 1800, 1801].map((words, id) => makeCard({ id, words }));
    expect(collectDurationOptions(stories).map(({ count }) => count)).toEqual([1, 2, 2, 1]);
    expect(filterAndSortStories(stories, { ...DEFAULT_FILTERS, duration: "10-to-15" }).map(({ words }) => words))
      .toEqual([1200, 1800]);
  });

  it("ranks named community authors by story count and filters by ID even when names match", () => {
    const author = (id: number, authorUserId: number, authorName: string | null, creator = true) =>
      makeCard({ id, creator, raw: { authorUserId, authorName } });
    const stories = [author(1, 10, "Sen"), author(2, 10, null), author(3, 20, "Sen"), author(4, 10, "Sen", false), author(5, 30, null)];
    expect(collectLibraryAuthors(stories)).toEqual([
      { key: "10", label: "Sen", count: 2, isPartner: false }, { key: "20", label: "Sen", count: 1, isPartner: false },
    ]);
    expect(filterAndSortStories(stories, { ...DEFAULT_FILTERS, author: "10" }).map(({ id }) => id)).toEqual([1, 2]);
  });
  it("marks an author as partner when any of their stories carries authorIsPartner", () => {
    const story = (id: number, authorUserId: number, authorIsPartner?: boolean) =>
      makeCard({ id, creator: true, raw: { authorUserId, authorName: `Tác giả ${authorUserId}`, authorIsPartner } });
    const authors = collectLibraryAuthors([story(1, 10, false), story(2, 10, true), story(3, 20), story(4, 20, false)]);
    expect(authors.map(({ key, isPartner }) => [key, isPartner])).toEqual([["10", true], ["20", false]]);
  });
  it("normalizes whitespace topics and resolves story source and status", () => {
    const blankTopic = makeCard({ topic: "   ", creator: true });
    const familyDraft = makeCard({ family: true, fromAi: false, raw: { status: "MediaProcessing", isPublished: false } });
    const manual = makeCard({ fromAi: false });

    expect(topicOf(blankTopic)).toBe("Khác");
    expect(sourceOf(blankTopic)).toBe("creator");
    expect(sourceOf(familyDraft)).toBe("family");
    expect(sourceOf(manual)).toBe("manual");
    expect(statusOf(blankTopic)).toBe("ready");
    expect(statusOf(familyDraft)).toBe("media");
  });

  it("identifies new stories within the 3-day window and handles invalid or future timestamps safely", () => {
    const now = Date.parse("2026-11-22T12:00:00Z");
    expect(isNewStory(makeCard({ createdAt: "2026-11-21T00:00:00Z" }), now)).toBe(true);
    expect(isNewStory(makeCard({ createdAt: "2026-11-19T12:00:01Z" }), now)).toBe(true);
    expect(isNewStory(makeCard({ createdAt: "2026-11-19T12:00:00Z" }), now)).toBe(false);
    expect(isNewStory(makeCard({ createdAt: "2026-11-23T00:00:00Z" }), now)).toBe(false);
    expect(isNewStory(makeCard({ createdAt: "not-a-date" }), now)).toBe(false);
  });

  it("filters by query (title or topic), genre, ageBand, source, status and sorts accurately", () => {
    const a = makeCard({
      id: 1,
      title: "Chuyến đi đầm sen",
      topic: " Thiên nhiên ",
      ageBand: "6-8",
      creator: true,
      viewCount: 15,
      favoriteCount: 9,
      createdAt: "2026-11-01T00:00:00Z",
    });
    const b = makeCard({
      id: 2,
      title: "Phi hành gia nhí",
      topic: "Khoa học",
      ageBand: "9-10",
      fromAi: true,
      viewCount: 80,
      favoriteCount: 3,
      createdAt: "2026-11-20T00:00:00Z",
    });
    const c = makeCard({
      id: 3,
      title: "Bạn thỏ dũng cảm",
      topic: "Tình bạn",
      ageBand: "6-8",
      fromAi: false,
      createdAt: "2026-11-15T00:00:00Z",
      raw: { status: "MediaProcessing", isPublished: false },
    });

    const newest = sortByNewest([a, b, c]);
    expect(newest.map((s) => s.id)).toEqual([2, 3, 1]);

    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, query: "  thiên nhiên " }).map((s) => s.id)).toEqual([1]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, genre: "Thiên nhiên" }).map((s) => s.id)).toEqual([1]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, age: "9-10" }).map((s) => s.id)).toEqual([2]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, source: "creator" }).map((s) => s.id)).toEqual([1]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, status: "media" }).map((s) => s.id)).toEqual([3]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, sort: "views" }).map((s) => s.id)).toEqual([2, 1, 3]);
    expect(filterAndSortStories(newest, { ...DEFAULT_FILTERS, sort: "favorites" }).map((s) => s.id)).toEqual([1, 2, 3]);
    expect(filterAndSortStories([], { ...DEFAULT_FILTERS, query: "abc" })).toEqual([]);
  });

  it("matches normalized age bands for recommendations and avoids duplicating tiny catalogs", () => {
    expect(normalizeAgeKey("Age_6_8")).toBe("6-8 tuổi");
    expect(normalizeAgeKey("6-8")).toBe("6-8 tuổi");
    expect(normalizeAgeKey("6–8")).toBe("6-8 tuổi");

    const s1 = makeCard({ id: 1, ageBand: "6-8" });
    const s2 = makeCard({ id: 2, ageBand: "9-10" });
    const s3 = makeCard({ id: 3, ageBand: "6-8", raw: { status: "MediaProcessing", isPublished: false } });

    const rec = recommendedStories([s1, s2, s3], [{ ageBand: "Age_6_8" }]);
    expect(rec.map((s) => s.id)).toEqual([1]);
    expect(shouldShowRecommended([s1, s2, s3], rec, false)).toBe(true);

    const onlyOne = recommendedStories([s1], [{ ageBand: "Age_6_8" }]);
    expect(shouldShowRecommended([s1], onlyOne, false)).toBe(false);
    expect(shouldShowRecommended([s1], onlyOne, true)).toBe(true);
    expect(shouldShowRecommended([s1], [], true)).toBe(false);
  });

  it("recommends and filters by the exact age when stories have one, and falls back to the age band otherwise", () => {
    const seven = makeCard({ id: 1, ageBand: "6-8", raw: { targetAge: 7 } });
    const eight = makeCard({ id: 2, ageBand: "6-8", raw: { targetAge: 8 } });
    const untagged = makeCard({ id: 3, ageBand: "6-8" });
    const older = makeCard({ id: 4, ageBand: "9-10", raw: { targetAge: 9 } });
    const all = [seven, eight, untagged, older];

    // Bé có tuổi cụ thể: chỉ truyện đúng tuổi, truyện chưa có tuổi cụ thể dùng nhóm tuổi.
    expect(recommendedStories(all, [{ age: 7, ageBand: "6-8" }]).map((s) => s.id)).toEqual([1, 3]);
    // Bé chưa có tuổi cụ thể: so theo nhóm tuổi như trước.
    expect(recommendedStories(all, [{ age: null, ageBand: "6-8" }]).map((s) => s.id)).toEqual([1, 2, 3]);

    expect(collectStoryAgeOptions(all).map((o) => [o.key, o.label, o.count])).toEqual([
      ["age:7", "7 tuổi", 1],
      ["age:8", "8 tuổi", 1],
      ["age:9", "9 tuổi", 1],
      ["6-8 tuổi", "6–8 tuổi", 1],
    ]);
    expect(filterAndSortStories(all, { ...DEFAULT_FILTERS, age: "age:7" }).map((s) => s.id)).toEqual([1]);
    expect(filterAndSortStories(all, { ...DEFAULT_FILTERS, age: "6-8" }).map((s) => s.id)).toEqual([3]);
  });

  it("tracks active counts, popover counts, focused catalog state, and roadmap filtering", () => {
    expect(countActiveFilters(DEFAULT_FILTERS)).toBe(0);
    expect(countPopoverFilters(DEFAULT_FILTERS)).toBe(0);
    expect(isFocusedCatalog(DEFAULT_FILTERS)).toBe(false);

    const withGenreOnly: LibraryFilterState = { ...DEFAULT_FILTERS, genre: "Khám phá" };
    expect(countActiveFilters(withGenreOnly)).toBe(1);
    expect(countPopoverFilters(withGenreOnly)).toBe(0);
    expect(isFocusedCatalog(withGenreOnly)).toBe(true);

    expect(isFocusedCatalog({ ...DEFAULT_FILTERS, sort: "views" })).toBe(true);
    expect(isFocusedCatalog({ ...DEFAULT_FILTERS, query: "ếch" })).toBe(true);

    const templates = [
      {
        id: 1,
        name: "Bộ khám phá",
        description: "Đọc vui mỗi tối",
        ageBand: "6-8",
        categories: [{ id: 1, code: "nature", displayName: "Thiên nhiên" }],
      },
      {
        id: 2,
        name: "Vũ trụ kỳ thú",
        description: null,
        ageBand: "9-10",
        categories: [{ id: 2, code: "science", displayName: "Khoa học" }],
      },
    ] as unknown as B.RoadmapLibraryItemDto[];

    expect(filterRoadmaps(null, "abc")).toEqual([]);
    expect(filterRoadmaps(templates, "thiên nhiên").map((t) => t.id)).toEqual([1]);
    expect(filterRoadmaps(templates, "", "9-10").map((t) => t.id)).toEqual([2]);
    expect(filterRoadmaps(templates, "", "Age_9_10").map((t) => t.id)).toEqual([2]);
    expect(filterRoadmaps(templates, "không tồn tại")).toEqual([]);
  });

  it("deduplicates mixed ageBand formats, stays idempotent, gates rank pills on positive stats, and prevents anonymous community misattribution", () => {
    expect(normalizeAgeKey("6-8 tuổi")).toBe("6-8 tuổi");
    expect(canonicalAgeLabel("6-8")).toBe("6–8 tuổi");
    expect(canonicalAgeLabel("Age_6_8")).toBe("6–8 tuổi");
    expect(canonicalAgeLabel("6–8 tuổi")).toBe("6–8 tuổi");

    const s1 = makeCard({ id: 1, ageBand: "6-8", creator: true, viewCount: 50, favoriteCount: 0, raw: { authorName: "Cô Sen" } });
    const s2 = makeCard({ id: 2, ageBand: "Age_6_8", creator: true, viewCount: 0, favoriteCount: 12, raw: { authorName: null } });
    const s3 = makeCard({ id: 3, ageBand: "Age_9_10", fromAi: true, raw: { authorName: null } });
    const s4 = makeCard({ id: 4, ageBand: "9-10", fromAi: false });

    const options = collectAgeOptions([s1, s2, s3, s4]);
    expect(options).toEqual([
      { key: "6-8 tuổi", label: "6–8 tuổi", count: 2 },
      { key: "9-10 tuổi", label: "9–10 tuổi", count: 2 },
    ]);

    expect(filterAndSortStories([s1, s2, s3, s4], { ...DEFAULT_FILTERS, age: "6-8 tuổi" }).map((s) => s.id)).toEqual([1, 2]);
    expect(filterAndSortStories([s1, s2, s3, s4], { ...DEFAULT_FILTERS, age: "Age_9_10" }).map((s) => s.id)).toEqual([3, 4]);

    expect(rankForStory(s1, 0, "recent")).toBeUndefined();
    expect(rankForStory(s1, 0, "views")).toBe(1);
    expect(rankForStory(s2, 1, "views")).toBeUndefined();
    expect(rankForStory(s3, 2, "views")).toBeUndefined();
    expect(rankForStory(s2, 0, "favorites")).toBe(1);
    expect(rankForStory(s1, 1, "favorites")).toBeUndefined();

    expect(displayAuthorOf(s1)).toBe("Cô Sen");
    expect(displayAuthorOf(s2)).toBe("Tác giả cộng đồng");
    expect(displayAuthorOf(s3)).toBe("Bạn");

    expect(estimatedReadingMinutes(makeCard({ words: 0 }))).toBeNull();
    expect(estimatedReadingMinutes(makeCard({ words: 840 }))).toBe(7);
    expect(filterAndSortStories([s1, s2, s3], { ...DEFAULT_FILTERS, query: "cô sen" }).map((s) => s.id)).toEqual([1]);
  });
});

describe("paginateStories", () => {
  const cards = (count: number) => Array.from({ length: count }, (_, i) => makeCard({ id: i + 1 }));

  it("splits the list into pages of 24 stories", () => {
    expect(LIBRARY_PAGE_SIZE).toBe(24);
    expect(paginateStories([], 1)).toEqual({ items: [], page: 1, totalPages: 1, offset: 0 });
    expect(paginateStories(cards(24), 1)).toMatchObject({ page: 1, totalPages: 1, offset: 0 });
    expect(paginateStories(cards(24), 1).items).toHaveLength(24);
    const second = paginateStories(cards(25), 2);
    expect(second).toMatchObject({ page: 2, totalPages: 2, offset: 24 });
    expect(second.items.map((s) => s.id)).toEqual([25]);
    expect(paginateStories(cards(60), 3).items.map((s) => s.id)).toEqual(Array.from({ length: 12 }, (_, i) => 49 + i));
  });

  it("clamps pages outside the available range", () => {
    expect(paginateStories(cards(30), 3)).toMatchObject({ page: 2, totalPages: 2, offset: 24 });
    expect(paginateStories(cards(30), 0)).toMatchObject({ page: 1, offset: 0 });
  });
});

describe("thể loại chọn thêm lúc gửi duyệt", () => {
  const catalog = new Set(["Phiêu lưu", "Toán học"]); // không có nhóm Cảnh báo an toàn
  const find = (stories: StoryCard[], over: Partial<LibraryFilterState>) => filterAndSortStories(stories, { ...DEFAULT_FILTERS, ...over }).map((s) => s.id);
  const [added, plain, unnamed] = withExtraGenres([
    makeCard({ id: 1, topic: "Phiêu lưu", raw: { categories: ["Bạo lực", "Phiêu lưu", "Toán học"] } }),
    makeCard({ id: 2, topic: "Phiêu lưu" }),
    makeCard({ id: 3, topic: "Khác", raw: { genre: null, categories: ["Toán học"] } }),
  ], catalog);

  it("lọc và tìm được theo cả thể loại chọn thêm, không lặp lại thể loại ở bước 1", () => {
    expect(genresOf(added)).toEqual(["Phiêu lưu", "Toán học"]);
    expect(genresOf(unnamed)).toEqual(["Toán học"]);
    expect(find([added, plain, unnamed], { genre: "Toán học" })).toEqual([1, 3]);
    expect(find([added, plain, unnamed], { genre: "Phiêu lưu" })).toEqual([1, 2]);
    expect(find([added, plain, unnamed], { query: "toán học" })).toEqual([1, 3]);
  });

  it("nhãn cảnh báo an toàn không thành thể loại để bấm tìm; chưa có danh mục thì giữ như cũ", () => {
    expect(find([added, plain, unnamed], { genre: "Bạo lực" })).toEqual([]);
    expect(genresOf(withExtraGenres([makeCard({ raw: { categories: ["Toán học"] } })], new Set())[0])).toEqual(["Khám phá"]);
  });
});
