import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/app/components/Dialog", () => ({ default: ({ children }: { children: ReactNode }) => children }));

import { deactivationReason } from "@/app/features/staff/CreatorDeactivationDialog";
import { indexByCreator } from "@/app/features/staff/creatorMonthEarnings";
import type { AdminCreatorStatisticsRow } from "@/app/types/creatorAdmin";

describe("deactivationReason", () => {
  it("reads the reason from the stored afterState JSON", () => {
    expect(deactivationReason({ afterState: '{"status":"Suspended","reason":"Vi phạm bản quyền"}' })).toBe("Vi phạm bản quyền");
  });

  it.each([null, "", "không phải JSON", '{"status":"Suspended"}', '{"reason":5}'])("returns an empty string for %j", (afterState) => {
    expect(deactivationReason({ afterState })).toBe("");
  });
});

describe("indexByCreator", () => {
  it("keys statistics rows by creatorUserId", () => {
    const rows = [{ creatorUserId: 3, tier: "Partner" }, { creatorUserId: 9, tier: "Standard" }] as AdminCreatorStatisticsRow[];
    const map = indexByCreator(rows);
    expect(map.get(3)?.tier).toBe("Partner");
    expect(map.get(9)?.tier).toBe("Standard");
    expect(map.get(4)).toBeUndefined();
  });
});
