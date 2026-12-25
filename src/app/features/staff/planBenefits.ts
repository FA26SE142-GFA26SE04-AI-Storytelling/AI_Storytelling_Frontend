import type { AdminPlan, UpdatePlanRequest } from "@/app/types/adminPlan";
import type { AddOnBenefits, CreatablePlanType, PlanBenefitsInput } from "@/app/types/planSettings";

export type BenefitKey =
  | "profiles" | "library" | "copy" | "assist" | "readAloud" | "submit"
  | "addOnProfiles" | "addOnLibrary" | "addOnAssist";
export type BenefitItem = { key: BenefitKey; value: string; title: string };

export const AUDIENCE_LABEL: Record<string, string> = { User: "Phụ huynh", Creator: "Nhà sáng tạo" };

/** Mức trần chặn lỗi gõ nhầm, khớp Backend (spec R2–R5). */
export const PLAN_CAPS = {
  priceVnd: 100_000_000,
  credits: 100_000,
  maxChildProfiles: 20,
  monthlyCount: 10_000,
  writingAssistPerDay: 1_000,
  addOnChildProfiles: 10,
} as const;

export const ZERO_ADD_ON: AddOnBenefits = { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 };
export const DUPLICATE_NAME_MESSAGE = "Tên gói đã tồn tại.";

const count = (n: number | null, unit: string, none = "không giới hạn") => (n === null ? none : `${n} ${unit}`);

/** Quyền lợi của một gói để hiện dạng chip: chỉ những mục Backend trả về và hợp với đối tượng của gói. */
export function planBenefitItems(plan: AdminPlan): BenefitItem[] {
  const items: BenefitItem[] = [];
  const b = plan.benefits;
  if (b) {
    items.push({ key: "profiles", value: String(b.maxChildProfiles), title: `Tối đa ${b.maxChildProfiles} hồ sơ bé` });
    items.push({ key: "library", value: b.weeklyNewLibraryStories === null ? "∞" : String(b.weeklyNewLibraryStories), title: `Đọc thư viện: ${count(b.weeklyNewLibraryStories, "lượt mỗi chu kỳ")}` });
    items.push({ key: "copy", value: b.canCopyRoadmapTemplates ? "Có" : "Không", title: `Sao chép lộ trình mẫu: ${b.canCopyRoadmapTemplates ? "có" : "không"}` });
    items.push({ key: "assist", value: `${b.writingAssistPerDay}/ngày`, title: `Trợ lý viết: ${b.writingAssistPerDay} lượt mỗi ngày` });
    items.push({ key: "readAloud", value: b.readAloudPerMonth === null ? "∞" : `${b.readAloudPerMonth}/tháng`, title: `Đọc to: ${count(b.readAloudPerMonth, "lượt mỗi tháng")}` });
  }
  const a = plan.planType === "AddOn" ? plan.addOnBenefits : null;
  if (a) {
    if (a.childProfiles > 0) items.push({ key: "addOnProfiles", value: `+${a.childProfiles} hồ sơ`, title: `Thêm ${a.childProfiles} hồ sơ bé đến hết chu kỳ` });
    if (a.libraryStories > 0) items.push({ key: "addOnLibrary", value: `+${a.libraryStories} lượt đọc`, title: `Thêm ${a.libraryStories} lượt đọc thư viện trong chu kỳ` });
    if (a.writingAssistPerDay > 0) items.push({ key: "addOnAssist", value: `+${a.writingAssistPerDay} trợ lý/ngày`, title: `Thêm ${a.writingAssistPerDay} lượt trợ lý viết mỗi ngày đến hết chu kỳ` });
  }
  if (plan.audience === "Creator" && plan.submitCredits !== undefined) {
    items.push({ key: "submit", value: String(plan.submitCredits), title: `${plan.submitCredits} lượt gửi duyệt` });
  }
  return items;
}

