"use client";

import type { DraftState } from "@/app/features/staff/PlanSettingsDialog";

export type PlanTabId = "parent" | "creators" | "general";
export type PlanTabStatus = "invalid" | "dirty" | null;

/** Chia cài đặt gói theo đối tượng áp dụng; mỗi khóa của DraftState thuộc đúng một tab. */
export const PLAN_TABS: { id: PlanTabId; label: string; hint: string; keys: (keyof DraftState)[] }[] = [
  {
    id: "parent",
    label: "Phụ huynh",
    hint: "Áp cho tài khoản phụ huynh chưa mua gói và tài khoản mới dùng thử.",
    keys: [
      "freeMaxChildProfiles", "freeWritingAssistPerDay", "freeWeeklyNewLibraryStories",
      "freeCanCopyRoadmapTemplates", "freeReadAloudPerMonth", "trialAiCredits",
    ],
  },
  {
    id: "creators",
    label: "Nhà sáng tạo & đối tác",
    hint: "Quỹ chia thu nhập, cách tính lượt đọc và hạn mức tạo truyện của nhà sáng tạo, đối tác.",
    keys: [
      "readingFundPercent", "creativeFundPercent", "minimumPayoutVnd", "creatorPeriodCloseDay", "payoutAccountChangeHoldDays",
      "minimumReadSeconds", "validReadsPerStoryPerChildPerDay", "validReadsPerChildPerDay", "validReadsPerFamilyPerMonth",
      "creatorMonthlyAiCredits", "creatorMonthlySubmitCredits", "creatorWritingAssistPerDay",
      "partnerMonthlyAiCredits", "partnerMonthlySubmitCredits", "partnerWritingAssistPerDay",
      "partnerWindowDays", "partnerMinPublishedStories", "partnerMinCompletionPercent", "partnerMinValidReads",
      "partnerMaxViolationRemovals",
    ],
  },
  {
    id: "general",
    label: "Chung",
    hint: "Áp cho mọi người tạo truyện.",
    keys: ["outlineRegenerationLimit", "contentRegenerationLimit", "imageRegenerationLimit", "audioRegenerationLimit"],
  },
];

export const planTabId = (id: PlanTabId) => `ps-tab-${id}`;
export const planPanelId = (id: PlanTabId) => `ps-panel-${id}`;

const MARK: Record<Exclude<PlanTabStatus, null>, string> = {
  invalid: "có giá trị chưa hợp lệ",
  dirty: "có thay đổi chưa lưu",
};

export default function PlanSettingsTabs({ active, status, onSelect }: {
  active: PlanTabId;
  status: Record<PlanTabId, PlanTabStatus>;
  onSelect: (id: PlanTabId) => void;
}) {
  return (
    <div className="seg ps-tabs" role="tablist" aria-label="Đối tượng áp dụng">
      {PLAN_TABS.map((t) => {
        const mark = status[t.id];
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={planTabId(t.id)}
            aria-controls={planPanelId(t.id)}
            aria-selected={active === t.id}
            className={active === t.id ? "on" : ""}
            onClick={() => onSelect(t.id)}
          >
            <span>{t.label}</span>
            {mark && <span className={`ps-tab-dot ${mark}`} role="img" aria-label={MARK[mark]} title={MARK[mark]} />}
          </button>
        );
      })}
    </div>
  );
}
