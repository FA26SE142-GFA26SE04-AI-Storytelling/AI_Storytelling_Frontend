"use client";
import { useTabActions } from "@/app/features/story-workflow/tabActions";

import "@/app/styles/features/review/review.css";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpenText, Check, CircleAlert, ClipboardCheck, PencilLine, PenLine, RefreshCw } from "lucide-react";
import AsidePane from "@/app/components/shell/AsidePane";
import { useStoryReview } from "@/app/features/story-workflow/useStoryReview";
import { hasMissingLearning } from "@/app/features/story-workflow/storyReviewLearning";
import { useRegisterApprove } from "@/app/features/story-workflow/approveSlot";
import { countWords, type StorySelection } from "@/app/features/story-workflow/storySelection";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { formatFlagCriterion, formatFlagName, formatFlagReason } from "@/app/features/staff/moderationFlagDisplay";
import Frog from "@/app/components/brand/Frog";
import { statusBadge } from "@/app/lib/storyView";
import { isReadingOnly } from "@/app/lib/storyRules";
import { spotlight, useRiseIn, useSwap } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import { ArtifactItems, ARTIFACT_LABEL, RegenerateButton, type ArtifactKind } from "./ArtifactList";
import ListeningEditor from "./ListeningEditor";
import ListeningPanel from "./ListeningPanel";
import ProposalCard from "./ProposalCard";
import StoryHistory from "@/app/features/review/StoryHistory";
import RevisionPanel from "./RevisionPanel";
import { LessonCard, ListenButtons, listeningParts, SpokenText, StoryEditor, StoryView, useStoryListening } from "./StoryTab";
import { LearningEditor } from "./ReviewTools";
import VocabularyPanel from "./VocabularyPanel";
import AutoPublishAction from './AutoPublishAction';
import NarrationModePicker from '@/app/features/studio/NarrationModePicker';
import type { ListeningInteractionDto, NarrationMode } from '@/app/types/aiStory';
import ValidationChecks, { outdatedParts, OutdatedNotice, tabProblems, viIssues } from './ValidationChecks';
import { CreatorRevisionGuide, findingHighlightRanges, openFindingTabs, useRevisionFindings, type FindingTab } from '@/app/features/staff/CreatorFindingsPanel';
import type { CreatorPublicationStatus, ModerationFindingDto } from '@/app/types/backendContracts';

type Tab = "story" | "listening" | ArtifactKind;
const ARTIFACTS: ArtifactKind[] = ["vocabulary", "quiz"];

type Props = {
  actor?: 'parent' | 'creator';
  storyId: number;
  /** Nhóm tuổi của bé, quyết định dạng câu đố khi sửa học liệu. */
  ageBand: string;
  locked?: boolean;
  onApproved: () => void;
  /** Báo phiên bản bản thảo hiện tại mỗi khi sửa tay/áp đề xuất tạo phiên bản mới. */
  onVersionChange?: (versionId: number) => void;
  /** Lần yêu cầu sửa đang xử lý (Content Creator), để chỉ rõ phần nào cần sửa. */
  revision?: CreatorPublicationStatus | null;
};

/**
 * Cổng duyệt (Luồng 2 mục 6.6): đọc bản thảo và học liệu, chỉnh sửa theo chủ đích hoặc sửa tay,
 * sinh lại học liệu có xem trước, rồi Duyệt. Trả về 2 cột: vùng đọc và cột quyết định.
 */
