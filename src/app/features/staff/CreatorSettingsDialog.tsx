"use client";

import PlanCreatorFundSection from "./plan-settings/PlanCreatorFundSection";
import PlanValidReadSection from "./plan-settings/PlanValidReadSection";
import PlanPartnerCriteriaSection from "./plan-settings/PlanPartnerCriteriaSection";
import type { SettingsTab } from "./plan-settings/PlanSettingsTabs";
import { useSettingsDialog } from "./plan-settings/useSettingsDialog";

/** Thu nhập, lượt đọc hợp lệ và tiêu chí đối tác của nhà sáng tạo; mở từ màn Nhà sáng tạo nội dung. */
const TABS: SettingsTab[] = [
  {
    id: "income",
    label: "Thu nhập",
    hint: "Quỹ trích từ gói, mức chi tối thiểu và kỳ chốt thu nhập của nhà sáng tạo.",
    keys: ["readingFundPercent", "creativeFundPercent", "minimumPayoutVnd", "creatorPeriodCloseDay", "payoutAccountChangeHoldDays"],
    render: (draft, onChange) => <PlanCreatorFundSection draft={draft} onChange={onChange} />,
  },
  {
    id: "valid-reads",
    label: "Lượt đọc hợp lệ",
    hint: "Quy tắc tính lượt đọc để chia quỹ cho nhà sáng tạo.",
    keys: ["minimumReadSeconds", "validReadsPerStoryPerChildPerDay", "validReadsPerChildPerDay", "validReadsPerFamilyPerMonth"],
    render: (draft, onChange) => <PlanValidReadSection draft={draft} onChange={onChange} />,
  },
  {
    id: "partner",
    label: "Đối tác",
    hint: "Tiêu chí để nhà sáng tạo được lên đối tác.",
    keys: ["partnerWindowDays", "partnerMinPublishedStories", "partnerMinCompletionPercent", "partnerMinValidReads", "partnerMaxViolationRemovals"],
    render: (draft, onChange) => <PlanPartnerCriteriaSection draft={draft} onChange={onChange} />,
  },
];

export default function CreatorSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return useSettingsDialog({ open, onClose, title: "Cài đặt nhà sáng tạo", tabs: TABS, savedMessage: "Đã lưu cài đặt nhà sáng tạo." });
}
