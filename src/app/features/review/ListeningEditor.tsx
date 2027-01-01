"use client";

import { useState } from "react";
import Dialog from "@/app/components/Dialog";
import type { useStoryReview } from "@/app/features/story-workflow/useStoryReview";
import { LISTENING_TYPE_LABELS, listeningOptionLabels, listeningOptionRole, listeningPromptLabel, type ListeningInteractionDto, type ListeningOptionDto, type StoryReviewDto, type UpdateListeningInteractionRequestDto } from "@/app/types/aiStory";
import { StorySource } from "./QuizPanel";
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

type Values = Record<string, string>;
/** Đáp án vừa đổi: đúng/sai và cột theo id lựa chọn, thẻ được chấp nhận theo vị trí quan hệ. */
export type ListeningAnswers = { match?: Record<number, boolean>; order?: Record<number, number>; accepted?: Record<number, number[]> };

const sorted = (item: ListeningInteractionDto) => [...item.options].sort((a, b) => a.sortOrder - b.sortOrder);
const withRole = (item: ListeningInteractionDto, role: string) => sorted(item).filter((o) => listeningOptionRole(o.role) === role);
const matched = (o: ListeningOptionDto, answers: ListeningAnswers) => answers.match?.[o.id] ?? o.isMatch;
/** Câu vừa thành ý chính phải có lời giải thích, dù trước đó chưa có. */
const needsFeedback = (item: ListeningInteractionDto, o: ListeningOptionDto, answers: ListeningAnswers) => item.type === "StoryEditor" && matched(o, answers);

// Only send changed fields. The IDs and layout belong to the original interaction.
export function listeningChanges(item: ListeningInteractionDto, versionId: number, values: Values, answers: ListeningAnswers = {}) {
  const input: UpdateListeningInteractionRequestDto = { versionId };
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const value = values[key]?.trim();
    if (value && item[key] && value !== item[key].trim()) input[key] = value;
  }
  for (const option of item.options) {
    const patch: NonNullable<UpdateListeningInteractionRequestDto["options"]>[number] = { id: option.id };
    if (matched(option, answers) !== option.isMatch) patch.isMatch = matched(option, answers);
    const order = answers.order?.[option.id];
    if (order && order !== option.correctOrder) patch.correctOrder = order;
    for (const key of Object.keys(optionFields) as (keyof typeof optionFields)[]) {
      const value = values[`${option.id}.${key}`]?.trim();
      if (value && (option[key] || (key === "feedback" && needsFeedback(item, option, answers))) && value !== option[key]?.trim()) patch[key] = value;
    }
    if (Object.keys(patch).length > 1) (input.options ??= []).push(patch);
  }
  const relations = item.relations?.map((r, i) => ({ ...r, accepted: [...(answers.accepted?.[i] ?? r.accepted)].sort((a, b) => a - b), explanation: values[`relation.${i}`]?.trim() || r.explanation }));
  if (relations?.some((r, i) => r.explanation !== item.relations![i].explanation || r.accepted.join() !== [...item.relations![i].accepted].sort((a, b) => a - b).join())) input.relations = relations;
  return Object.keys(input).length > 1 ? input : null;
}

