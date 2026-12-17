"use client";

import { useEffect, useState } from "react";
import { useDrawIn, useReelMarquee, useRiseIn } from "@/app/lib/motion";
import { ageLabel, coverFor, storyAgeLabel } from "@/app/lib/storyView";
import { storyService } from "@/app/services/storyService";
import type { CommunityShowcaseStoryDto } from "@/app/types/backendContracts";

const MIN_CARDS = 8;

/** Dải bìa truyện cộng đồng chạy ngang ở hero. Lỗi hoặc chưa có truyện (khách chưa được phép gọi API) thì không hiện gì. */
export default function LandingReel({ onPick }: { onPick: () => void }) {
  const [stories, setStories] = useState<CommunityShowcaseStoryDto[]>([]);
  const riseRef = useRiseIn<HTMLDivElement>(".ld-reel-cover", [stories.length], { delay: 40, distance: 18 });
  const drawRef = useDrawIn<HTMLDivElement>(".ld-draw", [stories.length]);
  const reelRef = useReelMarquee<HTMLDivElement>(stories.length > 0);

  useEffect(() => {
    let alive = true;
    void storyService.getCommunityShowcase().then((res) => {
      if (alive && res.success && res.data?.length) setStories(res.data);
    });
    return () => { alive = false; };
  }, []);

  if (stories.length === 0) return null;
  const base = Array.from({ length: Math.max(stories.length, Math.ceil(MIN_CARDS / stories.length) * stories.length) }, (_, i) => stories[i % stories.length]);
  const items = [...base, ...base];

  return (
    <div ref={riseRef} className="ld-reel-wrap">
      <div ref={drawRef} className="ld-reel-mark" aria-hidden="true">
        <span className="display">Truyện từ cộng đồng</span>
        <svg viewBox="0 0 90 70" width="90" height="70"><path className="ld-draw" d="M10 8 C 52 4, 84 22, 70 60" /><path className="ld-draw" d="M58 50 L70 61 L80 47" /></svg>
      </div>
      <div ref={reelRef} className="ld-reel">
        <ul className="ld-reel-track" aria-label="Truyện từ cộng đồng">
          {items.map((story, i) => {
            const copy = i >= base.length;
            return (
              <li key={`${story.id}-${i}`} className="ld-reel-card" aria-hidden={copy || undefined}>
                <button type="button" className="ld-reel-cover" style={{ background: coverFor(story.coverImageUrl) }} tabIndex={copy ? -1 : 0}
                  onClick={onPick} aria-label={`${story.title}. Tạo tài khoản để đọc`}>
                  <span className="ld-reel-info"><b className="display">{story.title}</b><small>{storyAgeLabel(story) || ageLabel(story.ageBand)}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
