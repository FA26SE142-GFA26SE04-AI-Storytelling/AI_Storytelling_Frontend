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
  learningRegenerationLimit: 3,
  aiTokenBudgetPerCredit: 250000,
  aiInputPricePerMillionTokensVnd: 7500,
  aiOutputPricePerMillionTokensVnd: 62500,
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

  it("giữ đủ 3 trường ngân sách / đơn giá, giá thập phân giữ nguyên", () => {
    const body = toRequest(toDraft({ ...settings, aiInputPricePerMillionTokensVnd: 7500.5 }));
    expect(body).toMatchObject({
      aiTokenBudgetPerCredit: 250000,
      aiInputPricePerMillionTokensVnd: 7500.5, aiOutputPricePerMillionTokensVnd: 62500,
    });
  });

  it.each([
    ["aiTokenBudgetPerCredit", 9999, false], ["aiTokenBudgetPerCredit", 10000, true],
    ["aiTokenBudgetPerCredit", 5000000, true], ["aiTokenBudgetPerCredit", 5000001, false],
    ["aiTokenBudgetPerCredit", "10000.5", false],
    ...(["aiInputPricePerMillionTokensVnd", "aiOutputPricePerMillionTokensVnd"] as const).flatMap((key) => [
      [key, -0.01, false], [key, 0, true], [key, "7500.12", true], [key, "7500.123", false],
      [key, 10000000, true], [key, "10000000.01", false], [key, "", false],
    ] as const),
  ] as const)("%s = %s hợp lệ: %s", (key, value, valid) => {
    expect(isFieldValid({ ...toDraft(settings), [key]: value }, key)).toBe(valid);
  });

  it("API cũ thiếu 3 trường ngân sách thì dùng mặc định và không coi là đã đổi", () => {
    const old = { ...settings } as Partial<PlanSettings>;
    delete old.aiTokenBudgetPerCredit;
    delete old.aiInputPricePerMillionTokensVnd;
    delete old.aiOutputPricePerMillionTokensVnd;
    const draft = toDraft(old as PlanSettings);
    expect([draft.aiTokenBudgetPerCredit,
      draft.aiInputPricePerMillionTokensVnd, draft.aiOutputPricePerMillionTokensVnd]).toEqual([250000, 0, 0]);
    for (const key of ["aiTokenBudgetPerCredit",
      "aiInputPricePerMillionTokensVnd", "aiOutputPricePerMillionTokensVnd"] as const) {
      expect(isFieldDirty(draft, old as PlanSettings, key)).toBe(false);
    }
  });

  const MEDIA_PRICES = ["aiImageOutputPricePerMillionTokensVnd", "aiSpeechOutputPricePerMillionTokensVnd", "aiSpeechToTextPricePerMinuteVnd"] as const;
  const withMedia: PlanSettings = {
    ...settings, aiImageOutputPricePerMillionTokensVnd: 1560000, aiSpeechOutputPricePerMillionTokensVnd: 234000.5, aiSpeechToTextPricePerMinuteVnd: 416,
  };

  it("gửi đủ 3 giá media, kể cả khi lưu từ tab khác", () => {
    expect(toRequest(toDraft(withMedia))).toEqual(withoutUpdatedAt(withMedia));
    expect(mergeForSave(withMedia, toDraft(withMedia), ["trialAiCredits"])).toMatchObject({ aiSpeechToTextPricePerMinuteVnd: 416 });
  });

  it.each(MEDIA_PRICES)("%s kiểm giới hạn và nhận ra khi đổi", (key) => {
    const draft = toDraft(withMedia);
    for (const [value, valid] of [[0, true], ["416.25", true], ["416.255", false], [10000000, true], ["10000000.01", false], [-1, false], ["", false]] as const)
      expect(isFieldValid({ ...draft, [key]: value }, key)).toBe(valid);
    expect(isFieldDirty(draft, withMedia, key)).toBe(false);
    expect(isFieldDirty({ ...draft, [key]: "5" }, withMedia, key)).toBe(true);
  });

  it.each(MEDIA_PRICES)("backend cũ không trả %s thì không gửi, không chặn lưu", (key) => {
    const draft = toDraft(settings);
    expect(JSON.parse(JSON.stringify(toRequest(draft)))).not.toHaveProperty(key);
    expect(isFieldValid(draft, key)).toBe(true);
    expect(isFieldDirty(draft, settings, key)).toBe(false);
  });

  it("backend cũ còn trả ngưỡng trả lượt đã bỏ thì không gửi lại", () => {
    const old = { ...settings, aiCreditRefundMaxUsedPercent: 30 } as PlanSettings;
    expect(toRequest(toDraft(old))).not.toHaveProperty("aiCreditRefundMaxUsedPercent");
    expect(mergeForSave(old, toDraft(old), ["trialAiCredits"])).not.toHaveProperty("aiCreditRefundMaxUsedPercent");
  });

  it("lưu ở tab khác giữ ngân sách theo bản mới nhất", () => {
    const draft = { ...toDraft(settings), aiTokenBudgetPerCredit: 100000 };
    const body = mergeForSave({ ...settings, aiTokenBudgetPerCredit: 300000 }, draft, ["outlineRegenerationLimit"]);
    expect(body.aiTokenBudgetPerCredit).toBe(300000);
  });

  it("kiểm tra khoảng giá trị như cũ", () => {
    const draft = toDraft(settings);
    expect(isFieldValid({ ...draft, creatorPeriodCloseDay: 29 }, "creatorPeriodCloseDay")).toBe(false);
    expect(isFieldValid({ ...draft, freeMaxChildProfiles: 0 }, "freeMaxChildProfiles")).toBe(false);
    expect(isFieldValid(draft, "creatorPeriodCloseDay")).toBe(true);
  });
});

describe("lượt gửi duyệt của phụ huynh", () => {
  const withParent = { ...settings, parentMonthlySubmitCredits: 2 };

  it("đọc 2, lưu được 0, chặn -1", () => {
    const draft = { ...toDraft(withParent), parentMonthlySubmitCredits: 0 as number | string };
    expect(toDraft(withParent).parentMonthlySubmitCredits).toBe(2);
    expect(isFieldValid(draft, "parentMonthlySubmitCredits")).toBe(true);
    expect(isFieldDirty(draft, withParent, "parentMonthlySubmitCredits")).toBe(true);
    expect(mergeForSave(withParent, draft, ["parentMonthlySubmitCredits"]).parentMonthlySubmitCredits).toBe(0);
    expect(isFieldValid({ ...draft, parentMonthlySubmitCredits: -1 }, "parentMonthlySubmitCredits")).toBe(false);
  });

  it("backend cũ không trả thì không coi là đã sửa và không gửi lên", () => {
    const draft = toDraft(settings);
    expect(isFieldDirty(draft, settings, "parentMonthlySubmitCredits")).toBe(false);
    expect(isFieldValid(draft, "parentMonthlySubmitCredits")).toBe(true);
    expect(JSON.stringify(toRequest(draft))).not.toContain("parentMonthlySubmitCredits");
  });
});
