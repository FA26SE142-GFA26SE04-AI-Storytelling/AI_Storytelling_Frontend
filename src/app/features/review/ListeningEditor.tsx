"use client";

import { useState } from "react";
import Dialog from "@/app/components/Dialog";
import type { useStoryReview } from "@/app/features/story-workflow/useStoryReview";
import { LISTENING_TYPE_LABELS, listeningOptionLabels, listeningPromptLabel, type ListeningInteractionDto, type UpdateListeningInteractionRequestDto } from "@/app/types/aiStory";
import { viIssues } from "./ValidationChecks";

const fields = {
  prompt: "Câu hỏi hoặc hướng dẫn", sourceQuote: "Đoạn trích từ truyện", characterName: "Nhân vật",
  targetLabel: "Vật cần tìm", hiddenWord: "Từ bị ẩn", hint: "Gợi ý", explanation: "Giải thích",
  matchFeedback: "Phản hồi khi đúng", noMatchFeedback: "Phản hồi khi chưa đúng", waitFeedback: "Lời nhắc khi chờ",
} as const;
const optionFields = {
  text: "Nội dung", feedback: "Phản hồi", counterpoint: "Phản biện",
  imageDescription: "Mô tả tranh", speaker: "Người nói", emotion: "Cảm xúc",
} as const;

// Only send changed text. The IDs, scoring rules and layout belong to the original interaction.
export function listeningChanges(item: ListeningInteractionDto, versionId: number, values: Record<string, string>) {
  const input: UpdateListeningInteractionRequestDto = { versionId };
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const value = values[key]?.trim();
    if (value && item[key] && value !== item[key].trim()) input[key] = value;
  }
  for (const option of item.options) {
    const patch: NonNullable<UpdateListeningInteractionRequestDto["options"]>[number] = { id: option.id };
    for (const key of Object.keys(optionFields) as (keyof typeof optionFields)[]) {
      const value = values[`${option.id}.${key}`]?.trim();
      if (value && option[key] && value !== option[key].trim()) patch[key] = value;
    }
    if (Object.keys(patch).length > 1) (input.options ??= []).push(patch);
  }
  return Object.keys(input).length > 1 ? input : null;
}

export default function ListeningEditor({ item, versionId, review, locked, onClose }: {
  item: ListeningInteractionDto; versionId: number; review: ReturnType<typeof useStoryReview>;
  locked: boolean; onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const changes = listeningChanges(item, versionId, values);
  const optionLabels = listeningOptionLabels(item.type, item.options);
  const blank = Object.values(values).some(value => !value.trim());
  const field = (key: string, label: string, original: string | null | undefined) => original?.trim() ? (
    <label key={key} className="field">
      {label}
      <textarea className="inp li-edit-input" rows={2} required value={values[key] ?? original}
        onChange={e => setValues({ ...values, [key]: e.target.value })} />
    </label>
  ) : null;
  return (
    <Dialog title={`Chỉnh sửa · ${LISTENING_TYPE_LABELS[item.type] ?? item.type} · ${item.targetAge} tuổi`}
      closeOnBackdrop={false} onClose={() => { if (!review.busy) onClose(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!changes || blank || locked || review.busy) return;
        setSubmitted(true);
        void review.saveListening(item.id, changes, onClose);
      }}>
        <fieldset className="li-edit-fields" disabled={review.busy || locked}>
          {(Object.keys(fields) as (keyof typeof fields)[]).map(key => field(key, key === "prompt" ? listeningPromptLabel(item.type) : fields[key], item[key]))}
          {item.options.map((option, index) => (
            <div key={option.id}>
              <strong>{optionLabels[index]}</strong>
              {(Object.keys(optionFields) as (keyof typeof optionFields)[]).map(key =>
                field(`${option.id}.${key}`, key === "imageDescription" && item.type === "TrueFalse" ? "Chi tiết trong tranh" : optionFields[key], option[key]))}
            </div>
          ))}
        </fieldset>
        {locked && <p className="notice warn" role="alert">Bản thảo đã thay đổi hoặc bị khóa. Hãy đóng và tải lại.</p>}
        {blank && <p className="notice warn" role="alert">Hãy điền đủ các ô trước khi lưu.</p>}
        {submitted && review.error && <p className="notice err" role="alert">{viIssues(review.error)}</p>}
        <div className="row">
          <button type="button" className="btn btn-g" disabled={review.busy} onClick={onClose}>Hủy</button>
          <button type="submit" className="btn btn-p" disabled={!changes || blank || locked || review.busy}>Lưu tương tác</button>
        </div>
      </form>
    </Dialog>
  );
}
