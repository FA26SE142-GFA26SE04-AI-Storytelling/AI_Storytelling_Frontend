"use client";
import { useTabActions } from "@/app/features/story-workflow/tabActions";

import "@/app/styles/features/review/review.css";
import { useEffect, useState } from "react";
import { AlertTriangle, BookOpenText, Check, CircleAlert, ClipboardCheck, PencilLine, PenLine, RefreshCw, WandSparkles } from "lucide-react";
import AsidePane from "@/app/components/shell/AsidePane";
import { useStoryReview } from "@/app/features/story-workflow/useStoryReview";
import { hasMissingLearning } from "@/app/features/story-workflow/storyReviewLearning";
import { useRegisterApprove } from "@/app/features/story-workflow/approveSlot";
import { countWords, normalizeSelection, type StorySelection } from "@/app/features/story-workflow/storySelection";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { formatFlagCriterion, formatFlagName, formatFlagReason } from "@/app/features/staff/moderationFlagDisplay";
import Frog from "@/app/components/brand/Frog";
import { statusBadge } from "@/app/lib/storyView";
import { isReadingOnly } from "@/app/lib/storyRules";
import { useRiseIn, useSwap } from "@/app/lib/motion";
import { ArtifactItems, ARTIFACT_LABEL, type ArtifactKind } from "./ArtifactList";
import ListeningPanel from "./ListeningPanel";
import ProposalCard from "./ProposalCard";
import RevisionPanel from "./RevisionPanel";
import { StoryEditor, StoryView } from "./StoryTab";
import { LearningEditor } from "./ReviewTools";
import AutoPublishAction from './AutoPublishAction';
import NarrationModePicker from '@/app/features/studio/NarrationModePicker';
import type { NarrationMode } from '@/app/types/aiStory';

type Tab = "story" | "listening" | ArtifactKind;
/** Lý do chưa duyệt được do backend trả về bằng tiếng Anh, nối bằng " • ": dịch các câu đã biết, câu lạ giữ nguyên. */
const ISSUE_VI: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Quiz needs at least 3 valid questions/, () => 'Câu hỏi đọc hiểu cần ít nhất 3 câu hợp lệ, có đủ mọi loại câu hỏi và đáp án đúng.'],
  [/^Listening interactions must be confirmed/, () => 'Cần xác nhận các tương tác khi nghe.'],
  [/^Listening interactions must match the plan/, () => 'Các tương tác khi nghe chưa khớp kế hoạch, hãy tạo lại loại bị lỗi thời.'],
  [/^Vocabulary needs at least 5 unique.*(current: (d+))/, (m) => `Từ vựng cần ít nhất 5 từ không trùng và đều xuất hiện trong truyện (hiện có ${m[1]}).`],
  [/^Artifacts must be bound to the current story version/, () => 'Học liệu chưa gắn với bản truyện hiện tại.'],
  [/^READABILITY_POLICY_CHANGED$/, () => 'Tiêu chí độ dễ đọc vừa thay đổi. Hãy tải lại trang rồi kiểm tra lại.'],
  [/^SAFETY_MODERATION_REQUIRED$/, () => 'Truyện đang chờ kiểm duyệt an toàn. Đợi kiểm duyệt viên xử lý xong rồi kiểm tra lại.'],
];
/** Tên bước kiểm tra trước khi duyệt (backend trả mã) đổi sang tiếng Việt. */
const CHECK_VI: Record<string, string> = {
  story_exists: 'Truyện tồn tại', story_complete: 'Đủ tiêu đề, nội dung, bài học', creator_audience_policy: 'Phù hợp độc giả',
  readability_context_current: 'Tiêu chí độ dễ đọc', readability_valid: 'Độ dễ đọc', safety_passed: 'An toàn',
  profile_decision_resolved: 'Phù hợp hồ sơ bé', vocabulary_valid: 'Từ vựng', quiz_valid: 'Câu hỏi đọc hiểu',
  artifact_bindings_valid: 'Học liệu khớp bản truyện', listening_valid: 'Tương tác khi nghe', listening_reviewed: 'Xác nhận tương tác khi nghe',
  review_complete: 'Hoàn tất duyệt',
};
const viIssues = (text: string) => text.split(' • ').map((s) => { for (const [re, fn] of ISSUE_VI) { const m = s.match(re); if (m) return fn(m); } return s; }).join(' • ');
const ARTIFACTS: ArtifactKind[] = ["vocabulary", "quiz"];

type Props = {
  actor?: 'parent' | 'creator';
  storyId: number;
  /** Nhóm tuổi của bé, quyết định dạng câu đố khi sửa học liệu. */
  ageBand: string;
  locked?: boolean;
  onApproved: () => void;
};

