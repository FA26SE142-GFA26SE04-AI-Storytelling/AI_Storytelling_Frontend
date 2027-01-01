"use client";

import "@/app/styles/features/studio/studio.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AsideContext } from "@/app/components/shell/AsidePane";
import { ApproveSlot, type ApproveAction } from "@/app/features/story-workflow/approveSlot";
import { TabActions } from "@/app/features/story-workflow/tabActions";
import { useAuth } from "@/app/context/AuthContext";
import { readFamilyAiStory, readStorySession, removeStorySession, studioTarget, writeFamilyAiStory, type StoryOwner } from "@/app/features/story-workflow/storyStudioSession";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import type { WorkspaceId, WorkspaceProps } from "@/app/components/shell/nav";
import { workspaceLocation } from '@/app/lib/workspaceLocation';
import StudioPlan from "./StudioPlan";
import StudioMedia from "./StudioMedia";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import ReviewGate from "@/app/features/review/ReviewGate";
import { usePreparedNarration } from "@/app/features/review/StoryTab";
import StudioSteps from "./StudioSteps";
import StudioControls from "./StudioControls";
import type { AIStoryInputFormValues } from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { studioProgress } from "./studioProgress";
import { useSteppedProgress } from "./useSteppedProgress";
import { useMediaProgress, useStoryPipeline, type Stage } from "./useStoryPipeline";
import { useAiGenerationCapacity } from "@/app/features/story-workflow/useAiGenerationCapacity";
import { useRiseIn } from "@/app/lib/motion";
import { useMyRole } from "@/app/features/children/useMyRole";
import Frog from "@/app/components/brand/Frog";
import { chooseChild } from "@/app/lib/chooseChild";
import { showToast } from "@/app/lib/toast";
import FamilyAudiencePicker from "./FamilyAudiencePicker";
import FamilyAiStoryReview from "./FamilyAiStoryReview";

type Prefill = AIStoryInputFormValues | null;

/** Mỗi section là một bố cục khác nhau của phần thân Studio; thanh tiến trình ở trên không đổi. */
type Section = "plan" | "review" | "media";
const sectionOf = (stage: Stage, storyId: number | null): Section =>
  storyId === null ? "plan" : stage === "review" ? "review" : stage === "media" ? "media" : "plan";

type PipelineProps = {
  resumeStoryId: number | null;
  userId: number;
  childId: number | null;
  familyChildIds?: number[];
  prefill: Prefill;
  asideCollapsed: boolean;
  onToggleAside: () => void;
  onNew: (prefill?: Prefill) => void;
  /** Chọn lại bé khi chưa gửi ý tưởng (truyện chưa được tạo). */
  onChangeKid: () => void;
  go: (id: WorkspaceId) => void;
  /** Mở một truyện đang tạo trong Studio. */
  onOpenStory: (storyId: number) => void;
};

