import { Mic } from "lucide-react";
import type { ParentListeningChoice, ParentListeningFeedback, ParentSkippedListening } from "@/app/types/childReading";
import {
  DEFAULT_LISTENING_ICON, LISTENING_TYPE_ICON, LISTENING_TYPE_LABEL,
  PER_CARD, STEP_LABEL, VERDICT_LABEL, listeningOutcome, listeningOutcomeOf, slotLabel,
} from "./listeningLabels";

// answerText của các loại này là JSON hoặc trống, hoặc đã có trường riêng để hiển thị.
const NO_PICK_TEXT = new Set([
  "CharacterTrial", "AlternateReading", "PictureSearch", "RelationshipMap", "StoryEditor", "EventOrdering", "SentenceBuilder",
]);

function OutcomePill({ choices }: { choices: ParentListeningChoice[] }) {
  const o = listeningOutcome(choices);
  return o && <span className={`pill lr-mark ${o.tone}`}>{o.text}</span>;
}

function WordResult({ statuses, unclear }: { statuses: string[]; unclear: string[] }) {
  if (statuses.length === 0) return null;
  const good = statuses.filter((s) => s === "Good").length;
  return (
    <div className="lr-say">
      <span className="lr-word-dots" aria-hidden>
        {statuses.map((s, i) => (
          <i className={s === "Good" ? "is-good" : ""} key={i} />
        ))}
      </span>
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

/** Một điểm dừng tương tác bé đã làm trên hành trình lá sen. */
export function ListeningStop({ it }: { it: ParentListeningFeedback }) {
  const Icon = LISTENING_TYPE_ICON[it.type] ?? DEFAULT_LISTENING_ICON;
  const perCard = PER_CARD.has(it.type);
  const hasWords = it.wordStatuses.length > 0 || it.lines.length > 0;
  const picks = perCard || NO_PICK_TEXT.has(it.type)
    ? []
    : it.choices.filter((c) => c.selectedOptionId != null || it.type === "FillBlank").map((c) => c.answerText).filter((t): t is string => Boolean(t));
  const steps = Object.entries(it.steps ?? {}).filter(([, v]) => v);
  const outcome = listeningOutcomeOf(it);
  // API có lúc trả lý do trùng đúng câu bé đã chọn/viết; khi đó không lặp lại.
  const reason = it.reasonText && !picks.includes(it.reasonText) && it.reasonText !== it.freeText ? it.reasonText : null;

  return (
    <li className="lr-stop">
      <div className="lr-stop-h">
        <span className="lr-stop-dot"><Icon className="ic" aria-hidden /></span>
        <b>{LISTENING_TYPE_LABEL[it.type] ?? "Tương tác"}</b>
        {outcome ? (
          <span className={`pill lr-mark ${outcome.tone}`}>{outcome.text}</span>
        ) : (
          !it.graded && it.choices.length > 0 && !hasWords && (
            <span className="pill lr-mark gold-pill">✨ Ý tưởng riêng</span>
          )
        )}
      </div>
      {it.prompt && <span className="lr-stop-q" title={it.prompt}>{it.prompt}</span>}

      {picks.length === 1 && (
        <div className="lr-say">
          <span>Bé nghĩ:</span> <b className="lr-bubble">{`“${picks[0]}”`}</b>
        </div>
      )}
      {picks.length > 1 && (
        <div className="lr-say">
          <span>{`Bé thử ${picks.slice(0, -1).map((p) => `“${p}”`).join(", ")}, rồi chọn`}</span>{" "}
          <b className="lr-bubble">{`“${picks[picks.length - 1]}”`}</b>
        </div>
      )}

      {it.type === "PictureSearch" && it.taps.length > 0 && (
        <div className="lr-say">
          <span>{`Bé chạm vào tranh ${it.taps.length} lần`}</span>
        </div>
      )}

      {perCard && (
        <ul className="lr-stop-cards">
          {byCard(it.choices).map((tries, i) => {
            const last = tries[tries.length - 1];
            return (
              <li key={i}>
                <span>{last.answerText}</span>
                {last.truth != null && <span className="pill draft">Bé chọn {last.truth ? "✓ Đúng" : "✗ Sai"}</span>}
                {it.graded && <OutcomePill choices={tries} />}
              </li>
            );
          })}
        </ul>
      )}

      {steps.length > 0 && (
        <div className="lr-say">
          <span>Bé tập:</span>
          {steps.map(([k, v]) => (
            <span className={`pill ${v === "tried" ? "ok" : "draft"}`} key={k}>
              {STEP_LABEL[k] ?? k} {v === "tried" ? "✓" : "· bỏ qua"}
            </span>
          ))}
        </div>
      )}

      <WordResult statuses={it.wordStatuses} unclear={it.unclearWords} />

      {it.speaker && (
        <div className="lr-say">
          <span>Bé hóa thân thành <b>{it.speaker}</b></span>
        </div>
      )}
      {it.lines.length > 0 && (
        <ul className="lr-stop-cards">
          {it.lines.map((l) => (
            <li key={l.optionId}>
              <span>{l.text}</span>
              <WordResult statuses={l.wordStatuses} unclear={l.unclearWords} />
            </li>
          ))}
        </ul>
      )}

      {(it.verdict || reason) && (
        <div className="lr-say">
          {it.verdict && (
            <>
              <span>Bé thấy nhân vật làm vậy là</span>{" "}
              <span className="pill gold-pill">{VERDICT_LABEL[it.verdict] ?? it.verdict}</span>
            </>
          )}
          {reason && (
            <>
              <span>vì</span> <b className="lr-bubble">{`“${reason}”`}</b>
            </>
          )}
        </div>
      )}

      {it.freeText && (
        <div className="lr-say">
          <span>Bé tự nghĩ ra:</span> <b className="lr-bubble">{`“${it.freeText}”`}</b>
        </div>
      )}

      {it.hasFreeVoice && (
        <div className="lr-say">
          <span className="pill draft">
            <Mic className="ic" aria-hidden />
            Bé có nói thêm ý riêng
          </span>
        </div>
      )}

      {it.placements.length > 0 && (
        <ul className="lr-stop-cards">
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
                      {p.positive && <span className="lr-stop-note">Ưu điểm: {p.positive}</span>}
                      {p.limitation && <span className="lr-stop-note">Hạn chế: {p.limitation}</span>}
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
        <div className="lr-say">
          <span>Bé giữ lại:</span>
          <ol className="lr-stop-kept">
            {it.keptSentences.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
        </div>
      )}
    </li>
  );
}

/** Điểm dừng tương tác bé bỏ qua trong lần đọc này. */
export function SkippedStop({ s }: { s: ParentSkippedListening }) {
  const Icon = LISTENING_TYPE_ICON[s.type] ?? DEFAULT_LISTENING_ICON;
  return (
    <li className="lr-stop is-skip">
      <div className="lr-stop-h">
        <span className="lr-stop-dot"><Icon className="ic" aria-hidden /></span>
        <b>{LISTENING_TYPE_LABEL[s.type] ?? "Tương tác"}</b>
        <span className="pill lr-mark draft">Bé bỏ qua</span>
      </div>
      {s.prompt && <span className="lr-stop-q" title={s.prompt}>{s.prompt}</span>}
    </li>
  );
}
