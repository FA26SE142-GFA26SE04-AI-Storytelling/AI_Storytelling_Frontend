"use client";

import { useState } from "react";
import { Eraser, PencilLine, Plus, Trash2 } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { confirmDialog } from "@/app/lib/confirm";
import type { RegenerationCounter, StoryReviewDto, VocabularyItemDto } from "@/app/types/aiStory";
import { ArtifactItems, RegenerateButton, VocabDefHint, VocabQuote } from "./ArtifactList";
import { StorySource } from "./QuizPanel";
import VocabularySuggestions from "./VocabularySuggestions";
import { contextProblem, countDefinitionWords, defaultContext, MAX_CHILD_DEF_WORDS, MAX_TERM_CHARS, pickFromStory } from "./vocabularyReviewHints";

type Props = {
  story: StoryReviewDto;
  items: VocabularyItemDto[];
  busy: boolean;
  disabled: boolean;
  error: string | null;
  save: (items: VocabularyItemDto[], onSaved: () => void) => Promise<void>;
  regenerate: () => void;
  regeneration?: RegenerationCounter | null;
};

export default function VocabularyPanel({ story, items, busy, disabled, error, save, regenerate, regeneration }: Props) {
  const content = story.content;
  const [draft, setDraft] = useState<{ index: number; term: string; definition: string; context: string | null } | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const original = draft && items[draft.index];
  const term = draft?.term.trim() ?? "";
  const definition = draft?.definition.trim() ?? "";
  // Chưa tự sửa ngữ cảnh (null) thì điền sẵn theo từ đang nhập.
  const inStory = !!term && content.toLowerCase().includes(term.toLowerCase());
  const suggested = draft && term ? defaultContext(content, term, original?.sourceQuote) : "";
  const context = draft?.context ?? suggested;
  // Mục "Cần xem lại" lưu được ngay: lưu là xác nhận từ, nghĩa và ngữ cảnh đang hiện vẫn đúng.
  const dirty = term !== original?.term || definition !== original?.definition || !!original?.needsReview
    || (draft?.context != null && context.trim() !== (original?.sourceQuote ?? "").trim());
  const problem = !term || !definition ? "Nhập cả từ và nghĩa."
    : items.some((item, i) => i !== draft?.index && item.term.trim().toLowerCase() === term.toLowerCase())
      ? "Từ này đã có trong danh sách."
    : !inStory ? "Từ này chưa xuất hiện trong truyện."
    : contextProblem(content, term, context);

  const defWordCount = countDefinitionWords(draft?.definition ?? "");

  const open = (index: number) => {
    setSubmitted(false);
    setDraft({ index, term: items[index]?.term ?? "", definition: items[index]?.definition ?? "", context: null });
  };
  const close = () => setDraft(null);
  // Chọn vài chữ là lấy từ kèm câu chứa nó; chọn cả câu hoặc cả đoạn thì giữ từ đang nhập, chỉ đổi ngữ cảnh. Bỏ chọn thì về câu gợi ý.
  const pick = (at: { start: number; endExclusive: number } | null) => {
    if (!draft) return;
    setSubmitted(false);
    if (!at) { setDraft({ ...draft, context: null }); return; }
    const picked = pickFromStory(content, at.start, at.endExclusive);
    setDraft(picked.term ? { ...draft, term: picked.term, context: picked.context }
      : { ...draft, context: (term && defaultContext(picked.context, term)) || picked.context });
  };
  // Chỉ câu ví dụ sai, từ và câu trích vẫn đúng: bỏ câu ví dụ được ngay, không cần mở form.
  const canDropExample = (item: VocabularyItemDto) => !!item.needsReview && !!item.example && !content.includes(item.example)
    && !!item.sourceQuote && !contextProblem(content, item.term, item.sourceQuote);
  const dropExample = (index: number) => void save(items.map((item, i) => i === index
    ? { id: item.id, term: item.term, definition: item.definition, sourceQuote: item.sourceQuote, reviewed: true } : item), close);
  const remove = async (index: number) => {
    if (await confirmDialog(`Xóa từ “${items[index].term}”? Từ và nghĩa sẽ bị xóa khỏi học liệu của phiên bản này.`))
      await save(items.filter((_, i) => i !== index), close);
  };

  return (
    <article className="sheet vocab-panel">
      <div className="row">
        <h3 className="display grow" style={{ margin: 0 }}>Từ vựng</h3>
        <button className="btn btn-s" disabled={disabled} onClick={() => open(-1)}><Plus className="ic" />Thêm từ</button>
        {items.length > 0 && <RegenerateButton label="Sinh lại bằng AI" counter={regeneration} disabled={disabled} onClick={regenerate} />}
      </div>
      <ArtifactItems kind="vocabulary" items={items} content={content} vocabularyActions={(item, i) => (
        <div className="row">
          {canDropExample(item) && <button className="btn btn-s" disabled={disabled} aria-label={`Bỏ câu ví dụ của từ ${item.term}`} onClick={() => dropExample(i)}><Eraser className="ic" />Bỏ câu ví dụ</button>}
          <button className="btn btn-g" disabled={disabled} aria-label={`Sửa từ ${item.term}`} onClick={() => open(i)}><PencilLine className="ic" />Sửa</button>
          <button className="btn btn-no" disabled={disabled} aria-label={`Xóa từ ${item.term}`} onClick={() => void remove(i)}><Trash2 className="ic" />Xóa</button>
        </div>
      )} />
      {draft && <Dialog title={original ? "Sửa từ" : "Thêm từ"} onClose={() => { if (!busy) close(); }} closeOnBackdrop={false} className="quiz-dlg">
        <div className="quiz-compose">
        <StorySource key={draft.index} story={story} quote={context.trim()} busy={busy} hint="Bấm đúp vào một tiếng, hoặc bôi đen cụm từ, để lấy làm từ vựng kèm câu chứa nó. Chạm vào một đoạn để đổi ngữ cảnh." onPick={(_, at) => pick(at)} />
        <form className="vocab-form" onSubmit={event => {
          event.preventDefault();
          if (disabled || problem || !dirty) return;
          setSubmitted(true);
          const edited = { term, definition, ...(context.trim() && { sourceQuote: context.trim() }) };
          // Khi đổi từ, để máy chủ bỏ ví dụ gắn với từ cũ.
          const next = original
            ? items.map((item, i) => i === draft.index ? { id: item.id, ...edited, ...(item.needsReview && { reviewed: true }) } : item)
            : [...items, edited];
          void save(next, close);
        }}>
          <label className="field"><span className="lbl">Từ hoặc cụm từ trong truyện</span>
            <input className="inp" required maxLength={MAX_TERM_CHARS} disabled={busy} value={draft.term}
              onChange={e => { setSubmitted(false); setDraft({ ...draft, term: e.target.value }); }} />
          </label>
          {original?.needsReview && original.sourceQuote && original.sourceQuote !== context &&
            <VocabQuote quote={original.sourceQuote} term={original.term} label="Câu cũ, đã bị sửa trong truyện" />}
          <label className="field"><span className="lbl">Ngữ cảnh trong truyện</span>
            <textarea className="inp" rows={2} disabled={busy} value={context}
              onChange={e => { setSubmitted(false); setDraft({ ...draft, context: e.target.value }); }} />
            <small className="sub">Tự điền khi chọn từ trong truyện. Nếu tự nhập, hãy chép đúng một câu có từ này.</small>
          </label>
          {draft.context !== null && suggested && context !== suggested &&
            <button type="button" className="btn btn-g" disabled={busy} onClick={() => setDraft({ ...draft, context: null })}>Lấy lại câu gợi ý</button>}
          <label className="field"><span className="lbl">Giải nghĩa</span>
            <textarea className="inp" required rows={4} disabled={busy} value={draft.definition}
              onChange={e => { setSubmitted(false); setDraft({ ...draft, definition: e.target.value }); }} />
            <small className="sub">{defWordCount} từ · nên ≤ {MAX_CHILD_DEF_WORDS} từ, 1 câu ngắn dễ hiểu cho bé</small>
            <VocabDefHint definition={draft.definition} />
          </label>
          {inStory && <VocabularySuggestions key={term.toLowerCase()} storyId={story.storyId} term={term} current={definition} busy={busy}
            onPick={picked => { setSubmitted(false); setDraft({ ...draft, definition: picked }); }} />}
          {problem && <div className="sub" role="status">{problem}</div>}
          {submitted && error && <div className="notice err" role="alert" data-inline-notice>{error}</div>}
          <div className="row">
            <button type="button" className="btn btn-g" disabled={busy} onClick={close}>Hủy</button>
            <button type="submit" className="btn btn-p" disabled={disabled || !dirty || !!problem}>{busy ? "Đang lưu…" : "Lưu"}</button>
          </div>
        </form>
        </div>
      </Dialog>}
    </article>
  );
}