/**
 * Cổng duyệt (Luồng 2 mục 6.6): đọc bản thảo và học liệu, chỉnh sửa theo chủ đích hoặc sửa tay,
 * sinh lại học liệu có xem trước, rồi Duyệt. Trả về 2 cột: vùng đọc và cột quyết định.
 */
export default function ReviewGate({ storyId, ageBand, onApproved, actor = 'parent', locked = false }: Props) {
  const r = useStoryReview(storyId, actor);
  const { bundle, busy, aiTask, learningFeedback, error, validation, proposal } = r;
  const generatingLearning = learningFeedback?.tone === 'pending';
  const [tab, setTab] = useState<Tab>("story");
  const [narrationMode, setNarrationMode] = useState<NarrationMode>("standard");
  const tabActions = useTabActions();
  const canDecide = useAccessLookup()("story.review.approve").state !== "Hidden" || actor !== "parent";
  const [selection, setSelection] = useState<StorySelection | null>(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"learning" | null>(null);
  const docRef = useSwap<HTMLDivElement>(tab);
  const sideRef = useRiseIn<HTMLDivElement>(".sec", [bundle ? 1 : 0], { delay: 35, distance: 10 });

  const content = bundle?.story.content ?? "";
  // Lý do chưa duyệt được; tính trước khi return sớm vì hook đăng ký duyệt phải chạy ở mọi lần render.
  const approveBlock = !bundle ? "Đang tải bản thảo…"
    : locked ? "Truyện đang bị khóa, không thể chỉnh sửa hoặc xác nhận."
    : !canDecide ? "Quản trị viên đã tắt quyền duyệt truyện của bạn."
    : proposal ? "Hãy áp dụng hoặc bỏ đề xuất của AI trước khi duyệt."
    : editing ? "Hãy lưu hoặc huỷ bản sửa tay trước khi duyệt."
    : hasMissingLearning(bundle) ? "Còn thiếu học liệu cho bản thảo này."
    : bundle.listening?.required && !bundle.listening.reviewed ? "Hãy xem và xác nhận các tương tác khi nghe (tab \"Khi nghe\") trước khi duyệt."
    : !(actor === 'creator' ? bundle.summary.canConfirmContent : bundle.summary.canApprove) ? "Bạn chưa thể duyệt truyện này."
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

  if (!bundle) {
    return (
      <>
        <div className="review-doc"><div className="empty">{error
          ? <><CircleAlert style={{ color: "var(--danger)" }} /><b className="display">Không tải được bản thảo</b><span>{error}</span><button className="btn btn-s" onClick={() => void r.refresh()}>Thử lại</button></>
          : <><Frog size={90} mood="think" /><span>Đang tải bản thảo…</span></>}</div></div>
        <div className="pane" />
      </>
    );
  }

  const { summary, story } = bundle;
  const items: Record<ArtifactKind, unknown[]> = { vocabulary: bundle.vocabulary.items, quiz: bundle.quiz.items };
  const listening = bundle.listening;
  const missing = hasMissingLearning(bundle);
  // Truyện "Chỉ để đọc" không có từ vựng / câu đố (backend từ chối mọi thao tác học liệu).
  const learning = !isReadingOnly(summary.outputMode);
  const artifacts = learning ? ARTIFACTS : [];
  const canEdit = !locked && summary.canEdit && !proposal && !editing;
  const whole = normalizeSelection(content, 0, content.length);
  const wholeStory = !!selection && !!whole && selection.start === whole.start && selection.endExclusive === whole.endExclusive;
  const [tone, statusLabel] = statusBadge(summary.storyStatus);

  const tabButton = (t: Tab, label: string, n?: number) => (
    <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
      {label}{n !== undefined && <span className={`pill ${n > 0 ? "draft" : "wait"}`}>{n}</span>}
    </button>
  );

  return (
    <>
      <div className="review-doc gate">
        <div className="gate-tabs">
          {tabButton("story", "Truyện")}
          {artifacts.map((k) => tabButton(k, ARTIFACT_LABEL[k], items[k].length))}
          {listening?.required && tabButton("listening", "Khi nghe", listening.items.length)}
          {tabActions && <div className="tab-actions">{tabActions}</div>}
        </div>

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
                  <h2 className="display">{story.title}</h2>
                  <p style={{ margin: 0 }}><b>Bài học:</b> {story.lesson || "—"}</p>
                  {actor === "parent" && (story.safetyWarnings?.length ?? 0) > 0 && (
                    <aside className="safety-advisory" aria-label="Lưu ý an toàn (tham khảo)">
                      <div className="safety-advisory-h">
                        <AlertTriangle className="ic" aria-hidden />
                        <b>Lưu ý an toàn (tham khảo)</b>
                      </div>
                      <p className="sub">Một số phần dưới đây được đánh dấu để bạn cân nhắc thêm trước khi duyệt cho bé. Cảnh báo này chỉ để tham khảo và không chặn bạn chỉnh sửa hay duyệt truyện.</p>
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
                  <StoryView story={story} selection={selection} selectable={canEdit} showSafetyWarnings={actor === "parent"} onSelect={setSelection} />
                </>
              )}
            </article>
          ) : tab === "listening" ? (
            listening && <ListeningPanel listening={listening} busy={busy || locked || !!proposal || editing} canConfirm={!locked && !!(summary.canEdit || summary.canApprove || summary.canConfirmContent)}
              canRegenerate={!locked && summary.canEdit} onConfirm={() => void r.confirmListening()} onRegenerate={(t, age) => void r.regenerateListening(t, age)} />
          ) : (
            <article className="sheet">
              <div className="row">
                <h3 className="display grow" style={{ margin: 0 }}>{ARTIFACT_LABEL[tab]}</h3>
                {!locked && summary.canEdit && items[tab].length > 0 && (
                  <button className="btn btn-s" disabled={busy || !!proposal || editing} onClick={() => { void r.regenerateArtifact(tab); }}>
                    <WandSparkles className="ic" />Sinh lại bằng AI
                  </button>
                )}
              </div>
              <ArtifactItems kind={tab} items={items[tab]} />
            </article>
          )}
        </div>
      </div>

      <AsidePane title="Duyệt truyện" icon={ClipboardCheck} bodyRef={sideRef}>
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
            {validation?.checks.map((c) => (
              <div key={c.name} className="ck"><span className={`st ${c.passed ? "ok" : "warn"}`}>{c.passed ? <Check /> : <CircleAlert />}</span>{CHECK_VI[c.name] ?? c.name}<small>{c.name === 'readability_valid' ? '' : c.message ?? ""}</small></div>
            ))}
          </div>

          {!locked && summary.canEdit && tab === "story" && (
            <>
              <RevisionPanel selection={selection} wholeStory={wholeStory} disabled={busy || !canEdit}
                onSelectAll={() => setSelection(whole)} onClear={() => setSelection(null)}
                onSubmit={(instruction) => { if (selection) void r.reviseStory(selection, instruction); }} />
              <div className="sec">
                <button className="btn btn-s btn-c" disabled={busy || !canEdit} onClick={() => { setSelection(null); setEditing(true); }}>
                  <PenLine className="ic" />Tự sửa bản thảo
                </button>
              </div>
            </>
          )}

          {error && !dialog && <div className="notice err" role="status">{viIssues(error)}</div>}

          <div className="sec">
            <div className="sec-h">Quyết định</div>
            <NarrationModePicker value={narrationMode} disabled={busy || locked} onChange={setNarrationMode} />
            {actor==='parent'&&canDecide&&<AutoPublishAction key={storyId} storyId={storyId} disabled={busy||locked||!!proposal||editing||!summary.canApprove} onApproved={onApproved}/>}
            {!locked && summary.canEdit && learning && <button className="btn btn-s btn-c" disabled={busy || !!proposal || editing} onClick={() => setDialog("learning")}><PencilLine className="ic" />Sửa học liệu</button>}
            {!locked && missing && (
              <button className="btn btn-s btn-c" disabled={busy || !summary.canEdit || !!proposal}
                aria-busy={generatingLearning} onClick={() => void r.generateMissingLearning()}>
                <RefreshCw className={generatingLearning ? 'ic spin' : 'ic'} aria-hidden="true" />
                {generatingLearning ? 'Đang tạo học liệu…' : 'Tạo học liệu còn thiếu'}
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
              <button className="btn btn-ok btn-c" disabled={busy || locked || approveBlock !== null} onClick={() => void r.approve(onApproved, narrationMode)}>
                <Check className="ic" />{actor === 'creator' ? 'Xác nhận nội dung và tạo media' : 'Duyệt và tạo minh hoạ'}
              </button>
            )}
            <p className="hint">
              {approveBlock ?? (approveInBar ? "Bấm dấu ✓ trên thanh tiến trình để duyệt. " : "") + (actor === 'creator' ? 'Xác nhận nội dung để chuẩn bị media. Gửi duyệt công khai là bước riêng sau khi sẵn sàng.' : 'Sau khi duyệt, hệ thống vẽ tranh và tạo giọng đọc. Bé thấy truyện khi mọi thứ sẵn sàng.')}
            </p>
          </div>
          {dialog === "learning" && <LearningEditor r={r} ageBand={ageBand} onClose={() => setDialog(null)} />}
      </AsidePane>
    </>
  );
}
