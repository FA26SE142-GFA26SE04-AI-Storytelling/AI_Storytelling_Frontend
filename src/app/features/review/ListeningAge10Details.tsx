"use client";

import { Fragment, type ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, ThumbsUp, X } from "lucide-react";
import {
  listeningOptionRole,
  type ListeningInteractionDto,
  type ListeningOptionDto,
  type ListeningOptionRole,
} from "@/app/types/aiStory";

const byOrder = (list: ListeningOptionDto[]) => [...list].sort((a, b) => (a.correctOrder ?? 99) - (b.correctOrder ?? 99));
const label = (o?: ListeningOptionDto) => o?.text || o?.imageDescription || "—";

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <div className="li-f"><b>{name}</b><span>{children}</span></div>;
}

function Quote({ name, text }: { name: string; text: string | null | undefined }) {
  return text ? <div className="li-f"><b>{name}</b><blockquote className="li-quote">{text}</blockquote></div> : null;
}

function Choices({ options }: { options: ListeningOptionDto[] }) {
  if (options.length === 0) return null;
  return (
    <ul className="choices">
      {options.map((o) => (
        <li key={o.id} className={o.isMatch ? "right" : ""}>
          {o.isMatch && <Check className="ic" />}<span className="grow">{label(o)}</span>
        </li>
      ))}
    </ul>
  );
}

interface LogicPuzzleLayout { usedFacts?: number[] }
interface ParallelEvent { position: number; sourceQuote?: string | null; cardIndex?: number | null }
interface ParallelTrack { nodeIndex: number; events: ParallelEvent[] }
interface ParallelLink { fromRow: number; toRow: number }
interface ParallelTracksLayout { tracks?: ParallelTrack[]; meetingCardIndex?: number; crossExplanation?: string | null; crossLinks?: ParallelLink[] }

