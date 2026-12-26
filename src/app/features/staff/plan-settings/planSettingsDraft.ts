import type { PlanSettings, UpdatePlanSettingsRequest } from "@/app/types/planSettings";
import { MAX_REGENERATION_LIMIT } from "./PlanRegenerationSection";
import { validReadLimitFields } from "./PlanValidReadSection";
import { partnerCriteriaFields } from "./PlanPartnerCriteriaSection";

/** Phần thuần của nháp cài đặt, dùng chung cho mọi nhóm cài đặt. */
export interface DraftState {
  readingFundPercent: number | string;
  creativeFundPercent: number | string;
  minimumPayoutVnd: number | string;
  creatorPeriodCloseDay: number | string;
  payoutAccountChangeHoldDays: number | string;
  creatorMonthlyAiCredits: number | string;
  creatorMonthlySubmitCredits: number | string;
  creatorWritingAssistPerDay: number | string;
  partnerMonthlyAiCredits: number | string;
  partnerMonthlySubmitCredits: number | string;
  partnerWritingAssistPerDay: number | string;
  partnerWindowDays: number | string;
  partnerMinPublishedStories: number | string;
  partnerMinCompletionPercent: number | string;
  partnerMinValidReads: number | string;
  partnerMaxViolationRemovals: number | string;
  freeMaxChildProfiles: number | string;
  freeWeeklyNewLibraryStories: number | string | null;
  freeCanCopyRoadmapTemplates: boolean;
  freeReadAloudPerMonth: number | string | null;
  freeWritingAssistPerDay: number | string;
  minimumReadSeconds: number | string;
  validReadsPerStoryPerChildPerDay: number | string;
  validReadsPerChildPerDay: number | string;
  validReadsPerFamilyPerMonth: number | string;
  trialAiCredits: number | string;
  outlineRegenerationLimit: number | string;
  contentRegenerationLimit: number | string;
  imageRegenerationLimit: number | string;
  audioRegenerationLimit: number | string;
  learningRegenerationLimit: number | string;
  aiTokenBudgetPerCredit: number | string;
  aiInputPricePerMillionTokensVnd: number | string;
  aiOutputPricePerMillionTokensVnd: number | string;
  /** undefined khi backend cũ chưa có. */
  parentMonthlySubmitCredits?: number | string;
  /** Ba giá media: undefined khi backend cũ chưa có, lúc đó không hiện ô và không gửi. */
  aiImageOutputPricePerMillionTokensVnd?: number | string;
  aiSpeechOutputPricePerMillionTokensVnd?: number | string;
  aiSpeechToTextPricePerMinuteVnd?: number | string;
}

/** Khoảng ngân sách và đơn giá token AI, khớp backend (PlanSettingsService). */
export const MIN_AI_TOKEN_BUDGET = 10_000;
export const MAX_AI_TOKEN_BUDGET = 5_000_000;
export const MAX_AI_TOKEN_PRICE_VND = 10_000_000;

/** Giá trị mặc định khi API cũ chưa trả các trường ngân sách / đơn giá. */
export const DEFAULT_AI_BUDGET = {
  aiTokenBudgetPerCredit: 250000,
  aiInputPricePerMillionTokensVnd: 0,
  aiOutputPricePerMillionTokensVnd: 0,
};

type AiBudgetKey = keyof typeof DEFAULT_AI_BUDGET;
export const AI_MEDIA_PRICE_KEYS = [
  "aiImageOutputPricePerMillionTokensVnd",
  "aiSpeechOutputPricePerMillionTokensVnd",
  "aiSpeechToTextPricePerMinuteVnd",
] as const;
const AI_PRICE_KEYS: ReadonlySet<keyof DraftState> = new Set([
  "aiInputPricePerMillionTokensVnd", "aiOutputPricePerMillionTokensVnd", ...AI_MEDIA_PRICE_KEYS,
]);

