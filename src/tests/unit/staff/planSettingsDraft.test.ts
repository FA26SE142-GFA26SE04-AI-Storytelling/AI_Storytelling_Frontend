import { describe, expect, it } from "vitest";
import { isFieldDirty, isFieldValid, mergeForSave, toDraft, toRequest } from "@/app/features/staff/plan-settings/planSettingsDraft";
import type { PlanSettings } from "@/app/types/planSettings";

const settings: PlanSettings = {
  readingFundPercent: 40,
  creativeFundPercent: 10,
  minimumPayoutVnd: 0,
  creatorPeriodCloseDay: 1,
  payoutAccountChangeHoldDays: 3,
  creatorMonthlyAiCredits: 50,
  creatorMonthlySubmitCredits: 10,
  creatorWritingAssistPerDay: 20,
  partnerMonthlyAiCredits: 0,
  partnerMonthlySubmitCredits: 0,
  partnerWritingAssistPerDay: 20,
  partnerWindowDays: 90,
  partnerMinPublishedStories: 10,
  partnerMinCompletionPercent: 60,
  partnerMinValidReads: 600,
  partnerMaxViolationRemovals: 0,
  freeMaxChildProfiles: 1,
  freeWeeklyNewLibraryStories: 3,
  freeCanCopyRoadmapTemplates: false,
  freeReadAloudPerMonth: null,
  freeWritingAssistPerDay: 5,
  minimumReadSeconds: 60,
  validReadsPerStoryPerChildPerDay: 3,
  validReadsPerChildPerDay: 10,
  validReadsPerFamilyPerMonth: 200,
  trialAiCredits: 20,
  outlineRegenerationLimit: 3,
  contentRegenerationLimit: 2,
  imageRegenerationLimit: 3,
  audioRegenerationLimit: 2,
  updatedAt: "2026-12-09T09:08:00Z",
};

const withoutUpdatedAt = ({ updatedAt: _ignored, ...rest }: PlanSettings) => rest;

describe("planSettingsDraft", () => {
  it("toRequest(toDraft(s)) trả lại đúng cài đặt, bỏ updatedAt", () => {
    expect(toRequest(toDraft(settings))).toEqual(withoutUpdatedAt(settings));
  });

  it("mergeForSave chỉ lấy các trường được giao từ nháp, còn lại lấy từ bản mới nhất", () => {
    const draft = { ...toDraft(settings), minimumPayoutVnd: "50000", freeMaxChildProfiles: 7 };
    const latest = { ...settings, freeMaxChildProfiles: 9, minimumPayoutVnd: 1 };
    const body = mergeForSave(latest, draft, ["minimumPayoutVnd"]);
    expect(body.minimumPayoutVnd).toBe(50000);
    expect(body.freeMaxChildProfiles).toBe(9);
    expect(body).not.toHaveProperty("updatedAt");
  });

  it("đọc to để trống là không giới hạn; lượt đọc thư viện null giữ null", () => {
    const body = toRequest({ ...toDraft(settings), freeReadAloudPerMonth: "", freeWeeklyNewLibraryStories: null });
    expect(body.freeReadAloudPerMonth).toBeNull();
    expect(body.freeWeeklyNewLibraryStories).toBeNull();
  });

  it("API cũ thiếu tiêu chí đối tác thì dùng mặc định", () => {
    const old = { ...settings } as Partial<PlanSettings>;
    delete old.partnerWindowDays;
    delete old.partnerMaxViolationRemovals;
    const draft = toDraft(old as PlanSettings);
    expect(draft.partnerWindowDays).toBe(90);
    expect(draft.partnerMaxViolationRemovals).toBe(0);
    expect(isFieldDirty(draft, old as PlanSettings, "partnerWindowDays")).toBe(false);
  });

  it("kiểm tra khoảng giá trị như cũ", () => {
    const draft = toDraft(settings);
    expect(isFieldValid({ ...draft, creatorPeriodCloseDay: 29 }, "creatorPeriodCloseDay")).toBe(false);
    expect(isFieldValid({ ...draft, freeMaxChildProfiles: 0 }, "freeMaxChildProfiles")).toBe(false);
    expect(isFieldValid(draft, "creatorPeriodCloseDay")).toBe(true);
  });
});
