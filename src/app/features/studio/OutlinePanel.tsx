"use client";

import { useEffect, useState } from "react";
import { Check, Flag, Flower2, Footprints, RefreshCw, Save, type LucideIcon } from "lucide-react";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import { useRegisterApprove } from "@/app/features/story-workflow/approveSlot";
import { TopUpButton } from "@/app/features/story-workflow/CreditFailureActions";
import { failureSourceNote, outlineEditNote, useRetryLock, useStoryAiBudget } from "@/app/features/story-workflow/useStoryAiBudget";
import type { ErrorSource, OutlineProgressDto, OutlineVersionDto, RegenerationCounter } from "@/app/types/aiStory";
import { regenerationMessage } from "@/app/lib/storyRules";
import { generationFailureMessage } from "@/app/features/story-workflow/storyGenerationFlow";
import OutlineHistory from './OutlineHistory';

type BeatKey = "opening" | "development" | "ending";
const BEATS: [BeatKey, string, string, LucideIcon][] = [
  ["opening", "Mở đầu", "nhân vật, bối cảnh", Flag],
  ["development", "Diễn biến", "thử thách và cao trào", Footprints],
  ["ending", "Kết thúc", "cách giải quyết và bài học", Flower2],
];

type Props = {
  storyId: number;
  version: OutlineVersionDto | null;
  /** Số lần viết lại dàn ý còn lại của truyện; hết thì khoá nút. */
  regeneration?: RegenerationCounter | null;
  /** Mã lỗi của lần viết lại dàn ý gần nhất (nếu job nền thất bại). */
  lastErrorCode?: string | null;
  lastErrorSource?: ErrorSource | null;
  editable: boolean;
  /** Dàn ý đã duyệt được mở lại vì phần người dùng sửa làm nội dung bị chặn: phải sửa rồi mới duyệt lại được. */
  reopened?: boolean;
  /** Tab dàn ý đang được xem. Panel vẫn được dựng khi ẩn để nút duyệt trên thanh tiến trình không biến mất. */
  visible: boolean;
  onReveal: () => void;
  onApproved: () => void;
  onChanged: () => void;
  onRegenerated?: (progress: OutlineProgressDto) => void;
  /** Vừa dùng thêm 1 lượt cho truyện này. */
  onToppedUp?: () => void;
};

const createOperationKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function OutlinePanel({ storyId, version, regeneration, lastErrorCode, lastErrorSource, editable, reopened = false, visible, onReveal, onApproved, onChanged, onRegenerated, onToppedUp }: Props) {
  const [draft, setDraft] = useState({ title: "", opening: "", development: "", ending: "" });
  const [busyAction, setBusyAction] = useState<"save" | "regenerate" | "approve" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = busyAction !== null;
  const { budget, refresh: refreshBudget } = useStoryAiBudget(storyId, editable && version !== null);
  const retryLock = useRetryLock(budget);
  const sourceNote = failureSourceNote(lastErrorSource, budget);

  useEffect(() => {
    if (version) {
      setDraft({ title: version.title, opening: version.opening, development: version.development, ending: version.ending });
    }
  }, [version]);

  const dirty = !!version && (draft.title !== version.title || draft.opening !== version.opening || draft.development !== version.development || draft.ending !== version.ending);
  const incomplete = BEATS.some(([k]) => !draft[k].trim()) || !draft.title.trim();
  const blockReason = incomplete ? "Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc."
    : reopened && !dirty ? "Hãy sửa phần chưa phù hợp trước khi duyệt lại." : null;
  const run = async <T,>(
    action: "save" | "regenerate" | "approve",
    fn: () => Promise<{ success: boolean; message: string; data?: T | null }>,
    after: (data?: T | null) => void,
  ) => {
    if (busy) return;
    setBusyAction(action);
    setErr(null);
    try {
      const r = await fn();
      if (!r.success) {
        setErr(regenerationMessage(r.message));
        refreshBudget();
      }
      else after(r.data);
    } catch {
      setErr("Không thể gửi yêu cầu. Vui lòng thử lại.");
    } finally {
      setBusyAction(null);
    }
  };

  const approve = () => {
    if (!version) return;
    void run("approve", async () => {
      if (dirty) {
        const saved = await api.editOutline(storyId, version.versionNo, draft);
        if (!saved.success || !saved.data) return { success: false, message: saved.message, data: null };
        const approved = await api.approveOutline(storyId, saved.data.versionNo, { approvalKey: createOperationKey() });
        // Đã lưu thành bản mới nhưng chưa duyệt được: tải bản mới để lần bấm sau không sửa trên bản cũ.
        if (!approved.success) onChanged();
        return approved;
      }
      return api.approveOutline(storyId, version.versionNo, { approvalKey: createOperationKey() });
    }, () => onApproved());
  };

  // Nút duyệt nằm trên thanh tiến trình. Đang xem tab khác thì bấm sẽ đưa về tab dàn ý để xem trước khi duyệt.
  const approveInBar = useRegisterApprove(editable && version ? {
    label: visible ? "Duyệt dàn ý và viết truyện" : reopened ? "Sửa dàn ý" : "Xem dàn ý để duyệt",
    disabled: visible ? busy || blockReason !== null : false,
    reason: visible ? blockReason : null,
    run: () => (visible ? approve() : onReveal()),
  } : null);

  if (!version) return <div className="pb"><p className="sub">Dàn ý sẽ xuất hiện ở đây khi AI viết xong.</p></div>;

  const save = () => run("save", () => api.editOutline(storyId, version.versionNo, draft), () => onChanged());
  const regenerate = () => run(
    "regenerate",
    () => api.regenerateOutline(storyId, version.versionNo, { operationKey: createOperationKey() }),
    (data) => (onRegenerated && data ? onRegenerated(data) : onChanged()),
  );

  return (
    <div className="pb">
      <div className="row"><span className="pill ai">Dàn ý bản {version.versionNo}</span>{dirty && <span className="pill wait">Chưa lưu</span>}</div>
      <label className="field"><span className="lbl">Tiêu đề</span>
        <input className="inp display" style={{ fontSize: "var(--fs-md)", fontWeight: 700 }} disabled={!editable || busy} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <div className="beats">
        {BEATS.map(([k, label, hint, Icon]) => (
          <div key={k} className={`beat${k === "ending" ? " end" : ""}`}>
            <span className="dot"><Icon /></span>
            <label className="field"><span className="lbl">{label}</span>
              <textarea className="inp" rows={3} placeholder={`Viết về ${hint}`} disabled={!editable || busy} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>
          </div>
        ))}
      </div>
      <OutlineHistory key={storyId} storyId={storyId}/>
      {err && <div className="notice err" role="alert">{err}</div>}
      {!err && lastErrorCode && <div className="notice err" role="alert">{generationFailureMessage(lastErrorCode, lastErrorSource)}{sourceNote && <> {sourceNote}</>}</div>}
      {editable && reopened && <div className="notice err" role="alert" data-inline-notice>{outlineEditNote(budget)}</div>}
      {editable && retryLock && <div className="notice warn" role="status" data-inline-notice>{retryLock}</div>}
      {editable && incomplete && <div className="notice warn">Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc.</div>}
      {editable && (
        <>
          <div className="row">
            {dirty && <button type="button" className="btn btn-p grow btn-c" disabled={busy} onClick={() => void save()}><Save className="ic" />{busyAction === "save" ? "Đang lưu…" : "Lưu chỉnh sửa"}</button>}
            {budget?.exhausted ? <TopUpButton storyId={storyId} className="grow btn-c" disabled={busy} onDone={() => { refreshBudget(); onToppedUp?.(); }} /> : !reopened && <button type="button" className="btn btn-s grow btn-c" disabled={busy || retryLock !== null || regeneration?.remaining === 0}
              title={regeneration ? `Còn ${regeneration.remaining}/${regeneration.limit} lần viết lại miễn phí` : undefined}
              onClick={() => void regenerate()}>
              <RefreshCw className="ic" />
              {busyAction === "regenerate"
                ? "Đang gửi yêu cầu…"
                : regeneration
                  ? `Viết lại (còn ${regeneration.remaining})`
                  : "Viết lại"}
            </button>}
          </div>
          {approveInBar
            ? <p className="hint">Hài lòng với dàn ý thì bấm dấu ✓ trên thanh tiến trình, AI sẽ viết truyện.</p>
            : <button type="button" className="btn btn-ok btn-c" disabled={busy || blockReason !== null} title={blockReason ?? undefined} onClick={approve}><Check className="ic" />Duyệt dàn ý và viết truyện</button>}
        </>
      )}
    </div>
  );
}