/** Các loại có đúng một đáp án mà đổi được riêng, không kéo theo phần khác của hoạt động. */
const ONE_ANSWER = new Set(["Checkpoint", "WhoSaidIt", "TrueFalse", "FollowAction", "InferenceQuestion", "SceneTitle", "ThoughtBubble", "LogicPuzzle", "PicturePrediction"]);
/** Số lựa chọn được đánh dấu, khớp luật của Backend. */
const MANY_ANSWERS: Record<string, { min: number; max: number; hint: string; problem: string }> = {
  StoryEditor: { min: 2, max: 3, hint: "Đánh dấu 2–3 câu là ý chính.", problem: "Cần 2–3 câu là ý chính." },
  ProblemPlan: { min: 4, max: 5, hint: "Đánh dấu 4–5 việc khả thi. Việc nằm trong kế hoạch mẫu thì luôn khả thi nên không bỏ được.", problem: "Cần 4–5 việc khả thi." },
};
const FOLLOWS_STORY = "Thứ tự và cặp đúng lấy theo truyện nên giữ nguyên.";
const FIXED_ANSWER: Record<string, string> = {
  CharacterLetter: "Đáp án đúng là chữ còn thiếu trong tên nhân vật nên không đổi riêng được.",
  FindWrongDetail: "Đáp án đúng luôn là chi tiết gốc trong đoạn trích. Muốn đổi thì chọn đoạn trích khác, rồi sửa đoạn kể lại và các lựa chọn.",
  SentenceBuilder: FOLLOWS_STORY, EventOrdering: FOLLOWS_STORY, AlternateReading: FOLLOWS_STORY,
  CauseEffect: FOLLOWS_STORY, ConsequenceChain: FOLLOWS_STORY, ParallelTracks: FOLLOWS_STORY,
};
const NO_ANSWER = "Hoạt động này không có đáp án đúng, bé chọn câu nào cũng được.";

/** Các lựa chọn có thể là đáp án đúng; rỗng nếu loại này không có một đáp án duy nhất để đổi. */
function candidates(item: ListeningInteractionDto): ListeningOptionDto[] {
  if (!ONE_ANSWER.has(item.type)) return [];
  const list = withRole(item, item.type === "FollowAction" ? "Item" : "None");
  return list.filter((o) => o.isMatch).length === 1 ? list : [];
}

/** Giới hạn của đoạn trích theo loại, khớp luật của Backend. */
const QUOTE_RULES: Record<string, { words?: number; sentences?: [number, number]; near?: boolean; hint: string }> = {
  WhoSaidIt: { words: 12, hint: "Chọn một câu thoại, tối đa 12 từ." },
  RolePlay: { words: 12, near: true, hint: "Chọn một câu thoại, tối đa 12 từ, ở đoạn ngay trước khi hoạt động hiện ra." },
  FillBlank: { words: 15, near: true, hint: "Chọn một câu tối đa 15 từ, ở đoạn ngay trước khi hoạt động hiện ra." },
  PictureSearch: { near: true, hint: "Chọn câu có nhắc tới vật cần tìm, ở đoạn ngay trước khi hoạt động hiện ra." },
  SentenceBuilder: { words: 8, hint: "Chọn một câu tối đa 8 từ, rồi sửa các thẻ từ để ghép lại thành câu đó." },
  InferenceQuestion: { words: 40, sentences: [2, 3], hint: "Chọn 2–3 câu, tối đa 40 từ, có chứa đủ các manh mối." },
  FindWrongDetail: { words: 60, sentences: [2, 4], hint: "Chọn 2–4 câu, tối đa 60 từ, có chứa đáp án đúng." },
};

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Tách câu như SentenceSplitter của Backend: không tách bên trong ngoặc kép thẳng, dấu đóng ngoặc cong thuộc câu vừa xong. */
function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let start = 0, quoted = false, quoteStart = -1;
  const ends = (c?: string) => !!c && ".!?…".includes(c);
  const add = (end: number) => { const s = text.slice(start, end).trim(); if (s) out.push(s); start = end; };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      quoted = !quoted;
      if (quoted) quoteStart = i;
      else if (ends(text[i - 1]) && quoteStart > start && text.slice(start, quoteStart).includes(":") && /^\s*\p{Lu}/u.test(text.slice(i + 1))) add(i + 1);
    } else if (!quoted && ends(text[i])) {
      while (ends(text[i + 1])) i++;
      if (text[i + 1] === '"') continue;
      if (text[i + 1] === "”" || text[i + 1] === "’") i++;
      add(i + 1);
    }
  }
  add(text.length);
  return out;
}

/** Tìm đoạn trích trong truyện; bỏ qua khác biệt khoảng trắng, kiểu ngoặc và hoa thường như Backend. Trả về đúng nguyên văn. */
function findQuote(content: string, quote: string): { start: number; text: string } | null {
  const exact = content.indexOf(quote);
  if (exact >= 0) return { start: exact, text: quote };
  const same = (c: string) => (/["“”„]/.test(c) ? '["“”„]' : /['‘’]/.test(c) ? "['‘’]" : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = quote.trim().split(/\s+/).map((w) => [...w].map(same).join("")).join("\\s+");
  const hit = pattern ? new RegExp(pattern, "iu").exec(content) : null;
  return hit && { start: hit.index, text: hit[0] };
}

