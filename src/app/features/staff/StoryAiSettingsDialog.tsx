"use client";

import PlanRegenerationSection from "./plan-settings/PlanRegenerationSection";
import type { SettingsTab } from "./plan-settings/PlanSettingsTabs";
import { useSettingsDialog } from "./plan-settings/useSettingsDialog";

/** Giới hạn sinh lại khi tạo truyện bằng AI; mở từ màn Hướng dẫn sáng tác. */
const TABS: SettingsTab[] = [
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
