"use client";

import { Ear } from "lucide-react";
import { useRiseIn } from "@/app/lib/motion";
import type { ParentListeningFeedback, ParentSkippedListening } from "@/app/types/childReading";
import { ListeningStop, SkippedStop } from "./ListeningStop";

/** Con đã làm gì ở từng tương tác khi nghe trong lần đọc này (chỉ phụ huynh xem). */
export function SessionListening({ items, skipped = [] }: { items: ParentListeningFeedback[]; skipped?: ParentSkippedListening[] }) {
  const ref = useRiseIn<HTMLOListElement>(".lr-stop", [items.length, skipped.length], { delay: 60, distance: 10 });
  if (items.length === 0 && skipped.length === 0) return null;

  return (
    <div className="lr-sum-part">
      <b className="lr-sum-h">
        <Ear className="ic" aria-hidden />
        Tương tác khi nghe
      </b>
      <ol className="lr-journey" ref={ref}>
        {items.map((it) => (
          <ListeningStop key={it.interactionId} it={it} />
        ))}
        {skipped.map((s) => (
          <SkippedStop key={`skip-${s.interactionId}`} s={s} />
        ))}
      </ol>
    </div>
  );
}

export default SessionListening;
