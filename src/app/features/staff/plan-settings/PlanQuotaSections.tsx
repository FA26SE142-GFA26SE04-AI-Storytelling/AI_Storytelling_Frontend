"use client";

import { Handshake, Sparkles } from "lucide-react";
import type { DraftState } from "@/app/features/staff/PlanSettingsDialog";
import PlanNumberField from "./PlanNumberField";

export interface PlanQuotaSectionsProps {
  draft: DraftState;
  onChange: <K extends keyof DraftState>(key: K, value: DraftState[K]) => void;
}

/** Hạn mức tạo truyện của nhà sáng tạo và đối tác. Quỹ chia thu nhập nằm ở PlanCreatorFundSection. */
export default function PlanQuotaSections({ draft, onChange }: PlanQuotaSectionsProps) {
  return (
    <>
      {/* 2. Hạn mức Creator */}
      <div className="cp-section">
        <div className="cp-section-header">
          <div className="cp-section-title">
            <Sparkles className="ic" style={{ color: "var(--gold-deep)" }} />
            <span>Hạn mức nhà sáng tạo</span>
          </div>
        </div>
        <div className="ps-grid">
          <PlanNumberField
            label="Lượt AI mỗi tháng * (≥ 0)"
            min={0}
            value={draft.creatorMonthlyAiCredits}
            onChange={(raw) =>
              onChange(
                "creatorMonthlyAiCredits",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
          <PlanNumberField
            label="Lượt gửi duyệt mỗi tháng * (≥ 0)"
            min={0}
            value={draft.creatorMonthlySubmitCredits}
            onChange={(raw) =>
              onChange(
                "creatorMonthlySubmitCredits",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
          <PlanNumberField
            label="Trợ lý viết mỗi ngày * (≥ 0)"
            min={0}
            value={draft.creatorWritingAssistPerDay}
            onChange={(raw) =>
              onChange(
                "creatorWritingAssistPerDay",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
        </div>
      </div>

      {/* 3. Hạn mức đối tác */}
      <div className="cp-section">
        <div className="cp-section-header">
          <div className="cp-section-title">
            <Handshake className="ic" style={{ color: "var(--gold-deep)" }} />
            <span>Hạn mức đối tác</span>
          </div>
          <span className="cp-gold-badge">Chưa áp dụng</span>
        </div>
        <div className="ps-grid">
          <PlanNumberField
            label="Lượt AI mỗi tháng * (≥ 0)"
            min={0}
            value={draft.partnerMonthlyAiCredits}
            onChange={(raw) =>
              onChange(
                "partnerMonthlyAiCredits",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
          <PlanNumberField
            label="Lượt gửi duyệt mỗi tháng * (≥ 0)"
            min={0}
            value={draft.partnerMonthlySubmitCredits}
            onChange={(raw) =>
              onChange(
                "partnerMonthlySubmitCredits",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
          <PlanNumberField
            label="Trợ lý viết mỗi ngày * (≥ 0)"
            min={0}
            value={draft.partnerWritingAssistPerDay}
            onChange={(raw) =>
              onChange(
                "partnerWritingAssistPerDay",
                raw === "" ? "" : Math.floor(Number(raw))
              )
            }
            required
          />
        </div>
      </div>
    </>
  );
}
