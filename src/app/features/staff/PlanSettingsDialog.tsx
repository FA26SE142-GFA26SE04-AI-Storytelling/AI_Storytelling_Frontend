"use client";

import { useEffect, useRef, useState } from "react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { adminPaymentService } from "@/app/services/paymentService";
import type { PlanSettings, UpdatePlanSettingsRequest } from "@/app/types/planSettings";
import { fmt } from "@/app/features/staff/ui";
import PlanQuotaSections from "./plan-settings/PlanQuotaSections";
import PlanCreatorFundSection from "./plan-settings/PlanCreatorFundSection";
import PlanFreeSections from "./plan-settings/PlanFreeSections";
import PlanRegenerationSection, { MAX_REGENERATION_LIMIT } from "./plan-settings/PlanRegenerationSection";
import PlanValidReadSection, { validReadLimitFields } from "@/app/features/staff/plan-settings/PlanValidReadSection";
import PlanPartnerCriteriaSection, { partnerCriteriaFields } from "@/app/features/staff/plan-settings/PlanPartnerCriteriaSection";
import PlanSettingsTabs, {
  PLAN_TABS, planPanelId, planTabId, type PlanTabId, type PlanTabStatus,
} from "@/app/features/staff/plan-settings/PlanSettingsTabs";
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
  partnerWindowDays: number | string;
  partnerMinPublishedStories: number | string;
  partnerMinCompletionPercent: number | string;
  partnerMinValidReads: number | string;
  partnerMaxViolationRemovals: number | string;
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

const DEFAULT_PARTNER_CRITERIA = {
  partnerWindowDays: 90,
  partnerMinPublishedStories: 10,
  partnerMinCompletionPercent: 60,
  partnerMinValidReads: 600,
  partnerMaxViolationRemovals: 0,
} as const;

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
  "partnerWindowDays",
  "partnerMinPublishedStories",
  "partnerMinCompletionPercent",
  "partnerMinValidReads",
  "partnerMaxViolationRemovals",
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
    partnerWindowDays: settings.partnerWindowDays ?? DEFAULT_PARTNER_CRITERIA.partnerWindowDays,
    partnerMinPublishedStories: settings.partnerMinPublishedStories ?? DEFAULT_PARTNER_CRITERIA.partnerMinPublishedStories,
    partnerMinCompletionPercent: settings.partnerMinCompletionPercent ?? DEFAULT_PARTNER_CRITERIA.partnerMinCompletionPercent,
    partnerMinValidReads: settings.partnerMinValidReads ?? DEFAULT_PARTNER_CRITERIA.partnerMinValidReads,
    partnerMaxViolationRemovals: settings.partnerMaxViolationRemovals ?? DEFAULT_PARTNER_CRITERIA.partnerMaxViolationRemovals,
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

/** Khoảng [min, max] của từng ô số nguyên; ba ô đặc biệt (null / boolean) kiểm tra riêng trong isFieldValid. */
const INTEGER_RANGES: Partial<Record<keyof DraftState, readonly [number, number?]>> = {
  readingFundPercent: [0, 100],
  creativeFundPercent: [0, 100],
  minimumPayoutVnd: [0, MAX_MINIMUM_PAYOUT_VND],
  creatorPeriodCloseDay: [1, MAX_CREATOR_PERIOD_CLOSE_DAY],
  payoutAccountChangeHoldDays: [0, MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS],
  creatorMonthlyAiCredits: [0],
  creatorMonthlySubmitCredits: [0],
  creatorWritingAssistPerDay: [0],
  partnerMonthlyAiCredits: [0],
  partnerMonthlySubmitCredits: [0],
  partnerWritingAssistPerDay: [0],
  freeMaxChildProfiles: [1],
  freeWritingAssistPerDay: [0],
  trialAiCredits: [0],
  outlineRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  contentRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  imageRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  audioRegenerationLimit: [0, MAX_REGENERATION_LIMIT],
  ...Object.fromEntries(validReadLimitFields.map(({ key, max }) => [key, [1, max] as const])),
  ...Object.fromEntries(partnerCriteriaFields.map(({ key, min, max }) => [key, [min, max] as const])),
};

