"use client";

import type { ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, X } from "lucide-react";
import { listeningOptionRole, type ListeningInteractionDto, type ListeningOptionDto, type ListeningOptionRole } from "@/app/types/aiStory";
import ListeningAge10Body from "./ListeningAge10Details";

const KIND_LABEL: Record<string, string> = { Literal: "Nghĩa đen", Prediction: "Dự đoán", Emotion: "Cảm xúc", Opinion: "Ý kiến" };
export const checkpointKindLabel = (kind: string | null) => (kind ? KIND_LABEL[kind] ?? null : null);

// Giống VietnameseLetterUnits.Split của backend: chữ ghép (th, ng, nh…) là một ô, blankIndex đếm theo ô.
const DIGRAPHS = ["ngh", "ng", "nh", "ch", "gh", "gi", "kh", "ph", "qu", "th", "tr"];
const isVowel = (c?: string) => !!c && "aeiouy".includes(c.normalize("NFD")[0].toLowerCase());
export function letterUnits(word: string): string[] {
  const w = word.trim().normalize("NFC"), lower = w.toLowerCase(), units: string[] = [];
  for (let i = 0; i < w.length;) {
    const d = DIGRAPHS.find((g) => lower.startsWith(g, i) && (g !== "gi" || isVowel(w[i + 2])));
    const n = d?.length ?? 1;
    units.push(w.slice(i, i + n));
    i += n;
  }
  return units;
}

const byOrder = (list: ListeningOptionDto[]) => [...list].sort((a, b) => (a.correctOrder ?? 99) - (b.correctOrder ?? 99));
const label = (o?: ListeningOptionDto) => o?.text || o?.imageDescription || "—";
const pct = (v: number) => `${Math.round(v * 100)}%`;
// Các loại tự hiện giải thích ngay dưới câu hỏi.
const OWN_EXPLANATION = new Set(["InferenceQuestion", "FindWrongDetail", "LogicPuzzle"]);

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <div className="li-f"><b>{name}</b><span>{children}</span></div>;
}
function Quote({ name, text }: { name: string; text: string | null | undefined }) {
  return text ? <div className="li-f"><b>{name}</b><blockquote className="li-quote">{text}</blockquote></div> : null;
}
/** Danh sách lựa chọn; `mark` = tô xanh phương án đúng. */
function Choices({ options, mark = true, extra }: { options: ListeningOptionDto[]; mark?: boolean; extra?: (o: ListeningOptionDto) => ReactNode }) {
  if (options.length === 0) return null;
  return (
    <ul className="choices">
      {options.map((o) => (
        <li key={o.id} className={mark && o.isMatch ? "right" : ""}>
          {mark && o.isMatch && <Check />}<span className="grow">{label(o)}</span>{extra?.(o)}
        </li>
      ))}
    </ul>
  );
}

function LetterBlank({ name, index }: { name: string; index: number | null | undefined }) {
  const units = letterUnits(name);
  return <span className="li-letters">{units.map((u, i) => <span key={i} className={i === index ? "blank" : ""}>{i === index ? "_" : u}</span>)}</span>;
}

function Retold({ text, wrong }: { text: string; wrong: string | null }) {
  const at = wrong ? text.indexOf(wrong) : -1;
  if (at < 0 || !wrong) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{wrong}</mark>{text.slice(at + wrong.length)}</>;
}

