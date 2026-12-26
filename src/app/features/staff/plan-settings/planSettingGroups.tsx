import type { ReactNode } from "react";
import { BadgeCheck, BookOpenCheck, Calculator, Coins, Gauge, Gift, RefreshCcw, type LucideIcon } from "lucide-react";
import { foldSearchText } from "@/app/lib/searchText";
import PlanAiBudgetSection from "./PlanAiBudgetSection";
import PlanCreatorFundSection from "./PlanCreatorFundSection";
import PlanFreeSections from "./PlanFreeSections";
import PlanPartnerCriteriaSection, { partnerCriteriaFields } from "./PlanPartnerCriteriaSection";
import PlanQuotaSections from "./PlanQuotaSections";
import PlanRegenerationSection from "./PlanRegenerationSection";
import PlanValidReadSection, { validReadLimitFields } from "./PlanValidReadSection";
import type { DraftState } from "./planSettingsDraft";

export type PlanTabStatus = "invalid" | "dirty" | null;
export type DraftChange = <K extends keyof DraftState>(key: K, value: DraftState[K]) => void;

export const STATUS_MARK: Record<Exclude<PlanTabStatus, null>, string> = {
  invalid: "có giá trị chưa hợp lệ",
  dirty: "có thay đổi chưa lưu",
};

/** Một nhóm số lưu chung ở `/Payment/admin/settings`; mỗi nhóm là một form, lưu nhiều số cùng lúc. */
export type PlanSettingGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  hint: string;
  /** Vai trò chịu ảnh hưởng, chỉ dùng để tìm kiếm. */
  roles: readonly string[];
  /** Ô nhóm này phụ trách; `label` là tên để tìm, đã bỏ đơn vị và khoảng cho phép. */
  fields: readonly { key: keyof DraftState; label: string }[];
  render: (draft: DraftState, onChange: DraftChange) => ReactNode;
};

const nameOf = ({ key, label }: { key: keyof DraftState; label: string }) => ({ key, label });

