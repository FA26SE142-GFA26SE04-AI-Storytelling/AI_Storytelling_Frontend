"use client";

import { Baby, Sparkles } from "lucide-react";
import Select from "@/app/components/Select";
import type { StoryCard } from "@/app/lib/storyView";
import { LibraryBookCard, ShelfRow } from "./LibraryCards";

/** Chọn bé cho kệ "Đề xuất cho bé": truyện hiện ra theo mục "Bé thích đọc về" của bé đang chọn. */
export type LibraryRecommendation = {
  kids: { id: number; nickname: string }[];
  kidId: number | null;
  loading: boolean;
  /** false khi bé đang chọn chưa chọn chủ đề nào. */
  hasInterests: boolean;
  error: string | null;
  onKidChange: (kidId: number) => void;
};

/** Kệ "Đề xuất cho bé": bộ chọn bé, rồi các truyện khớp sở thích của bé đó (hoặc lời giải thích khi chưa có). */
export default function LibraryRecommendedShelf({
  recommended,
  pickKidName,
  recommendation,
  onPickStory,
}: {
  recommended: StoryCard[];
  pickKidName: string | null;
  recommendation?: LibraryRecommendation;
  onPickStory: (storyId: number, button: HTMLButtonElement) => void;
}) {
  const kidName = recommendation?.kids.find((kid) => kid.id === recommendation.kidId)?.nickname ?? "bé";
  const note = !recommendation || recommended.length > 0
    ? null
    : recommendation.loading
      ? `Đang tìm truyện hợp với sở thích của ${kidName}…`
      : recommendation.error
        ? recommendation.error
        : !recommendation.hasInterests
          ? `${kidName} chưa chọn chủ đề yêu thích. Hãy chọn trong Hồ sơ học tập, mục “Bé thích đọc về”, để nhận đề xuất.`
          : `Chưa có truyện nào khớp với sở thích của ${kidName}.`;

  return (
    <section className="lib-section" aria-labelledby="lib-recommended-heading">
      <div className="lib-sec-head">
        <div className="lib-sec-title-group">
          <h3 id="lib-recommended-heading" className="display" tabIndex={-1}>
            <Sparkles className="ic lib-sec-ic" aria-hidden="true" />
            {pickKidName ? `Đề xuất cho ${pickKidName}` : "Đề xuất cho bé"}
          </h3>
        </div>
        {recommendation && recommendation.kids.length > 0 && (
          <div className="lib-rec-kids">
            <Baby className="ic lib-rec-kids-ic" aria-hidden="true" />
            <Select<string>
              portal
              ariaLabel="Chọn bé để xem đề xuất"
              placeholder="Chọn bé"
              value={recommendation.kidId === null ? undefined : String(recommendation.kidId)}
              options={recommendation.kids.map((kid) => ({ value: String(kid.id), label: kid.nickname }))}
              onChange={(value) => recommendation.onKidChange(Number(value))}
            />
          </div>
        )}
      </div>
      {note ? (
        <p className="lib-rec-note" role="status">{note}</p>
      ) : (
        <ShelfRow>
          {recommended.slice(0, 4).map((story) => (
            <LibraryBookCard key={`rec-${story.id}`} story={story} compact onPick={(btn) => onPickStory(story.id, btn)} />
          ))}
        </ShelfRow>
      )}
    </section>
  );
}