export default function ListeningAge10Body({
  item,
  opts,
}: {
  item: ListeningInteractionDto;
  opts: ListeningOptionDto[];
}) {
  const role = (r: ListeningOptionRole) => opts.filter((o) => listeningOptionRole(o.role) === r);
  let body: ReactNode;

  switch (item.type) {
    case "LogicPuzzle": {
      const layout = (item.layout && typeof item.layout === "object" ? item.layout : null) as LogicPuzzleLayout | null;
      const usedFacts = layout?.usedFacts ?? [];
      const facts = role("Fact");
      body = (
        <>
          <Field name="Dữ kiện">
            <ul className="li-lines">
              {facts.map((f, i) => (
                <li key={f.id}>
                  {i + 1}. {f.text}{usedFacts.includes(i + 1) && <> <span className="pill ok">Dùng để suy ra</span></>}
                </li>
              ))}
            </ul>
          </Field>
          {item.prompt && <Field name="Câu hỏi">{item.prompt}</Field>}
          <Choices options={role("None")} />
          {item.explanation && <Field name="Cách suy ra">{item.explanation}</Field>}
        </>
      );
      break;
    }
    case "CompareTable": {
      const nodes = role("Node"), cards = role("Card");
      const groups = [{ order: 1, title: "Chỉ có ở A" }, { order: 2, title: "Cả hai" }, { order: 3, title: "Chỉ có ở B" }];
      body = (
        <>
          <Field name="So sánh">A: {nodes[0]?.text || "—"} · B: {nodes[1]?.text || "—"}</Field>
          {groups.map(({ order, title }) => {
            const groupCards = cards.filter((c) => c.correctOrder === order);
            if (groupCards.length === 0) return null;
            return (
              <Field key={order} name={title}>
                <ul className="li-lines">
                  {groupCards.map((c) => (
                    <li key={c.id}>{c.text}{c.feedback && <span className="sub">{c.feedback}</span>}</li>
                  ))}
                </ul>
              </Field>
            );
          })}
        </>
      );
      break;
    }
    case "ProblemPlan": {
      const cards = role("Card");
      body = (
        <>
          {item.prompt && <Field name="Vấn đề">{item.prompt}</Field>}
          <ul className="li-reasons">
            {cards.map((c) => (
              <li key={c.id}>
                <b>{c.text}</b>{" "}
                <span className={`pill ${c.isMatch ? "ok" : "wait"}`}>
                  {c.isMatch ? <Check className="ic" /> : <X className="ic" />}
                  {c.isMatch ? "Khả thi" : "Không khả thi"}
                </span>
                {c.feedback && <span className="li-side ok"><ThumbsUp className="ic" />{c.feedback}</span>}
                {c.counterpoint && <span className="li-side wait"><CircleAlert className="ic" />{c.counterpoint}</span>}
              </li>
            ))}
          </ul>
          {!!item.acceptedOrders?.length && (
            <Field name="Thứ tự chấp nhận">
              <ol className="li-orders">
                {item.acceptedOrders.map((order, i) => (
                  <li key={i}>{order.map((n) => cards[n - 1]?.text ?? "?").join(" → ")}</li>
                ))}
              </ol>
            </Field>
          )}
        </>
      );
      break;
    }
    case "ConsequenceChain": {
      const cards = role("Card");
      const chain = byOrder(cards.filter((c) => c.isMatch));
      const distractors = cards.filter((c) => !c.isMatch);
      body = (
        <>
          <Quote name="Mở đầu" text={item.sourceQuote} />
          <Field name="Chuỗi hệ quả">
            <span className="chips">
              {chain.map((c, i) => (
                <Fragment key={c.id}>
                  {i > 0 && <ArrowRight className="ic li-arrow" />}
                  <span className="pill draft">{c.text}</span>
                </Fragment>
              ))}
            </span>
            {chain.map((c) => c.feedback && <span key={c.id} className="sub">{c.feedback}</span>)}
          </Field>
          {distractors.length > 0 && (
            <Field name="Thẻ gây nhiễu">
              <ul className="li-lines">
                {distractors.map((c) => (
                  <li key={c.id}>
                    <span className="pill wait">{c.text}</span>
                    {c.feedback && <span className="sub">{c.feedback}</span>}
                  </li>
                ))}
              </ul>
            </Field>
          )}
        </>
      );
      break;
    }
    case "ParallelTracks": {
      const nodes = role("Node"), cards = role("Card");
      const layout = (item.layout && typeof item.layout === "object" ? item.layout : null) as ParallelTracksLayout | null;
      if (!layout || !Array.isArray(layout.tracks)) {
        body = <Field name="Thẻ sự kiện"><span className="chips">{cards.map((c) => <span key={c.id} className="pill draft">{c.text}</span>)}</span></Field>;
        break;
      }
      body = (
        <>
          <ol className="li-lines">
            {layout.tracks.map((track, i) => {
              const nodeText = nodes[track.nodeIndex - 1]?.text ?? "—";
              const sortedEvents = [...(track.events ?? [])].sort((a, b) => a.position - b.position);
              return (
                <li key={i}>
                  <b>{nodeText}:</b>{" "}
                  {sortedEvents.map((ev, evIdx) => (
                    <Fragment key={evIdx}>
                      {evIdx > 0 && <ArrowRight className="ic li-arrow" />}
                      {ev.sourceQuote && <span>{ev.sourceQuote}</span>}
                      {ev.cardIndex != null && (
                        <>
                          <span className="pill wait">{cards[ev.cardIndex - 1]?.text ?? "?"}</span>{" "}
                          <span className="pill draft">Bé tự điền</span>
                        </>
                      )}
                    </Fragment>
                  ))}
                </li>
              );
            })}
          </ol>
          {layout.meetingCardIndex != null && (
            <Field name="Điểm gặp nhau">{cards[layout.meetingCardIndex - 1]?.text ?? "—"}</Field>
          )}
          {!!layout.crossLinks?.length && (
            <ul className="li-lines">
              {layout.crossLinks.map((l, i) => (
                <li key={i}>Hàng {l.fromRow} → Hàng {l.toRow}</li>
              ))}
            </ul>
          )}
          {layout.crossExplanation && (
            <Field name="Giải thích nối tuyến">{layout.crossExplanation}</Field>
          )}
        </>
      );
      break;
    }
    default:
      return null;
  }

  return <>{body}</>;
}
