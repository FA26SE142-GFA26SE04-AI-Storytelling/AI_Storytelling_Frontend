"use client";

import { useEffect, useState } from "react";
import { Check, Flag, Flower2, Footprints, History, RefreshCw, Save, Users, type LucideIcon } from "lucide-react";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import { useRegisterApprove } from "@/app/features/story-workflow/approveSlot";
import { TopUpButton } from "@/app/features/story-workflow/CreditFailureActions";
import { failureSourceNote, outlineEditNote, useRetryLock, useStoryAiBudget } from "@/app/features/story-workflow/useStoryAiBudget";
import type { ErrorSource, OutlineProgressDto, OutlineSection, OutlineVersionDto, RegenerationCounter, StoryElementsDto } from "@/app/types/aiStory";
import { characterError, characterList, charactersInText, joinCharacters } from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { CharacterFields } from "./BriefForm";
import { regenerationMessage } from "@/app/lib/storyRules";
import { generationFailureMessage } from "@/app/features/story-workflow/storyGenerationFlow";
import { confirmDialog } from "@/app/lib/confirm";
import { createOperationKey } from "@/app/lib/operationKey";
import OutlineHistory from './OutlineHistory';
import OutlineSectionAi, { OUTLINE_WISH_MAX } from './OutlineSectionAi';

const BEATS: [OutlineSection, string, string, LucideIcon][] = [
  ["opening", "Mở đầu", "nhân vật, bối cảnh", Flag],
  ["development", "Diễn biến", "thử thách và cao trào", Footprints],
  ["ending", "Kết thúc", "cách giải quyết và bài học", Flower2],
];

/** Phần AI đã soát khi viết lại dàn ý; mã lạ từ máy chủ mới hơn thì bỏ qua. */
const CHECKED_LABELS: [string, string][] = [
  ["request", "Đúng lời dặn"],
  ["topic", "Đúng ý tưởng"],
  ["characters", "Đúng nhân vật"],
  ["lesson", "Đúng bài học"],
  ["title", "Hợp tên truyện"],
];

type Props = {
  storyId: number;
  version: OutlineVersionDto | null;
  /** Phần của dàn ý này đã được AI soát là khớp; null khi chưa soát (dàn ý đầu, bản tự sửa, backend cũ). */
  checkedParts?: string[] | null;
  /** Số lần viết lại dàn ý còn lại của truyện; hết thì khoá nút. */
  regeneration?: RegenerationCounter | null;
  /** Số lần nhờ AI sửa từng phần còn lại; không có (backend cũ) thì ẩn chức năng này. */
  sectionEdit?: RegenerationCounter | null;
  /** Mã lỗi của lần viết lại dàn ý gần nhất (nếu job nền thất bại). */
  lastErrorCode?: string | null;
  lastErrorSource?: ErrorSource | null;
  /** Nhân vật/bối cảnh đang dùng; có thì cho sửa ngay ở bước dàn ý. */
  storyElements?: StoryElementsDto | null;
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
  /** Mở trang gói của nhà sáng tạo khi hết lượt. */
  onBuyCredits?: () => void;
};