/** Nội dung soạn sẵn của một tương tác, hiển thị theo loại (không hiện JSON). */
export default function ListeningItemDetails({ item }: { item: ListeningInteractionDto }) {
  const opts = [...item.options].sort((a, b) => a.sortOrder - b.sortOrder);
  const role = (r: ListeningOptionRole) => opts.filter((o) => listeningOptionRole(o.role) === r);
  let body: ReactNode;

  switch (item.type) {
    case "CharacterLetter":
      body = <>{item.characterName && <Field name="Tên có chữ khuyết"><LetterBlank name={item.characterName} index={item.blankIndex} /></Field>}<Choices options={opts} /></>;
      break;
    case "WhoSaidIt":
      body = <><Quote name="Câu thoại" text={item.sourceQuote} /><Field name="Ai nói">{label(opts.find((o) => o.isMatch))}</Field><Choices options={opts} /></>;
      break;
    case "PictureSearch":
      body = <>
        {item.prompt && <Field name="Yêu cầu">{item.prompt}</Field>}
        <Field name="Vật cần tìm">{item.targetLabel || "—"}</Field>
        {item.hotspot && item.hasValidHotspot !== false
          ? <Field name="Vị trí trong tranh">trái {pct(item.hotspot.x)}, trên {pct(item.hotspot.y)} · rộng {pct(item.hotspot.w)}, cao {pct(item.hotspot.h)}</Field>
          // Khung vật do bước tạo tranh xác định, nên lúc duyệt nội dung thường chưa có.
          : item.hasValidHotspot === false && <p className="notice warn li-warn"><CircleAlert className="ic" />Chưa có vị trí vật trong tranh, hệ thống sẽ tìm khi tạo tranh.</p>}
        <Quote name="Câu trong truyện" text={item.sourceQuote} />
      </>;
      break;
    case "TrueFalse":
      body = <Choices options={opts} mark={false} extra={(o) => <>
        {o.imageDescription && <span className="sub">{o.imageDescription}</span>}
        <span className={`pill ${o.isMatch ? "ok" : "wait"}`}>{o.isMatch ? <Check className="ic" /> : <X className="ic" />}{o.isMatch ? "Đúng" : "Sai"}</span>
      </>} />;
      break;
    case "FollowAction": {
      const target = role("Target")[0];
      body = <>
        {item.prompt && <Field name="Yêu cầu">{item.prompt}</Field>}
        <Field name="Kéo đúng">{role("Item").filter((o) => o.isMatch).map(label).join(", ") || "—"} <ArrowRight className="ic li-arrow" /> {label(target)}</Field>
        <Choices options={role("Item")} />
        {role("Result")[0] && <Field name="Cảnh sau khi đặt đúng">{label(role("Result")[0])}</Field>}
      </>;
      break;
    }
    case "SentenceBuilder": {
      const cards = byOrder(opts), byNo = new Map(cards.map((c) => [c.correctOrder, c.text]));
      body = <>
        <Quote name="Câu gốc" text={item.sourceQuote} />
        <Field name="Thẻ từ"><span className="chips">{cards.map((c) => <span key={c.id} className="pill draft">{c.text}</span>)}</span></Field>
        {!!item.acceptedOrders?.length && <Field name="Thứ tự chấp nhận"><ol className="li-orders">{item.acceptedOrders.map((o, i) => <li key={i}>{o.map((n) => byNo.get(n) ?? "?").join(" ")}</li>)}</ol></Field>}
      </>;
      break;
    }
    case "AlternateReading":
      body = <ol className="li-lines">{byOrder(opts).map((o) => <li key={o.id}><b>{o.speaker || "—"}:</b> {o.text}</li>)}</ol>;
      break;
    case "InferenceQuestion":
      body = <>
        <Quote name="Đoạn truyện" text={item.sourceQuote} />
        {item.prompt && <Field name="Câu hỏi">{item.prompt}</Field>}
        <Choices options={role("None")} />
        {role("Clue").length > 0 && <Field name="Manh mối"><span className="chips">{role("Clue").map((c) => <span key={c.id} className="pill wait">{c.text}</span>)}</span></Field>}
        {item.explanation && <Field name="Giải thích">{item.explanation}</Field>}
      </>;
      break;
    case "CauseEffect": {
      const causes = role("Target");
      body = <ul className="li-pairs">{byOrder(role("Item")).map((effect) => (
        <li key={effect.id}><span><small>Vì</small>{label(causes.find((c) => c.correctOrder === effect.correctOrder))}</span><ArrowRight className="ic li-arrow" /><span><small>Nên</small>{label(effect)}</span></li>
      ))}</ul>;
      break;
    }
    case "SceneTitle":
      body = <Choices options={opts} extra={(o) => o.feedback && <span className="sub">{o.feedback}</span>} />;
      break;
    case "ThoughtBubble":
      body = <>
        {item.characterName && <Field name="Nhân vật">{item.characterName}</Field>}
        {item.prompt && <Field name="Tình huống">{item.prompt}</Field>}
        <Quote name="Câu trong truyện" text={item.sourceQuote} />
        <Choices options={opts} extra={(o) => o.emotion && <span className="pill wait">{o.emotion}</span>} />
      </>;
      break;
    case "CharacterTrial":
      body = <>
        {item.prompt && <Field name="Tình huống">{item.prompt}</Field>}
        <Quote name="Quyết định" text={item.sourceQuote} />
        <ul className="li-reasons">{opts.map((o) => (
          <li key={o.id}><b>{o.text}</b>
            {o.feedback && <span className="li-side ok"><Check className="ic" />{o.feedback}</span>}
            {o.counterpoint && <span className="li-side wait"><CircleAlert className="ic" />{o.counterpoint}</span>}
          </li>
        ))}</ul>
      </>;
      break;
    case "FindWrongDetail":
      body = <>
        {item.prompt && <Field name="Kể lại (có chi tiết sai)"><Retold text={item.prompt} wrong={item.hiddenWord} /></Field>}
        <Quote name="Câu gốc" text={item.sourceQuote} />
        <Choices options={opts} />
        {item.explanation && <Field name="Giải thích">{item.explanation}</Field>}
      </>;
      break;
    case "RelationshipMap": {
      const nodes = role("Node"), cards = role("Card");
      body = <>
        <Field name="Thẻ quan hệ"><span className="chips">{cards.map((c) => <span key={c.id} className="pill draft">{c.text}</span>)}</span></Field>
        <ul className="li-reasons">{(item.relations ?? []).map((r, i) => (
          <li key={i}>
            <b className="li-rel">{label(nodes[r.from])}<ArrowRight className="ic li-arrow" />{label(nodes[r.to])}
              <span className="chips">{r.accepted.map((n) => <span key={n} className="pill wait">{cards[n]?.text ?? "?"}</span>)}</span></b>
            {r.evidence && <blockquote className="li-quote">{r.evidence}</blockquote>}
            {r.explanation && <span className="sub">{r.explanation}</span>}
          </li>
        ))}</ul>
      </>;
      break;
    }
    case "StoryEditor":
      body = <ol className="li-lines">{byOrder(opts).map((o) => (
        <li key={o.id} className={o.isMatch ? "main" : ""}>
          <span className={`pill ${o.isMatch ? "ok" : "draft"}`}>{o.isMatch ? "Ý chính" : "Chi tiết phụ"}</span> {o.text}
          {o.isMatch && o.feedback && <span className="sub"> — {o.feedback}</span>}
        </li>
      ))}</ol>;
      break;
    case "WhatIf":
      body = <>
        <Quote name="Quyết định" text={item.sourceQuote} />
        {item.prompt && <Field name="Câu hỏi">{item.prompt}</Field>}
        <ul className="li-reasons">{opts.map((o) => <li key={o.id}><b>{o.text}</b>{o.feedback && <span className="sub">Giải thích: {o.feedback}</span>}</li>)}</ul>
      </>;
      break;
    case "LogicPuzzle":
    case "CompareTable":
    case "ProblemPlan":
    case "ConsequenceChain":
    case "ParallelTracks":
      body = <ListeningAge10Body item={item} opts={opts} />;
      break;
    case "EventOrdering":
      body = <ol className="li-lines">{byOrder(opts).map((o) => <li key={o.id}>{label(o)}</li>)}</ol>;
      break;
    case "RolePlay":
    case "ReadAloud":
      body = <>{item.characterName && <Field name="Nhân vật">{item.characterName}</Field>}<Quote name="Câu bé đọc" text={item.sourceQuote} /></>;
      break;
    default: // Checkpoint, FillBlank, PicturePrediction và loại chưa biết
      body = <>
        {item.prompt && <Field name="Câu hỏi">{item.prompt}</Field>}
        <Quote name="Câu trong truyện" text={item.sourceQuote} />
        {item.hiddenWord && <Field name="Từ cần điền">{item.hiddenWord}</Field>}
        <Choices options={opts} mark={item.type !== "PicturePrediction"} />
      </>;
  }

  return (
    <div className="li-body">
      {body}
      {item.hint && <Field name="Gợi ý">{item.hint}</Field>}
      {item.explanation && !OWN_EXPLANATION.has(item.type) && <Field name="Giải thích">{item.explanation}</Field>}
      {item.matchFeedback && <Field name="Lời khen">{item.matchFeedback}</Field>}
      {item.noMatchFeedback && <Field name="Khi chưa đúng">{item.noMatchFeedback}</Field>}
      {item.waitFeedback && <Field name="Lời chờ">{item.waitFeedback}</Field>}
    </div>
  );
}