/** R5–R6: lỗi của phần cộng thêm Gói bổ sung; null khi hợp lệ. `submitCredits` chỉ có ở gói của nhà sáng tạo. */
export function addOnError(aiCredits: number, a: AddOnBenefits, submitCredits = 0): string | null {
  if (a.childProfiles < 0 || a.libraryStories < 0 || a.writingAssistPerDay < 0) return "Số lần trong quyền lợi không được âm.";
  if (a.childProfiles > PLAN_CAPS.addOnChildProfiles || a.libraryStories > PLAN_CAPS.monthlyCount || a.writingAssistPerDay > PLAN_CAPS.writingAssistPerDay) {
    return "Quyền lợi cộng thêm vượt giới hạn cho phép.";
  }
  if (aiCredits + submitCredits + a.childProfiles + a.libraryStories + a.writingAssistPerDay <= 0) return "Gói bổ sung phải cộng thêm ít nhất một quyền lợi.";
  return null;
}

/** R7: gói nhà sáng tạo (gói tháng và gói mua một lần cũ) phải có ít nhất một loại lượt. */
export const creatorPackError = (aiCredits: number, submitCredits: number): string | null =>
  aiCredits + submitCredits <= 0 ? "Gói nhà sáng tạo phải có lượt AI hoặc lượt gửi duyệt." : null;

/** R4: mức trần quyền lợi gói chu kỳ. */
export function cycleBenefitsError(b: PlanBenefitsInput): string | null {
  const over = b.maxChildProfiles > PLAN_CAPS.maxChildProfiles
    || (b.weeklyNewLibraryStories ?? 0) > PLAN_CAPS.monthlyCount
    || (b.readAloudPerMonth ?? 0) > PLAN_CAPS.monthlyCount
    || b.writingAssistPerDay > PLAN_CAPS.writingAssistPerDay;
  return over ? "Quyền lợi vượt giới hạn cho phép." : null;
}

/** Chỉ Gói bổ sung của phụ huynh gửi `addOnBenefits`; Backend từ chối trường này với loại khác. */
export const buildAddOnPayload = (planType: CreatablePlanType | string, a: AddOnBenefits): AddOnBenefits | undefined =>
  planType === "AddOn" ? { childProfiles: a.childProfiles, libraryStories: a.libraryStories, writingAssistPerDay: a.writingAssistPerDay } : undefined;

export const isDuplicateNameError = (message: string | null | undefined) => message?.trim() === DUPLICATE_NAME_MESSAGE;

export type PlanForm = {
  name: string; priceVnd: number; aiCredits: number; isActive: boolean; submitCredits: number;
  maxChildProfiles: number; canCopy: boolean; writingAssist: number;
  libraryLimitText: string; libraryUnlimited: boolean; readAloudText: string; readAloudUnlimited: boolean;
  addOnChildProfiles: number; addOnLibraryStories: number; addOnWritingAssist: number;
};

export const EMPTY_PLAN_FORM: PlanForm = {
  name: "", priceVnd: 0, aiCredits: 0, isActive: true, submitCredits: 0, maxChildProfiles: 1, canCopy: false, writingAssist: 0,
  libraryLimitText: "", libraryUnlimited: false, readAloudText: "", readAloudUnlimited: false,
  addOnChildProfiles: 0, addOnLibraryStories: 0, addOnWritingAssist: 0,
};

export const toPlanForm = (p: AdminPlan): PlanForm => {
  const b = p.benefits;
  const a = p.addOnBenefits ?? ZERO_ADD_ON;
  return {
    name: p.name, priceVnd: p.priceVnd, aiCredits: p.aiCredits, isActive: p.isActive, submitCredits: p.submitCredits ?? 0,
    maxChildProfiles: b?.maxChildProfiles ?? 1, canCopy: b?.canCopyRoadmapTemplates ?? false, writingAssist: b?.writingAssistPerDay ?? 0,
    libraryLimitText: b?.weeklyNewLibraryStories == null ? "" : String(b.weeklyNewLibraryStories), libraryUnlimited: b?.weeklyNewLibraryStories === null,
    readAloudText: b?.readAloudPerMonth == null ? "" : String(b.readAloudPerMonth), readAloudUnlimited: b?.readAloudPerMonth === null,
    addOnChildProfiles: a.childProfiles, addOnLibraryStories: a.libraryStories, addOnWritingAssist: a.writingAssistPerDay,
  };
};

/** Backend chỉ nhận quyền lợi của Gói Đọc / Gói Sáng tạo; các loại khác không có quyền lợi để sửa. */
export const editableBenefits = (p: AdminPlan | null): PlanBenefitsInput | undefined =>
  p && (p.planType === "Reading" || p.planType === "Creative") ? p.benefits ?? undefined : undefined;