/** Backend cũ chưa có trường này: không hiện ô, không kiểm tra, không gửi lên. */
const OPTIONAL_KEYS: readonly string[] = [...AI_MEDIA_PRICE_KEYS, "parentMonthlySubmitCredits"];
const isMissingField = (draft: DraftState, key: keyof DraftState) => draft[key] === undefined && OPTIONAL_KEYS.includes(key);

export const DEFAULT_PARTNER_CRITERIA = {
  partnerWindowDays: 90,
  partnerMinPublishedStories: 10,
  partnerMinCompletionPercent: 60,
  partnerMinValidReads: 600,
  partnerMaxViolationRemovals: 0,
} as const;

export const SETTINGS_KEYS: (keyof UpdatePlanSettingsRequest)[] = [
  "readingFundPercent",
  "creativeFundPercent",
  "minimumPayoutVnd",
  "creatorPeriodCloseDay",
  "payoutAccountChangeHoldDays",
  "creatorMonthlyAiCredits",
  "creatorMonthlySubmitCredits",
  "creatorWritingAssistPerDay",
  "partnerMonthlyAiCredits",
  "partnerMonthlySubmitCredits",
  "partnerWritingAssistPerDay",
  "partnerWindowDays",
  "partnerMinPublishedStories",
  "partnerMinCompletionPercent",
  "partnerMinValidReads",
  "partnerMaxViolationRemovals",
  "freeMaxChildProfiles",
  "freeWeeklyNewLibraryStories",
  "freeCanCopyRoadmapTemplates",
  "freeReadAloudPerMonth",
  "freeWritingAssistPerDay",
  "minimumReadSeconds",
  "validReadsPerStoryPerChildPerDay",
  "validReadsPerChildPerDay",
  "validReadsPerFamilyPerMonth",
  "trialAiCredits",
  "outlineRegenerationLimit",
  "contentRegenerationLimit",
  "imageRegenerationLimit",
  "audioRegenerationLimit",
  "learningRegenerationLimit",
  "aiTokenBudgetPerCredit",
  "aiInputPricePerMillionTokensVnd",
  "aiOutputPricePerMillionTokensVnd",
  "parentMonthlySubmitCredits",
  ...AI_MEDIA_PRICE_KEYS,
];

