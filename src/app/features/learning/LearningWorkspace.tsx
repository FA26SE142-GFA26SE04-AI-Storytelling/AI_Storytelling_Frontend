"use client";

import "@/app/styles/features/library/library.css";
import "@/app/styles/features/children/children.css";
import "@/app/styles/features/roadmap/roadmap.css";
import "@/app/styles/features/learning/learning.css";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { guardianService } from "@/app/services/guardianService";
import { avatarOf } from "@/app/lib/guardian";
import { useRiseIn } from "@/app/lib/motion";
import { queryId, useUrlQuery } from "@/app/lib/urlQuery";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import type { RoadmapItem } from "@/app/types/progress";
import type { ChildProfile } from "@/app/types/childProfile";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import Frog from "@/app/components/brand/Frog";
import { openChildCreate } from "@/app/features/children/childrenIntent";
import { splitRoadmap, usePendingWishes } from "./learningData";
import { takeLearningBack } from "./learningIntent";
import OverviewTab from "./OverviewTab";
import RoadmapTab from "./RoadmapTab";
import ResultsTab from "./ResultsTab";
import WishesTab from "./WishesTab";

export type LearningTabId = "overview" | "roadmap" | "results" | "wishes";
const TABS: { id: LearningTabId; label: string }[] = [
  { id: "overview", label: "Tổng quan" },
  { id: "roadmap", label: "Lộ trình" },
  { id: "results", label: "Kết quả đọc" },
  { id: "wishes", label: "Điều ước" },
];
const CHILD_STATUS: Record<string, string> = { Draft: "Chưa kích hoạt", Suspended: "Tạm dừng", Archived: "Đã lưu trữ" };

type RoadmapState = { items: RoadmapItem[]; error: string | null; counts?: { completed: number; total: number } };

/**
 * Luồng 4 — "Học tập của bé": mỗi bé một chỗ xem bé đang đọc gì, lộ trình đọc (Luồng 4a),
 * kết quả từng truyện và phần bé kể lại (Luồng 4b, 4c), điều ước bé gửi.
 */
