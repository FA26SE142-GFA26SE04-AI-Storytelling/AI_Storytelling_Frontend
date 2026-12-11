import { describe, expect, it } from "vitest";
import { badgeShelf } from "@/app/features/learning/learningData";
import type { ChildBadge } from "@/app/types/childReading";

const badge = (code: string, earnedAt: string | null): ChildBadge =>
  ({ code, name: code, description: "", howToEarn: `Cách nhận ${code}`, iconUrl: null, earned: earnedAt !== null, earnedAt });

describe("kệ huy hiệu của bé (phụ huynh xem)", () => {
  it("huy hiệu mới nhận đứng đầu, chưa nhận giữ thứ tự hiển thị", () => {
    const shelf = badgeShelf([
      badge("A", null),
      badge("B", "2026-12-01T08:00:00Z"),
      badge("C", "2026-12-10T08:00:00Z"),
      badge("D", null),
    ]);
    expect(shelf.earned.map((b) => b.code)).toEqual(["C", "B"]);
    expect(shelf.locked.map((b) => b.code)).toEqual(["A", "D"]);
    expect(shelf.total).toBe(4);
  });

  it("chưa tải được thì không có gì", () => {
    expect(badgeShelf(null)).toEqual({ earned: [], locked: [], total: 0 });
  });
});