function isFieldValid(draft: DraftState, key: keyof DraftState): boolean {
  switch (key) {
    case "freeWeeklyNewLibraryStories":
      return draft.freeWeeklyNewLibraryStories === null || isValidInteger(draft.freeWeeklyNewLibraryStories, 0);
    case "freeReadAloudPerMonth":
      return draft.freeReadAloudPerMonth === null || draft.freeReadAloudPerMonth === "" || isValidInteger(draft.freeReadAloudPerMonth, 0);
    case "freeCanCopyRoadmapTemplates":
      return typeof draft.freeCanCopyRoadmapTemplates === "boolean";
    default: {
      const [min, max] = INTEGER_RANGES[key] ?? [0];
      return isValidInteger(draft[key], min, max);
    }
  }
}

function isFieldDirty(draft: DraftState, original: PlanSettings, key: keyof DraftState): boolean {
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
  const originalValue = key === "payoutAccountChangeHoldDays"
    ? original[key] ?? 0
    : key in DEFAULT_PARTNER_CRITERIA
      ? original[key as keyof typeof DEFAULT_PARTNER_CRITERIA] ?? DEFAULT_PARTNER_CRITERIA[key as keyof typeof DEFAULT_PARTNER_CRITERIA]
      : original[key];
  return Number(raw) !== originalValue;
}

export default function PlanSettingsDialog({ open, onClose }: PlanSettingsDialogProps) {
  const [original, setOriginal] = useState<PlanSettings | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<PlanTabId>("parent");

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
      setTab("parent");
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

  // Hợp lệ / có thay đổi tính theo từng tab để đánh dấu tab, rồi gộp lại cho nút Lưu.
  const tabStatus = Object.fromEntries(PLAN_TABS.map((t) => {
    let status: PlanTabStatus = null;
    if (draft && t.keys.some((key) => !isFieldValid(draft, key))) status = "invalid";
    else if (draft && original && t.keys.some((key) => isFieldDirty(draft, original, key))) status = "dirty";
    return [t.id, status];
  })) as Record<PlanTabId, PlanTabStatus>;
  const isValid = !!draft && SETTINGS_KEYS.every((key) => isFieldValid(draft, key));
  const isDirty = !!draft && !!original && SETTINGS_KEYS.some((key) => isFieldDirty(draft, original, key));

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
        partnerWindowDays: Math.floor(Number(draft.partnerWindowDays)),
        partnerMinPublishedStories: Math.floor(Number(draft.partnerMinPublishedStories)),
        partnerMinCompletionPercent: Math.floor(Number(draft.partnerMinCompletionPercent)),
        partnerMinValidReads: Math.floor(Number(draft.partnerMinValidReads)),
        partnerMaxViolationRemovals: Math.floor(Number(draft.partnerMaxViolationRemovals)),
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
          <PlanSettingsTabs active={tab} status={tabStatus} onSelect={setTab} />
          {PLAN_TABS.map((t) => (
            <div
              key={t.id}
              role="tabpanel"
              id={planPanelId(t.id)}
              aria-labelledby={planTabId(t.id)}
              hidden={tab !== t.id}
              className="ps-panel"
            >
              <p className="ps-hint">{t.hint}</p>
              {t.id === "parent" && <PlanFreeSections draft={draft} onChange={updateField} />}
              {t.id === "creators" && <>
                <PlanCreatorFundSection draft={draft} onChange={updateField} />
                <PlanValidReadSection draft={draft} onChange={updateField} />
                <PlanQuotaSections draft={draft} onChange={updateField} />
                <PlanPartnerCriteriaSection draft={draft} onChange={updateField} />
              </>}
              {t.id === "general" && <PlanRegenerationSection draft={draft} onChange={updateField} />}
            </div>
          ))}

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
