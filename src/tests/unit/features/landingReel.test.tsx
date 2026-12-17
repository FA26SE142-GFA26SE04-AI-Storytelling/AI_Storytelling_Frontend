import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import type { CommunityShowcaseStoryDto } from "@/app/types/backendContracts";

// Môi trường Node không có DOM: giả lập useState/useEffect, gọi thẳng component rồi duyệt cây phần tử.
const host = vi.hoisted(() => ({ state: undefined as unknown, effects: [] as (() => void)[], getCommunityShowcase: vi.fn() }));

vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (initial: unknown) => [host.state ?? initial, (next: unknown) => { host.state = next; }],
  useEffect: (fn: () => void) => { host.effects.push(fn); },
}));
vi.mock("@/app/lib/motion", () => ({ useRiseIn: () => ({ current: null }), useDrawIn: () => ({ current: null }), useReelMarquee: () => ({ current: null }) }));
vi.mock("@/app/services/storyService", () => ({ storyService: { getCommunityShowcase: host.getCommunityShowcase } }));

import LandingReel from "@/app/features/landing/LandingReel";

const story = (id: number, title: string) => ({ id, title, ageBand: "6-8", coverImageUrl: null }) as unknown as CommunityShowcaseStoryDto;

const render = (onPick = vi.fn()) => {
  host.effects = [];
  return LandingReel({ onPick }) as ReactElement | null;
};
/** Chạy effect lấy dữ liệu, đợi API xong rồi vẽ lại. */
const load = async (onPick = vi.fn()) => {
  render(onPick);
  host.effects.forEach((run) => run());
  await new Promise((r) => setTimeout(r, 0));
  return render(onPick);
};
const walk = (node: ReactNode, out: ReactElement[] = []): ReactElement[] => {
  if (Array.isArray(node)) node.forEach((n) => walk(n, out));
  else if (node && typeof node === "object") { out.push(node as ReactElement); walk((node as ReactElement<{ children?: ReactNode }>).props.children, out); }
  return out;
};
const texts = (node: ReactNode): string[] => walk(node).flatMap((el) => (typeof (el.props as { children?: unknown }).children === "string" ? [(el.props as { children: string }).children] : []));

describe("LandingReel", () => {
  beforeEach(() => { host.state = undefined; host.getCommunityShowcase.mockReset(); });

  it("API lỗi 401 thì không hiện gì", async () => {
    host.getCommunityShowcase.mockResolvedValue({ success: false, status: 401 });
    const tree = await load();
    expect(tree).toBeNull();
  });

  it("có truyện thì hiện tên truyện và gọi API showcase", async () => {
    host.getCommunityShowcase.mockResolvedValue({ success: true, data: [story(1, "Ếch con"), story(2, "Sen vàng")] });
    const tree = await load();
    const all = texts(tree);
    expect(all).toContain("Ếch con");
    expect(all).toContain("Sen vàng");
    expect(tree && walk(tree).some((el) => el.type === "ul")).toBe(true);
    expect(host.getCommunityShowcase).toHaveBeenCalledTimes(1);
  });

  it("bấm thẻ đầu tiên gọi onPick", async () => {
    host.getCommunityShowcase.mockResolvedValue({ success: true, data: [story(1, "Ếch con")] });
    const onPick = vi.fn();
    const tree = await load(onPick);
    const first = walk(tree).find((el) => el.type === "button") as ReactElement<{ onClick: () => void }>;
    first.props.onClick();
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
