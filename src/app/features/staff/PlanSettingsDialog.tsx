"use client";

import PlanQuotaSections from "./plan-settings/PlanQuotaSections";
import PlanFreeSections from "./plan-settings/PlanFreeSections";
import type { SettingsTab } from "./plan-settings/PlanSettingsTabs";
import { useSettingsDialog } from "./plan-settings/useSettingsDialog";
import {
  MAX_MINIMUM_PAYOUT_VND, MAX_CREATOR_PERIOD_CLOSE_DAY, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS, type DraftState,
} from "./plan-settings/planSettingsDraft";

export interface PlanSettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

export type { DraftState };
export { MAX_MINIMUM_PAYOUT_VND, MAX_CREATOR_PERIOD_CLOSE_DAY, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS };

/** Quyền lợi mặc định: Miễn phí / Dùng thử của phụ huynh và hạn mức tháng của nhà sáng tạo. Thu nhập, đối tác ở CreatorSettingsDialog; sinh lại ở StoryAiSettingsDialog. */
const TABS: SettingsTab[] = [
  {
    id: "parent",
    label: "Phụ huynh",
    hint: "Áp cho tài khoản phụ huynh chưa mua gói và tài khoản mới dùng thử.",
    keys: [
      "freeMaxChildProfiles", "freeWritingAssistPerDay", "freeWeeklyNewLibraryStories",
      "freeCanCopyRoadmapTemplates", "freeReadAloudPerMonth", "trialAiCredits",
      "parentMonthlySubmitCredits",
    ],
    render: (draft, onChange) => <PlanFreeSections draft={draft} onChange={onChange} />,
  },
  {
    id: "creators",
    label: "Nhà sáng tạo",
    hint: "Hạn mức miễn phí hằng tháng của nhà sáng tạo và đối tác.",
    keys: [
      "creatorMonthlyAiCredits", "creatorMonthlySubmitCredits", "creatorWritingAssistPerDay",
      "partnerMonthlyAiCredits", "partnerMonthlySubmitCredits", "partnerWritingAssistPerDay",
    ],
    render: (draft, onChange) => <PlanQuotaSections draft={draft} onChange={onChange} />,
  },
];

export default function PlanSettingsDialog({ open, onClose }: PlanSettingsDialogProps) {
  return useSettingsDialog({ open, onClose, title: "Cài đặt gói dịch vụ", tabs: TABS, savedMessage: "Đã lưu cài đặt gói." });
}