const limit = (text: string, unlimited: boolean) => (unlimited ? null : Number(text));
const limitOk = (text: string, unlimited: boolean) => unlimited || (text.trim() !== "" && Number.isSafeInteger(Number(text)) && Number(text) >= 0);

/** Đối chiếu form với gói gốc: có hợp lệ không, có thay đổi không, và nội dung gửi lên (chỉ gửi phần đã đổi). */
export function planDraft(plan: AdminPlan, f: PlanForm) {
  const benefits = editableBenefits(plan);
  const submitEditable = plan.audience === "Creator";
  const addOnEditable = plan.planType === "AddOn" && !submitEditable;
  const lib = limit(f.libraryLimitText, f.libraryUnlimited);
  const read = limit(f.readAloudText, f.readAloudUnlimited);
  const nextBenefits: PlanBenefitsInput = { maxChildProfiles: f.maxChildProfiles, weeklyNewLibraryStories: lib, canCopyRoadmapTemplates: f.canCopy, readAloudPerMonth: read, writingAssistPerDay: f.writingAssist };
  const benefitsShapeOk = !benefits || (limitOk(f.libraryLimitText, f.libraryUnlimited) && limitOk(f.readAloudText, f.readAloudUnlimited)
    && Number.isSafeInteger(f.maxChildProfiles) && f.maxChildProfiles >= 1 && Number.isSafeInteger(f.writingAssist) && f.writingAssist >= 0);
  const benefitsValid = benefitsShapeOk && (!benefits || cycleBenefitsError(nextBenefits) === null);
  const benefitsChanged = !!benefits && (!benefitsValid || lib !== benefits.weeklyNewLibraryStories || read !== benefits.readAloudPerMonth
    || f.maxChildProfiles !== benefits.maxChildProfiles || f.canCopy !== benefits.canCopyRoadmapTemplates || f.writingAssist !== benefits.writingAssistPerDay);
  const currentAddOn = plan.addOnBenefits ?? ZERO_ADD_ON;
  const nextAddOn: AddOnBenefits = { childProfiles: f.addOnChildProfiles, libraryStories: f.addOnLibraryStories, writingAssistPerDay: f.addOnWritingAssist };
  const addOnChanged = addOnEditable && (nextAddOn.childProfiles !== currentAddOn.childProfiles
    || nextAddOn.libraryStories !== currentAddOn.libraryStories || nextAddOn.writingAssistPerDay !== currentAddOn.writingAssistPerDay);
  const submitChanged = submitEditable && f.submitCredits !== (plan.submitCredits ?? 0);
  const changed = f.name !== plan.name || f.priceVnd !== plan.priceVnd || f.aiCredits !== plan.aiCredits || f.isActive !== plan.isActive
    || benefitsChanged || submitChanged || addOnChanged;
  const error = (plan.planType === "AddOn" ? addOnError(f.aiCredits, addOnEditable ? nextAddOn : ZERO_ADD_ON, submitEditable ? f.submitCredits : 0) : null)
    ?? (plan.planType === "CreatorPack" || plan.planType === "CreatorMonthly" ? creatorPackError(f.aiCredits, f.submitCredits) : null)
    ?? (benefits && benefitsShapeOk ? cycleBenefitsError(nextBenefits) : null);
  const valid = f.name.trim().length > 0 && f.name.length <= 150 && f.priceVnd > 0 && f.priceVnd <= PLAN_CAPS.priceVnd
    && f.aiCredits >= 0 && f.aiCredits <= PLAN_CAPS.credits && benefitsValid
    && (!submitEditable || (f.submitCredits >= 0 && f.submitCredits <= PLAN_CAPS.credits)) && error === null;
  const request: UpdatePlanRequest = { name: f.name.trim(), priceVnd: f.priceVnd, aiCredits: f.aiCredits, isActive: f.isActive };
  if (submitChanged) request.submitCredits = f.submitCredits;
  if (benefits && benefitsChanged && benefitsValid) request.benefits = nextBenefits;
  if (addOnChanged) request.addOnBenefits = nextAddOn;
  return { benefits, submitEditable, addOnEditable, valid, changed, error, request };
}
