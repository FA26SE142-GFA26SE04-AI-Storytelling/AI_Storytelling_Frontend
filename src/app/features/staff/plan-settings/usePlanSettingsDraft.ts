"use client";

import { useEffect, useState } from "react";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import { adminPaymentService } from "@/app/services/paymentService";
import type { PlanSettings } from "@/app/types/planSettings";
import type { PlanTabStatus } from "./planSettingGroups";
import { isFieldDirty, isFieldValid, mergeForSave, toDraft, type DraftState } from "./planSettingsDraft";

const LOAD_ERROR = "Không tải được cài đặt.";
const SAVE_ERROR = "Không lưu được cài đặt.";
const RELOAD_ERROR = "Không tải được cài đặt mới nhất, chưa lưu.";

/**
 * Tải / sửa / lưu cấu hình chung (`/Payment/admin/settings`) cho một nhóm chỉ phụ trách `fields`.
 * Khi lưu: tải lại bản mới nhất rồi chỉ ghi đè `fields`, để không trả giá trị cũ cho các trường của nhóm khác.
 */
export function usePlanSettingsDraft({ fields, savedMessage }: {
  fields: readonly (keyof DraftState)[];
  savedMessage: string;
}) {
  const [original, setOriginal] = useState<PlanSettings | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    adminPaymentService
      .settings(controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        if (r.success && r.data) {
          setOriginal(r.data);
          setDraft(toDraft(r.data));
          setUpdatedAt(r.data.updatedAt);
        } else {
          setError(r.message || LOAD_ERROR);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : LOAD_ERROR);
      });

    return () => controller.abort();
  }, [attempt]);

  /** Tải lại từ đầu, bỏ nháp đang có. */
  const reload = () => {
    setError(null);
    setDraft(null);
    setAttempt((n) => n + 1);
  };

  const updateField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  /** Trạng thái để đánh dấu một nhóm: lỗi trước, rồi có thay đổi. */
  const statusOf = (keys: readonly (keyof DraftState)[]): PlanTabStatus => {
    if (draft && keys.some((key) => !isFieldValid(draft, key))) return "invalid";
    if (draft && original && keys.some((key) => isFieldDirty(draft, original, key))) return "dirty";
    return null;
  };

  const isValid = !!draft && fields.every((key) => isFieldValid(draft, key));
  const isDirty = !!draft && !!original && fields.some((key) => isFieldDirty(draft, original, key));

  const save = async () => {
    if (!isDirty || !isValid || saving || !draft) return;
    if (!await confirmDialog("Thay đổi sẽ áp dụng cho toàn hệ thống. Bạn có chắc muốn lưu?")) return;

    setSaving(true);
    try {
      const latest = await adminPaymentService.settings();
      if (!latest.success || !latest.data) {
        showToast(RELOAD_ERROR, "err");
        return;
      }
      const r = await adminPaymentService.updateSettings(mergeForSave(latest.data, draft, fields));
      if (r.success && r.data) {
        showToast(savedMessage, "ok");
        setOriginal(r.data);
        setDraft(toDraft(r.data));
        setUpdatedAt(r.data.updatedAt);
      } else {
        showToast(r.message ?? SAVE_ERROR, "err");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : SAVE_ERROR, "err");
    } finally {
      setSaving(false);
    }
  };

  return { draft, updatedAt, saving, error, reload, updateField, statusOf, isValid, isDirty, save };
}
