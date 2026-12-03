import type { ReactNode } from "react";
import { Ear, Mic } from "lucide-react";
import type { ParentListeningChoice, ParentListeningFeedback, ParentSkippedListening } from "@/app/types/childReading";
import {
  LISTENING_TYPE_LABEL, PER_CARD, STEP_LABEL, VERDICT_LABEL, listeningOutcome, listeningOutcomeOf, slotLabel,
} from "./listeningLabels";

// answerText của các loại này là JSON hoặc trống, hoặc đã có trường riêng để hiển thị.
const NO_PICK_TEXT = new Set([
  "CharacterTrial", "AlternateReading", "PictureSearch", "RelationshipMap", "StoryEditor", "EventOrdering", "SentenceBuilder",
]);

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lr-listen-row">
      <span>{label}</span>
      {children}
    </div>
  );
}

function OutcomePill({ choices }: { choices: ParentListeningChoice[] }) {
  const o = listeningOutcome(choices);
  return o && <span className={`pill ${o.tone}`}>{o.text}</span>;
}

function WordResult({ statuses, unclear }: { statuses: string[]; unclear: string[] }) {
  if (statuses.length === 0) return null;
  const good = statuses.filter((s) => s === "Good").length;
  return (
    <div className="chips">
      <span className="pill ok">{good}/{statuses.length} chữ đọc rõ</span>
      {unclear.map((w, i) => (
        <span className="pill wait" key={i}>{w}</span>
      ))}
    </div>
  );
}

/** Gom lượt thử theo thẻ con đã chọn (giữ thứ tự xuất hiện). */
function byCard(choices: ParentListeningChoice[]) {
  const groups = new Map<number, ParentListeningChoice[]>();
  for (const c of choices) {
    const key = c.selectedOptionId ?? -1;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.values()];
}

