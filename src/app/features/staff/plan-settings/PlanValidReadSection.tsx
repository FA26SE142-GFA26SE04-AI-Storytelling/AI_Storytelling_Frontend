"use client";

import { BookOpen } from "lucide-react";
import type { PlanFreeSectionsProps } from "./PlanFreeSections";
import PlanNumberField from "./PlanNumberField";

export const validReadLimitFields = [
  { key: "minimumReadSeconds", label: "Thời gian đọc tối thiểu (giây)", max: 3600, suffix: "giây" },
  { key: "validReadsPerStoryPerChildPerDay", label: "Số lượt mỗi truyện / trẻ / ngày", max: 10, suffix: "lượt" },
  { key: "validReadsPerChildPerDay", label: "Số lượt mỗi trẻ / ngày", max: 100, suffix: "lượt" },
  { key: "validReadsPerFamilyPerMonth", label: "Số lượt mỗi gia đình / tháng", max: 3000, suffix: "lượt" },
] as const;

export default function PlanValidReadSection({ draft, onChange }: PlanFreeSectionsProps) {
  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <BookOpen className="ic" style={{ color: "var(--gold-deep)" }} />
          <span>Lượt đọc hợp lệ cho nhà sáng tạo</span>
        </div>
      </div>
      <div className="ps-grid">
        {validReadLimitFields.map(({ key, label, max, suffix }) => (
          <PlanNumberField
            key={key}
            label={`${label} * (1–${max})`}
            min={1}
            max={max}
            suffix={suffix}
            value={draft[key]}
            onChange={(raw) => onChange(key, raw)}
            required
          />
        ))}
      </div>
      <div className="cp-field">
        <small>Chỉ tính lượt đọc hết truyện. Đổi số áp dụng cho kỳ chưa chốt.</small>
      </div>
    </div>
  );
}