function Pipeline({ userId, childId, familyChildIds, prefill, asideCollapsed, onToggleAside, onNew, onChangeKid, go, resumeStoryId, onOpenStory }: PipelineProps) {
  const { children: kids, reload } = useWorkspaceData();
  const child = kids.find((k) => k.id === childId) ?? null;
  const canMedia = useAccessLookup()("media.generate").state !== "Hidden";
  const [approved, setApproved] = useState(false);
  // Nút duyệt nằm trên thanh tiến trình; màn duyệt truyện đăng ký hành động duyệt của nó vào đây.
  const [approve, setApprove] = useState<ApproveAction | null>(null);
  const p = useStoryPipeline(userId, childId, approved, prefill, resumeStoryId, familyChildIds);
  useEffect(() => {
    if (p.storyId) window.history.replaceState(null,'',workspaceLocation(window.location.href,'studio',p.storyId));
  }, [p.storyId]);
  usePreparedNarration(canMedia ? p.storyId : null, p.stage === "generating", p.snapshot?.generation);
  const media = useMediaProgress(canMedia && p.stage === "media" ? p.storyId : null);
  // Truyện đã hoàn tất (media xác nhận xong): bỏ phiên tạm của bé để lần bấm "Tạo truyện" sau bắt đầu truyện mới,
  // không mở lại truyện cũ. Truyện vẫn mở lại được bằng ?storyId= hoặc từ "Truyện của tôi".
  const storyDone = media.data?.isReady === true && media.data.isConfirmed === true;
  useEffect(() => {
    if (storyDone && childId !== null) removeStorySession(userId, childId);
  }, [storyDone, userId, childId]);
  const capacityState = useAiGenerationCapacity(true, `${p.stage}:${p.storyId ?? "new"}:${p.flow.concurrencyLimitReached}`);
  const section = sectionOf(p.stage, p.storyId);
  // Chỉ phần thân (các khung mới vào) hiện dần khi đổi bố cục; thanh tiến trình đứng yên nên không nháy.
  const bodyRef = useRiseIn<HTMLElement>(":scope > :not(.studio-steps)", [section], { delay: 60, distance: 10 });

  const restart = async (keepIdea: boolean) => {
    // Lấy ý tưởng trước khi huỷ; chỉ điền lại khi chắc đó là ý tưởng đã gửi.
    const idea = keepIdea && p.flow.valuesKnown ? p.flow.values : null;
    const result = await p.cancel();
    if (!result.success) return result.message || "Chưa huỷ được truyện. Bạn thử lại nhé.";
    void reload();
    onNew(idea);
    return null;
  };
  // Máy chủ không cho huỷ truyện đang kẹt do AI lỗi: vẫn cho người dùng rời đi và làm truyện mới (bản nháp lỗi còn trong "Truyện của tôi").
  const leave = (keepIdea: boolean) => {
    const idea = keepIdea && p.flow.valuesKnown ? p.flow.values : null;
    void reload();
    onNew(idea);
  };
  // Lỗi cũ của bước viết truyện không áp cho bước media.
  const isFamily = Boolean(familyChildIds?.length);
  const progress = useSteppedProgress(studioProgress(p.stage, p.snapshot, media.data, p.stage === "media" ? null : p.errorCode, p.flow.values?.outputMode, p.refused, isFamily));

  // Cột phải thu gọn ở mọi state; cột lưới co giãn mượt bằng CSS (studio.css) và khung bên trong là AsidePane.
  const aside = useMemo(() => ({ collapsed: asideCollapsed, toggle: onToggleAside }), [asideCollapsed, onToggleAside]);
  if (p.resumed && !p.snapshot) return <section className="ws dock"><div className="pane"><div className="pb">
    <h2 className="display">{p.statusError ? 'Chưa mở được truyện đang tạo' : 'Đang mở lại truyện đang tạo…'}</h2>
    {p.statusError && <p className="notice err" role="alert" data-inline-notice>{p.statusError}</p>}
    <div className="row"><button className="btn btn-s" onClick={p.refresh}>Tải lại</button><button className="btn btn-s" onClick={() => go('library')}>Về thư viện</button></div>
  </div></div></section>;
  // Cụm nút điều khiển nằm ở góc phải thanh tab của khung đang hiện (xem story-workflow/tabActions).
  const controls = (
      <>
        <StudioControls key={p.stage} storyId={p.storyId} stage={p.stage} valuesKnown={p.flow.valuesKnown} onEditIdea={p.flow.editInput} onRestart={restart} onLeave={leave} onStartNew={() => onNew()} approve={approve} failed={p.errorCode !== null} hideApprove={isFamily && p.stage === "review"} />
      </>
  );
  return (
    <section ref={bodyRef} className="ws with-steps" data-aside={asideCollapsed ? "collapsed" : undefined}>
      <StudioSteps progress={progress} context={p.resumed && p.statusError ? <button className="btn btn-s" onClick={p.refresh}>Tải lại</button> : undefined} />
      <TabActions.Provider value={controls}>
      <AsideContext.Provider value={aside}>
      <ApproveSlot.Provider value={setApprove}>
      {section === "review" && p.storyId !== null && familyChildIds?.length ? (
        <FamilyAiStoryReview key={p.storyId} storyId={p.storyId} kids={kids} />
      ) : section === "review" && p.storyId !== null ? (
        <ReviewGate
          key={p.storyId}
          storyId={p.storyId}
          ageBand={p.snapshot?.story?.ageBand ?? child?.ageBand ?? ""}
          onApproved={() => { p.refresh(); void reload(); }}
        />
      ) : section === "media" && p.storyId !== null ? (
        <StudioMedia key={p.storyId} storyId={p.storyId} media={media} />
      ) : (
        <StudioPlan
          flow={p.flow}
          stage={p.stage}
          storyId={p.storyId}
          snapshot={p.snapshot}
          errorCode={p.errorCode}
          errorSource={p.errorSource}
          timedOut={p.timedOut}
          statusError={p.statusError}
          retryFailed={p.retryFailed}
          refresh={p.refresh}
          onOutlineApproved={() => { setApproved(true); p.refresh(); }}
          // Bản mới chưa duyệt: bỏ dấu đã duyệt của bản trước để quay về bước duyệt dàn ý.
          onOutlineChanged={() => { setApproved(false); p.refresh(); }}
          outlineReopened={p.outlineReopened}
          onOutlineRegenerated={p.applyOutlineProgress}
          kidName={familyChildIds?.length ? kids.filter(kid => familyChildIds.includes(kid.id)).map(kid => kid.nickname).join(", ") : child?.nickname ?? "Bé"}
          onChangeKid={p.storyId === null && kids.length > 1 ? onChangeKid : undefined}
          onOpenStory={onOpenStory}
          capacity={capacityState}
        />
      )}
      </ApproveSlot.Provider>
      </AsideContext.Provider>
      </TabActions.Provider>
    </section>
  );
}