export default function ReviewGate({ storyId, ageBand, onApproved, onVersionChange, actor = 'parent', locked = false, revision = null }: Props) {
  const r = useStoryReview(storyId, actor);
  const { bundle, busy, aiTask, learningFeedback, error, validation, validating, proposal } = r;
  const currentVersionId = bundle?.summary.storyVersionId;
  useEffect(() => { if (currentVersionId) onVersionChange?.(currentVersionId); }, [currentVersionId, onVersionChange]);
  const generatingLearning = learningFeedback?.tone === 'pending';
  const [tab, setTab] = useState<Tab>("story");
  const [narrationMode, setNarrationMode] = useState<NarrationMode>("standard");
  const tabActions = useTabActions();
  const canDecide = useAccessLookup()("story.review.approve").state !== "Hidden" || actor !== "parent";
  const [selection, setSelection] = useState<StorySelection | null>(null);
  const [listeningEdit, setListeningEdit] = useState<{ item: ListeningInteractionDto; versionId: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<ArtifactKind | null>(null);
  const docRef = useSwap<HTMLDivElement>(tab);
  const sideRef = useRiseIn<HTMLDivElement>(".sec", [bundle ? 1 : 0], { delay: 35, distance: 10 });

  const content = bundle?.story.content ?? "";
  const story = bundle?.story;
  const parts = useMemo(() => (story ? listeningParts(story) : []), [story]);
  const listen = useStoryListening(storyId, parts, currentVersionId, tab === "story" && !editing);
  const readingPart = listen.speaking || listen.loading ? listen.at : null;
  useEffect(() => {
    if (readingPart !== null) docRef.current?.querySelector(".reading")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [readingPart, docRef]);
  const findings = useRevisionFindings(storyId, !!revision && (revision.findingCount ?? 0) > 0);
  const findingNotes = useMemo(() => findingHighlightRanges(content, findings), [content, findings]);
  const flagged = openFindingTabs(findings);
  // Mở đúng tab (đợi vẽ xong), cuộn tới chỗ cần sửa rồi nháy sáng: chỗ đó có thể đang hiện sẵn, chỉ cuộn thì trông như nút hỏng.
  const showFinding = (target: FindingTab, finding: ModerationFindingDto) => {
    setTab(target);
    const inText = finding.partType === 'scene_text';
    const starts = inText ? findingHighlightRanges(content, [finding]).map(range => range.start) : [];
    if (inText && editing) { showToast('Bạn đang tự sửa truyện. Hãy lưu hoặc huỷ bản sửa để xem đoạn được đánh dấu.', 'info'); return; }
    if (inText && !starts.length) showToast('Không còn thấy đoạn này trong bản thảo, có thể bạn đã sửa rồi. Bấm “Xem và phản hồi” để xem nội dung cũ.', 'info');
    requestAnimationFrame(() => {
      const spots = [...(docRef.current?.querySelectorAll<HTMLElement>('.story-text p[data-start]') ?? [])]
        .filter(p => starts.some(at => at >= Number(p.dataset.start) && at < Number(p.dataset.start) + (p.textContent?.length ?? 0)));
      if (spots.length) { spots[0].scrollIntoView({ block: 'center' }); spots.forEach(spotlight); return; }
      docRef.current?.scrollTo({ top: 0 });
      const sheet = docRef.current?.querySelector<HTMLElement>('.sheet');
      if (!inText && sheet) spotlight(sheet);
    });
  };
  // Lý do chưa duyệt được; tính trước khi return sớm vì hook đăng ký duyệt phải chạy ở mọi lần render.
  const approveBlock = !bundle ? "Đang tải bản thảo…"
    : locked ? "Truyện đang bị khóa, không thể chỉnh sửa hoặc xác nhận."
    : !canDecide ? "Quản trị viên đã tắt quyền duyệt truyện của bạn."
    : proposal ? "Hãy áp dụng hoặc bỏ đề xuất của AI trước khi duyệt."
    : editing || listeningEdit ? "Hãy lưu hoặc huỷ bản sửa tay trước khi duyệt."
    : hasMissingLearning(bundle) ? "Còn thiếu học liệu cho bản thảo này."
    : bundle.listening?.required && !bundle.listening.reviewed ? "Hãy xem và xác nhận các tương tác khi nghe (tab \"Khi nghe\") trước khi duyệt."
    : !(actor === 'creator' ? bundle.summary.canConfirmContent : bundle.summary.canApprove) ? "Bạn chưa thể duyệt truyện này."
    : validation && !validating && !(actor === 'creator' ? validation.canConfirmContent : validation.canApprove) ? "Nội dung chưa đạt phần Kiểm tra nội dung."
    : null;
  // Trong Studio, nút duyệt nằm trên thanh tiến trình (cạnh nút huỷ); ở màn "Duyệt nội dung" thì tự vẽ trong cột phải.
  const approveInBar = useRegisterApprove({
    label: actor === 'creator' ? 'Xác nhận nội dung và tạo media' : 'Duyệt và tạo minh hoạ',
    disabled: busy || locked || approveBlock !== null,
    reason: approveBlock,
    run: () => void r.approve(onApproved, narrationMode),
  });
  // Nội dung đổi (áp dụng đề xuất, sửa tay) thì vị trí cũ không còn đúng.
  useEffect(() => { setSelection(null); }, [content]);

  if (!bundle || !story) {
    return (
      <>
        <div className="review-doc"><div className="empty">{error
          ? <><CircleAlert style={{ color: "var(--danger)" }} /><b className="display">Không tải được bản thảo</b><span>{error}</span><button className="btn btn-s" onClick={() => void r.refresh()}>Thử lại</button></>
          : <><Frog size={90} mood="think" /><span>Đang tải bản thảo…</span></>}</div></div>
        <div className="pane" />
      </>
    );
  }

  const { summary } = bundle;
  const items: Record<ArtifactKind, unknown[]> = { vocabulary: bundle.vocabulary.items, quiz: bundle.quiz.items };
  const listening = bundle.listening;
  const missing = hasMissingLearning(bundle);
  // Truyện "Chỉ để đọc" không có từ vựng / câu đố (backend từ chối mọi thao tác học liệu).
  const learning = !isReadingOnly(summary.outputMode);
  const artifacts = learning ? ARTIFACTS : [];
  const canEdit = !locked && summary.canEdit && !proposal && !editing;
  const outdated = (list: { needsReview?: boolean }[]) => learning ? list.filter((item) => item.needsReview).length : 0;
  const outdatedCounts = { vocabulary: outdated(bundle.vocabulary.items), quiz: outdated(bundle.quiz.items) };
  const problems = tabProblems(validation, outdatedCounts);
  const goToOutdated = (target: FindingTab) => {
    setTab(target);
    requestAnimationFrame(() => {
      const spot = docRef.current?.querySelector<HTMLElement>('.li-type.bad');
      if (spot) { spot.scrollIntoView({ block: 'center' }); spotlight(spot); }
    });
  };
  const [tone, statusLabel] = statusBadge(summary.storyStatus);

  const tabButton = (t: Tab, label: string, n?: number) => {
    const problem = problems[t];
    return (
      <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
        {label}{n !== undefined && <span className={`pill ${n > 0 ? "draft" : "wait"}`}>{n}</span>}
        {flagged.has(t) && <span className="pill flag">Cần sửa</span>}
        {problem && <span className={`pill ${problem.tone}`} title={problem.why}>{problem.label}</span>}
      </button>
    );
  };

  return (
    <>
      <div className="review-doc gate">
        <div className="gate-tabs">
          {tabButton("story", "Truyện")}
          <StoryHistory actor={actor} storyId={storyId}/>
          {artifacts.map((k) => tabButton(k, ARTIFACT_LABEL[k], items[k].length))}
          {listening?.required && tabButton("listening", "Khi nghe", listening.items.length)}
          {tabActions && <div className="tab-actions">{tabActions}</div>}
        </div>

        {!locked && summary.canEdit && <OutdatedNotice parts={outdatedParts(listening, outdatedCounts)} tab={tab} onGo={goToOutdated} />}

        <div ref={docRef} className="gate-body">
          {aiTask && <div className="ai-wait" role="status"><Frog size={44} mood="think" /><span>{aiTask}</span></div>}
          {proposal && !aiTask && (
            <ProposalCard proposal={proposal} busy={busy}
              onApply={() => { void r.decideProposal(true); }}
              onDiscard={() => { void r.decideProposal(false); }} />
          )}

          {tab === "story" ? (
            <article className="sheet">
              <div className="row">
                <span className={`pill ${tone}`}>{statusLabel}</span>
                <span className="pill ai">Do AI tạo</span>
                {!learning && <span className="pill draft">Chỉ đọc/nghe</span>}
                <span className="row" style={{ marginLeft: "auto", gap: 6 }}><span className="pill draft">Bản #{summary.storyVersionId}</span><span className="pill draft">{countWords(content)} từ</span></span>
              </div>
              {editing ? (
                <StoryEditor key={story.versionId} story={story} actor={actor} assistanceRevisionToken={summary.assistanceRevisionToken} busy={busy} onCancel={() => setEditing(false)}
                  onSave={(draft) => { void r.saveStory(draft, () => setEditing(false)); }} />
              ) : (
                <>
                  <div className={`row sheet-h${listen.at !== null ? " stick" : ""}`}>
                    <h2 className={`display grow${readingPart === 0 ? " reading" : ""}`}><SpokenText text={story.title} at={readingPart === 0 ? listen.charIndex : null} /></h2>
                    <ListenButtons {...listen} />
                    {!locked && summary.canEdit && (
                      <button className="btn btn-s" disabled={busy || !canEdit} onClick={() => { setSelection(null); setEditing(true); }}>
                        <PenLine className="ic" />Tự sửa truyện
                      </button>
                    )}
                  </div>
                  {actor === "parent" && (story.safetyWarnings?.length ?? 0) > 0 && (
                    <aside className="safety-advisory" aria-label="Lưu ý an toàn (tham khảo)">
                      <div className="safety-advisory-h">
                        <AlertTriangle className="ic" aria-hidden />
                        <b>Lưu ý an toàn (tham khảo)</b>
                      </div>
                      <p className="sub">Cảnh báo này chỉ để tham khảo, không chặn chỉnh sửa hay duyệt truyện.</p>
                      <ul className="safety-advisory-list">
                        {story.safetyWarnings!.map((w, idx) => {
                          const location = formatFlagName(w.name, w.kind);
                          const criterion = formatFlagCriterion(w.category);
                          const reason = w.reason?.trim() ? formatFlagReason(w.reason) : "Bạn hãy đọc kỹ đoạn này để chắc chắn phù hợp với bé.";
                          return (
                            <li key={`${w.kind}-${w.name}-${idx}`}>
                              <div className="row safety-advisory-meta">
                                <b>{location}</b>
                                {criterion && <span className="pill wait">{criterion}</span>}
                              </div>
                              <p className="safety-advisory-reason">{reason}</p>
                            </li>
                          );
                        })}
                      </ul>
                    </aside>
                  )}
                  <StoryView story={story} selection={selection} selectable={canEdit} showSafetyWarnings={actor === "parent"} notes={findingNotes} readingIndex={readingPart === null ? null : readingPart - 1} readingChar={listen.charIndex} onSelect={setSelection} />
                  <LessonCard message={story.lessonMessage} lesson={story.lesson} reading={readingPart === parts.length - 1} readingChar={listen.charIndex} />
                </>
              )}
            </article>
          ) : tab === "listening" ? (
            listening && <ListeningPanel listening={listening} busy={busy || locked || !!proposal || editing} canConfirm={!locked && !!(summary.canEdit || summary.canApprove || summary.canConfirmContent)}
              onEdit={canEdit ? item => setListeningEdit({ item, versionId: listening.versionId }) : undefined} canRegenerate={!locked && summary.canEdit} onConfirm={() => void r.confirmListening()} onRegenerate={(t, age) => void r.regenerateListening(t, age)} />
          ) : tab === "vocabulary" && learning && !locked && summary.canEdit ? (
            <VocabularyPanel key={bundle.vocabulary.versionId} items={bundle.vocabulary.items} content={content}
              disabled={!canEdit || busy} busy={busy} error={error} save={r.saveVocabulary}
              regenerate={() => void r.regenerateArtifact("vocabulary")} regeneration={bundle.vocabulary.regeneration} />
          ) : (
            <article className="sheet">
              <div className="row">
                <h3 className="display grow" style={{ margin: 0 }}>{ARTIFACT_LABEL[tab]}</h3>
                {!locked && summary.canEdit && learning && (
                  <button className="btn btn-s" disabled={busy || !canEdit} onClick={() => setDialog(tab)}><PencilLine className="ic" />Tự sửa</button>
                )}
                {!locked && summary.canEdit && items[tab].length > 0 && (
                  <RegenerateButton label="Sinh lại bằng AI" counter={bundle[tab].regeneration} disabled={busy || !!proposal || editing}
                    onClick={() => { void r.regenerateArtifact(tab); }} />
                )}
              </div>
              <ArtifactItems kind={tab} items={items[tab]} content={content} />
            </article>
          )}
        </div>
      </div>

      <AsidePane title="Duyệt truyện" icon={ClipboardCheck} bodyRef={sideRef}>
          {revision && <CreatorRevisionGuide storyId={storyId} publication={revision} findings={findings} onShow={showFinding} onChanged={onApproved} />}
          <div className="sec">
            <div className="sec-h">Gói duyệt</div>
            <button className="ck ck-link" onClick={() => setTab("story")}>
              <span className="st ok"><BookOpenText /></span>Truyện<small>{countWords(content)} từ{summary.readabilityFkgl !== null && ` · FKGL ${summary.readabilityFkgl.toFixed(1)}`}</small>
            </button>
            {!learning && <span className="pill draft" style={{ width: "fit-content" }}>Chỉ đọc/nghe: không có học liệu hoặc tương tác lúc nghe</span>}
            {artifacts.map((k) => (
              <button key={k} className="ck ck-link" onClick={() => setTab(k)}>
                <span className={`st ${items[k].length > 0 ? "ok" : "warn"}`}>{items[k].length > 0 ? <Check /> : <CircleAlert />}</span>
                {ARTIFACT_LABEL[k]}<small>{items[k].length > 0 ? `${items[k].length} mục` : "Chưa có"}</small>
              </button>
            ))}
            {listening?.required && (
              <button className="ck ck-link" onClick={() => setTab("listening")}>
                <span className={`st ${listening.reviewed ? "ok" : "warn"}`}>{listening.reviewed ? <Check /> : <CircleAlert />}</span>
                Khi nghe<small>{listening.reviewed ? "Đã xác nhận" : `${listening.items.length} tương tác · chờ xác nhận`}</small>
              </button>
            )}
          </div>

          {!locked && summary.canEdit && tab === "story" && (
            <RevisionPanel selection={selection} disabled={busy || !canEdit}
              onSubmit={(instruction) => { if (selection) void r.reviseStory(selection, instruction); }} />
          )}

          {error && !dialog && <div className="notice err" role="status">{viIssues(error)}</div>}
          {validation && <ValidationChecks validation={validation} />}

          <div className="sec">
            <div className="sec-h">Quyết định</div>
            <NarrationModePicker value={narrationMode} disabled={busy || locked} onChange={setNarrationMode} />
            {actor==='parent'&&canDecide&&<AutoPublishAction key={storyId} storyId={storyId} disabled={busy||locked||!!proposal||editing||!summary.canApprove} onApproved={onApproved}/>}
            {!locked && summary.canEdit && learning && <button className="btn btn-s btn-c" disabled={busy || !!proposal || editing} onClick={() => setDialog(tab === "quiz" ? "quiz" : "vocabulary")}><PencilLine className="ic" />Sửa học liệu</button>}
            {!locked && missing && (
              <button className="btn btn-s btn-c" disabled={busy || !summary.canEdit || !!proposal}
                aria-busy={generatingLearning} onClick={() => void r.generateMissingLearning()}>
                <RefreshCw className={generatingLearning ? 'ic spin' : 'ic'} aria-hidden="true" />
                {generatingLearning ? learningFeedback?.message : 'Tạo học liệu còn thiếu'}
              </button>
            )}
            <div role="status" data-inline-notice>
              {learningFeedback && (
                <p className={generatingLearning ? 'sr-only' : `notice ${learningFeedback.tone}`}>
                  {viIssues(learningFeedback.message)}
                </p>
              )}
            </div>
            {!approveInBar && (
              <button className="btn btn-ok btn-c" disabled={busy || locked || approveBlock !== null} title={approveBlock ?? undefined} onClick={() => void r.approve(onApproved, narrationMode)}>
                <Check className="ic" />{actor === 'creator' ? 'Xác nhận nội dung và tạo media' : 'Duyệt và tạo minh hoạ'}
              </button>
            )}
            <p className="hint">
              {approveBlock ?? (approveInBar ? "Bấm dấu ✓ trên thanh tiến trình để duyệt. " : "") + (actor === 'creator' ? 'Xác nhận nội dung để chuẩn bị media. Gửi duyệt công khai là bước riêng sau khi sẵn sàng.' : 'Sau khi duyệt, hệ thống vẽ tranh và tạo giọng đọc. Bé thấy truyện khi mọi thứ sẵn sàng.')}
            </p>
          </div>
          {listeningEdit && listening && (
            <ListeningEditor item={listeningEdit.item} versionId={listeningEdit.versionId} review={r}
              locked={!canEdit || listening.versionId !== listeningEdit.versionId} onClose={() => setListeningEdit(null)} />
          )}
          {dialog && <LearningEditor r={r} ageBand={ageBand} initialTab={dialog} onClose={() => setDialog(null)} />}
      </AsidePane>
    </>
  );
}