export function toDraft(settings: PlanSettings): DraftState {
  return {
    readingFundPercent: settings.readingFundPercent,
    creativeFundPercent: settings.creativeFundPercent,
    minimumPayoutVnd: settings.minimumPayoutVnd,
    creatorPeriodCloseDay: settings.creatorPeriodCloseDay,
    payoutAccountChangeHoldDays: settings.payoutAccountChangeHoldDays ?? 0,
    creatorMonthlyAiCredits: settings.creatorMonthlyAiCredits,
    creatorMonthlySubmitCredits: settings.creatorMonthlySubmitCredits,
    creatorWritingAssistPerDay: settings.creatorWritingAssistPerDay,
    partnerMonthlyAiCredits: settings.partnerMonthlyAiCredits,
    partnerMonthlySubmitCredits: settings.partnerMonthlySubmitCredits,
    partnerWritingAssistPerDay: settings.partnerWritingAssistPerDay,
    partnerWindowDays: settings.partnerWindowDays ?? DEFAULT_PARTNER_CRITERIA.partnerWindowDays,
    partnerMinPublishedStories: settings.partnerMinPublishedStories ?? DEFAULT_PARTNER_CRITERIA.partnerMinPublishedStories,
    partnerMinCompletionPercent: settings.partnerMinCompletionPercent ?? DEFAULT_PARTNER_CRITERIA.partnerMinCompletionPercent,
    partnerMinValidReads: settings.partnerMinValidReads ?? DEFAULT_PARTNER_CRITERIA.partnerMinValidReads,
    partnerMaxViolationRemovals: settings.partnerMaxViolationRemovals ?? DEFAULT_PARTNER_CRITERIA.partnerMaxViolationRemovals,
    freeMaxChildProfiles: settings.freeMaxChildProfiles,
    freeWeeklyNewLibraryStories: settings.freeWeeklyNewLibraryStories,
    freeCanCopyRoadmapTemplates: settings.freeCanCopyRoadmapTemplates,
    freeReadAloudPerMonth: settings.freeReadAloudPerMonth,
    freeWritingAssistPerDay: settings.freeWritingAssistPerDay,
    minimumReadSeconds: settings.minimumReadSeconds,
    validReadsPerStoryPerChildPerDay: settings.validReadsPerStoryPerChildPerDay,
    validReadsPerChildPerDay: settings.validReadsPerChildPerDay,
    validReadsPerFamilyPerMonth: settings.validReadsPerFamilyPerMonth,
    trialAiCredits: settings.trialAiCredits,
    outlineRegenerationLimit: settings.outlineRegenerationLimit,
    contentRegenerationLimit: settings.contentRegenerationLimit,
    imageRegenerationLimit: settings.imageRegenerationLimit,
    audioRegenerationLimit: settings.audioRegenerationLimit,
    learningRegenerationLimit: settings.learningRegenerationLimit ?? 3,
    aiTokenBudgetPerCredit: settings.aiTokenBudgetPerCredit ?? DEFAULT_AI_BUDGET.aiTokenBudgetPerCredit,
    aiInputPricePerMillionTokensVnd: settings.aiInputPricePerMillionTokensVnd ?? DEFAULT_AI_BUDGET.aiInputPricePerMillionTokensVnd,
    aiOutputPricePerMillionTokensVnd: settings.aiOutputPricePerMillionTokensVnd ?? DEFAULT_AI_BUDGET.aiOutputPricePerMillionTokensVnd,
    parentMonthlySubmitCredits: settings.parentMonthlySubmitCredits,
    aiImageOutputPricePerMillionTokensVnd: settings.aiImageOutputPricePerMillionTokensVnd,
    aiSpeechOutputPricePerMillionTokensVnd: settings.aiSpeechOutputPricePerMillionTokensVnd,
    aiSpeechToTextPricePerMinuteVnd: settings.aiSpeechToTextPricePerMinuteVnd,
  };
}

/** Trần của mức chi tối thiểu cho Creator, khớp với API. */
export const MAX_MINIMUM_PAYOUT_VND = 1_000_000_000;
/** Ngày chốt kỳ muộn nhất: tháng nào cũng có ngày 28. */
export const MAX_CREATOR_PERIOD_CLOSE_DAY = 28;
export const MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS = 30;
/** Đơn giá token: số trong [0, MAX_AI_TOKEN_PRICE_VND], tối đa 2 chữ số thập phân (database lưu 2 chữ số). */
function isValidPrice(val: unknown): boolean {
  if (typeof val !== "number" && typeof val !== "string") return false;
  const text = String(val).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return false;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= MAX_AI_TOKEN_PRICE_VND;
}

function isValidInteger(val: unknown, min: number, max = Infinity): boolean {
  if (typeof val === "number") {
    return Number.isInteger(val) && val >= min && val <= max;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    return !Number.isNaN(n) && Number.isInteger(n) && n >= min && n <= max;
  }
  return false;
}

/** Khoảng [min, max] của từng ô số nguyên; ba ô đặc biệt (null / boolean) kiểm tra riêng trong isFieldValid. */
const INTEGER_RANGES: Partial<Record<keyof DraftState, readonly [number, number?]>> = {
  readingFundPercent: [0, 100],
  creativeFundPercent: [0, 100],
  minimumPayoutVnd: [0, MAX_MINIMUM_PAYOUT_VND],
  creatorPeriodCloseDay: [1, MAX_CREATOR_PERIOD_CLOSE_DAY],
  payoutAccountChangeHoldDays: [0, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS],
  creatorMonthlyAiCredits: [0],
  creatorMonthlySubmitCredits: [0],
  creatorWritingAssistPerDay: [0],
  partnerMonthlyAiCredits: [0],
  partnerMonthlySubmitCredits: [0],
  partnerWritingAssistPerDay: [0],
  parentMonthlySubmitCredits: [0],
  freeMaxChildProfiles: [1],
  freeWritingAssistPerDay: [0],
  trialAiCredits: [0],
  outlineRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  contentRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  imageRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  audioRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  learningRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  aiTokenBudgetPerCredit: [MIN_AI_TOKEN_BUDGET, MAX_AI_TOKEN_BUDGET],
  ...Object.fromEntries(validReadLimitFields.map(({ key, max }) => [key, [1, max] as const])),
  ...Object.fromEntries(partnerCriteriaFields.map(({ key, min, max }) => [key, [min, max] as const])),
};