export default function OutlinePanel({ storyId, version, checkedParts, regeneration, sectionEdit, lastErrorCode, lastErrorSource, storyElements, editable, reopened = false, visible, onReveal, onApproved, onChanged, onRegenerated, onToppedUp, onBuyCredits }: Props) {
  const [draft, setDraft] = useState({ title: "", opening: "", development: "", ending: "", lesson: "" });
  const [busyAction, setBusyAction] = useState<"save" | "regenerate" | "approve" | "elements" | null>(null);
  const elementsOf = (value?: StoryElementsDto | null) => ({ charactersText: joinCharacters(value?.characters ?? []), setting: value?.setting ?? "" });
  const [elements, setElements] = useState(() => elementsOf(storyElements));
  const [elementsNote, setElementsNote] = useState<string | null>(null);
  /** Mục đang mở dưới hai nút; null là người dùng chưa chọn, "none" là đã tự đóng. */
  const [extra, setExtra] = useState<"elements" | "history" | "none" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [wish, setWish] = useState("");
  const [keepTitle, setKeepTitle] = useState(true);
  /** Phần đang có AI viết hoặc đang chờ chọn Dùng/Bỏ: chưa cho lưu, duyệt hay viết lại để không mất bản đó. */
  const [aiSection, setAiSection] = useState<OutlineSection | null>(null);
  const [usedNow, setUsedNow] = useState<{ storyId: number; usage: RegenerationCounter } | null>(null);
  const aiUsage = usedNow?.storyId === storyId && sectionEdit && usedNow.usage.used > sectionEdit.used ? usedNow.usage : sectionEdit;
  const busy = busyAction !== null;
  const { budget, refresh: refreshBudget } = useStoryAiBudget(storyId, editable && version !== null);
  const retryLock = useRetryLock(budget);
  const sourceNote = failureSourceNote(lastErrorSource, budget);

  useEffect(() => {
    if (version) {
      setDraft({ title: version.title, opening: version.opening, development: version.development, ending: version.ending, lesson: version.lesson ?? "" });
      // Bản do người dùng lưu (kể cả lưu tên trước khi viết lại mà bị từ chối): AI chưa làm theo lời dặn nên giữ lại.
      if (version.editType !== "HumanEdited") setWish("");
      setAiSection(null);
      setExtra(null);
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

  const dirty = !!version && (draft.title !== version.title || draft.opening !== version.opening || draft.development !== version.development || draft.ending !== version.ending || draft.lesson !== (version.lesson ?? ""));
  // Dàn ý cũ chưa có bài học thì để trống được: máy chủ dùng bài học đã nhập ở bước ý tưởng.
  const lessonMissing = !!version?.lesson && !draft.lesson.trim();
  const edit = { ...draft, lesson: draft.lesson.trim() || undefined };
  const incomplete = BEATS.some(([k]) => !draft[k].trim()) || !draft.title.trim();
  const blockReason = aiSection ? "Hãy đợi AI sửa xong rồi chọn Dùng hoặc Bỏ bản AI viết."
    : incomplete ? "Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc."
    : lessonMissing ? "Bài học không được để trống."
    : reopened && !dirty ? "Hãy sửa phần chưa phù hợp trước khi duyệt lại."
    : elementsDirty ? "Hãy lưu nhân vật và bối cảnh trước khi duyệt."
    : needsRefresh && !dirty ? "Nhân vật hoặc bối cảnh vừa đổi: hãy viết lại hoặc sửa dàn ý trước khi duyệt." : null;
  // Dàn ý mở lại (đã duyệt) chỉ sửa được phần chữ, không đổi nhân vật/bối cảnh (backend cũng chặn).
  const elementsEditable = editable && !reopened;
  const extraOpen = extra ?? (storyElements && elementsEditable && (needsRefresh || storyElements.characters.length === 0) ? "elements" : "none");
  const toggleExtra = (key: "elements" | "history") => setExtra(extraOpen === key ? "none" : key);
  const canRewrite = !reopened && !budget?.exhausted && retryLock === null && regeneration?.remaining !== 0;
  const keepTitleLocked = regeneration?.remaining === 0
    ? "Truyện đã hết lượt viết lại nên không chọn được nữa. Tên chỉ đổi khi bạn tự sửa ô Tiêu đề."
    : "Chọn được khi truyện viết lại được bằng AI.";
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
        const saved = await api.editOutline(storyId, version.versionNo, edit);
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

  const save = () => run("save", () => api.editOutline(storyId, version.versionNo, edit), () => onChanged());
  // Đang sửa dở hoặc nhân vật vừa đổi thì kết quả soát không còn nói về dàn ý trên màn hình.
  const checkedLabels = dirty || elementsDirty || needsRefresh ? [] : CHECKED_LABELS.filter(([part]) => checkedParts?.includes(part));
  // Dò tên ngay trong chữ đang hiện nên đúng cả khi đang sửa dở, không cần gọi AI.
  const characterNames = charactersInText(characterList(elements.charactersText), [draft.title, draft.opening, draft.development, draft.ending].join("\n"));
  const enteredLesson = storyElements?.lesson?.trim() && storyElements.lesson.trim() !== draft.lesson.trim() ? storyElements.lesson.trim().replace(/\.+$/, "") : null;
  const requestRewrite = (versionNo: number) => api.regenerateOutline(storyId, versionNo, { operationKey: createOperationKey(), keepTitle, ...(wish.trim() ? { instruction: wish.trim() } : {}) });
  /** Dàn ý vừa sửa mà chưa lưu: lưu trước, vì AI viết lại theo bản đã lưu trên máy chủ. */
  const withSavedText = async <T,>(rewrite: (versionNo: number) => Promise<{ success: boolean; message: string; data?: T | null }>) => {
    if (!dirty) return rewrite(version.versionNo);
    const saved = await api.editOutline(storyId, version.versionNo, edit);
    if (!saved.success || !saved.data) return { success: false, message: saved.message, data: null };
    const result = await rewrite(saved.data.versionNo);
    // Đã có bản mới nhưng chưa viết lại được: tải bản mới để lần bấm sau không sửa trên bản cũ.
    if (!result.success) onChanged();
    return result;
  };
  const regenerate = () => run(
    "regenerate",
    () => withSavedText(requestRewrite),
    (data) => (onRegenerated && data ? onRegenerated(data) : onChanged()),
  );

  // Lưu nhân vật/bối cảnh rồi viết lại dàn ý theo dàn nhân vật mới; chưa viết lại bằng AI được thì để người dùng sửa dàn ý bằng tay.
  const updateElements = (versionNo: number) => api.updateStoryElements(storyId, {
    versionNo,
    characters: characterList(elements.charactersText),
    setting: elements.setting.trim() || null,
  });
  const saveElements = () => run("elements", () => !canRewrite ? updateElements(version.versionNo) : withSavedText(async (versionNo) => {
    const saved = await updateElements(versionNo);
    if (!saved.success) return saved;
    const regenerated = await requestRewrite(versionNo);
    // Nhân vật/bối cảnh đã lưu dù viết lại lỗi: tải lại để màn hình khớp và nhắc làm mới dàn ý.
    if (!regenerated.success) onChanged();
    return regenerated;
  }), (data) => {
    setElementsNote(!canRewrite
      ? "Đã lưu. Hiện chưa viết lại dàn ý bằng AI được, bạn sửa dàn ý cho khớp nhân vật mới rồi bấm Lưu chỉnh sửa."
      : null);
    if (onRegenerated && data && canRewrite) onRegenerated(data);
    else onChanged();
  });

  /** Dùng lại một bản cũ: lưu nội dung đó thành bản mới, không gọi AI nên không tốn lượt. */
  const restore = async (old: OutlineVersionDto) => {
    const reasons = [
      dirty && "Phần bạn đang sửa mà chưa lưu sẽ bị thay.",
      storyElements?.edited && "Nhân vật hoặc bối cảnh đã được sửa, bản cũ có thể còn tên cũ, bạn nhớ xem lại.",
    ].filter(Boolean);
    if (reasons.length > 0 && !(await confirmDialog(`Dùng lại dàn ý bản ${old.versionNo}? ${reasons.join(" ")}`))) return;
    await run("save", () => api.editOutline(storyId, version.versionNo, {
      title: old.title, opening: old.opening, development: old.development, ending: old.ending, lesson: old.lesson?.trim() || undefined,
    }), () => onChanged());
  };

  return (
    <div className="pb outline-panel">
      <section className="outline-main" aria-label="Tiêu đề và ba phần của dàn ý">
      <label className="field"><span className="row"><span className="lbl">Tiêu đề</span><span className="pill ai">Dàn ý bản {version.versionNo}</span>{dirty && <span className="pill wait">Chưa lưu</span>}</span>
        <input className="inp display" aria-label="Tiêu đề" style={{ fontSize: "var(--fs-md)", fontWeight: 700 }} disabled={!editable || busy} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <div className="beats">
        {BEATS.map(([k, label, hint, Icon]) => (
          <div key={k} className={`beat${k === "ending" ? " end" : ""}`}>
            <span className="dot"><Icon /></span>
            <label className="field"><span className="lbl">{label}</span>
              <textarea className="inp" rows={3} aria-label={label} placeholder={`Viết về ${hint}`} disabled={!editable || busy || aiSection === k} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>
            {editable && aiUsage && (
              <OutlineSectionAi key={version.id} storyId={storyId} versionNo={version.versionNo} section={k} label={label} draft={edit} usage={aiUsage}
                disabled={busy || elementsDirty || incomplete || (aiSection !== null && aiSection !== k)}
                onUsage={(usage) => setUsedNow({ storyId, usage })} onLock={(locked) => setAiSection(locked ? k : null)}
                onUse={(text) => setDraft((now) => ({ ...now, [k]: text }))} />
            )}
          </div>
        ))}
      </div>
      </section>
      <section className="outline-side" aria-label="Yêu cầu, nhân vật và lịch sử dàn ý">
      <div className="outline-side-body">
      {(storyElements || checkedLabels.length > 0) && (
        <div className="outline-match" role="group" aria-label="Bám sát yêu cầu của bạn">
          <b className="outline-match-title">Bám sát yêu cầu của bạn</b>
          <div className="field" role="status">
            {checkedLabels.length > 0 ? <>
              <span className="outline-match-line"><span className="lbl">AI đã soát dàn ý viết lại</span><span className="hint">AI có thể soát sót, bạn vẫn nên đọc lại.</span></span>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {checkedLabels.map(([part, label]) => <span key={part} className="pill ok"><Check className="ic" style={{ width: 12, height: 12 }} aria-hidden />{label}</span>)}
              </div>
              {checkedLabels.some(([part]) => part === "request") && <span className="hint">Điều bạn dặn đổi được ưu tiên hơn ý tưởng ban đầu.</span>}
            </> : <span className="hint">AI chưa soát bản đang hiện. Bạn so dàn ý với điều đã nhập dưới đây.</span>}
          </div>
          {storyElements?.topic?.trim() && <div className="field"><span className="lbl">Ý tưởng bạn đã nhập</span><p className="outline-match-text">{storyElements.topic.trim()}</p></div>}
          {characterNames.length > 0 && (
            <div className="outline-match-line"><span className="lbl">Nhân vật có mặt trong dàn ý</span>
              {characterNames.map(({ name, found }, i) => <span key={i} className={`pill outline-name ${found ? "ok" : found === false ? "wait" : "draft"}`}>{found && <Check className="ic" style={{ width: 12, height: 12 }} aria-hidden />}{name}{found === false && ": chưa thấy tên"}</span>)}
            </div>
          )}
        </div>
      )}
      <div className="outline-extra">
      <div className="outline-extra-tabs">
        {storyElements && <button type="button" aria-expanded={extraOpen === "elements"} aria-controls="outline-elements" onClick={() => toggleExtra("elements")}><Users className="ic" aria-hidden />Nhân vật và bối cảnh{storyElements.edited ? " (đã sửa)" : ""}</button>}
        <button type="button" aria-expanded={extraOpen === "history"} aria-controls="outline-history" onClick={() => toggleExtra("history")}><History className="ic" aria-hidden />Lịch sử dàn ý</button>
      </div>
      {storyElements && (
        <div id="outline-elements" className="outline-extra-panel" hidden={extraOpen !== "elements"}>
          <span className="lbl">Nhân vật{learning ? " (ít nhất 2)" : ""}</span>
          <CharacterFields id="outline-characters" value={elements.charactersText} disabled={!elementsEditable || busy} learning={learning}
            onChange={(charactersText) => setElements({ ...elements, charactersText })} />
          <label className="field"><span className="lbl">Bối cảnh</span>
            <input className="inp" maxLength={300} disabled={!elementsEditable || busy} value={elements.setting} placeholder="Nơi và thời gian diễn ra câu chuyện"
              onChange={(e) => setElements({ ...elements, setting: e.target.value })} /></label>
          {elementsEditable && elementsDirty && (
            <button type="button" className="btn btn-s btn-c" disabled={busy || aiSection !== null || !!elementsError} onClick={() => void saveElements()}>
              <RefreshCw className="ic" />{busyAction === "elements" ? "Đang lưu…" : !canRewrite ? "Lưu nhân vật và bối cảnh" : "Lưu và viết lại dàn ý"}
            </button>
          )}
          {elementsNote && <div className="notice warn" role="status">{elementsNote}</div>}
        </div>
      )}
      <div id="outline-history" className="outline-extra-panel" hidden={extraOpen !== "history"}>
        <OutlineHistory key={`${storyId}-${version.versionNo}`} storyId={storyId} currentVersionNo={version.versionNo} disabled={busy || aiSection !== null} onUse={editable ? (old) => void restore(old) : undefined}/>
      </div>
      </div>
      {version.lesson !== undefined && (
        <label className="field"><span className="lbl">Bài học của truyện</span>
          <textarea className="inp" rows={2} maxLength={500} placeholder="Điều bé học được qua câu chuyện" disabled={!editable || busy} value={draft.lesson} onChange={(e) => setDraft({ ...draft, lesson: e.target.value })} />
          <span className="hint">{enteredLesson && <>Bạn đã nhập: {enteredLesson}. </>}AI sẽ viết truyện theo bài học này.</span></label>
      )}
      </div>
      <div className="outline-side-foot">
      {editable && needsRefresh && !elementsNote && (
        <div className="notice warn" role="status">Nhân vật hoặc bối cảnh vừa đổi. Hãy bấm Viết lại hoặc sửa dàn ý rồi Lưu chỉnh sửa trước khi duyệt.</div>
      )}
      {err && <div className="notice err" role="alert">{err}</div>}
      {!err && lastErrorCode && <div className="notice err" role="alert">{generationFailureMessage(lastErrorCode, lastErrorSource)}{sourceNote && <> {sourceNote}</>}</div>}
      {editable && reopened && <div className="notice err" role="alert" data-inline-notice>{outlineEditNote(budget)}</div>}
      {editable && retryLock && <div className="notice warn" role="status" data-inline-notice>{retryLock}</div>}
      {editable && incomplete && <div className="notice warn">Dàn ý cần có tiêu đề và đủ ba phần, kể cả kết thúc.</div>}
      {editable && lessonMissing && <div className="notice warn">Bài học không được để trống.</div>}
      {editable && (
        <>
          {elementsDirty && <div className="notice warn" role="status">Hãy lưu nhân vật và bối cảnh trước khi lưu hoặc viết lại dàn ý.</div>}
          {!reopened && regeneration?.remaining === 0 && (
            <div className="notice" role="status" data-inline-notice>
              Đã hết lượt viết lại cả dàn ý. Bạn vẫn sửa trực tiếp trong từng ô, không tốn lượt{aiUsage && aiUsage.remaining > 0 ? `, hoặc bấm Nhờ AI sửa ở từng phần (còn ${aiUsage.remaining} lần)` : ""}.
            </div>
          )}
          {canRewrite && (
            <label className="field"><span className="lbl">Bạn muốn đổi gì khi viết lại? (không bắt buộc)</span>
              <textarea className="inp" rows={2} maxLength={OUTLINE_WISH_MAX} aria-label="Bạn muốn đổi gì khi viết lại?" disabled={busy} value={wish}
                placeholder="Ví dụ: bớt nhân vật, kết thúc vui hơn" onChange={(e) => setWish(e.target.value)} />
              <span className="hint">Bỏ trống thì AI viết tình tiết khác, vẫn theo ý tưởng, nhân vật và bài học.{storyElements && " Đổi nhân vật hoặc nơi diễn ra thì nhớ sửa cả ô Nhân vật và bối cảnh."}</span></label>
          )}
          {!reopened && (
            <label className="row" style={{ gap: 8, alignItems: "flex-start", flexWrap: "nowrap" }}>
              <input type="checkbox" style={{ marginTop: 3, accentColor: "var(--primary)" }} checked={keepTitle} disabled={busy || !canRewrite} onChange={(e) => setKeepTitle(e.target.checked)} />
              <span><b>Giữ tên truyện “{draft.title.trim() || version.title}”</b>
                <span className="hint" style={{ display: "block" }}>{!canRewrite ? keepTitleLocked : keepTitle ? "Tình tiết mới sẽ hợp với tên này. Muốn AI đặt tên khác thì bỏ chọn." : "AI sẽ đặt tên mới theo dàn ý mới."}</span></span>
            </label>
          )}
          <div className="row">
            {dirty && <button type="button" className="btn btn-p grow btn-c" disabled={busy || aiSection !== null || elementsDirty || lessonMissing} onClick={() => void save()}><Save className="ic" />{busyAction === "save" ? "Đang lưu…" : "Lưu chỉnh sửa"}</button>}
            {budget?.exhausted ? <TopUpButton storyId={storyId} className="grow btn-c" disabled={busy} outOfCredits={budget.outOfCredits} onBuyCredits={onBuyCredits} onDone={() => { setErr(null); refreshBudget(); onToppedUp?.(); }} /> : !reopened && <button type="button" className="btn btn-s grow btn-c" disabled={busy || aiSection !== null || elementsDirty || retryLock !== null || regeneration?.remaining === 0}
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
      </section>
    </div>
  );
}