/** Khớp MisunderstandingWords của Backend; “tin tưởng” không phải hiểu lầm. */
const MISUNDERSTANDING = /(?<!\p{L})(nhầm|hiểu lầm|(?<!tin )tưởng)(?!\p{L})/iu;

/** Đoạn truyện bé vừa nghe xong thì hoạt động hiện ra. */
const anchorBlock = (content: string, anchor: number) => content.slice(0, anchor).trimEnd().split(/\n{2,}/).pop() ?? "";
const wordsOnly = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).join(" ");
const has = (text: string, part: string) => text.toLowerCase().includes(part.trim().toLowerCase());

/** Chọn đoạn trích mới trong truyện: chia sẵn câu hoặc viết lại đoạn kể sai, vì hai loại này phải khớp từng chữ với đoạn trích. */
export function pickListeningQuote(item: ListeningInteractionDto, values: Values, quote: string): Values {
  const next: Values = { ...values, sourceQuote: quote };
  if (item.type === "StoryEditor") {
    const sentences = sentencesOf(quote), options = sorted(item);
    if (sentences.length === options.length) options.forEach((o, i) => { next[`${o.id}.text`] = sentences[i]; });
  }
  if (item.type === "FindWrongDetail") {
    const right = item.options.find((o) => o.isMatch);
    const correct = right && (values[`${right.id}.text`] ?? right.text).trim(), wrong = (values.hiddenWord ?? item.hiddenWord)?.trim();
    if (correct && wrong && quote.includes(correct)) next.prompt = quote.replace(correct, () => wrong);
  }
  return next;
}