export default function LearningWorkspace({ go }: WorkspaceProps) {
  const { user } = useAuth();
  const { children: kids } = useWorkspaceData();
  // Bé và tab đang xem nằm trên URL (?childId=…&tab=…): tải lại hoặc mở từ thông báo vẫn về đúng chỗ.
  const [query, setQuery] = useUrlQuery();
  const selId = queryId(query, "childId");
  const tab = (query.get("tab") ?? "overview") as LearningTabId;
  const setTab = (t: LearningTabId) => setQuery({ tab: t === "overview" ? null : t });
  const [roadmaps, setRoadmaps] = useState<Record<number, RoadmapState>>({});
  const child = kids.find((k) => k.id === selId) ?? kids[0] ?? null;
  // Quay về từ Thư viện sau khi thêm truyện: mở lại đúng bé, ở tab Lộ trình.
  useEffect(() => {
    const back = takeLearningBack();
    if (back !== null) setQuery({ childId: back, tab: "roadmap" });
  }, [setQuery]);

  const loadRoadmaps = useCallback(async () => {
    const pairs = await Promise.all(kids.map(async (k) => {
      const r = await guardianService.roadmap(k.id);
      return [k.id, { items: r.data ?? [], error: r.success ? null : r.message, counts: r.counts }] as const;
    }));
    setRoadmaps(Object.fromEntries(pairs));
  }, [kids]);
  useEffect(() => { void loadRoadmaps(); }, [loadRoadmaps]);

  const reloadOne = useCallback(async (id: number) => {
    const r = await guardianService.roadmap(id);
    setRoadmaps((m) => ({ ...m, [id]: { items: r.data ?? [], error: r.success ? null : r.message, counts: r.counts } }));
  }, []);

  const listRef = useRiseIn<HTMLUListElement>(".rm-kidcard", [kids.length]);
  const bodyRef = useRiseIn<HTMLDivElement>(".lr-card, .lr-tile", [child?.id, tab], { delay: 40, distance: 10 });

  if (!child) {
    return (
      <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pane"><div className="empty"><Frog size={110} mood="think" /><b className="display">Chưa có hồ sơ bé</b><span>Tạo hồ sơ bé để theo dõi việc học.</span><button className="btn btn-p" onClick={() => openChildCreate(go)}>Thêm hồ sơ bé</button></div></div>
      </section>
    );
  }

  return (
    <section className="ws dock lr-page">
      <aside className="pane rm-side" aria-label="Các bé">
        <ul ref={listRef} className="rm-side-list">
          {kids.map((k) => {
            const state = roadmaps[k.id];
            const { open, total, doneCount } = splitRoadmap(state?.items, state?.counts);
            return (
              <li key={k.id}>
                <button className={`rm-kidcard${child.id === k.id ? " on" : ""}`} aria-pressed={child.id === k.id} onClick={() => setQuery({ childId: k.id, tab: null })}>
                  <span className="av" aria-hidden>{avatarOf(k.avatarId).emoji}</span>
                  <span className="grow">
                    <b>{k.nickname}</b>
                    <span className="rm-kidcard-sub">{state === undefined ? "Đang tải…" : open ? `Đang đọc: ${open.title}` : total ? "Đã đọc hết" : "Lộ trình trống"}</span>
                    <span className="rm-mini" aria-hidden><i style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} /></span>
                  </span>
                  <span className="rm-kidcard-n">{doneCount}/{total}</span>
                  {k.status !== "Active" && <span className="pill draft">{CHILD_STATUS[k.status] ?? k.status}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <LearningMain key={child.id} child={child} tab={tab} setTab={setTab} bodyRef={bodyRef}
        roadmap={roadmaps[child.id]} canEdit={child.ownerUserId === user?.id}
        onRoadmapChanged={() => void reloadOne(child.id)} go={go} />
    </section>
  );
}

/** Phần bên phải cho một bé: thanh tab và nội dung tab. Tách riêng để đổi bé thì tải lại điều ước của bé đó. */
function LearningMain({ child, tab: pickedTab, setTab, bodyRef, roadmap, canEdit, onRoadmapChanged, go }: {
  child: ChildProfile;
  tab: LearningTabId;
  setTab: (t: LearningTabId) => void;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  roadmap: RoadmapState | undefined;
  canEdit: boolean;
  onRoadmapChanged: () => void;
  go: WorkspaceProps["go"];
}) {
  const canFeedback = useAccessLookup()("parent.feedback.manage").state !== "Hidden";
  const tabs = TABS.filter((t) => canFeedback || (t.id !== "results" && t.id !== "wishes"));
  const wishes = usePendingWishes(child.id, canFeedback);
  const tab = tabs.some((t) => t.id === pickedTab) ? pickedTab : "overview";
  const wishCount = wishes.data?.length ?? null;
  return (
    <div className="pane children-main">
      <div className="tabs children-tabs" role="tablist" aria-label={`Học tập của ${child.nickname}`} style={{ "--i": Math.max(0, tabs.findIndex((x) => x.id === tab)), "--n": tabs.length } as React.CSSProperties}>
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === "wishes" && !!wishCount && <span className="lr-badge">{wishCount}</span>}
          </button>
        ))}
      </div>
      <div ref={bodyRef} className="pb children-body">
        <div key={tab} className="tab-pane lr-pane" role="tabpanel">
          {tab === "overview" && <OverviewTab child={child} items={roadmap?.items} counts={roadmap?.counts} wishCount={wishCount} onTab={setTab} />}
          {tab === "roadmap" && <RoadmapTab child={child} items={roadmap?.items} counts={roadmap?.counts} error={roadmap?.error ?? null} canEdit={canEdit} onChanged={onRoadmapChanged} go={go} />}
          {tab === "results" && <ResultsTab key={child.id} child={child} />}
          {tab === "wishes" && <WishesTab child={child} wishes={wishes.data} making={wishes.making} error={wishes.error} canEdit={canEdit} go={go} onChanged={wishes.reload} />}
        </div>
      </div>
    </div>
  );
}
