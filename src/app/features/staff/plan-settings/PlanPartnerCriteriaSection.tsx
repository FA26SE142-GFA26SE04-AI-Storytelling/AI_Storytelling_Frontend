"use client";

import { Award } from "lucide-react";
import type { PlanFreeSectionsProps } from "./PlanFreeSections";
import PlanNumberField from "./PlanNumberField";

export const partnerCriteriaFields = [
  { key: "partnerWindowDays", label: "Số ngày tính", min: 30, max: 365, suffix: "ngày" },
  { key: "partnerMinPublishedStories", label: "Số truyện công khai tối thiểu", min: 1, max: 1000, suffix: "truyện" },
  { key: "partnerMinCompletionPercent", label: "Tỷ lệ đọc hết tối thiểu", min: 0, max: 100, suffix: "%" },
  { key: "partnerMinValidReads", label: "Lượt đọc hợp lệ tối thiểu", min: 0, max: 1_000_000, suffix: "lượt" },
  { key: "partnerMaxViolationRemovals", label: "Số truyện bị gỡ vì vi phạm tối đa", min: 0, max: 50, suffix: "truyện" },
] as const;

export default function PlanPartnerCriteriaSection({ draft, onChange }: PlanFreeSectionsProps) {
  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <Award className="ic" style={{ color: "var(--gold-deep)" }} />
          <span>Tiêu chí lên nhà sáng tạo đối tác</span>
        </div>
      </div>
      <div className="ps-grid">
        {partnerCriteriaFields.map(({ key, label, min, max, suffix }) => (
          <PlanNumberField
            key={key}
            label={`${label} * (${min}–${max})`}
            min={min}
            max={max}
            suffix={suffix}
            value={draft[key]}
            onChange={(raw) => onChange(key, raw === "" ? "" : Math.floor(Number(raw)))}
            required
          />
        ))}
      </div>
      <div className="cp-field">
        <small>Nhà sáng tạo có số truyện bị gỡ vì vi phạm trong số ngày tính vượt mức tối đa sẽ không lên đối tác; nếu đang là đối tác thì mất hạng ngay khi vượt. Ngưỡng mới áp dụng từ lần xét cấp tháng sau; nhà sáng tạo đã được xét trong tháng này không bị xét lại.</small>
      </div>
    </div>
  );
}
