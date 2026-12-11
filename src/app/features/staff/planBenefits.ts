import type { AdminPlan, UpdatePlanRequest } from "@/app/types/adminPlan";
import type { PlanBenefitsInput } from "@/app/types/planSettings";

export type BenefitKey = "profiles" | "library" | "copy" | "assist" | "readAloud" | "submit";
export type BenefitItem = { key: BenefitKey; value: string; title: string };

export const AUDIENCE_LABEL: Record<string, string> = { User: "Phụ huynh", Creator: "Nhà sáng tạo" };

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
  if (plan.audience === "Creator" && plan.submitCredits !== undefined) {
    items.push({ key: "submit", value: String(plan.submitCredits), title: `${plan.submitCredits} lượt gửi duyệt` });
  }
  return items;
}

export type PlanForm = {
  name: string; priceVnd: number; aiCredits: number; isActive: boolean; submitCredits: number;
  maxChildProfiles: number; canCopy: boolean; writingAssist: number;
  libraryLimitText: string; libraryUnlimited: boolean; readAloudText: string; readAloudUnlimited: boolean;
};

export const EMPTY_PLAN_FORM: PlanForm = {
  name: "", priceVnd: 0, aiCredits: 0, isActive: true, submitCredits: 0, maxChildProfiles: 1, canCopy: false, writingAssist: 0,
  libraryLimitText: "", libraryUnlimited: false, readAloudText: "", readAloudUnlimited: false,
};

export const toPlanForm = (p: AdminPlan): PlanForm => {
  const b = p.benefits;
  return {
    name: p.name, priceVnd: p.priceVnd, aiCredits: p.aiCredits, isActive: p.isActive, submitCredits: p.submitCredits ?? 0,
    maxChildProfiles: b?.maxChildProfiles ?? 1, canCopy: b?.canCopyRoadmapTemplates ?? false, writingAssist: b?.writingAssistPerDay ?? 0,
    libraryLimitText: b?.weeklyNewLibraryStories == null ? "" : String(b.weeklyNewLibraryStories), libraryUnlimited: b?.weeklyNewLibraryStories === null,
    readAloudText: b?.readAloudPerMonth == null ? "" : String(b.readAloudPerMonth), readAloudUnlimited: b?.readAloudPerMonth === null,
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
  const lib = limit(f.libraryLimitText, f.libraryUnlimited);
  const read = limit(f.readAloudText, f.readAloudUnlimited);
  const benefitsValid = !benefits || (limitOk(f.libraryLimitText, f.libraryUnlimited) && limitOk(f.readAloudText, f.readAloudUnlimited)
    && Number.isSafeInteger(f.maxChildProfiles) && f.maxChildProfiles >= 1 && Number.isSafeInteger(f.writingAssist) && f.writingAssist >= 0);
  const benefitsChanged = !!benefits && (!benefitsValid || lib !== benefits.weeklyNewLibraryStories || read !== benefits.readAloudPerMonth
    || f.maxChildProfiles !== benefits.maxChildProfiles || f.canCopy !== benefits.canCopyRoadmapTemplates || f.writingAssist !== benefits.writingAssistPerDay);
  const submitChanged = submitEditable && f.submitCredits !== (plan.submitCredits ?? 0);
  const changed = f.name !== plan.name || f.priceVnd !== plan.priceVnd || f.aiCredits !== plan.aiCredits || f.isActive !== plan.isActive || benefitsChanged || submitChanged;
  const valid = f.name.trim().length > 0 && f.name.length <= 150 && f.priceVnd > 0 && f.aiCredits >= 0 && benefitsValid && (!submitEditable || f.submitCredits >= 0);
  const request: UpdatePlanRequest = { name: f.name.trim(), priceVnd: f.priceVnd, aiCredits: f.aiCredits, isActive: f.isActive };
  if (submitChanged) request.submitCredits = f.submitCredits;
  if (benefits && benefitsChanged && benefitsValid) {
    request.benefits = { maxChildProfiles: f.maxChildProfiles, weeklyNewLibraryStories: lib, canCopyRoadmapTemplates: f.canCopy, readAloudPerMonth: read, writingAssistPerDay: f.writingAssist };
  }
  return { benefits, submitEditable, valid, changed, request };
}