function ListeningCard({ it }: { it: ParentListeningFeedback }) {
  const perCard = PER_CARD.has(it.type);
  const hasWords = it.wordStatuses.length > 0 || it.lines.length > 0;
  const picks = perCard || NO_PICK_TEXT.has(it.type)
    ? []
    : it.choices.filter((c) => c.selectedOptionId != null || it.type === "FillBlank").map((c) => c.answerText).filter(Boolean);
  const tries = it.type === "AlternateReading" || perCard ? 0 : it.choiceCount;
  const steps = Object.entries(it.steps ?? {}).filter(([, v]) => v);
  const outcome = listeningOutcomeOf(it);

  return (
    <li>
      <div className="lr-listen-h">
        <b>{LISTENING_TYPE_LABEL[it.type] ?? "Tương tác"}</b>
        {tries > 0 && <span className="pill draft">{tries} lần thử</span>}
        {outcome && <span className={`pill ${outcome.tone}`}>{outcome.text}</span>}
        {!it.graded && it.choices.length > 0 && !hasWords && <span className="pill draft">Không chấm</span>}
      </div>
      {it.prompt && <span className="lr-q">{it.prompt}</span>}

      {picks.length > 0 && (
        <Row label="Con chọn">
          {picks.map((p, i) => (
            <b className="lr-a" key={i}>{i > 0 && "→ "}“{p}”</b>
          ))}
        </Row>
      )}

      {perCard && (
        <ul className="lr-listen-cards">
          {byCard(it.choices).map((tries, i) => {
            const last = tries[tries.length - 1];
            return (
              <li key={i}>
                <span>{last.answerText}</span>
                {last.truth != null && <span className="pill draft">Con chọn {last.truth ? "✓ Đúng" : "✗ Sai"}</span>}
                {it.graded && <OutcomePill choices={tries} />}
              </li>
            );
          })}
        </ul>
      )}

      {steps.length > 0 && (
        <div className="chips">
          {steps.map(([k, v]) => (
            <span className={`pill ${v === "tried" ? "ok" : "draft"}`} key={k}>
              {STEP_LABEL[k] ?? k}: {v === "tried" ? "Đã thử" : "Bỏ qua"}
            </span>
          ))}
        </div>
      )}

      <WordResult statuses={it.wordStatuses} unclear={it.unclearWords} />

      {it.speaker && <Row label="Con đóng vai"><b className="lr-a">{it.speaker}</b></Row>}
      {it.lines.length > 0 && (
        <ul className="lr-listen-cards">
          {it.lines.map((l) => (
            <li key={l.optionId}>
              <span>{l.text}</span>
              <WordResult statuses={l.wordStatuses} unclear={l.unclearWords} />
            </li>
          ))}
        </ul>
      )}

      {it.verdict && (
        <Row label="Con đánh giá">
          <span className="pill gold-pill">{VERDICT_LABEL[it.verdict] ?? it.verdict}</span>
        </Row>
      )}
      {it.reasonText && <Row label="Lý do"><b className="lr-a">“{it.reasonText}”</b></Row>}
      {it.freeText && <Row label="Con tự viết"><b className="lr-a">“{it.freeText}”</b></Row>}
      {it.hasFreeVoice && (
        <span className="pill draft lr-listen-voice">
          <Mic className="ic" aria-hidden />
          Con có nói lời giải thích riêng
        </span>
      )}

      {it.placements.length > 0 && (
        <ul className="lr-listen-cards">
          {[...it.placements]
            .sort((a, b) => (a.slotKey && b.slotKey ? a.slotKey.localeCompare(b.slotKey, undefined, { numeric: true }) : 0))
            .map((p) => {
              const label = p.slotKey ? slotLabel(p.slotKey) : null;
              return (
                <li key={p.slotKey ?? p.edgeIndex}>
                  {label ? (
                    <>
                      <span>{label}: <b>{p.cardText ?? "—"}</b></span>
                      {p.matched != null && (
                        <span className={`pill ${p.matched ? "ok" : "wait"}`}>{p.matched ? "Phù hợp" : "Chưa phù hợp"}</span>
                      )}
                      {p.positive && <span className="lr-listen-note">Ưu điểm: {p.positive}</span>}
                      {p.limitation && <span className="lr-listen-note">Hạn chế: {p.limitation}</span>}
                    </>
                  ) : (
                    <>
                      <span>Đường nối {p.edgeIndex + 1}: <b>{p.cardText ?? "—"}</b></span>
                      {p.matched != null && (
                        <span className={`pill ${p.matched ? "ok" : "wait"}`}>{p.matched ? "Phù hợp" : "Chưa phù hợp"}</span>
                      )}
                    </>
                  )}
                </li>
              );
            })}
        </ul>
      )}

      {it.keptSentences.length > 0 && (
        <Row label="Con giữ lại">
          <ol className="lr-listen-kept">
            {it.keptSentences.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
        </Row>
      )}
    </li>
  );
}

/** Con đã làm gì ở từng tương tác khi nghe trong lần đọc này (chỉ phụ huynh xem). */
export function SessionListening({ items, skipped = [] }: { items: ParentListeningFeedback[]; skipped?: ParentSkippedListening[] }) {
  if (items.length === 0 && skipped.length === 0) return null;
  return (
    <div className="lr-sum-part">
      <b className="lr-sum-h">
        <Ear className="ic" aria-hidden />
        Tương tác khi nghe
      </b>
      <ul className="lr-answers lr-listen">
        {items.map((it) => (
          <ListeningCard key={it.interactionId} it={it} />
        ))}
        {skipped.map((s) => (
          <li key={`skip-${s.interactionId}`}>
            <div className="lr-listen-h">
              <b>{LISTENING_TYPE_LABEL[s.type] ?? s.type}</b>
              <span className="pill draft">Chưa làm</span>
            </div>
            {s.prompt && <span className="lr-q">{s.prompt}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default SessionListening;
