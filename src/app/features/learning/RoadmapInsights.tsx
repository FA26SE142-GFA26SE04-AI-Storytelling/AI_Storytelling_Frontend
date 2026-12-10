"use client";

import { useEffect, useRef, useState } from "react";
import { Brain, ClipboardList, Lightbulb } from "lucide-react";
import { useRealtimeActivity } from "@/app/hooks/useRealtimeActivity";
import { roadmapService } from "@/app/services/roadmapService";
import { roadmapTemplate } from "@/app/services/roadmapAdapters";
import { confirmDialog } from "@/app/lib/confirm";
import { showToast } from "@/app/lib/toast";
import type * as B from "@/app/types/backendContracts";
import type { RoadmapTemplate } from "@/app/types/progress";
import TemplateDialog from "@/app/features/roadmap/TemplateDialog";
import AddToRoadmapDialog from "@/app/features/roadmap/AddToRoadmapDialog";
import { PHASE_LABELS } from "@/app/features/roadmap/roadmapData";
import Dialog from "@/app/components/Dialog";
import Meter from "@/app/components/Meter";

const statusName: Record<string, string> = { NotStarted: "Chưa bắt đầu", InProgress: "Đang học", Completed: "Hoàn thành", Cancelled: "Đã hủy" };
const storyStatus: Record<string, string> = { Waiting: "Chưa tới", Open: "Đang đọc", Completed: "Đã đọc", Skipped: "Bỏ qua", Removed: "Đã gỡ" };
const percent = (n: number | null) => n == null ? "Chưa đủ dữ liệu" : `${Math.round(n)}%`;
const voiceText = (v: B.ChildSkillVoiceDto | null) => v && v.totalWords > 0 ? `${v.recordings} lần đọc · ${v.goodWords}/${v.totalWords} từ rõ` : "Chưa có bản ghi giọng đọc";
const recommendationDefault: Record<string, string> = { NoAge: "Hãy cập nhật tuổi của bé để nhận gợi ý lộ trình.", NoData: "Bé cần đọc thêm truyện có tương tác để có gợi ý theo kỹ năng.", NoWeakSkill: "Bé đang làm tốt các kỹ năng đã đo, bạn có thể chọn lộ trình bất kỳ.", NoMatch: "Chưa có lộ trình mẫu phù hợp với kỹ năng bé cần luyện." };