export const PLAN_SETTING_GROUPS: readonly PlanSettingGroup[] = [
  {
    id: "free-benefits",
    label: "Quyền lợi miễn phí",
    icon: Gift,
    hint: "Áp cho tài khoản phụ huynh chưa mua gói và tài khoản mới dùng thử.",
    roles: ["Phụ huynh"],
    fields: [
      { key: "freeMaxChildProfiles", label: "Số hồ sơ bé tối đa" },
      { key: "freeWritingAssistPerDay", label: "Trợ lý viết mỗi ngày" },
      { key: "freeWeeklyNewLibraryStories", label: "Lượt đọc thư viện mỗi tuần" },
      { key: "freeCanCopyRoadmapTemplates", label: "Cho phép sao chép lộ trình mẫu" },
      { key: "freeReadAloudPerMonth", label: "Đọc to mỗi tháng" },
      { key: "trialAiCredits", label: "Lượt AI dùng thử" },
      { key: "parentMonthlySubmitCredits", label: "Lượt gửi duyệt mỗi tháng của phụ huynh" },
    ],
    render: (draft, onChange) => <PlanFreeSections draft={draft} onChange={onChange} />,
  },
  {
    id: "creator-quota",
    label: "Hạn mức sáng tạo",
    icon: Gauge,
    hint: "Hạn mức miễn phí hằng tháng của nhà sáng tạo và đối tác.",
    roles: ["Nhà sáng tạo", "Đối tác"],
    fields: [
      { key: "creatorMonthlyAiCredits", label: "Lượt AI mỗi tháng của nhà sáng tạo" },
      { key: "creatorMonthlySubmitCredits", label: "Lượt gửi duyệt mỗi tháng của nhà sáng tạo" },
      { key: "creatorWritingAssistPerDay", label: "Trợ lý viết mỗi ngày của nhà sáng tạo" },
      { key: "partnerMonthlyAiCredits", label: "Lượt AI mỗi tháng của đối tác" },
      { key: "partnerMonthlySubmitCredits", label: "Lượt gửi duyệt mỗi tháng của đối tác" },
      { key: "partnerWritingAssistPerDay", label: "Trợ lý viết mỗi ngày của đối tác" },
    ],
    render: (draft, onChange) => <PlanQuotaSections draft={draft} onChange={onChange} />,
  },
  {
    id: "author-income",
    label: "Thu nhập tác giả",
    icon: Coins,
    hint: "Quỹ trích từ gói, mức chi tối thiểu và kỳ chốt thu nhập của nhà sáng tạo.",
    roles: ["Nhà sáng tạo", "Phụ huynh"],
    fields: [
      { key: "readingFundPercent", label: "Quỹ trên Gói Đọc" },
      { key: "creativeFundPercent", label: "Quỹ trên Gói Sáng tạo" },
      { key: "minimumPayoutVnd", label: "Mức chi tối thiểu cho tác giả" },
      { key: "creatorPeriodCloseDay", label: "Ngày chốt kỳ thu nhập hằng tháng" },
      { key: "payoutAccountChangeHoldDays", label: "Số ngày tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền" },
    ],
    render: (draft, onChange) => <PlanCreatorFundSection draft={draft} onChange={onChange} />,
  },
  {
    id: "valid-reads",
    label: "Lượt đọc hợp lệ",
    icon: BookOpenCheck,
    hint: "Quy tắc tính lượt đọc để chia quỹ cho nhà sáng tạo.",
    roles: ["Nhà sáng tạo", "Phụ huynh"],
    fields: validReadLimitFields.map(nameOf),
    render: (draft, onChange) => <PlanValidReadSection draft={draft} onChange={onChange} />,
  },
  {
    id: "partner-criteria",
    label: "Tiêu chí đối tác",
    icon: BadgeCheck,
    hint: "Tiêu chí để nhà sáng tạo được lên đối tác.",
    roles: ["Nhà sáng tạo", "Đối tác"],
    fields: partnerCriteriaFields.map(nameOf),
    render: (draft, onChange) => <PlanPartnerCriteriaSection draft={draft} onChange={onChange} />,
  },
  {
    id: "ai-cost",
    label: "Chi phí AI",
    icon: Calculator,
    hint: "Áp cho lượt tạo truyện AI mới.",
    roles: ["Phụ huynh", "Nhà sáng tạo"],
    fields: [
      { key: "aiTokenBudgetPerCredit", label: "Ngân sách token mỗi lượt" },
      { key: "aiInputPricePerMillionTokensVnd", label: "Giá token vào" },
      { key: "aiOutputPricePerMillionTokensVnd", label: "Giá token ra" },
      { key: "aiImageOutputPricePerMillionTokensVnd", label: "Giá ảnh tạo ra" },
      { key: "aiSpeechOutputPricePerMillionTokensVnd", label: "Giá giọng đọc tạo ra" },
      { key: "aiSpeechToTextPricePerMinuteVnd", label: "Giá nghe lại giọng đọc" },
    ],
    render: (draft, onChange) => <PlanAiBudgetSection draft={draft} onChange={onChange} />,
  },
  {
    id: "regeneration",
    label: "Sinh lại truyện",
    icon: RefreshCcw,
    hint: "Áp cho mọi người tạo truyện.",
    roles: ["Phụ huynh", "Nhà sáng tạo"],
    fields: [
      { key: "outlineRegenerationLimit", label: "Dàn ý (lần)" },
      { key: "contentRegenerationLimit", label: "Nội dung (lần)" },
      { key: "imageRegenerationLimit", label: "Ảnh (số ảnh)" },
      { key: "audioRegenerationLimit", label: "Audio (lần)" },
      { key: "learningRegenerationLimit", label: "Học liệu (lần mỗi phần)" },
    ],
    render: (draft, onChange) => <PlanRegenerationSection draft={draft} onChange={onChange} />,
  },
];

export type PlanGroupMatch = { group: PlanSettingGroup; fields: PlanSettingGroup["fields"] };

/** Tìm không phân biệt dấu. Khớp tên nhóm hoặc vai trò thì trả mọi ô của nhóm, nếu không chỉ trả các ô có tên khớp. */
export function findPlanGroups(text: string): PlanGroupMatch[] {
  const term = foldSearchText(text.trim());
  if (!term) return [];
  const hit = (value: string) => foldSearchText(value).includes(term);
  return PLAN_SETTING_GROUPS
    .map((group) => ({ group, fields: [group.label, ...group.roles].some(hit) ? group.fields : group.fields.filter((f) => hit(f.label)) }))
    .filter((match) => match.fields.length > 0);
}