export default function StudioWorkspace({ go, resumeStoryId }: Pick<WorkspaceProps,'go' | 'resumeStoryId'>) {
  const { user } = useAuth();
  const { children: kids } = useWorkspaceData();
  // Bé được chọn riêng cho trang Tạo truyện: chỉ có một bé đang hoạt động thì chọn luôn, nhiều bé thì hỏi bằng hộp chọn bé.
  const activeKids = kids.filter((k) => k.status === "Active");
  const [kidId, setKidId] = useState<number | null>(null);
  const [familyIds, setFamilyIds] = useState<number[] | undefined>();
  const [choosingFamily, setChoosingFamily] = useState(false);
  const familyKids = activeKids.filter(kid => kid.ownerUserId === user?.id);
  const child = kids.find((k) => k.id === kidId) ?? (activeKids.length === 1 ? activeKids[0] : null);
  const role = useMyRole(child);
  const [run, setRun] = useState(0);
  const [resumeTarget, setResumeTarget] = useState(resumeStoryId ?? null);
  // Ý tưởng điền lại khi "Quay lại ý tưởng"; chỉ giữ trong bộ nhớ, không lưu vào trình duyệt.
  const [prefill, setPrefill] = useState<Prefill>(null);
  // Giữ qua các truyện trong phiên làm việc: thu gọn một lần là đủ.
  const [asideCollapsed, setAsideCollapsed] = useState(false);
  const toggleAside = useCallback(() => setAsideCollapsed((v) => !v), []);
  const openStory = useCallback((id: number) => { setResumeTarget(id); setRun((n) => n + 1); }, []);

  // Truyện mở lại (?storyId=) hoặc phiên tạm của bé đang chọn: hỏi backend bé thật của truyện trước khi mở,
  // để truyện của bé này không bị gắn vào phiên của bé khác. Phiên tạm đọc một lần cho mỗi lần dựng Pipeline (run).
  const cachedStoryId = useMemo(
    () => (user && child && !resumeTarget && !familyIds?.length ? readStorySession(user.id, child.id)?.storyId ?? null : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, child?.id, resumeTarget, run, familyIds],
  );
  const checkId = resumeTarget ?? cachedStoryId;
  // Truyện chung không thuộc bé nào nên không tự mở như phiên của một bé, chỉ mời mở tiếp để vẫn tạo được truyện khác.
  const familyStoryId = user ? readFamilyAiStory(user.id) : null;
  const [owner, setOwner] = useState<StoryOwner | null>(null);
  /** Chưa hỏi được truyện thuộc bé nào (rớt mạng, máy chủ lỗi): không đoán, chờ người dùng bấm Thử lại. */
  const [ownerError, setOwnerError] = useState<{ storyId: number; message: string } | null>(null);
  useEffect(() => {
    if (checkId === null || owner?.storyId === checkId || ownerError?.storyId === checkId) return;
    let alive = true;
    void aiStoryCreationService.getOutline(checkId).then((r) => {
      if (!alive) return;
      // Truyện chung đã nhớ không còn (bị xoá, mất quyền): quên đi và về màn chọn bé.
      if (user && (r.status === 403 || r.status === 404) && readFamilyAiStory(user.id) === checkId) {
        writeFamilyAiStory(user.id, null);
        setResumeTarget(null);
        showToast("Truyện chung này không còn mở được.", "warn");
        return;
      }
      if (!r.success && r.status !== 403 && r.status !== 404) {
        setOwnerError({ storyId: checkId, message: r.message });
        return;
      }
      setOwner({ storyId: checkId, childId: r.success ? r.data?.childProfileId ?? null : null, familyChildIds: r.data?.familyChildProfileIds ?? undefined });
    });
    return () => { alive = false; };
  }, [checkId, owner?.storyId, ownerError?.storyId, user]);
  const target = studioTarget({ resumeStoryId: resumeTarget, chosenChildId: child?.id ?? null, cachedStoryId, owner });
  const dropStale = target.kind === "fresh" && target.dropStale;
  useEffect(() => {
    if (!dropStale || !user || !child) return;
    removeStorySession(user.id, child.id);
    setRun((n) => n + 1);
  }, [dropStale, user, child]);

  const pickKid = async () => {
    const kid = await chooseChild({ title: "Tạo truyện cho bé nào?", filter: (k) => k.status === "Active",
      onChooseGroup: familyKids.length >= 2 ? () => setChoosingFamily(true) : undefined });
    // Đổi bé thì bỏ truyện đang mở: bé mới bắt đầu từ phiên của chính bé.
    if (kid) { setKidId(kid.id); setFamilyIds(undefined); setChoosingFamily(false); setResumeTarget(null); setRun((n) => n + 1); }
  };
  // Vào trang mà chưa biết tạo cho bé nào thì mở hộp chọn bé ngay, chỉ một lần.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || resumeTarget || child || choosingFamily || familyIds?.length || familyStoryId !== null || activeKids.length < 2) return;
    asked.current = true;
    void pickKid();
  });
  const opening = <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}><div className="pane"><div className="empty">{ownerError && ownerError.storyId === checkId
    ? <><span role="alert">{ownerError.message}</span><button className="btn btn-s" onClick={() => setOwnerError(null)}>Thử lại</button></>
    : <span>Đang mở truyện…</span>}</div></div></section>;
  // Đang mở lại một truyện dở thì không cần chọn bé: dùng bé thật của truyện (backend) làm khoá lưu phiên tạm.
  if (user && resumeTarget && target.kind === "loading") return opening;
  if (user && choosingFamily) return <FamilyAudiencePicker kids={familyKids} selected={familyIds}
    onBack={() => setChoosingFamily(false)} onChooseOne={() => void pickKid()} onConfirm={ids => {
      setFamilyIds(ids); setChoosingFamily(false); setResumeTarget(null); setRun(n => n + 1);
    }} />;
  const group = resumeTarget ? (owner?.storyId === resumeTarget ? owner.familyChildIds : undefined) : familyIds;
  if (user && group?.length) return <Pipeline key={`family:${run}:${resumeTarget ?? 'new'}`} userId={user.id}
    childId={null} familyChildIds={group} resumeStoryId={resumeTarget} prefill={prefill} go={go} onOpenStory={openStory}
    asideCollapsed={asideCollapsed} onToggleAside={toggleAside} onChangeKid={() => setChoosingFamily(true)} onNew={(next = null) => {
      writeFamilyAiStory(user.id, null);
      window.history.replaceState(null, '', workspaceLocation(window.location.href, 'studio'));
      setResumeTarget(null); setPrefill(next); setFamilyIds(group.filter(id => familyKids.some(kid => kid.id === id))); setRun(n => n + 1);
    }} />;
  const resumeKid = target.kind === "resume" ? kids.find((k) => k.id === target.childId) ?? null : null;
  const sessionKid = resumeKid ?? child ?? kids[0] ?? null;
  if (user && resumeTarget && sessionKid) {
    const back = () => { removeStorySession(user.id, sessionKid.id); setResumeTarget(null); window.history.replaceState(null,'',workspaceLocation(window.location.href,'studio')); setRun((n) => n + 1); };
    return <Pipeline resumeStoryId={resumeTarget} key={`${sessionKid.id}:${run}:${resumeTarget}`} userId={user.id} childId={sessionKid.id} prefill={null} asideCollapsed={asideCollapsed} onToggleAside={toggleAside} onNew={(next = null) => { setPrefill(next); back(); }} onChangeKid={() => void pickKid()} go={go} onOpenStory={openStory} />;
  }
  if (user && !child && activeKids.length > 0) {
    return (
      <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pane"><div className="empty">
          <Frog size={100} mood="think" />
          <b className="display">Tạo truyện cho bé nào?</b>
          <span>Truyện AI được viết theo mức đọc và chính sách an toàn của từng bé.</span>
          {familyStoryId !== null && <button className="btn btn-p" style={{ marginTop: 6 }} onClick={() => openStory(familyStoryId)}>Mở tiếp truyện chung vừa làm</button>}
          <button className={familyStoryId !== null ? "btn btn-s" : "btn btn-p"} style={{ marginTop: 6 }} onClick={() => void pickKid()}>Chọn bé</button>
          {familyKids.length >= 2 && <button className="btn btn-s" onClick={() => setChoosingFamily(true)}>Tạo truyện cho nhiều bé</button>}
        </div></div>
      </section>
    );
  }
  if (!user || !child) {
    return (
      <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pane"><div className="empty"><b className="display">Chưa có hồ sơ bé</b><span>Cần có hồ sơ bé để tạo truyện.</span></div></div>
      </section>
    );
  }
  if (!role) return <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}><div className="pane"><div className="empty"><span>Đang kiểm tra quyền…</span></div></div></section>;
  if (!role.can('GenerateStory')) return (
    <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
      <div className="pane">
        <div className="empty">
          <Frog size={100} mood="think" />
          <b className="display">Bạn chưa có quyền tạo truyện AI cho {child.nickname}</b>
          <span>Chỉ người tạo hồ sơ của bé mới tạo được truyện AI cho bé.</span>
          <div className="row" style={{ justifyContent: "center", marginTop: 6 }}>
            {activeKids.length > 1 && <button className="btn btn-p" onClick={() => void pickKid()}>Chọn bé khác</button>}
            <button className="btn btn-s" onClick={() => go("children")}>Mở Hồ sơ bé</button>
            {role.can('AssignActivity') && <button className="btn btn-s" onClick={() => go("authoring")}>Làm thủ công</button>}
          </div>
        </div>
      </div>
    </section>
  );
  // Phiên tạm của bé đang được kiểm tra (hoặc vừa bị bỏ vì là truyện của bé khác): chờ rồi mới dựng Pipeline.
  if (target.kind === "loading" || dropStale) return opening;
  const reset = (next: Prefill = null) => { removeStorySession(user.id, child.id); setResumeTarget(null); window.history.replaceState(null,'',workspaceLocation(window.location.href,'studio')); setPrefill(next); setRun((n) => n + 1); };
  return <Pipeline resumeStoryId={resumeTarget} key={`${child.id}:${run}:${resumeTarget ?? 'new'}`} userId={user.id} childId={child.id} prefill={prefill} asideCollapsed={asideCollapsed} onToggleAside={toggleAside} onNew={reset} onChangeKid={() => void pickKid()} go={go} onOpenStory={openStory} />;
}
