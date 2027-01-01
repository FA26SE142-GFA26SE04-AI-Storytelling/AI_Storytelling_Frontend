"use client";

import { useEffect, useRef, useState } from "react";
import { characterList } from "./aiStoryInputFlowUtils";

import { applyElementSuggestion, missingElementFields } from "./aiStoryInputFlowUtils";
import type { StoryElementField, StoryElementSuggestionDto, SuggestStoryElementsRequestDto } from "@/app/types/aiStory";

export type InputWarning = { code: string; message: string };
export type InputWarningsBody = { topic?: string; characterMode?: "specified" | "ai_suggested"; characters?: string[]; outputMode?: string };
type Check = (body: InputWarningsBody) => Promise<{ success?: boolean; data?: InputWarning[] | null }>;

/** Tách ô "Nhân vật" (cách nhau bằng dấu phẩy) thành phần gửi cho backend. */
export function warningsBody(topic: string, charactersText: string, outputMode: string): InputWarningsBody {
  const characters = characterList(charactersText);
  return { topic: topic.trim(), characterMode: characters.length ? "specified" : "ai_suggested", characters, outputMode };
}

/**
 * Hỏi backend xem ý tưởng có dễ làm truyện thiếu tương tác không, ngay khi bấm "Viết dàn ý".
 * Cảnh báo chỉ để nhắc: người dùng luôn được chọn "Vẫn viết dàn ý". Lỗi mạng hoặc lỗi máy chủ thì cho đi tiếp.
 * Sửa ý tưởng/nhân vật thì cảnh báo cũ tự mất; đã bấm "Vẫn viết" cho đúng nội dung này thì không hỏi lại.
 */
export function useInputWarningsGate(body: InputWarningsBody, check: Check) {
  const [warnings, setWarnings] = useState<InputWarning[]>([]);
  const [checking, setChecking] = useState(false);
  const acknowledged = useRef<string | null>(null);
  const key = JSON.stringify(body);
  useEffect(() => { setWarnings([]); }, [key]);

  /** true = đi tiếp tạo truyện; false = đang hiện cảnh báo, chờ người dùng chọn. */
  const passes = async (): Promise<boolean> => {
    if (acknowledged.current === key) return true;
    setChecking(true);
    try {
      const result = await check(body);
      const found = result.success ? result.data ?? [] : [];
      if (!found.length) return true;
      setWarnings(found);
      return false;
    } catch {
      return true;
    } finally {
      setChecking(false);
    }
  };
  const confirm = () => { acknowledged.current = key; setWarnings([]); };
  const dismiss = () => setWarnings([]);
  return { warnings, checking, passes, confirm, dismiss };
}

type SuggestFields = { topic: string; lesson: string; genre: string; charactersText: string; setting: string; outputMode: string };
type Suggest = (body: SuggestStoryElementsRequestDto) => Promise<{ success?: boolean; message?: string; data?: StoryElementSuggestionDto | null }>;

/**
 * Nút "Gợi ý" cho ô Nhân vật/Bối cảnh, dùng chung cho phụ huynh và Creator.
 * `fillMissing` chạy lúc bấm gửi: ô nào còn trống thì nhờ AI gợi ý và điền vào để người dùng xem lại,
 * nên AI không bao giờ tự chọn nhân vật/bối cảnh ngầm. Trả true khi không còn ô trống (đi tiếp gửi được).
 */
export function useElementSuggestion(values: SuggestFields | null, audience: Pick<SuggestStoryElementsRequestDto, 'childProfileId' | 'childProfileIds' | 'ageBand' | 'readingLevel'>,
  suggest: Suggest, apply: (next: { charactersText?: string; setting?: string }) => void) {
  // Các ô vẫn gõ được trong lúc chờ AI: ghép gợi ý vào nội dung mới nhất, không phải lúc bấm nút.
  const latest = useRef(values);
  useEffect(() => { latest.current = values; }, [values]);
  const [busy, setBusy] = useState<StoryElementField[] | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const run = async (fields: StoryElementField[]): Promise<boolean> => {
    if (!values || busy || fields.length === 0) return false;
    if (!values.topic.trim() || !values.lesson.trim()) {
      setMessage({ tone: "err", text: "Hãy nhập ý tưởng và bài học trước khi gợi ý." });
      return false;
    }
    setBusy(fields); setMessage(null);
    try {
      const result = await suggest({
        ...audience, topic: values.topic.trim(), lesson: values.lesson.trim(), genre: values.genre.trim() || undefined,
        fields, existingCharacters: characterList(values.charactersText), outputMode: values.outputMode,
      });
      if (!result.success || !result.data) {
        setMessage({ tone: "err", text: result.message || "Chưa gợi ý được. Bạn thử lại hoặc tự nhập nhé." });
        return false;
      }
      const next = applyElementSuggestion(latest.current ?? values, result.data);
      apply({
        ...(fields.includes("characters") ? { charactersText: next.charactersText } : {}),
        ...(fields.includes("setting") ? { setting: next.setting } : {}),
      });
      setMessage({ tone: "ok", text: "AI đã gợi ý. Bạn xem lại, sửa nếu muốn rồi bấm tạo." });
      return true;
    } catch {
      setMessage({ tone: "err", text: "Chưa gợi ý được. Bạn thử lại hoặc tự nhập nhé." });
      return false;
    } finally {
      setBusy(null);
    }
  };
  /** true = các ô đã có nội dung, gửi tiếp được; false = vừa gợi ý (chờ người dùng xem lại) hoặc gợi ý lỗi. */
  const fillMissing = async (): Promise<boolean> => {
    if (!values) return false;
    const missing = missingElementFields(values);
    if (missing.length === 0) return true;
    await run(missing);
    return false;
  };
  return { busy, message, suggest: run, fillMissing, clearMessage: () => setMessage(null) };
}
