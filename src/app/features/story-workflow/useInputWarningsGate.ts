"use client";

import { useEffect, useRef, useState } from "react";
import { characterList } from "./aiStoryInputFlowUtils";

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
