"use client";

import { Route } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import type * as B from "@/app/types/backendContracts";
import { LISTENING_TYPE_LABELS } from "@/app/types/aiStory";
import { ageLabel } from "@/app/lib/storyView";
import { PHASE_LABELS, useStoryCovers, useTemplateDetail } from "./roadmapData";

/** Popup của một album lộ trình mẫu: các truyện theo đúng thứ tự, nút thêm cả bộ cho bé. */
export default function TemplateDialog({ item, onClose, onAdd }: { item: B.RoadmapLibraryItemDto; onClose: () => void; onAdd: (detail: B.RoadmapLibraryDetailDto) => void }) {
  const { detail, loading } = useTemplateDetail(item.id);
  const stories = (detail?.stories ?? []).slice().sort((a, b) => a.position - b.position);
  const cover = useStoryCovers(stories.map((s) => s.storyId));
  const readable = stories.filter((s) => s.isAvailable).length;
  return (
    <Dialog title={item.name} onClose={onClose} wide>
      <div className="rm-tpl">
        <div className="rm-tags">
          <span className="pill draft">Độ tuổi phù hợp: {item.targetAge != null ? `${item.targetAge} tuổi` : ageLabel(item.ageBand)}</span>
          <span className="pill draft">Mức đọc: {item.readingLevelMin}–{item.readingLevelMax}</span>
          {item.categories.length > 0 && <span className="pill draft">Chủ đề: {item.categories.map(c => c.displayName).join(', ')}</span>}
          <span className="pill ok">Số truyện: {item.storyCount}</span>
          {item.domain && <span className="pill draft">Lĩnh vực kỹ năng: {item.domain.name}</span>}
          {item.totalDays != null && <span className="pill draft">Tổng thời gian gợi ý: {item.totalDays} ngày</span>}
          {item.defaultDaysPerStory > 0 && <span className="pill draft">Mặc định mỗi truyện: {item.defaultDaysPerStory} ngày</span>}
        </div>
        {item.description && <p className="rm-tpl-desc"><b>Mô tả ngắn:</b> {item.description}</p>}
        {item.outcomeGoal && <p className="rm-tpl-desc"><b>Mục tiêu sau lộ trình:</b> {item.outcomeGoal}</p>}
        {!!item.skills?.length && <p className="rm-tpl-desc"><b>Kỹ năng rèn luyện:</b> {item.skills.map(s => s.name).join(', ')}</p>}
        {loading ? <p className="sub">Đang tải danh sách truyện…</p> : !detail ? <p className="notice err" role="alert" data-inline-notice>Không tải được danh sách truyện của lộ trình này.</p> : (
          <ol className="rm-steps">
            {stories.map((s, i) => (
              <li key={s.storyId} className={`rm-step${s.isAvailable ? "" : " off"}`}>
                <span className="rm-step-n">{i + 1}</span>
                <span className="rm-step-cover" style={{ background: cover(s.storyId) }} aria-hidden />
                <span className="grow"><b>{s.title ?? "Truyện không còn khả dụng"}</b>{s.phase && <small> · Giai đoạn: {PHASE_LABELS[s.phase] ?? s.phase}</small>}{s.focusInteractionType && <small> · Tương tác trọng tâm: {LISTENING_TYPE_LABELS[s.focusInteractionType] ?? s.focusInteractionType}</small>}</span>
                {!s.isAvailable && <span className="pill flag">Không còn đọc được</span>}
                {s.days ? <span className="pill draft" title="Số ngày gợi ý để bé đọc xong truyện này">Gợi ý: {s.days} ngày</span> : null}
              </li>
            ))}
          </ol>
        )}
        <div className="rm-tpl-foot">
          <button className="btn btn-p" disabled={!detail || readable === 0} onClick={() => detail && onAdd(detail)}><Route className="ic" />Thêm cho bé</button>
        </div>
      </div>
    </Dialog>
  );
}
