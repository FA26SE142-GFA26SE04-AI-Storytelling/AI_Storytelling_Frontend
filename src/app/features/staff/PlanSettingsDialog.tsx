"use client";

import { useEffect, useRef, useState } from "react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { adminPaymentService } from "@/app/services/paymentService";
import type { PlanSettings, UpdatePlanSettingsRequest } from "@/app/types/planSettings";
import { fmt } from "@/app/features/staff/ui";
import PlanQuotaSections from "./plan-settings/PlanQuotaSections";
import PlanFreeSections from "./plan-settings/PlanFreeSections";
import PlanRegenerationSection, { MAX_REGENERATION_LIMIT } from "./plan-settings/PlanRegenerationSection";
import PlanValidReadSection, { validReadLimitFields } from "@/app/features/staff/plan-settings/PlanValidReadSection";
import "@/app/styles/features/staff/plan-settings/plan-dialogs.css";

export interface PlanSettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

export interface DraftState {
  readingFundPercent: number | string;
  creativeFundPercent: number | string;
  minimumPayoutVnd: number | string;
  creatorPeriodCloseDay: number | string;
  payoutAccountChangeHoldDays: number | string;
  creatorMonthlyAiCredits: number | string;
  creatorMonthlySubmitCredits: number | string;
  creatorWritingAssistPerDay: number | string;
  partnerMonthlyAiCredits: number | string;
  partnerMonthlySubmitCredits: number | string;
  partnerWritingAssistPerDay: number | string;
  freeMaxChildProfiles: number | string;
  freeWeeklyNewLibraryStories: number | string | null;
  freeCanCopyRoadmapTemplates: boolean;
  freeReadAloudPerMonth: number | string | null;
  freeWritingAssistPerDay: number | string;
  minimumReadSeconds: number | string;
  validReadsPerStoryPerChildPerDay: number | string;
  validReadsPerChildPerDay: number | string;
  validReadsPerFamilyPerMonth: number | string;
  trialAiCredits: number | string;
  outlineRegenerationLimit: number | string;
  contentRegenerationLimit: number | string;
  imageRegenerationLimit: number | string;
  audioRegenerationLimit: number | string;
}

const SETTINGS_KEYS: (keyof UpdatePlanSettingsRequest)[] = [
  "readingFundPercent",
  "creativeFundPercent",
  "minimumPayoutVnd",
  "creatorPeriodCloseDay",
  "payoutAccountChangeHoldDays",
  "creatorMonthlyAiCredits",
  "creatorMonthlySubmitCredits",
  "creatorWritingAssistPerDay",
  "partnerMonthlyAiCredits",
  "partnerMonthlySubmitCredits",
  "partnerWritingAssistPerDay",
  "freeMaxChildProfiles",
  "freeWeeklyNewLibraryStories",
  "freeCanCopyRoadmapTemplates",
  "freeReadAloudPerMonth",
  "freeWritingAssistPerDay",
  "minimumReadSeconds",
  "validReadsPerStoryPerChildPerDay",
  "validReadsPerChildPerDay",
  "validReadsPerFamilyPerMonth",
  "trialAiCredits",
  "outlineRegenerationLimit",
  "contentRegenerationLimit",
  "imageRegenerationLimit",
  "audioRegenerationLimit",
];