export default function RoadmapInsights({ childId, active, onChanged }: { childId: number; active: boolean; onChanged: () => void }) {
  const [revision, setRevision] = useState(0);
  const [enrollments, setEnrollments] = useState<B.ChildRoadmapEnrollmentDto[] | null>(null);
  const [skills, setSkills] = useState<B.ChildSkillProfileDto | null>(null);
  const [recommendations, setRecommendations] = useState<B.ChildRoadmapRecommendationsDto | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<B.ChildRoadmapEnrollmentDetailDto | null>(null);
  const [report, setReport] = useState<B.ChildEnrollmentReportDto | null>(null);
  const [opened, setOpened] = useState<B.RoadmapLibraryDetailDto | null>(null);
  const [adding, setAdding] = useState<RoadmapTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Tải lại ngầm (realtime): giữ nguyên số liệu đang hiện, không nhấp nháy "Đang tải…".
  const silentRef = useRef(false);
  useRealtimeActivity(["child_roadmap"], (event) => {
    if (event?.entityId && event.entityId !== childId) return;
    silentRef.current = true;
    setRevision(v => v + 1);
  }, { debounceMs: 800 });

  useEffect(() => {
    const controller = new AbortController();
    const silent = silentRef.current;
    silentRef.current = false;
    if (!silent) { setEnrollments(null); setSkills(null); setRecommendations(null); setError(""); setLoaded(false); }
    void Promise.all([
      roadmapService.enrollments(childId, controller.signal),
      roadmapService.skills(childId, controller.signal),
      roadmapService.recommendations(childId, controller.signal),
    ]).then(([e, s, r]) => {
      if (controller.signal.aborted) return;
      setEnrollments(e.data ?? []); setSkills(s.data); setRecommendations(r.data);
      setError([e, s, r].filter(x => !x.success).map(x => x.message).filter(Boolean).join(" "));
      setLoaded(true);
    });
    return () => controller.abort();
  }, [childId, revision]);

  const openEnrollment = async (id: number) => {
    setBusy(true);
    const [d, r] = await Promise.all([roadmapService.enrollment(childId, id), roadmapService.enrollmentReport(childId, id)]);
    setBusy(false);
    if (!d.success || !d.data) { showToast(d.message, "err"); return; }
    setSelected(d.data); setReport(r.data);
    if (!r.success) showToast(r.message, "err");
  };
  const cancel = async () => {
    if (!selected || !(await confirmDialog(`Hủy lộ trình “${selected.roadmapName}” cho bé?`))) return;
    setBusy(true);
    const r = await roadmapService.cancelEnrollment(childId, selected.id);
    setBusy(false);
    showToast(r.success ? "Đã hủy lộ trình." : r.message, r.success ? "ok" : "err");
    if (r.success) { setSelected(null); setReport(null); setRevision(v => v + 1); onChanged(); }
  };
  const openRecommendation = async (id: number) => {
    setBusy(true);
    const r = await roadmapService.detail(id);
    setBusy(false);
    if (r.success && r.data) setOpened(r.data);
    else showToast(r.message, "err");
  };

  const recMessage = recommendations ? recommendations.message || recommendationDefault[recommendations.mode] : "";

  return <>
    <section className="lr-card rm-insights" aria-label="Kỹ năng của bé">
      <h3 className="display"><Brain className="ic lr-h-ic" aria-hidden />Kỹ năng của bé</h3>
      {error && <p className="notice err" role="alert">{error}</p>}
      {!loaded ? <p className="sub">Đang tải kỹ năng…</p> : !skills ? <p className="sub">Chưa tải được hồ sơ kỹ năng.</p> : <>
        {skills.message && <p className="sub">{skills.message}</p>}
        {skills.skills.length === 0 ? (!skills.message && <p className="sub">Chưa có dữ liệu kỹ năng.</p>) : <div className="rm-insight-grid">{skills.skills.map(s => {
          const isNumeric = s.scoringMode !== "C" && s.scoringMode !== "D";
          if (s.scoringMode === "D") return <div className="rm-insight-tile" key={s.code}><b>{s.name}</b><span className="rm-insight-big" aria-label={`${s.participatedCount} lượt tham gia`}>{s.participatedCount}<small>lượt tham gia</small></span><span className="pill draft rm-insight-tag">{s.labelText || s.label}</span>{s.note && <small>{s.note}</small>}</div>;
          if (s.scoringMode === "C") {
            const v = s.voice, hasVoice = !!v && v.totalWords > 0;
            return <div className="rm-insight-tile" key={s.code}><b>{s.name}</b><span className="rm-insight-big" aria-label={`${hasVoice ? v.recordings : 0} lần đọc`}>{hasVoice ? v.recordings : 0}<small>lần đọc</small></span><span className="pill draft rm-insight-tag">{s.labelText || s.label}</span><small>{hasVoice ? `${v.goodWords}/${v.totalWords} từ rõ` : "Chưa có bản ghi giọng đọc"}</small>{s.note && <small>{s.note}</small>}</div>;
          }
          return <div className="rm-insight-tile" key={s.code}><b>{s.name}</b><span className="pill draft">{s.labelText || s.label}</span>{isNumeric && s.score != null && <Meter value={Math.round(s.score)} max={100} thin text={`${Math.round(s.score)}%`} label={`Điểm ${s.name}`} />}<small>{s.scoringMode === "C" ? voiceText(s.voice) : s.scoringMode === "D" ? `${s.participatedCount} lượt tham gia` : `${s.validTurns} lượt · ${s.storyCount} truyện${s.score == null ? " · Chưa đủ dữ liệu" : ""}`}</small>{s.note && <small>{s.note}</small>}</div>;
        })}</div>}
      </>}
    </section>
    <section className="lr-card rm-insights" aria-label="Các lộ trình đã đăng ký">
      <h3 className="display"><ClipboardList className="ic lr-h-ic" aria-hidden />Các lộ trình đã đăng ký</h3>
      {!loaded ? <p className="sub">Đang tải lộ trình…</p> : !enrollments?.length ? <p className="sub">Bé chưa tham gia lộ trình mẫu nào.</p> : <div className="rm-insight-grid">{enrollments.map(e => <button type="button" className="rm-insight-tile rm-insight-button" key={e.id} disabled={busy} onClick={() => void openEnrollment(e.id)}><b>{e.roadmapName}</b><span>{statusName[e.status] ?? e.status}</span><Meter value={e.completedCount} max={e.totalCount} thin text={`${e.completedCount}/${e.totalCount} truyện`} label="Tiến độ lộ trình" />{e.outcomeGoal && <small>{e.outcomeGoal}</small>}</button>)}</div>}
    </section>
    <section className="lr-card rm-insights" aria-label="Gợi ý lộ trình">
      <h3 className="display"><Lightbulb className="ic lr-h-ic" aria-hidden />Gợi ý lộ trình cho bé</h3>
      {!loaded ? <p className="sub">Đang tải gợi ý…</p> : !recommendations ? <p className="sub">Chưa tải được gợi ý.</p> : <>
        {recMessage && <p className="sub">{recMessage}</p>}
        {recommendations.mode === "Targeted" && recommendations.weakSkills.length > 0 && <p className="sub">Kỹ năng nên ưu tiên: {recommendations.weakSkills.map(s => s.name).join(", ")}</p>}
        {recommendations.roadmaps.length === 0 ? (!recMessage && <p className="sub">Hiện chưa có lộ trình phù hợp.</p>) : <div className="rm-insight-grid">{recommendations.roadmaps.map(r => <button type="button" className="rm-insight-tile rm-insight-button" key={r.roadmapId} disabled={busy} onClick={() => void openRecommendation(r.roadmapId)}><b>{r.name}</b><span>{r.storyCount} truyện · {r.totalDays} ngày</span>{r.reason && <small>{r.reason}</small>}{r.completedBefore && <small>Bé đã hoàn thành trước đây</small>}</button>)}</div>}
      </>}
    </section>
    {selected && <Dialog title={selected.roadmapName} onClose={() => { setSelected(null); setReport(null); }} wide>
      <div className="rm-insight-detail"><p>{statusName[selected.status] ?? selected.status} · {selected.completedCount}/{selected.totalCount} truyện</p>{selected.outcomeGoal && <p>Mục tiêu: {selected.outcomeGoal}</p>}
        <ol>{selected.stories.slice().sort((a, b) => a.position - b.position).map(s => <li key={s.itemId}>{s.title ?? `Truyện #${s.storyId}`} · {storyStatus[s.status] ?? s.status}{s.phase ? ` · ${PHASE_LABELS[s.phase] ?? s.phase}` : ""}</li>)}</ol>
        {report && <><h4>Kết quả kỹ năng</h4><p>{report.validInteractionCount} lượt tương tác có điểm · {report.neededRetryCount} lượt cần thử lại</p>{report.skills.map(s => <div key={s.code} className="rm-insight-tile"><b>{s.name}</b>{s.scoringMode === "C" ? <span>{voiceText(s.voice)}</span> : s.scoringMode === "D" ? <span>{s.participatedCount} lượt tham gia</span> : <><span>{percent(s.overallScore)} · {s.overallTurns} lượt</span><small>{s.comparison.status === "Compared" ? `Trước ${percent(s.comparison.beforeScore)} · Sau ${percent(s.comparison.afterScore)}${s.comparison.delta != null ? ` · Thay đổi ${s.comparison.delta > 0 ? "+" : ""}${Math.round(s.comparison.delta)}` : ""}${s.comparison.smallSample ? " · Ít lượt, chỉ để tham khảo" : ""}` : s.comparison.note ?? "Chưa đủ dữ liệu để so sánh"}</small></>}</div>)}</>}
        {active && !["Completed", "Cancelled"].includes(selected.status) && <button type="button" className="btn btn-no" disabled={busy} onClick={() => void cancel()}>Hủy lộ trình</button>}
      </div>
    </Dialog>}
    {opened && <TemplateDialog item={opened} onClose={() => setOpened(null)} onAdd={d => { setOpened(null); if (active) setAdding(roadmapTemplate(d)); else showToast("Hồ sơ bé chưa hoạt động.", "warn"); }} />}
    {adding && <AddToRoadmapDialog single childId={childId} template={adding} onClose={() => setAdding(null)} onDone={() => { setRevision(v => v + 1); onChanged(); }} />}
  </>;
}
