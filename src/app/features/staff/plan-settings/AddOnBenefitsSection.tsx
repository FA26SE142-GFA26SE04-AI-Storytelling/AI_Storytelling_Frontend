"use client";

import { Plus } from "lucide-react";
import type { AddOnBenefits } from "@/app/types/planSettings";
import { PLAN_CAPS } from "@/app/features/staff/planBenefits";
import PlanNumberField from "./PlanNumberField";

export interface AddOnBenefitsSectionProps {
  value: AddOnBenefits;
  onChange: (next: AddOnBenefits) => void;
  /** Lỗi của cả nhóm (ví dụ tất cả bằng 0); null khi hợp lệ. */
  error: string | null;
}

const toCount = (raw: string, max: number) => (raw === "" ? 0 : Math.min(max, Math.max(0, Math.floor(Number(raw) || 0))));

/** Phần cộng thêm của Gói bổ sung (hồ sơ trẻ, lượt đọc thư viện, trợ lý viết); lượt AI nhập ở ô "Lượt AI" phía trên. */
export default function AddOnBenefitsSection({ value, onChange, error }: AddOnBenefitsSectionProps) {
  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <Plus className="ic" style={{ color: "var(--gold-deep)" }} />
          <span>Quyền lợi cộng thêm</span>
        </div>
      </div>
      <small>Hết hạn cùng chu kỳ gói hiện tại của phụ huynh. Áp dụng cho giao dịch tạo sau khi lưu.</small>

      <PlanNumberField
        label={`Hồ sơ trẻ cộng thêm (0–${PLAN_CAPS.addOnChildProfiles})`}
        value={value.childProfiles}
        min={0}
        max={PLAN_CAPS.addOnChildProfiles}
        placeholder="0"
        onChange={(raw) => onChange({ ...value, childProfiles: toCount(raw, PLAN_CAPS.addOnChildProfiles) })}
      />
      <PlanNumberField
        label="Lượt đọc thư viện cộng thêm trong chu kỳ"
        value={value.libraryStories}
        min={0}
        max={PLAN_CAPS.monthlyCount}
        placeholder="0"
        onChange={(raw) => onChange({ ...value, libraryStories: toCount(raw, PLAN_CAPS.monthlyCount) })}
      />
      <PlanNumberField
        label="Lượt trợ lý viết cộng thêm mỗi ngày"
        value={value.writingAssistPerDay}
        min={0}
        max={PLAN_CAPS.writingAssistPerDay}
        placeholder="0"
        onChange={(raw) => onChange({ ...value, writingAssistPerDay: toCount(raw, PLAN_CAPS.writingAssistPerDay) })}
      />
      {error && <p className="notice warn" data-inline-notice>{error}</p>}
    </div>
  );
}
