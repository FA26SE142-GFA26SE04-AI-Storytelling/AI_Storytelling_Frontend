"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import type { VocabularySuggestionsDto } from "@/app/types/aiStory";

type Props = { storyId: number; term: string; current: string; busy: boolean; onPick: (definition: string) => void };

/** Chờ người dùng ngừng gõ rồi mới tra, để không hỏi từ điển theo từng chữ. */
const TYPING_PAUSE_MS = 400;

/** Nghĩa tham khảo của một từ, từ Wiktionary và các truyện đã duyệt. Bấm là điền vào ô giải nghĩa để sửa tiếp. Đặt `key` theo từ. */
export default function VocabularySuggestions({ storyId, term, current, busy, onPick }: Props) {
  const [found, setFound] = useState<VocabularySuggestionsDto | "failed" | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(() => {
      void api.getVocabularySuggestions(storyId, term, stop.signal).then((r) => {
        if (!stop.signal.aborted) setFound(r.success && r.data ? r.data : "failed");
      });
    }, TYPING_PAUSE_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [storyId, term]);

  const option = (definition: string, from?: string) => (
    <li key={definition}>
      <button type="button" aria-label={definition} aria-pressed={current === definition} disabled={busy} onClick={() => onPick(definition)}>
        <span>{definition}</span>{from && <small>Truyện “{from}”</small>}
      </button>
    </li>
  );

  if (!found) return <p className="sub voc-suggest-wait" role="status"><Loader2 className="ic spin" aria-hidden />Đang tìm nghĩa gợi ý…</p>;
  if (found === "failed") return <p className="sub" role="status">Chưa tải được gợi ý. Bạn vẫn tự viết nghĩa được.</p>;
  const empty = found.dictionary.length === 0 && found.stories.length === 0;
  return (
    <section className="voc-suggest" aria-label="Nghĩa gợi ý">
      {!empty && <p className="sub">Bấm một nghĩa để điền vào ô trên, rồi sửa cho hợp với truyện và dễ hiểu với bé.</p>}
      {found.stories.length > 0 && <>
        <b>Đã dùng trong truyện khác</b>
        <ul>{found.stories.map((s) => option(s.definition, s.storyTitle))}</ul>
      </>}
      {found.dictionary.length > 0 && <>
        <b>Từ điển</b>
        <ul>{found.dictionary.map((definition) => option(definition))}</ul>
        {found.dictionaryUrl && <small className="sub">Nguồn: <a href={found.dictionaryUrl} target="_blank" rel="noopener noreferrer">Wiktionary tiếng Việt</a>, giấy phép CC BY-SA 4.0</small>}
      </>}
      {!found.dictionaryAvailable && <p className="sub" role="status">Từ điển đang bận nên chưa có nghĩa từ nguồn này. Bạn vẫn tự viết nghĩa được.</p>}
      {found.dictionaryAvailable && empty && <p className="sub" role="status">Chưa có nghĩa gợi ý cho từ này. Bạn tự viết nghĩa nhé.</p>}
    </section>
  );
}
