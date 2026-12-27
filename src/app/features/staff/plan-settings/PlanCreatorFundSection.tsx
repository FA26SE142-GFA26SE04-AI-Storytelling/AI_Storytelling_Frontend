"use client";

import { Coins } from "lucide-react";
import {
  MAX_CREATOR_PERIOD_CLOSE_DAY, MAX_MINIMUM_PAYOUT_VND, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS,
} from "./planSettingsDraft";
import type { PlanQuotaSectionsProps } from "./PlanQuotaSections";
import PlanNumberField from "./PlanNumberField";

/** Quỹ chia thu nhập và lịch chi trả cho tác giả (nhà sáng tạo và phụ huynh). */
export default function PlanCreatorFundSection({ draft, onChange }: PlanQuotaSectionsProps) {
  return (
    <div className="cp-section">
      <div className="cp-section-header">
        <div className="cp-section-title">
          <Coins className="ic" style={{ color: "var(--gold-deep)" }} />
          <span>Quỹ tác giả</span>
        </div>
      </div>
      <div className="ps-grid">
        <PlanNumberField
          label="Quỹ trên Gói Đọc (%) * (0–100)"
          min={0}
          max={100}
          suffix="%"
          value={draft.readingFundPercent}
          onChange={(raw) => onChange("readingFundPercent", raw === "" ? "" : Math.floor(Number(raw)))}
          required
        />
        <PlanNumberField
          label="Quỹ trên Gói Sáng tạo (%) * (0–100)"
          min={0}
          max={100}
          suffix="%"
          value={draft.creativeFundPercent}
          onChange={(raw) => onChange("creativeFundPercent", raw === "" ? "" : Math.floor(Number(raw)))}
          required
        />
        {draft.addOnFundPercent !== undefined && (
          <PlanNumberField
            label="Quỹ trên Gói bổ sung có lượt đọc (%) * (0–100)"
            min={0}
            max={100}
            suffix="%"
            value={draft.addOnFundPercent}
            onChange={(raw) => onChange("addOnFundPercent", raw === "" ? "" : Math.floor(Number(raw)))}
            required
          />
        )}
        <PlanNumberField
          label="Mức chi tối thiểu cho tác giả (đ) * (0 = không giới hạn)"
          min={0}
          max={MAX_MINIMUM_PAYOUT_VND}
          step={1000}
          suffix="đ"
          value={draft.minimumPayoutVnd}
          onChange={(raw) => onChange("minimumPayoutVnd", raw === "" ? "" : Math.floor(Number(raw)))}
          required
        />
        <PlanNumberField
          label="Ngày chốt kỳ thu nhập hằng tháng * (1–28)"
          min={1}
          max={MAX_CREATOR_PERIOD_CLOSE_DAY}
          value={draft.creatorPeriodCloseDay}
          onChange={(raw) => onChange("creatorPeriodCloseDay", raw === "" ? "" : Math.floor(Number(raw)))}
          required
        />
        <PlanNumberField
          label="Số ngày tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền * (0 = không giữ)"
          min={0}
          max={MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS}
          value={draft.payoutAccountChangeHoldDays}
          onChange={(raw) => onChange("payoutAccountChangeHoldDays", raw)}
          required
        />
      </div>
      <div className="cp-field">
        <small>Gói bổ sung không có lượt đọc (ví dụ gói chỉ thêm truyện AI hoặc hồ sơ bé) thì không góp quỹ. Đổi tỷ lệ chỉ áp dụng cho giao dịch tạo sau khi lưu; gói đã mua giữ tỷ lệ cũ.</small>
      </div>
    </div>
  );
}