function toDraft(settings: PlanSettings): DraftState {
  return {
    readingFundPercent: settings.readingFundPercent,
    creativeFundPercent: settings.creativeFundPercent,
    minimumPayoutVnd: settings.minimumPayoutVnd,
    creatorPeriodCloseDay: settings.creatorPeriodCloseDay,
    payoutAccountChangeHoldDays: settings.payoutAccountChangeHoldDays ?? 0,
    creatorMonthlyAiCredits: settings.creatorMonthlyAiCredits,
    creatorMonthlySubmitCredits: settings.creatorMonthlySubmitCredits,
    creatorWritingAssistPerDay: settings.creatorWritingAssistPerDay,
    partnerMonthlyAiCredits: settings.partnerMonthlyAiCredits,
    partnerMonthlySubmitCredits: settings.partnerMonthlySubmitCredits,
    partnerWritingAssistPerDay: settings.partnerWritingAssistPerDay,
    freeMaxChildProfiles: settings.freeMaxChildProfiles,
    freeWeeklyNewLibraryStories: settings.freeWeeklyNewLibraryStories,
    freeCanCopyRoadmapTemplates: settings.freeCanCopyRoadmapTemplates,
    freeReadAloudPerMonth: settings.freeReadAloudPerMonth,
    freeWritingAssistPerDay: settings.freeWritingAssistPerDay,
    minimumReadSeconds: settings.minimumReadSeconds,
    validReadsPerStoryPerChildPerDay: settings.validReadsPerStoryPerChildPerDay,
    validReadsPerChildPerDay: settings.validReadsPerChildPerDay,
    validReadsPerFamilyPerMonth: settings.validReadsPerFamilyPerMonth,
    trialAiCredits: settings.trialAiCredits,
    outlineRegenerationLimit: settings.outlineRegenerationLimit,
    contentRegenerationLimit: settings.contentRegenerationLimit,
    imageRegenerationLimit: settings.imageRegenerationLimit,
    audioRegenerationLimit: settings.audioRegenerationLimit,
  };
}

/** Trần của mức chi tối thiểu cho Creator, khớp với API. */
export const MAX_MINIMUM_PAYOUT_VND = 1_000_000_000;
/** Ngày chốt kỳ muộn nhất: tháng nào cũng có ngày 28. */
export const MAX_CREATOR_PERIOD_CLOSE_DAY = 28;
export const MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS = 30;

function isValidInteger(val: unknown, min: number, max = Infinity): boolean {
  if (typeof val === "number") {
    return Number.isInteger(val) && val >= min && val <= max;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    return !Number.isNaN(n) && Number.isInteger(n) && n >= min && n <= max;
  }
  return false;
}

