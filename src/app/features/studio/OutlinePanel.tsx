"use client";

import { useEffect, useState } from "react";
import { Check, Flag, Flower2, Footprints, RefreshCw, Save, Users, type LucideIcon } from "lucide-react";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import { useRegisterApprove } from "@/app/features/story-workflow/approveSlot";
import type { OutlineProgressDto, OutlineVersionDto, RegenerationCounter, StoryElementsDto } from "@/app/types/aiStory";
import { characterError, characterList, joinCharacters } from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { CharacterFields } from "./BriefForm";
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
  /** Nhân vật/bối cảnh đang dùng; có thì cho sửa ngay ở bước dàn ý. */
  storyElements?: StoryElementsDto | null;
  editable: boolean;
  /** Tab dàn ý đang được xem. Panel vẫn được dựng khi ẩn để nút duyệt trên thanh tiến trình không biến mất. */
  visible: boolean;
  onReveal: () => void;
  onApproved: () => void;
  onChanged: () => void;
  onRegenerated?: (progress: OutlineProgressDto) => void;
};

const createOperationKey = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function OutlinePanel({ storyId, version, regeneration, lastErrorCode, storyElements, editable, visible, onReveal, onApproved, onChanged, onRegenerated }: Props) {
  const [draft, setDraft] = useState({ title: "", opening: "", development: "", ending: "" });
  const [busyAction, setBusyAction] = useState<"save" | "regenerate" | "approve" | "elements" | null>(null);
  const elementsOf = (value?: StoryElementsDto | null) => ({ charactersText: joinCharacters(value?.characters ?? []), setting: value?.setting ?? "" });
  const [elements, setElements] = useState(() => elementsOf(storyElements));
  const [elementsNote, setElementsNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = busyAction !== null;

  useEffect(() => {
    if (version) {
      setDraft({ title: version.title, opening: version.opening, development: version.development, ending: version.ending });
    }
    // Chỉ nạp lại khi sang bản dàn ý khác: lưu nhân vật (cùng bản) không được xoá dàn ý đang sửa dở.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version?.id]);

  // Chỉ nạp lại khi giá trị trên máy chủ đổi: tải lại màn hình (cùng giá trị) không được xoá phần đang sửa dở.
  const savedElements = storyElements ? JSON.stringify(elementsOf(storyElements)) : null;
  useEffect(() => {
    if (savedElements) setElements(JSON.parse(savedElements) as { charactersText: string; setting: string });
  }, [savedElements]);
  const learning = (storyElements?.minimumCharacters ?? 0) >= 2;
  const elementsDirty = !!storyElements && (
    characterList(elements.charactersText).join("\n") !== storyElements.characters.join("\n") ||
    elements.setting.trim() !== (storyElements.setting ?? ""));
  const elementsError = characterError(elements.charactersText, learning);
  // Dàn ý viết trước khi đổi nhân vật/bối cảnh: phải viết lại hoặc sửa dàn ý rồi mới duyệt (backend cũng chặn).
  const needsRefresh = !!storyElements?.needsOutlineRefresh;

  const dirty = !!version && (draft.title !== version.title || draft.opening !== version.opening || draft.development !== version.development || draft.ending !== version.ending);
  const incomplete = BEATS.some(([k]) => !draft[k].trim()) || !draft.title.trim();
  const run = async <T,>(
    action: "save" | "regenerate" | "approve" | "elements",
    fn: () => Promise<{ success: boolean; message: string; data?: T | null }>,
    after: (data?: T | null) => void,
  ) => {
    if (busy) return;
    setBusyAction(action);
    setErr(null);
    try {
      const r = await fn();
      if (!r.success) setErr(regenerationMessage(r.message));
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
        return api.approveOutline(storyId, saved.data.versionNo, { approvalKey: createOperationKey() });
      }
      return api.approveOutline(storyId, version.versionNo, { approvalKey: createOperationKey() });
    }, () => onApproved());
  };

  // Nút duyệt nằm trên thanh tiến trình. Đang xem tab khác thì bấm sẽ đưa về tab dàn ý để xem trước khi duyệt.
  const approveInBar = useRegisterApprove(editable && version ? {
    label: visible ? "Duyệt dàn ý và viết truyện" : "Xem dàn ý để duyệt",
    disabled: visible ? busy || incomplete || (needsRefresh && !dirty) || elementsDirty : false,
    reason: !visible ? null
      : incomplete ? "Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc."
      : elementsDirty ? "Hãy lưu nhân vật và bối cảnh trước khi duyệt."
      : needsRefresh && !dirty ? "Nhân vật hoặc bối cảnh vừa đổi: hãy viết lại hoặc sửa dàn ý trước khi duyệt." : null,
    run: () => (visible ? approve() : onReveal()),
  } : null);

  if (!version) return <div className="pb"><p className="sub">Dàn ý sẽ xuất hiện ở đây khi AI viết xong.</p></div>;

  const save = () => run("save", () => api.editOutline(storyId, version.versionNo, draft), () => onChanged());
  const regenerate = () => run(
    "regenerate",
    () => api.regenerateOutline(storyId, version.versionNo, { operationKey: createOperationKey() }),
    (data) => (onRegenerated && data ? onRegenerated(data) : onChanged()),
  );

  // Lưu nhân vật/bối cảnh rồi viết lại dàn ý theo dàn nhân vật mới; hết lượt viết lại thì để người dùng sửa dàn ý bằng tay.
  const saveElements = () => run("elements", async () => {
    const saved = await api.updateStoryElements(storyId, {
      versionNo: version.versionNo,
      characters: characterList(elements.charactersText),
      setting: elements.setting.trim() || null,
    });
    if (!saved.success || regeneration?.remaining === 0) return saved;
    const regenerated = await api.regenerateOutline(storyId, version.versionNo, { operationKey: createOperationKey() });
    // Nhân vật/bối cảnh đã lưu dù viết lại lỗi: tải lại để màn hình khớp và nhắc làm mới dàn ý.
    if (!regenerated.success) onChanged();
    return regenerated;
  }, (data) => {
    setElementsNote(regeneration?.remaining === 0
      ? "Đã lưu. Đã hết lượt viết lại dàn ý, bạn sửa dàn ý cho khớp nhân vật mới rồi bấm Lưu chỉnh sửa."
      : null);
    if (onRegenerated && data && regeneration?.remaining !== 0) onRegenerated(data);
    else onChanged();
  });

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
      {storyElements && (
        <details className="field" open={editable && (needsRefresh || elementsDirty || storyElements.characters.length === 0)}>
          <summary className="lbl"><Users className="ic" /> Nhân vật và bối cảnh{storyElements.edited ? " (đã sửa)" : ""}</summary>
          <span className="lbl">Nhân vật{learning ? " (ít nhất 2)" : ""}</span>
          <CharacterFields id="outline-characters" value={elements.charactersText} disabled={!editable || busy} learning={learning}
            onChange={(charactersText) => setElements({ ...elements, charactersText })} />
          <label className="field"><span className="lbl">Bối cảnh</span>
            <input className="inp" maxLength={300} disabled={!editable || busy} value={elements.setting} placeholder="Nơi và thời gian diễn ra câu chuyện"
              onChange={(e) => setElements({ ...elements, setting: e.target.value })} /></label>
          {editable && elementsDirty && (
            <button type="button" className="btn btn-s btn-c" disabled={busy || !!elementsError} onClick={() => void saveElements()}>
              <RefreshCw className="ic" />{busyAction === "elements" ? "Đang lưu…" : regeneration?.remaining === 0 ? "Lưu nhân vật và bối cảnh" : "Lưu và viết lại dàn ý"}
            </button>
          )}
          {elementsNote && <div className="notice warn" role="status">{elementsNote}</div>}
        </details>
      )}
      {editable && needsRefresh && !elementsNote && (
        <div className="notice warn" role="status">Nhân vật hoặc bối cảnh vừa đổi. Hãy bấm Viết lại hoặc sửa dàn ý rồi Lưu chỉnh sửa trước khi duyệt.</div>
      )}
      <OutlineHistory key={storyId} storyId={storyId}/>
      {err && <div className="notice err" role="alert">{err}</div>}
      {!err && lastErrorCode && <div className="notice err" role="alert">{generationFailureMessage(lastErrorCode)}</div>}
      {editable && incomplete && <div className="notice warn">Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc.</div>}
      {editable && (
        <>
          {elementsDirty && <div className="notice warn" role="status">Hãy lưu nhân vật và bối cảnh trước khi lưu hoặc viết lại dàn ý.</div>}
          <div className="row">
            {dirty && <button type="button" className="btn btn-p grow btn-c" disabled={busy || elementsDirty} onClick={() => void save()}><Save className="ic" />{busyAction === "save" ? "Đang lưu…" : "Lưu chỉnh sửa"}</button>}
            <button type="button" className="btn btn-s grow btn-c" disabled={busy || elementsDirty || regeneration?.remaining === 0}
              title={regeneration ? `Còn ${regeneration.remaining}/${regeneration.limit} lần viết lại miễn phí` : undefined}
              onClick={() => void regenerate()}>
              <RefreshCw className="ic" />
              {busyAction === "regenerate"
                ? "Đang gửi yêu cầu…"
                : regeneration
                  ? `Viết lại (còn ${regeneration.remaining})`
                  : "Viết lại"}
            </button>
          </div>
          {approveInBar
            ? <p className="hint">Hài lòng với dàn ý thì bấm dấu ✓ trên thanh tiến trình, AI sẽ viết truyện.</p>
            : <button type="button" className="btn btn-ok btn-c" disabled={busy || incomplete || (needsRefresh && !dirty) || elementsDirty} onClick={approve}><Check className="ic" />Duyệt dàn ý và viết truyện</button>}
        </>
      )}
    </div>
  );
}