/** Lý do chưa lưu được, nói theo từng loại; null là gửi được. Backend vẫn kiểm lại toàn bộ. */
export function listeningEditProblem(item: ListeningInteractionDto, content: string, values: Values, answers: ListeningAnswers = {}): string | null {
  const text = (o: ListeningOptionDto) => (values[`${o.id}.text`] ?? o.text).trim();
  const own = (key: keyof typeof fields) => (values[key] ?? item[key] ?? "").trim();
  let quote = own("sourceQuote");
  const rule = QUOTE_RULES[item.type];

  if (quote && quote !== item.sourceQuote?.trim()) {
    const heard = content.slice(0, item.anchorOffset);
    const at = findQuote(heard, quote);
    if (!at) return findQuote(content, quote)
      ? "Đoạn trích nằm sau chỗ hoạt động hiện ra, lúc đó bé chưa nghe tới. Bạn chọn một đoạn ở phía trước nhé."
      : "Không thấy đoạn trích này trong truyện. Bạn chọn lại ở phần truyện bên cạnh nhé.";
    quote = at.text;
    if (rule?.near && !findQuote(anchorBlock(content, item.anchorOffset), quote)) return "Đoạn trích phải nằm trong đoạn truyện ngay trước khi hoạt động hiện ra.";
    if (rule?.words && words(quote) > rule.words) return `Đoạn trích dài ${words(quote)} từ, loại này chỉ nhận tối đa ${rule.words} từ.`;
    // Câu hỏi suy luận: Backend đếm theo dấu chấm câu, kể cả bên trong lời thoại.
    const count = item.type === "InferenceQuestion" ? quote.split(/[.!?…]/).filter((s) => words(s) > 0).length : sentencesOf(quote).length;
    if (rule?.sentences && (count < rule.sentences[0] || count > rule.sentences[1])) return `Đoạn trích cần ${rule.sentences.join("–")} câu, hiện có ${count} câu.`;
  }

  if (item.type === "InferenceQuestion") {
    const lost = withRole(item, "Clue").find((o) => !quote.includes(text(o)));
    if (lost) return `Manh mối “${text(lost)}” không có trong đoạn trích.`;
    const right = candidates(item).find((o) => matched(o, answers));
    if (right && words(text(right)) >= 3 && has(quote, text(right).replace(/[.!?]+$/, ""))) return "Đáp án đúng đang chép nguyên văn đoạn trích nên bé không cần suy luận. Bạn viết lại bằng lời khác nhé.";
  }
  if (item.type === "PictureSearch" && quote) {
    const label = own("targetLabel");
    if (!has(quote, label)) return `Đoạn trích phải nhắc tới vật cần tìm “${label}”.`;
  }
  if (item.type === "FillBlank" && quote && !has(quote, own("hiddenWord"))) return `Đoạn trích phải có từ bị ẩn “${own("hiddenWord")}”.`;
  if (item.type === "SentenceBuilder") {
    const cards = [...item.options].sort((a, b) => (a.correctOrder ?? 0) - (b.correctOrder ?? 0));
    if (wordsOnly(cards.map(text).join(" ")) !== wordsOnly(quote)) return "Các thẻ từ ghép theo thứ tự phải thành đúng đoạn trích.";
  }
  if (item.type === "FindWrongDetail") {
    const right = item.options.find((o) => o.isMatch), wrong = own("hiddenWord");
    const parts = own("prompt").split(wrong);
    if (right && (!wrong || parts.length !== 2 || parts.join(text(right)) !== quote))
      return `Đoạn kể lại phải giống hệt đoạn trích, chỉ khác một chỗ: “${wrong}” đứng ở chỗ của “${text(right)}”.`;
  }
  if (item.type === "StoryEditor" && quote && quote !== item.sourceQuote?.trim()) {
    const sentences = sentencesOf(quote), options = sorted(item);
    if (sentences.length !== options.length) return `Đoạn trích cần đúng ${options.length} câu, hiện có ${sentences.length} câu.`;
    if (options.some((o, i) => text(o) !== sentences[i])) return "Nội dung các câu phải giống hệt từng câu trong đoạn trích.";
  }

  const many = MANY_ANSWERS[item.type];
  if (many) {
    const count = item.options.filter((o) => matched(o, answers)).length;
    if (count < many.min || count > many.max) return `${many.problem} Hiện có ${count}.`;
  }
  if (item.type === "CompareTable") {
    const nodes = withRole(item, "Node"), cards = withRole(item, "Card");
    const column = (o: ListeningOptionDto) => answers.order?.[o.id] ?? o.correctOrder;
    if ([1, 2, 3].some((n) => !cards.some((o) => column(o) === n))) return "Mỗi cột cần ít nhất một thẻ.";
    for (const card of cards) {
      const node = column(card) === 1 ? nodes[0] : column(card) === 3 ? nodes[1] : undefined;
      if (node && !has(card.sourceQuote ?? "", text(node))) return `Câu trong truyện của thẻ “${text(card)}” không nhắc tới “${text(node)}”, nên thẻ không xếp vào cột này được.`;
    }
  }
  const relationCards = withRole(item, "Card");
  for (const [i, r] of (item.relations ?? []).entries()) {
    const accepted = answers.accepted?.[i] ?? r.accepted;
    if (accepted.length === 0) return "Mỗi cặp nhân vật cần ít nhất một thẻ quan hệ đúng.";
    if (accepted.some((n) => relationCards[n] && text(relationCards[n]).toLowerCase() === "hiểu lầm") && !MISUNDERSTANDING.test(r.evidence))
      return "Chỉ chọn “hiểu lầm” khi câu trong truyện có nói tới việc hiểu lầm, nhầm hoặc tưởng.";
  }
  return null;
}