export function isFieldValid(draft: DraftState, key: keyof DraftState): boolean {
  if (isMissingField(draft, key)) return true;
  switch (key) {
    case "freeWeeklyNewLibraryStories":
      return draft.freeWeeklyNewLibraryStories === null || isValidInteger(draft.freeWeeklyNewLibraryStories, 0);
    case "freeReadAloudPerMonth":
      return draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === "" || isValidInteger(draft.freeReadAloudPerMonth, 0);
    case "freeCanCopyRoadmapTemplates":
      return typeof draft.freeCanCopyRoadmapTemplates === "boolean";
    default: {
      if (AI_PRICE_KEYS.has(key)) return isValidPrice(draft[key]);
      const [min, max] = INTEGER_RANGES[key] ?? [0];
      return isValidInteger(draft[key], min, max);
    }
  }
}

export function isFieldDirty(draft: DraftState, original: PlanSettings, key: keyof DraftState): boolean {
  if (isMissingField(draft, key)) return false;
  if (key === "freeCanCopyRoadmapTemplates") {
    return draft.freeCanCopyRoadmapTemplates !== original.freeCanCopyRoadmapTemplates;
  }
  if (key === "freeWeeklyNewLibraryStories") {
    const dVal = draft.freeWeeklyNewLibraryStories === null ? null : Number(draft.freeWeeklyNewLibraryStories);
    return dVal !== original.freeWeeklyNewLibraryStories;
  }
  if (key === "freeReadAloudPerMonth") {
    const dVal =
      draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === ""
        ? null
        : Number(draft.freeReadAloudPerMonth);
    return dVal !== original.freeReadAloudPerMonth;
  }
  const raw = draft[key];
  if (raw === "" || raw === null || raw === undefined) return true;
  const originalValue = key === "payoutAccountChangeHoldDays"
    ? original[key] ?? 0
    : key in DEFAULT_AI_BUDGET
      ? original[key as AiBudgetKey] ?? DEFAULT_AI_BUDGET[key as AiBudgetKey]
    : key in DEFAULT_PARTNER_CRITERIA
      ? original[key as keyof typeof DEFAULT_PARTNER_CRITERIA] ?? DEFAULT_PARTNER_CRITERIA[key as keyof typeof DEFAULT_PARTNER_CRITERIA]
      : original[key];
  return Number(raw) !== originalValue;
}

const optionalNumber = (value: number | string | undefined) => (value === undefined ? undefined : Number(value));

