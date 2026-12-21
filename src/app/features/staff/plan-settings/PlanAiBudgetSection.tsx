"use client";

import { Gauge } from "lucide-react";
import type { DraftState } from "@/app/features/staff/PlanSettingsDialog";
import PlanNumberField from "./PlanNumberField";
import { AI_MEDIA_PRICE_KEYS, MAX_AI_TOKEN_BUDGET, MAX_AI_TOKEN_PRICE_VND, MIN_AI_TOKEN_BUDGET } from "./planSettingsDraft";

type AiBudgetKey =
  | "aiTokenBudgetPerCredit"
  | "aiInputPricePerMillionTokensVnd"
  | "aiOutputPricePerMillionTokensVnd"
  | (typeof AI_MEDIA_PRICE_KEYS)[number];

const FIELDS: { key: AiBudgetKey; label: string; min: number; max: number; step: number; suffix: string; integer: boolean }[] = [
  { key: "aiTokenBudgetPerCredit", label: "Ngân sách token mỗi lượt *", min: MIN_AI_TOKEN_BUDGET, max: MAX_AI_TOKEN_BUDGET, step: 1000, suffix: "token", integer: true },
  { key: "aiInputPricePerMillionTokensVnd", label: "Giá token vào *", min: 0, max: MAX_AI_TOKEN_PRICE_VND, step: 0.01, suffix: "đ / 1 triệu token", integer: false },
  { key: "aiOutputPricePerMillionTokensVnd", label: "Giá token ra *", min: 0, max: MAX_AI_TOKEN_PRICE_VND, step: 0.01, suffix: "đ / 1 triệu token", integer: false },
  { key: "aiImageOutputPricePerMillionTokensVnd", label: "Giá ảnh tạo ra *", min: 0, max: MAX_AI_TOKEN_PRICE_VND, step: 0.01, suffix: "đ / 1 triệu token", integer: false },
  { key: "aiSpeechOutputPricePerMillionTokensVnd", label: "Giá giọng đọc tạo ra *", min: 0, max: MAX_AI_TOKEN_PRICE_VND, step: 0.01, suffix: "đ / 1 triệu token", integer: false },
  { key: "aiSpeechToTextPricePerMinuteVnd", label: "Giá nghe lại giọng đọc *", min: 0, max: MAX_AI_TOKEN_PRICE_VND, step: 0.01, suffix: "đ / phút", integer: false },
];

/**
 * Ngân sách token mỗi lượt tạo truyện AI và đơn giá token để tính chi phí AI.
 * Các ô giá giữ nguyên chuỗi đã nhập để kiểm tra số chữ số thập phân; không làm tròn.
 */
export default function PlanAiBudgetSection({ draft, onChange }: {
  draft: DraftState;
  onChange: <K extends keyof DraftState>(key: K, value: DraftState[K]) => void;
}) {
  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <Gauge className="ic" style={{ color: "var(--primary-strong)" }} />
          <span>Ngân sách token và đơn giá AI</span>
        </div>
      </div>
      <p className="hint">
        Ngân sách được chụp vào lượt lúc bắt đầu tạo truyện; đổi ở đây chỉ áp cho lượt mới.
        Chi phí mỗi lần gọi AI tính theo giá lúc gọi; đổi giá không làm đổi chi phí đã ghi. Để giá bằng 0 nghĩa là chưa nhập giá.
      </p>
      <div className="ps-grid">
        {FIELDS.filter((f) => draft[f.key] !== undefined).map((f) => (
          <PlanNumberField
            key={f.key}
            label={f.label}
            min={f.min}
            max={f.max}
            step={f.step}
            suffix={f.suffix}
            value={draft[f.key] ?? ""}
            onChange={(raw) => onChange(f.key, raw === "" ? "" : f.integer ? Math.floor(Number(raw)) : raw)}
            required
          />
        ))}
      </div>
    </div>
  );
}