export default function PlanSettingsDialog({ open, onClose }: PlanSettingsDialogProps) {
  const [original, setOriginal] = useState<PlanSettings | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setOriginal(null);
      setDraft(null);
      setUpdatedAt(null);
      setLoading(false);
      setSaving(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    adminPaymentService
      .settings(controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        if (r.success && r.data) {
          setOriginal(r.data);
          setDraft(toDraft(r.data));
          setUpdatedAt(r.data.updatedAt);
        } else {
          showToast(r.message ?? "Không tải được cài đặt gói.", "err");
          onCloseRef.current();
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "Không tải được cài đặt gói.";
        showToast(msg, "err");
        onCloseRef.current();
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open]);

  if (!open) return null;

  const updateField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  // Kiểm tra tính hợp lệ
  let isValid = false;
  if (draft) {
    const isReadingFundValid = isValidInteger(draft.readingFundPercent, 0, 100);
    const isCreativeFundValid = isValidInteger(draft.creativeFundPercent, 0, 100);
    const isMinimumPayoutValid = isValidInteger(draft.minimumPayoutVnd, 0, MAX_MINIMUM_PAYOUT_VND);
    const isPeriodCloseDayValid = isValidInteger(draft.creatorPeriodCloseDay, 1, MAX_CREATOR_PERIOD_CLOSE_DAY);
    const isHoldDaysValid = isValidInteger(draft.payoutAccountChangeHoldDays, 0, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS);
    const isCreatorAiValid = isValidInteger(draft.creatorMonthlyAiCredits, 0);
    const isCreatorSubmitValid = isValidInteger(draft.creatorMonthlySubmitCredits, 0);
    const isCreatorWritingValid = isValidInteger(draft.creatorWritingAssistPerDay, 0);
    const isPartnerAiValid = isValidInteger(draft.partnerMonthlyAiCredits, 0);
    const isPartnerSubmitValid = isValidInteger(draft.partnerMonthlySubmitCredits, 0);
    const isPartnerWritingValid = isValidInteger(draft.partnerWritingAssistPerDay, 0);
    const isFreeProfilesValid = isValidInteger(draft.freeMaxChildProfiles, 1);
    const isFreeWeeklyValid =
      draft.freeWeeklyNewLibraryStories === null || isValidInteger(draft.freeWeeklyNewLibraryStories, 0);
    const isFreeRoadmapValid = typeof draft.freeCanCopyRoadmapTemplates === "boolean";
    const isFreeReadAloudValid =
      draft.freeReadAloudPerMonth === null ||
      draft.freeReadAloudPerMonth === "" ||
      isValidInteger(draft.freeReadAloudPerMonth, 0);
    const isFreeWritingValid = isValidInteger(draft.freeWritingAssistPerDay, 0);
    const areValidReadFieldsValid = validReadLimitFields.every(({ key, max }) =>
      isValidInteger(draft[key], 1, max)
    );
    const isTrialAiValid = isValidInteger(draft.trialAiCredits, 0);
    const isRegenerationValid = ([draft.outlineRegenerationLimit, draft.contentRegenerationLimit, draft.imageRegenerationLimit, draft.audioRegenerationLimit] as const)
      .every((value) => isValidInteger(value, 0, MAX_REGENERATION_LIMIT));

    isValid =
      isReadingFundValid &&
      isCreativeFundValid &&
      isMinimumPayoutValid &&
      isPeriodCloseDayValid &&
      isHoldDaysValid &&
      isCreatorAiValid &&
      isCreatorSubmitValid &&
      isCreatorWritingValid &&
      isPartnerAiValid &&
      isPartnerSubmitValid &&
      isPartnerWritingValid &&
      isFreeProfilesValid &&
      isFreeWeeklyValid &&
      isFreeRoadmapValid &&
      isFreeReadAloudValid &&
      isFreeWritingValid &&
      areValidReadFieldsValid &&
      isTrialAiValid &&
      isRegenerationValid;
  }

  // Kiểm tra có thay đổi so với original
  let isDirty = false;
  if (original && draft) {
    isDirty = SETTINGS_KEYS.some((key) => {
      if (key === "freeCanCopyRoadmapTemplates") {
        return draft.freeCanCopyRoadmapTemplates !== original.freeCanCopyRoadmapTemplates;
      }
      if (key === "freeWeeklyNewLibraryStories") {
        const dVal = draft.freeWeeklyNewLibraryStories === null ? null : Number(draft.freeWeeklyNewLibraryStories);
        return dVal !== original.freeWeeklyNewLibraryStories;
      }
      if (key === "freeReadAloudPerMonth") {
        const dVal =
          draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === ""
            ? null
            : Number(draft.freeReadAloudPerMonth);
        return dVal !== original.freeReadAloudPerMonth;
      }
      const raw = draft[key];
      if (raw === "" || raw === null || raw === undefined) return true;
      const originalValue = key === "payoutAccountChangeHoldDays" ? original[key] ?? 0 : original[key];
      return Number(raw) !== originalValue;
    });
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || !isValid || saving || !draft) return;

    const confirmed = await confirmDialog("Thay đổi sẽ áp dụng cho toàn hệ thống. Bạn có chắc muốn lưu?");
    if (!confirmed) return;

    setSaving(true);
    try {
      const body: UpdatePlanSettingsRequest = {
        readingFundPercent: Math.floor(Number(draft.readingFundPercent)),
        creativeFundPercent: Math.floor(Number(draft.creativeFundPercent)),
        minimumPayoutVnd: Math.floor(Number(draft.minimumPayoutVnd)),
        creatorPeriodCloseDay: Math.floor(Number(draft.creatorPeriodCloseDay)),
        payoutAccountChangeHoldDays: Number(draft.payoutAccountChangeHoldDays),
        creatorMonthlyAiCredits: Math.floor(Number(draft.creatorMonthlyAiCredits)),
        creatorMonthlySubmitCredits: Math.floor(Number(draft.creatorMonthlySubmitCredits)),
        creatorWritingAssistPerDay: Math.floor(Number(draft.creatorWritingAssistPerDay)),
        partnerMonthlyAiCredits: Math.floor(Number(draft.partnerMonthlyAiCredits)),
        partnerMonthlySubmitCredits: Math.floor(Number(draft.partnerMonthlySubmitCredits)),
        partnerWritingAssistPerDay: Math.floor(Number(draft.partnerWritingAssistPerDay)),
        freeMaxChildProfiles: Math.floor(Number(draft.freeMaxChildProfiles)),
        freeWeeklyNewLibraryStories:
          draft.freeWeeklyNewLibraryStories === null ? null : Math.floor(Number(draft.freeWeeklyNewLibraryStories)),
        freeCanCopyRoadmapTemplates: Boolean(draft.freeCanCopyRoadmapTemplates),
        freeReadAloudPerMonth:
          draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === ""
            ? null
            : Math.floor(Number(draft.freeReadAloudPerMonth)),
        freeWritingAssistPerDay: Math.floor(Number(draft.freeWritingAssistPerDay)),
        minimumReadSeconds: Math.floor(Number(draft.minimumReadSeconds)),
        validReadsPerStoryPerChildPerDay: Number(draft.validReadsPerStoryPerChildPerDay),
        validReadsPerChildPerDay: Number(draft.validReadsPerChildPerDay),
        validReadsPerFamilyPerMonth: Number(draft.validReadsPerFamilyPerMonth),
        trialAiCredits: Math.floor(Number(draft.trialAiCredits)),
        outlineRegenerationLimit: Math.floor(Number(draft.outlineRegenerationLimit)),
        contentRegenerationLimit: Math.floor(Number(draft.contentRegenerationLimit)),
        imageRegenerationLimit: Math.floor(Number(draft.imageRegenerationLimit)),
        audioRegenerationLimit: Math.floor(Number(draft.audioRegenerationLimit)),
      };

      const r = await adminPaymentService.updateSettings(body);
      if (r.success && r.data) {
        showToast("Đã lưu cài đặt gói.", "ok");
        setOriginal(r.data);
        setDraft(toDraft(r.data));
        setUpdatedAt(r.data.updatedAt);
      } else {
        showToast(r.message ?? "Không lưu được cài đặt gói.", "err");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không lưu được cài đặt gói.";
      showToast(msg, "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title="Cài đặt gói dịch vụ" onClose={onClose} wide>
      {loading || !draft ? (
        <div className="cp-dialog-body">
          <div className="ps-loading">
            <span>Đang tải cài đặt...</span>
          </div>
          <div className="ps-footer">
            <div className="ps-actions">
              <button type="button" className="btn btn-g" onClick={onClose}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form className="cp-dialog-body" onSubmit={handleSubmit}>
          <PlanQuotaSections draft={draft} onChange={updateField} />
          <PlanFreeSections draft={draft} onChange={updateField} />
          <PlanValidReadSection draft={draft} onChange={updateField} />
          <PlanRegenerationSection draft={draft} onChange={updateField} />

          {/* Dòng cuối popup và nút hành động */}
          <div className="ps-footer">
            <span className="ps-updated-at">
              Cập nhật lần cuối: {updatedAt ? fmt(updatedAt) : "Chưa cập nhật"}
            </span>
            <div className="ps-actions">
              <button
                type="button"
                className="btn btn-g"
                onClick={onClose}
                disabled={saving}
              >
                Đóng
              </button>
              {isDirty && isValid && (
                <button
                  type="submit"
                  className="btn btn-p"
                  disabled={saving}
                >
                  {saving ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              )}
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
}
