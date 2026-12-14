"use client";

import PlanAiBudgetSection from "./plan-settings/PlanAiBudgetSection";
import PlanRegenerationSection from "./plan-settings/PlanRegenerationSection";
import type { SettingsTab } from "./plan-settings/PlanSettingsTabs";
import { useSettingsDialog } from "./plan-settings/useSettingsDialog";

/** Ngân sách token, đơn giá và giới hạn sinh lại khi tạo truyện bằng AI; mở từ màn Hướng dẫn sáng tác và tab Thống kê → Chi phí AI. */
const TABS: SettingsTab[] = [
  {
    id: "aiBudget",
    label: "Ngân sách & chi phí",
    hint: "Áp cho lượt tạo truyện AI mới.",
    keys: ["aiTokenBudgetPerCredit", "aiCreditRefundMaxUsedPercent", "aiInputPricePerMillionTokensVnd", "aiOutputPricePerMillionTokensVnd"],
    render: (draft, onChange) => <PlanAiBudgetSection draft={draft} onChange={onChange} />,
  },
  {
    id: "regeneration",
    label: "Sinh lại",
    hint: "Áp cho mọi người tạo truyện.",
    keys: ["outlineRegenerationLimit", "contentRegenerationLimit", "imageRegenerationLimit", "audioRegenerationLimit"],
    render: (draft, onChange) => <PlanRegenerationSection draft={draft} onChange={onChange} />,
  },
];

export default function StoryAiSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return useSettingsDialog({ open, onClose, title: "Cài đặt tạo truyện AI", tabs: TABS, savedMessage: "Đã lưu cài đặt tạo truyện AI." });
}