export default function ListeningEditor({ item, story, versionId, review, locked, onClose }: {
  item: ListeningInteractionDto; story: StoryReviewDto; versionId: number; review: ReturnType<typeof useStoryReview>;
  locked: boolean; onClose: () => void;
}) {
  const [values, setValues] = useState<Values>({});
  const [answers, setAnswers] = useState<ListeningAnswers>({});
  const [submitted, setSubmitted] = useState(false);
  const changes = listeningChanges(item, versionId, values, answers);
  const problem = listeningEditProblem(item, story.content, values, answers);
  const options = sorted(item), pickable = candidates(item), many = MANY_ANSWERS[item.type];
  const nodes = withRole(item, "Node"), cards = withRole(item, "Card");
  const optionLabels = listeningOptionLabels(item.type, options.map((o) => ({ ...o, isMatch: matched(o, answers) })));
  const usesQuote = !!item.sourceQuote?.trim();
  const quote = (values.sourceQuote ?? item.sourceQuote ?? "").trim();
  const block = anchorBlock(story.content, item.anchorOffset);
  const answersChanged = !!changes && (!!changes.relations || !!changes.options?.some((o) => o.isMatch != null || o.correctOrder != null));
  // Việc đang nằm trong kế hoạch mẫu (acceptedOrders đếm từ 1 theo thứ tự thẻ) thì phải giữ là khả thi.
  const inPlan = new Set(item.type === "ProblemPlan" ? item.acceptedOrders?.flat().map((n) => options[n - 1]?.id) : []);
  const answerHint = pickable.length > 0 ? "Bấm ô tròn ở đáp án đúng." : many ? many.hint
    : item.type === "CompareTable" ? "Chọn cột đúng cho từng thẻ." : item.type === "RelationshipMap" ? "Đánh dấu các thẻ quan hệ đúng cho từng cặp nhân vật ở cuối biểu mẫu."
    : FIXED_ANSWER[item.type] ?? (options.length > 0 && options.every((o) => !o.isMatch) ? NO_ANSWER : null);

  let blank = false;
  const field = (key: string, label: string, original: string | null | undefined, hint?: string, required = false) => {
    if (!original?.trim() && !required) return null;
    const value = values[key] ?? original ?? "";
    if (!value.trim()) blank = true;
    return (
      <label key={key} className="field">
        {label}
        <textarea className="inp li-edit-input" rows={key === "sourceQuote" ? 4 : 2} required value={value}
          onChange={e => setValues({ ...values, [key]: e.target.value })} />
        {hint && <span className="hint">{hint}</span>}
      </label>
    );
  };
  const pick = (id: number) => setAnswers({ ...answers, match: Object.fromEntries(pickable.map((o) => [o.id, o.id === id])) });
  const toggle = (o: ListeningOptionDto) => setAnswers({ ...answers, match: { ...answers.match, [o.id]: !matched(o, answers) } });
  const heading = (o: ListeningOptionDto, label: string) => {
    const text = values[`${o.id}.text`] ?? o.text;
    if (pickable.includes(o)) return (
      <label className="li-answer"><input type="radio" name="listening-right" checked={matched(o, answers)} aria-label={`Đáp án đúng: ${text}`} onChange={() => pick(o.id)} /><strong>{label}</strong></label>
    );
    if (many) return (
      <label className="li-answer"><input type="checkbox" checked={matched(o, answers)} disabled={inPlan.has(o.id) && o.isMatch}
        aria-label={`${item.type === "StoryEditor" ? "Ý chính" : "Việc khả thi"}: ${text}`} onChange={() => toggle(o)} /><strong>{label}</strong></label>
    );
    return <strong>{label}</strong>;
  };

  const textFields = (Object.keys(fields) as (keyof typeof fields)[]).map(key => field(key, key === "prompt" ? listeningPromptLabel(item.type) : fields[key], item[key],
    key === "sourceQuote" ? QUOTE_RULES[item.type]?.hint ?? (item.type === "StoryEditor" ? `Chọn đúng ${options.length} câu liền nhau, các câu bên dưới sẽ tự đổi theo.` : "Chọn ở phần truyện bên cạnh, hoặc sửa trực tiếp cho khớp với truyện.") : undefined));
  const optionBlocks = options.map((option, index) => (
    <div key={option.id} className="li-edit-opt">
      {heading(option, optionLabels[index])}
      {item.type === "CompareTable" && cards.includes(option) && (
        <label className="field">Cột đúng
          <select className="inp" value={answers.order?.[option.id] ?? option.correctOrder ?? 2} onChange={(e) => setAnswers({ ...answers, order: { ...answers.order, [option.id]: Number(e.target.value) } })}>
            <option value={1}>Chỉ {nodes[0]?.text ?? "nhân vật 1"}</option><option value={2}>Cả hai</option><option value={3}>Chỉ {nodes[1]?.text ?? "nhân vật 2"}</option>
          </select>
        </label>
      )}
      {(Object.keys(optionFields) as (keyof typeof optionFields)[]).map(key =>
        field(`${option.id}.${key}`, key === "imageDescription" && item.type === "TrueFalse" ? "Chi tiết trong tranh" : optionFields[key], option[key],
          undefined, key === "feedback" && needsFeedback(item, option, answers)))}
    </div>
  ));
  const relationBlocks = item.type === "RelationshipMap" && item.relations?.map((relation, i) => {
    const accepted = answers.accepted?.[i] ?? relation.accepted;
    return (
      <fieldset key={i} className="li-relation">
        <legend>{nodes[relation.from]?.text} đối với {nodes[relation.to]?.text}</legend>
        <span className="hint">“{relation.evidence}”</span>
        {cards.map((card, n) => (
          <label key={card.id} className="li-answer"><input type="checkbox" checked={accepted.includes(n)}
            onChange={() => setAnswers({ ...answers, accepted: { ...answers.accepted, [i]: accepted.includes(n) ? accepted.filter((c) => c !== n) : [...accepted, n] } })} />{card.text}</label>
        ))}
        {field(`relation.${i}`, "Giải thích", relation.explanation)}
      </fieldset>
    );
  });

  return (
    <Dialog title={`Chỉnh sửa · ${LISTENING_TYPE_LABELS[item.type] ?? item.type} · ${item.targetAge} tuổi`} className="quiz-dlg"
      closeOnBackdrop={false} onClose={() => { if (!review.busy) onClose(); }}>
      <div className="quiz-compose">
      <StorySource story={story} quote={usesQuote ? findQuote(story.content, quote)?.text ?? "" : ""} busy={review.busy || locked} selectable={usesQuote}
        hint={`${block ? `Hoạt động hiện ra sau đoạn “${block.length > 60 ? `${block.slice(0, 60)}…` : block}”. ` : ""}${usesQuote ? "Chạm vào một đoạn, hoặc bôi đen vài câu, để đổi đoạn trích." : "Hoạt động này không dùng đoạn trích, truyện ở đây để bạn đối chiếu."}`}
        onPick={(text) => { if (text) setValues(pickListeningQuote(item, values, text)); }} />
      <form className="vocab-form" onSubmit={event => {
        event.preventDefault();
        if (!changes || blank || problem || locked || review.busy) return;
        setSubmitted(true);
        void review.saveListening(item.id, changes, onClose);
      }}>
        <fieldset className="li-edit-fields" disabled={review.busy || locked}>
          {textFields}
          {answerHint && <p className="hint">{answerHint}</p>}
          {optionBlocks}
          {relationBlocks}
        </fieldset>
        {locked && <p className="notice warn" role="alert">Bản thảo đã thay đổi hoặc bị khóa. Hãy đóng và tải lại.</p>}
        {blank && <p className="notice warn" role="alert">Hãy điền đủ các ô trước khi lưu.</p>}
        {!blank && changes && problem && <p className="notice warn" role="status">{problem}</p>}
        {answersChanged && !problem && <p className="hint" role="status">Đã đổi đáp án đúng. Bạn xem lại các ô Phản hồi và Giải thích cho khớp với đáp án mới nhé.</p>}
        {submitted && review.error && <p className="notice err" role="alert">{viIssues(review.error)}</p>}
        <div className="row">
          <button type="button" className="btn btn-g" disabled={review.busy} onClick={onClose}>Hủy</button>
          <button type="submit" className="btn btn-p" disabled={!changes || blank || !!problem || locked || review.busy}>Lưu tương tác</button>
        </div>
      </form>
      </div>
    </Dialog>
  );
}