/** Nội dung gửi PUT /Payment/admin/settings từ nháp (đủ mọi trường). */
export function toRequest(draft: DraftState): UpdatePlanSettingsRequest {
  return {
    readingFundPercent: Math.floor(Number(draft.readingFundPercent)),
    creativeFundPercent: Math.floor(Number(draft.creativeFundPercent)),
    minimumPayoutVnd: Math.floor(Number(draft.minimumPayoutVnd)),
    creatorPeriodCloseDay: Math.floor(Number(draft.creatorPeriodCloseDay)),
    payoutAccountChangeHoldDays: Number(draft.payoutAccountChangeHoldDays),
    creatorMonthlyAiCredits: Math.floor(Number(draft.creatorMonthlyAiCredits)),
    creatorMonthlySubmitCredits: Math.floor(Number(draft.creatorMonthlySubmitCredits)),
    creatorWritingAssistPerDay: Math.floor(Number(draft.creatorWritingAssistPerDay)),
    partnerMonthlyAiCredits: Math.floor(Number(draft.partnerMonthlyAiCredits)),
    partnerMonthlySubmitCredits: Math.floor(Number(draft.partnerMonthlySubmitCredits)),
    partnerWritingAssistPerDay: Math.floor(Number(draft.partnerWritingAssistPerDay)),
    partnerWindowDays: Math.floor(Number(draft.partnerWindowDays)),
    partnerMinPublishedStories: Math.floor(Number(draft.partnerMinPublishedStories)),
    partnerMinCompletionPercent: Math.floor(Number(draft.partnerMinCompletionPercent)),
    partnerMinValidReads: Math.floor(Number(draft.partnerMinValidReads)),
    partnerMaxViolationRemovals: Math.floor(Number(draft.partnerMaxViolationRemovals)),
    freeMaxChildProfiles: Math.floor(Number(draft.freeMaxChildProfiles)),
    freeWeeklyNewLibraryStories:
      draft.freeWeeklyNewLibraryStories === null ? null : Math.floor(Number(draft.freeWeeklyNewLibraryStories)),
    freeCanCopyRoadmapTemplates: Boolean(draft.freeCanCopyRoadmapTemplates),
    freeReadAloudPerMonth:
      draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === ""
        ? null
        : Math.floor(Number(draft.freeReadAloudPerMonth)),
    freeWritingAssistPerDay: Math.floor(Number(draft.freeWritingAssistPerDay)),
    minimumReadSeconds: Math.floor(Number(draft.minimumReadSeconds)),
    validReadsPerStoryPerChildPerDay: Number(draft.validReadsPerStoryPerChildPerDay),
    validReadsPerChildPerDay: Number(draft.validReadsPerChildPerDay),
    validReadsPerFamilyPerMonth: Number(draft.validReadsPerFamilyPerMonth),
    trialAiCredits: Math.floor(Number(draft.trialAiCredits)),
    outlineRegenerationLimit: Math.floor(Number(draft.outlineRegenerationLimit)),
    contentRegenerationLimit: Math.floor(Number(draft.contentRegenerationLimit)),
    imageRegenerationLimit: Math.floor(Number(draft.imageRegenerationLimit)),
    audioRegenerationLimit: Math.floor(Number(draft.audioRegenerationLimit)),
    learningRegenerationLimit: Math.floor(Number(draft.learningRegenerationLimit)),
    aiTokenBudgetPerCredit: Math.floor(Number(draft.aiTokenBudgetPerCredit)),
    aiInputPricePerMillionTokensVnd: Number(draft.aiInputPricePerMillionTokensVnd),
    aiOutputPricePerMillionTokensVnd: Number(draft.aiOutputPricePerMillionTokensVnd),
    parentMonthlySubmitCredits: optionalNumber(draft.parentMonthlySubmitCredits),
    aiImageOutputPricePerMillionTokensVnd: optionalNumber(draft.aiImageOutputPricePerMillionTokensVnd),
    aiSpeechOutputPricePerMillionTokensVnd: optionalNumber(draft.aiSpeechOutputPricePerMillionTokensVnd),
    aiSpeechToTextPricePerMinuteVnd: optionalNumber(draft.aiSpeechToTextPricePerMinuteVnd),
  };
}

/** Body để lưu: lấy bản mới nhất từ máy chủ, chỉ ghi đè các trường `fields` bằng giá trị trong nháp. */
export function mergeForSave(latest: PlanSettings, draft: DraftState, fields: readonly (keyof DraftState)[]): UpdatePlanSettingsRequest {
  const base = toRequest(toDraft(latest));
  const mine = toRequest(draft);
  const body: Record<string, unknown> = { ...base };
  for (const key of fields) body[key] = mine[key];
  return body as unknown as UpdatePlanSettingsRequest;
}
