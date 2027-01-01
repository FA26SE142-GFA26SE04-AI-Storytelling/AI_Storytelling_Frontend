"use client";
import StoryHistory from "@/app/features/review/StoryHistory";
import { confirmDialog } from "@/app/lib/confirm";
import "@/app/styles/features/authoring/authoring.css";
import "@/app/styles/features/studio/workflow.css";
import "@/app/styles/features/review/review-tools.css";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ClipboardPaste,
  Users,
  Eye,
  FilePlus2,
  FileText,
  Lock,
  LockOpen,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
  UserRoundPen,
  Download,
} from "lucide-react";
import InfoTip from "@/app/components/InfoTip";
import Dialog from "@/app/components/Dialog";
import StepDone from "@/app/features/studio/StepDone";
import type * as B from "@/app/types/backendContracts";
import type { ApiResponse } from "@/app/types/auth";
import { parentAuthoringService as service } from "@/app/services/parentAuthoringService";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import { useParentAuthoring } from "./useParentAuthoring";
import AuthoringGuides from "./AuthoringGuides";
import StoryOutlineTemplates from "./StoryOutlineTemplates";
import ParentSetupPanel from "./ParentSetupPanel";
import WriteToolTabs, { ToolPanel } from "./WriteToolTabs";
import ParentOutlineAiTab, { addAssistanceRef } from "./ParentOutlineAiTab";
import type { AssistanceSelection } from "@/app/features/story-workflow/assistanceSelection";
import { downloadStoryTemplate, type StoryFileFields } from "./parseStoryFile";
import ParentImportPreview, {
  type ParentImportPending,
} from "./ParentImportPreview";
import { showToast } from "@/app/lib/toast";
import { restoreUntilNote } from "@/app/features/staff/creatorTrash";
import { loadErrorText } from "@/app/lib/loadErrorText";
import { useUnsavedGuard } from "@/app/lib/leaveGuard";
import ParentManualMedia from "./ParentManualMedia";
import FamilyPackages, {
  packageProgress,
  packagesBusy,
} from "./FamilyPackages";
import {
  StepRail,
  StepReview,
  stepRail,
} from "@/app/features/story-workflow/StepRail";
import {
  parentPackageService,
  type ParentPackage,
} from "@/app/services/parentPackageService";
import FamilyMediaPreview from "./FamilyMediaPreview";
import StoryFields from "./StoryFields";
import ReadabilityHints, { SentenceEndHint } from "./ReadabilityHints";
import { issueText } from "./issueText";
import {
  AssessmentAcknowledgement,
  AssessmentWarnings,
} from "./AssessmentWarnings";
import { assessmentStatusView } from "./packageAssessment";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { useAuth } from "@/app/context/AuthContext";
import { consumePackageUpgrade, writeManualStory } from "@/app/features/story-workflow/storyStudioSession";
import { useRiseIn } from "@/app/lib/motion";
import { useMyRole } from "@/app/features/children/useMyRole";
type StepId =
  | "write"
  | "confirm"
  | "media"
  | "deliver"
  | "packages"
  | "pk-make"
  | "pk-media"
  | "pk-send";
/** Các bước của cách nhiều bé cùng dùng khung "Gói cho từng bé". */
/** Số truyện tự soạn dở dang tối đa cùng lúc; giới hạn riêng của màn này, không theo cấu hình số truyện AI. */
const MAX_UNFINISHED = 2;
const PACKAGE_STEPS: StepId[] = ["packages", "pk-make", "pk-media", "pk-send"];
const CHECK_LABEL: Record<keyof B.ParentChecklist, string> = {
  intendedMeaning: "Đúng ý định của tôi",
  suitableForChild: "Phù hợp với bé",
  privacyChecked: "Đã kiểm tra thông tin riêng tư",
  endingChecked: "Đã đọc phần kết",
};
/** Backend trả câu mô tả phạm vi kiểm tra bằng tiếng Anh; câu đã biết thì dịch, câu lạ giữ nguyên. */
const COVERAGE_VI: Record<string, string> = {
  "Technical limits, configured keywords in title/body and body readability only; no semantic safety assessment or AI.":
    "Chỉ kiểm tra giới hạn kỹ thuật, từ khóa cấm đã cấu hình ở tiêu đề và nội dung, và độ dễ đọc của nội dung. Không đánh giá an toàn theo ngữ nghĩa và không dùng AI, nên bạn vẫn cần tự đọc lại.",
};
const empty = {
  title: "",
  content: "",
  sourceDeclaration: "",
  rightsDeclaration: "",
};
function resultOf<T>(
  ops: B.ParentOperationDto[],
  kind: string,
  versionId: number | null,
): T | null {
  const value = ops
    .filter(
      (o) =>
        o.kind === kind &&
        o.sourceIsCurrent &&
        o.storyVersionId === versionId &&
        !o.revokedAt,
    )
    .sort((a, b) => b.id - a.id)[0]?.result;
  return value && typeof value === "object" ? (value as T) : null;
}
export default function ParentAuthoringWorkspace({
  childId = null,
  initialStoryId = null,
  onChangeKid,
  onDone,
}: {
  childId?: number | null;
  initialStoryId?: number | null;
  onChangeKid?: () => void;
  onDone?: () => void;
}) {
  const h = useParentAuthoring(childId);
  // Truyện dở dang: đã qua bước 1 (có nội dung đã lưu) mà chưa giao cho bé. Bản nháp trống không tính và không hiện trong danh sách.
  const openDrafts = (h.list?.items ?? []).filter((s) => !s.isPublished && !s.isTrashed && !s.isArchived);
  const unfinished = openDrafts.filter((s) => s.selectedVersionId != null && !(s.deliveredChildCount && s.deliveredChildCount > 0));
  // Mở thẳng bản nháp được chọn từ Thư viện. Đợi danh sách tải xong, vì lần tải danh sách đầu tiên huỷ mọi lần mở bản nháp trước đó.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || initialStoryId === null || !h.list) return;
    opened.current = true;
    void h.load(initialStoryId, true);
  }, [h, initialStoryId]);

  // Khi chưa có storyId truyền vào (tạo mới), tự tạo bản nháp gia đình mà không cần popup đặt tên hay chọn bé.
  const createdInitial = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  /** Bản trống dùng lại được cho bé `kid` (null = truyện gia đình). Danh sách không ghi bé nên phải hỏi từng bản, 5 bản một lượt. */
  const findEmptyDraft = async (kid: number | null) => {
    const ids = openDrafts.filter((s) => s.selectedVersionId == null).map((s) => s.storyId);
    let failed: ApiResponse<unknown> | null = null;
    for (let i = 0; i < ids.length; i += 5) {
      const results = await Promise.all(ids.slice(i, i + 5).map((id) => service.get(id)));
      const match = results.find((r) => r.success && r.data && r.data.childProfileId === kid &&
        r.data.story.selectedVersionId == null && !r.data.story.isTrashed);
      if (match?.data) return { id: match.data.story.storyId, failed: null };
      failed ??= results.find((r) => !r.success && r.status !== 404) ?? null;
    }
    return { id: null, failed };
  };
  const starting = useRef(false);
  /** Mở bản nháp để viết truyện mới: dùng lại bản trống của đúng bé, không có mới tạo. Không kiểm tra được thì báo lỗi, không tạo thêm. */
  const startDraft = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      const empty = await findEmptyDraft(childId);
      if (!alive.current) return;
      if (empty.id !== null) { await h.load(empty.id, true); return; }
      if (empty.failed) { h.setNote(loadErrorText(empty.failed, "Không kiểm tra được các bản nháp đang có.")); return; }
      if (unfinished.length >= MAX_UNFINISHED) {
        showToast("Bạn đang có 2 truyện dở dang. Hãy hoàn tất hoặc bỏ một truyện trước khi tạo truyện mới.", "info");
        await h.load(unfinished[0].storyId, true, true);
        return;
      }
      await h.retryCreate();
    } finally {
      starting.current = false;
    }
  };
  useEffect(() => {
    if (
      initialStoryId !== null ||
      opened.current ||
      createdInitial.current ||
      !h.list
    )
      return;
    createdInitial.current = true;
    void startDraft();
  });

  const { children: kids } = useWorkspaceData();
  const resolvedChildId = h.draft?.childProfileId ?? childId;
  const child =
    resolvedChildId != null
      ? (kids.find((k) => k.id === resolvedChildId) ?? null)
      : null;
  const kidName =
    child?.nickname ??
    (resolvedChildId != null ? `bé #${resolvedChildId}` : "các bé");
  const role = useMyRole(child);
  const canApprove = child ? (role?.can("ApproveStory") ?? false) : true;
  const canAssign = child ? (role?.can("AssignActivity") ?? false) : true;

  const [form, setForm] = useState(empty);
  /** Vị trí con trỏ / đoạn bôi đen gần nhất trong ô nội dung: chỗ chèn đoạn AI viết. */
  const [selection, setSelection] = useState<AssistanceSelection | null>(null);
  /** Nguồn gốc các đoạn AI đã chèn, gửi kèm lần lưu kế tiếp rồi xoá. */
  const [assistanceRefs, setAssistanceRefs] = useState<B.AssistanceReference[]>([]);
  const downloadTemplate = () => downloadStoryTemplate();
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [checklist, setChecklist] = useState<B.ParentChecklist>({
    intendedMeaning: false,
    suitableForChild: false,
    privacyChecked: false,
    endingChecked: false,
  });
  /** Lần kiểm tra mà phụ huynh đã tích "đã đọc cảnh báo"; kiểm tra lại thì phải tích lại. */
  const [acknowledgedCheckId, setAcknowledgedCheckId] = useState<number | null>(null);
  const [preview, setPreview] = useState<B.ParentPreparationDto | null>(null);
  const [stepId, setStepId] = useState<StepId | null>(null);
  const [viewId, setViewId] = useState<StepId | null>(null);
  const [reselectMode, setReselectMode] = useState(false);
  const [packageCommandBusy, setPackageCommandBusy] = useState(false);
  // Đổi bước thì các khung của bước mới hiện lần lượt.
  const stageRef = useRiseIn<HTMLDivElement>(
    ".pa-card, .pa-fold",
    [stepId, h.draft?.story.storyId ?? 0],
    { delay: 50, distance: 10 },
  );
  const latestDraftTitleRef = useRef(h.draft?.story.title ?? "");
  useEffect(() => {
    latestDraftTitleRef.current = h.draft?.story.title ?? "";
  }, [h.draft?.story.title]);
  // Chỉ nạp lại biểu mẫu khi đổi phiên bản; đổi tiêu đề truyện không được xoá nội dung đang soạn.
  useEffect(() => {
    setForm(
      h.version
        ? {
            title: h.version.title,
            content: h.version.content,
            sourceDeclaration: h.version.sourceDeclaration,
            rightsDeclaration: h.version.rightsDeclaration,
          }
        : { ...empty, title: latestDraftTitleRef.current },
    );
    setPreview(null);
    setChecklist({
      intendedMeaning: false,
      suitableForChild: false,
      privacyChecked: false,
      endingChecked: false,
    });
  }, [h.version]);
  const story = h.draft?.story;
  const storyKey = story?.storyId ?? null;
  // Nhớ truyện đang soạn để thoát ra Thư viện rồi quay lại vẫn mở đúng truyện này.
  const { user: authUser } = useAuth();
  const authUserId = authUser?.id ?? null;
  useEffect(() => {
    if (authUserId !== null && storyKey !== null) writeManualStory(authUserId, childId, storyKey);
  }, [authUserId, childId, storyKey]);
  // Đổi truyện thì bỏ chỗ chèn và nguồn gốc AI của truyện cũ.
  useEffect(() => { setSelection(null); setAssistanceRefs([]); }, [storyKey]);
  // Mở truyện thì vào bước đang dở (theo tiến độ), không quay về bước 1.
  useEffect(() => {
    setStepId(null);
    setViewId(null);
    setReselectMode(false);
    setPackageCommandBusy(false);
  }, [storyKey]);
  // Các truyện đang soạn dở (chưa xuất bản/lưu trữ/xoá) để chuyển qua lại và tạo thêm truyện mới.
  // Truyện đã giao cho bé là truyện xong: không tính là dở dang, không nằm trong danh sách chuyển và không bỏ được ở đây.
  const delivered = (story?.deliveredChildCount ?? 0) > 0;
  const current = story && story.selectedVersionId != null && !delivered ? story : null;
  const switchable = current && !unfinished.some((s) => s.storyId === current.storyId) ? [current, ...unfinished] : unfinished;
  // Truyện đang mở cũng tính khi vừa lưu nội dung mà danh sách chưa kịp tải lại.
  const unfinishedCount = switchable.length;
  const atLimit = unfinishedCount >= MAX_UNFINISHED;
  const [abandoned, setAbandoned] = useState(false);
  const abandonStory = async () => {
    if (!story) return;
    if (!(await confirmDialog("Bỏ truyện này? Truyện sẽ chuyển vào thùng rác và khôi phục được trước khi hết hạn lưu."))) return;
    const r = await service.moveToTrash(story.storyId);
    if (!r.success) { showToast(r.message, "err"); return; }
    showToast(`Đã bỏ truyện.${restoreUntilNote(r.data?.restoreDeadlineAt)}`);
    const next = unfinished.find((s) => s.storyId !== story.storyId);
    if (next) h.refreshList(next.storyId);
    else setAbandoned(true);
  };
  // Giao cho nhiều bé (gói riêng từng bé). Truyện đã có gói thì luôn ở cách này, không trộn với cách giao một bé.
  const [multi, setMulti] = useState(false);
  /** Truyện mà phụ huynh đã tự chọn giao cho một bé: tải lại sau khi lưu hoặc kiểm tra không được đổi lựa chọn này. */
  const oneChildStory = useRef<number | null>(null);
  const [hasPackages, setHasPackages] = useState(false);
  const [pkList, setPkList] = useState<ParentPackage[]>([]);
  // Tạo gói xong thì truyện ở hẳn cách nhiều bé.
  const onPkList = useCallback((l: ParentPackage[]) => {
    setPkList(l);
    if (l.length) setHasPackages(true);
  }, []);
  useEffect(() => {
    setMulti(false);
    setHasPackages(false);
    setPkList([]);
    if (storyKey === null) return;
    let alive = true;
    void parentPackageService.list(storyKey).then((r) => {
      if (alive && r.success && (r.data?.length ?? 0) > 0) {
        setHasPackages(true);
        setMulti(true);
        setPkList(r.data!);
      }
    });
    return () => {
      alive = false;
    };
  }, [storyKey]);
  // Bản nháp gia đình (childProfileId == null) thì mặc định đi theo luồng nhiều bé (tạo gói riêng từng bé).
  // Truyện soạn cho một bé cũng giao theo gói (để bé đọc bằng trang đọc thường), trừ truyện đã đi theo cách cũ (đã xác nhận hoặc đã giao).
  useEffect(() => {
    if (!h.draft) return;
    const legacy = h.workflow.some(
      (o) =>
        (o.kind === "ContentConfirmation" || o.kind === "FamilyConfirmation") &&
        !o.revokedAt &&
        o.storyVersionId === h.draft!.story.selectedVersionId,
    );
    const choseOneChild = oneChildStory.current === h.draft.story.storyId;
    if (h.draft.childProfileId == null || (!legacy && !choseOneChild))
      setMulti(true);
    // Từ "Thêm tương tác cho bé" ở Truyện đã tạo: truyện giao theo cách cũ chuyển sang gói, vào thẳng bước gói.
    if (consumePackageUpgrade(h.draft.story.storyId)) {
      setMulti(true);
      setStepId("packages");
    }
  }, [h.draft, h.workflow]);
  // Nhập nội dung (tệp .txt/.docx hoặc văn bản dán): máy chủ xem trước (chưa lưu), rồi popup cho xem nội dung đã tách và
  // "Xác nhận nhập" (tạo phiên bản mới) hoặc "Sửa trước" (điền vào các ô, lưu sau). Token và phiên bản gốc chụp lúc xem trước.
  const [importing, setImporting] = useState<ParentImportPending | null>(null);
  const loadFile = async (file: File) => {
    if (!story || reading) return;
    if (file.size > 5_000_000) {
      showToast("Tệp tối đa 5 MB.", "warn");
      return;
    }
    setReading(true);
    const body = new FormData();
    body.append("File", file);
    body.append("RevisionToken", story.revisionToken);
    body.append("OperationId", crypto.randomUUID());
    const snap = {
      revisionToken: story.revisionToken,
      baseVersionId: story.selectedVersionId,
    };
    const r = await service.previewFile(story.storyId, body);
    setReading(false);
    if (!r.success || !r.data) {
      showToast(r.message || "Chưa đọc được tệp này.", "err");
      return;
    }
    setImporting({
      preview: r.data,
      ...snap,
      fallbackTitle: file.name.replace(/\.[^.]+$/, ""),
    });
  };
  // Tách các dòng "Tên truyện:", "Nguồn nội dung:", "Cam kết quyền sử dụng:", "Nội dung:" (nếu có) vào từng ô; không có thì cả bài là nội dung.
  const fillFrom = (f: StoryFileFields, fallbackTitle = "") => {
    setForm((prev) => ({
      title: f.title || (prev.title.trim() ? prev.title : fallbackTitle),
      content: f.content ?? prev.content,
      sourceDeclaration: f.sourceDeclaration || prev.sourceDeclaration,
      rightsDeclaration: f.rightsDeclaration || prev.rightsDeclaration,
    }));
  };
  // "Sửa trước": điền vào các ô, chưa lưu cho tới khi bấm "Lưu và tiếp tục".
  const fillImport = async (f: StoryFileFields) => {
    if (!importing) return;
    if (
      form.content.trim() &&
      !(await confirmDialog("Nội dung nhập sẽ thay phần đang soạn. Tiếp tục?"))
    )
      return;
    fillFrom(f, importing.fallbackTitle);
    setImporting(null);
    showToast('Đã điền vào các ô. Đọc lại rồi bấm "Lưu và tiếp tục".', "info");
  };
  // "Xác nhận nhập" thành công: máy chủ đã tạo phiên bản mới, tải lại để biểu mẫu hiện đúng bản đó.
  const importSaved = (saved: B.CreatorContentSavedDto) => {
    setImporting(null);
    void h.load(saved.story.storyId, true);
  };
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const loadPaste = async () => {
    if (!story || reading || !pasteText.trim()) return;
    setReading(true);
    const snap = {
      revisionToken: story.revisionToken,
      baseVersionId: story.selectedVersionId,
    };
    const r = await service.previewImport(story.storyId, {
      operationId: crypto.randomUUID(),
      revisionToken: snap.revisionToken,
      content: pasteText,
    });
    setReading(false);
    if (!r.success || !r.data) {
      showToast(r.message || "Chưa đọc được văn bản này.", "err");
      return;
    }
    setPasting(false);
    setPasteText("");
    setImporting({ preview: r.data, ...snap, fallbackTitle: "" });
  };
  const dirty =
    !!story &&
    // Bản nháp mới có sẵn tên mặc định: chưa sửa tên thì không tính là thay đổi.
    ((form.title !== (h.version?.title ?? "") && (!!h.version || form.title !== story.title)) ||
      form.content !== (h.version?.content ?? "") ||
      form.sourceDeclaration !== (h.version?.sourceDeclaration ?? "") ||
      form.rightsDeclaration !== (h.version?.rightsDeclaration ?? ""));
  useUnsavedGuard(dirty && !abandoned, "Bỏ các thay đổi chưa lưu? Phần bạn vừa viết trong truyện sẽ mất.");
  // Bỏ truyện xong mới rời trang, sau khi câu hỏi về chữ chưa lưu đã được gỡ (hook ở trên chạy trước).
  const left = useRef(false);
  useEffect(() => {
    if (!abandoned || left.current) return;
    left.current = true;
    onDone?.();
  }, [abandoned, onDone]);
  const check = resultOf<B.ParentCheckDto>(
    h.workflow,
    "Check",
    story?.selectedVersionId ?? null,
  );
  const safetyWarnings = check?.assessmentWarnings ?? [];
  const safetyBlocked = check?.grayZoneStatus === "Blocked";
  const needsAck = !!check?.requiresParentAcknowledgement;
  const acknowledged = !!check && acknowledgedCheckId === check.checkId;
  const confirmation = resultOf<B.ParentContentConfirmationDto>(
    h.workflow,
    "ContentConfirmation",
    story?.selectedVersionId ?? null,
  );
  const preparation = resultOf<B.ParentPreparationDto>(
    h.workflow,
    "Preparation",
    story?.selectedVersionId ?? null,
  );
  // Không đòi sourceIsCurrent: sau khi bé đổi thiết lập và phụ huynh xác nhận lại nội dung, bước media vẫn phải hiện
  // để bấm "Tạo lại media" (backend sẽ làm mới bối cảnh theo thiết lập hiện tại).
  const mediaActive = h.workflow.some(
    (o) =>
      o.kind === "MediaGeneration" &&
      !o.revokedAt &&
      o.storyVersionId === (story?.selectedVersionId ?? null),
  );
  // Bước "Tranh và giọng đọc" chỉ tính là xong khi media đã sẵn sàng, để thoát ra giữa chừng rồi vào lại vẫn đúng bước đang tạo.
  const [mediaReady, setMediaReady] = useState<boolean | null>(null);
  const selectedVersionId = story?.selectedVersionId ?? null;
  useEffect(() => {
    setMediaReady(null);
    if (!mediaActive || storyKey === null || selectedVersionId === null) return;
    let alive = true;
    void aiStoryCreationService.getMediaProgress(storyKey).then((r) => {
      if (alive) setMediaReady(!!r.data?.isReady && r.data.approvedStoryVersionId === selectedVersionId);
    });
    return () => { alive = false; };
  }, [mediaActive, storyKey, selectedVersionId]);
  const grant = (h.workflow.find(
    (o) => o.kind === "FamilyConfirmation" && !o.revokedAt,
  )?.result ?? null) as B.ParentFamilyConfirmationDto | null;
  const hasActivePackages = pkList.some(
    (p) => p.status !== "Stale" && p.status !== "Cancelled",
  );
  const contentLocked = !!h.draft?.isReadOnly || (multi && hasActivePackages);
  const canWrite = !contentLocked && !h.busy && !h.uncertain;
  // Khoá vì đã chốt nội dung để tạo gói (không phải vì đã giao cho bé).
  const finalized = h.draft?.readOnlyReason === "PARENT_STORY_FINALIZED";
  // Bản giao nhiều bé đang khoá (đã chốt nội dung hoặc đã giao) thì mở lại được ngay tại đây.
  const reopenable = finalized || (contentLocked && hasPackages);
  /** Mở lại nội dung để sửa: thu hồi quyền đọc của các bé (nếu đã giao) rồi mở khoá; các gói cũ không dùng được nữa. */
  const reopenContent = async () => {
    if (!story) return;
    const id = story.storyId;
    const grants = h.workflow
      .filter((o) => o.kind === "FamilyConfirmation" && !o.revokedAt)
      .map((o) => o.result as B.ParentFamilyConfirmationDto)
      .filter(Boolean);
    const names = grants
      .map(
        (g) =>
          kids.find((k) => k.id === g.childProfileId)?.nickname ??
          `bé #${g.childProfileId}`,
      )
      .join(", ");
    const ask = grants.length
      ? `Truyện đang giao cho ${names}. Mở lại sẽ thu hồi quyền đọc của bé và các gói hiện có không dùng được nữa. Sửa xong, bạn tạo gói và giao lại. Tiếp tục?`
      : "Mở lại để sửa nội dung? Các gói hiện có sẽ không dùng được nữa. Sửa xong, bạn tạo gói mới cho các bé.";
    if (!(await confirmDialog(ask))) return;
    // Mỗi lệnh dùng token mới nhất của bản nháp (thu hồi và mở lại đều có thể đổi token).
    const r = await h.execute(async (): Promise<ApiResponse<unknown>> => {
      const fresh = async () => {
        const d = await service.get(id);
        return d.success && d.data
          ? {
              ok: true as const,
              cmd: {
                operationId: crypto.randomUUID(),
                revisionToken: d.data.story.revisionToken,
                baseVersionId: d.data.story.selectedVersionId,
              },
            }
          : { ok: false as const, res: d };
      };
      for (const g of grants) {
        const f = await fresh();
        if (!f.ok) return f.res;
        const x = await service.revokeFamily(id, {
          ...f.cmd,
          confirmationId: g.confirmationId,
        } as B.ParentFamilyRevokeRequest);
        if (!x.success) return x;
      }
      const f = await fresh();
      if (!f.ok) return f.res;
      return parentPackageService.reopen(id, f.cmd);
    });
    if (r?.success) {
      const packages = await parentPackageService.list(id);
      if (packages.success) onPkList(packages.data ?? []);
      // Keep unsaved edits while refreshing the lock and revision token.
      await h.load(id);
      h.setNote(
        "Đã mở lại. Bạn sửa nội dung rồi lưu, sau đó tạo gói mới cho các bé.",
      );
      setStepId("write");
    }
  };
  const saved =
    !dirty &&
    !!story?.selectedVersionId &&
    !!h.version &&
    h.version.versionId === story.selectedVersionId &&
    !!h.version.content.trim();
  const step = (n: number) => <span className="pa-num">{n}</span>;
  // Các bước của luồng soạn truyện; bước sau chỉ mở khi bước trước đã xong.
  const writeStep = {
    id: "write" as StepId,
    label: "Soạn nội dung",
    note: dirty
      ? "Có thay đổi chưa lưu"
      : saved
        ? "Đã lưu"
        : h.version && !h.version.content.trim()
          ? "Chưa có nội dung"
          : "Chưa lưu",
    done: saved,
    locked: false,
  };
  const pk = packageProgress(pkList, h.workflow);
  // Gói đang kiểm tra / tạo học liệu hoặc đang gửi command gói: khoá chuyển bước, mở lại và bản nháp mới.
  const pkBusy = (multi && packagesBusy(pkList)) || packageCommandBusy;
  // Cách nhiều bé: ba bước sau cùng nằm trong khung "Gói cho từng bé", bấm bước nào thì cuộn tới phần đó.
  const steps: {
    id: StepId;
    label: string;
    note: string;
    done: boolean;
    locked: boolean;
  }[] = multi
    ? [
        writeStep,
        {
          id: "packages",
          label: "Chọn bé",
          note: pk.total
            ? `${pk.total} bé nhận truyện`
            : !saved
              ? "Lưu nội dung trước"
              : "Chưa chọn bé",
          done: pk.total > 0,
          locked: !saved && !hasPackages,
        },
        {
          id: "pk-make",
          label: "Tạo học liệu",
          note: !pk.total
            ? "Chọn bé trước"
            : pk.learning === pk.total
              ? "Đã xong"
              : "Chưa xong",
          done: pk.total > 0 && pk.learning === pk.total,
          locked: !pk.total,
        },
        {
          id: "pk-media",
          label: "Tranh và giọng đọc",
          note: !pk.total
            ? "Chọn bé trước"
            : pk.prepared === pk.total
              ? "Đã xong"
              : "Chưa xong",
          done: pk.total > 0 && pk.prepared === pk.total,
          locked: !pk.total,
        },
        {
          id: "pk-send",
          label: "Chốt và giao",
          note: !pk.total
            ? "Chọn bé trước"
            : pk.delivered === pk.total
              ? "Đã giao"
              : "Chưa giao",
          done: pk.total > 0 && pk.delivered === pk.total,
          locked: !pk.total,
        },
      ]
    : [
        writeStep,
        {
          id: "confirm",
          label: "Xác nhận cho bé",
          note: confirmation
            ? "Đã xác nhận"
            : !saved
              ? "Lưu nội dung trước"
              : check && !check.canPrepare
                ? "Cần sửa nội dung"
                : "Chưa xác nhận",
          done: !!confirmation,
          locked: !saved,
        },
        {
          id: "media",
          label: "Tranh và giọng đọc",
          note: !mediaActive ? "Tùy chọn" : mediaReady ? "Đã tạo xong" : "Đang tạo hoặc chờ xác nhận",
          done: mediaActive && mediaReady === true,
          locked: !saved || !confirmation,
        },
        {
          id: "deliver",
          label: "Chuẩn bị và giao",
          note: grant
            ? "Đã giao cho bé"
            : preparation
              ? "Đã chuẩn bị"
              : "Chưa giao",
          done: !!grant,
          locked: !saved || !confirmation,
        },
      ];
  // Cột bước: chỉ mở bước đã qua; bấm bước cũ thì chỉ xem, sửa phải bấm Quay lại.
  // Cách nhiều bé không có nút "Bước tiếp theo" nên bấm bước chưa làm là chuyển hẳn sang bước đó.
  const rail = stepRail(steps, stepId, viewId, setViewId, multi ? setStepId : undefined);
  const active = rail.active;
  const inPackages = PACKAGE_STEPS.includes(active.id);
  // Bấm bước 3 hoặc 4 của cách nhiều bé: cuộn tới thẻ gói hoặc phần giao.
  useEffect(() => {
    const target =
      active.id === "pk-make" || active.id === "pk-media"
        ? ".fp-card"
        : active.id === "pk-send"
          ? ".fp-deliver, .fp-foot"
          : null;
    if (target)
      stageRef.current
        ?.querySelector(target)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [active.id, stageRef]);
  // Đang ở bước Tạo học liệu và vừa thấy học liệu của mọi bé tạo xong (sau khi đã thấy còn đang tạo) thì tự chuyển sang bước Tranh và giọng đọc.
  const learningReady = pk.total > 0 && pk.learning === pk.total;
  const sawLearningPending = useRef(false);
  useEffect(() => {
    sawLearningPending.current = false;
  }, [storyKey]);
  useEffect(() => {
    if (!learningReady) {
      if (pkBusy) sawLearningPending.current = true;
      return;
    }
    // Tranh và giọng đọc còn đang tạo thì thanh bước bị khoá, nên chuyển luôn sang bước 4 để bạn theo dõi.
    if ((sawLearningPending.current || pkBusy) && active.id === "pk-make" && !rail.reviewing) {
      sawLearningPending.current = false;
      setStepId("pk-media");
    }
  }, [learningReady, pkBusy, active.id, rail.reviewing]);
  // Vào bước Xác nhận mà bản đã lưu chưa được kiểm tra thì tự kiểm tra (mỗi phiên bản một lần; lỗi thì có nút "Kiểm tra lại").
  const autoChecked = useRef<number | null>(null);
  const versionId = story?.selectedVersionId ?? null;
  useEffect(() => {
    if (
      active.id !== "confirm" ||
      rail.reviewing ||
      !saved ||
      check ||
      confirmation ||
      !canWrite ||
      versionId === null ||
      autoChecked.current === versionId
    )
      return;
    autoChecked.current = versionId;
    void h.write((id, cmd) => service.check(id, cmd));
  });
  const stepNav = (
    prev: StepId | null,
    next: StepId | null,
    nextOk: boolean,
    label = "Bước tiếp theo",
    onNext?: () => void | Promise<void>,
  ) => (
    <div className="pa-actions bar">
      {prev && (
        <button
          className="btn btn-g"
          disabled={pkBusy}
          onClick={() => setStepId(prev)}
        >
          <ArrowLeft className="ic" />
          Quay lại
        </button>
      )}
      {next && (
        <button
          className="btn btn-p push"
          disabled={!nextOk}
          onClick={() => void (onNext ? onNext() : setStepId(next))}
        >
          {label}
          <ArrowRight className="ic" />
        </button>
      )}
    </div>
  );
  // Bước 1: chưa lưu thì nút tiếp theo tự lưu phiên bản rồi mới sang bước Kiểm tra.
  const loadPreview = () => {
    if (!story || !preparation) return;
    setPreview(null);
    void h
      .execute(() => service.preview(story.storyId, preparation.preparationId))
      .then((r) => {
        if (r?.success) setPreview(r.data);
      });
  };
  const previewBlock = story &&
    preparation &&
    preview &&
    preview.storyVersionId === story.selectedVersionId && (
      <div className="pa-confirmed">
        <b>{preview.title}</b>
        {preview.segments.map((s) => (
          <p key={s.order}>{s.text}</p>
        ))}
        <FamilyMediaPreview preparation={preview} />
        {preview.missingRequirements.length > 0 && (
          <ul className="pa-issues">
            {preview.missingRequirements.map((r) => (
              <li className="warn" key={r}>
                {r}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  // Bước Xác nhận: nút tiếp theo xác nhận nội dung (bốn ô tích đã đủ) rồi mới sang bước sau.
  const confirmAndNext = async () => {
    if (!check) return;
    const r = await h.write((id, cmd) =>
      service.confirmContent(id, {
        ...cmd,
        checkId: check.checkId,
        checklist,
        acknowledgeAssessmentWarnings: needsAck && acknowledged,
      }),
    );
    if (r?.success) setStepId("media");
  };
  const nextAfterWrite: StepId = multi ? "packages" : "confirm";
  const saveThenNext = async () => {
    if (!canWrite) return;
    if (await h.save({ ...form, assistanceReferences: assistanceRefs })) {
      setAssistanceRefs([]);
      setStepId(nextAfterWrite);
    }
  };
  return (
    <section className="ws dock pa-ws">
      <div className="pane st-page">
        <div className="st-body pa-body">
          {h.note && story && (
            <p className="notice" role="status">
              {h.note}
            </p>
          )}
          {h.uncertain && (
            <p className="notice warn">
              Chưa rõ máy chủ đã nhận lệnh. Không tạo thao tác mới.{" "}
              <button
                className="btn btn-s"
                disabled={h.busy}
                onClick={() => void h.retry()}
              >
                Thử lại
              </button>
            </p>
          )}

          {/* Bé đang soạn cho (hoặc truyện gia đình), và nút tạo bản nháp mới */}
          <div className="pa-top">
            <span className="pa-kid">
              {child ? (
                <>
                  <ShieldCheck className="ic" aria-hidden />
                  Soạn cho {kidName}
                  {onChangeKid && !story?.selectedVersionId && (
                    <button
                      className="btn btn-g pa-kid-change"
                      onClick={async () => {
                        if (!dirty || (await confirmDialog("Bỏ thay đổi chưa lưu để đổi bé?"))) onChangeKid();
                      }}
                      title="Đổi bé"
                      aria-label={`Đổi bé, đang soạn cho ${kidName}`}
                    >
                      <UserRoundPen className="ic" />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <BookOpen className="ic" aria-hidden />
                  Soạn truyện gia đình
                </>
              )}
            </span>
            {story && <StoryHistory actor="parent" storyId={story.storyId}/>}
            {story && switchable.length > 1 && switchable.some((s) => s.storyId === story.storyId) && (
              <select
                className="pa-story-switch"
                aria-label="Chuyển sang truyện đang soạn khác"
                value={story.storyId}
                disabled={h.busy || h.uncertain || packageCommandBusy}
                onChange={async (e) => {
                  const id = Number(e.target.value);
                  if (id === story.storyId) return;
                  if (!dirty || (await confirmDialog("Bỏ thay đổi chưa lưu để mở truyện khác?"))) void h.load(id, true, true);
                }}
              >
                {switchable.map((s) => (
                  <option key={s.storyId} value={s.storyId}>
                    {(s.title || "Truyện chưa đặt tên").slice(0, 40)}
                  </option>
                ))}
              </select>
            )}
            {story && (
              <button
                className="btn btn-g pa-new-draft-btn"
                // Gói đang tạo học liệu vẫn cho tạo bản nháp mới (giới hạn số truyện cùng lúc do Backend giữ); chỉ chặn khi đang gửi lệnh gói.
                disabled={h.busy || h.uncertain || !canAssign || packageCommandBusy || atLimit || story.selectedVersionId == null}
                title={atLimit ? "Bạn đang có 2 truyện dở dang. Hãy hoàn tất hoặc bỏ một truyện trước khi tạo truyện mới." : story.selectedVersionId == null ? "Hãy lưu nội dung truyện này trước khi tạo truyện mới." : undefined}
                onClick={async () => {
                  if (
                    !dirty ||
                    (await confirmDialog(
                      "Bỏ thay đổi chưa lưu để tạo bản nháp mới?",
                    ))
                  ) {
                    void startDraft();
                  }
                }}
              >
                <FilePlus2 className="ic" />
                Bản nháp mới
              </button>
            )}
            {story && !delivered && (
              <button
                className="btn btn-g pa-abandon-btn"
                disabled={h.busy || h.uncertain || packageCommandBusy}
                title="Bỏ truyện đang soạn và thoát"
                onClick={() => void abandonStory()}
              >
                <Trash2 className="ic" />
                Bỏ truyện
              </button>
            )}
          </div>

          {!story && (
            <div className="empty pa-loading-empty">
              <b className="display">
                {h.note && !h.busy
                  ? "Chưa mở được bản nháp"
                  : "Đang chuẩn bị bản nháp…"}
              </b>
              <span>
                {h.note && !h.busy
                  ? h.note
                  : "Sắp mở trình soạn nội dung."}
              </span>
              {h.note && !h.uncertain && (
                <button
                  className="btn btn-s"
                  disabled={h.busy}
                  onClick={async () => {
                    h.setNote("");
                    if (!h.list) h.refreshList();
                    else if (!(await h.retryOpen())) void startDraft();
                  }}
                >
                  <RefreshCw className="ic" />
                  Thử lại mở bản nháp
                </button>
              )}
            </div>
          )}

          {story && (
            <div className="pa-flow">
              {/* Thanh bước ngang trên đỉnh: bước chưa mở khoá thì mờ đi và ghi rõ cần làm gì trước. */}
              <StepRail steps={steps} rail={rail} frozen={pkBusy} />

              <div className="pa-stage" ref={stageRef}>
                <StepReview rail={rail} onEdit={setStepId}>
                  {active.id === "write" && (
                    <div className="pa-write-split">
                      <div className="pa-write-main">
                        {h.draft && (
                          <section className="pa-card pa-setup-strip" aria-label="Thiết lập bài">
                            <ParentSetupPanel
                              key={story.storyId + ":" + story.revisionToken}
                              draft={h.draft}
                              disabled={!canWrite || dirty}
                              onSave={(value) =>
                                void h.write((id, cmd) =>
                                  service.setup(id, { ...cmd, ...value }),
                                )
                              }
                            />
                          </section>
                        )}
                        <section
                          className="pa-card pa-manuscript-card"
                          aria-label="Soạn nội dung"
                        >
                          <div className="pa-head">
                            <h3>{step(1)}Soạn nội dung</h3>
                            {h.draft && (
                              <span
                                className="pa-for"
                                title={
                                  h.draft.childProfileId
                                    ? "Bản nháp này được tạo cho bé này"
                                    : "Bản nháp giao cho nhiều bé, mỗi bé một gói riêng"
                                }
                              >
                                Dành cho:{" "}
                                <b>
                                  {h.draft.childProfileId
                                    ? (kids.find(
                                        (k) => k.id === h.draft!.childProfileId,
                                      )?.nickname ??
                                      `bé #${h.draft.childProfileId}`)
                                    : "nhiều bé"}
                                </b>
                              </span>
                            )}
                            {h.version && (
                              <span className="pill draft">
                                V{h.version.versionNo}
                              </span>
                            )}
                            {(dirty || !h.version) && (
                              <span className="pill wait">Chưa lưu</span>
                            )}
                            {contentLocked && (
                              <span
                                className="pill draft"
                                title={
                                  reopenable
                                    ? "Nội dung đã chốt để tạo gói; bấm Mở lại để sửa."
                                    : "Bản này đã giao cho bé; thu hồi quyền đọc ở bước 4 trước khi sửa."
                                }
                              >
                                <Lock className="ic" aria-hidden />
                                Chỉ xem
                              </span>
                            )}
                            <div className="pa-head-tools">
                              {reopenable && (
                                <button
                                  className="btn btn-s pa-reopen"
                                  disabled={
                                    h.busy ||
                                    h.uncertain ||
                                    !canApprove ||
                                    !canAssign ||
                                    pkBusy
                                  }
                                  onClick={() => void reopenContent()}
                                >
                                  <LockOpen className="ic" />
                                  Mở lại để sửa
                                </button>
                              )}
                              <button
                                className="btn btn-g icon-only"
                                disabled={h.busy || h.uncertain}
                                onClick={() => void h.load(story.storyId)}
                                aria-label="Đồng bộ"
                                title="Đồng bộ quyền và trạng thái, giữ bản đang sửa"
                              >
                                <RefreshCw className="ic" />
                              </button>
                            </div>
                          </div>
                          {contentLocked && (
                            <p className="notice warn" role="status">
                              {reopenable
                                ? 'Nội dung đã chốt để tạo gói cho các bé nên chỉ xem được. Muốn sửa, bấm "Mở lại để sửa".'
                                : "Bản này đã giao cho bé nên chỉ xem được. Muốn sửa, hãy thu hồi quyền đọc ở bước Chuẩn bị và giao."}
                            </p>
                          )}
                          {!contentLocked && h.version && !h.version.content.trim() && !form.content.trim() && (
                            <p className="notice warn" role="status">
                              Bản đã lưu chưa có nội dung truyện. Hãy điền nội dung rồi lưu trước khi tạo gói cho bé.
                            </p>
                          )}
                          <fieldset
                            className="pa-fieldset"
                            disabled={!canWrite}
                          >
                            <div className="pa-import-bar">
                              <span className="pa-import-label">
                                Nhập nhanh hoặc dùng tệp mẫu:
                              </span>
                              <div className="pa-actions">
                                <button
                                  type="button"
                                  className="btn btn-g pa-import-btn"
                                  disabled={reading}
                                  title={
                                    "Tệp .txt hoặc .docx, có thể ghi theo mục:\nTên truyện: …\nNội dung: … (phần truyện viết tiếp bên dưới)"
                                  }
                                  onClick={() => fileRef.current?.click()}
                                >
                                  <Upload className="ic" />
                                  {reading ? "Đang đọc tệp…" : "Nhập từ tệp"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-g pa-import-btn"
                                  disabled={reading}
                                  onClick={() => setPasting(true)}
                                  title="Dán cả bài; nếu bài có dòng Tên truyện:, Nội dung: thì tự tách vào từng ô"
                                >
                                  <ClipboardPaste className="ic" />
                                  Dán văn bản
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-g pa-import-btn"
                                  onClick={downloadTemplate}
                                  title="Tải tệp mẫu .txt để điền Tên truyện và Nội dung"
                                >
                                  <Download className="ic" />
                                  Tải tệp mẫu
                                </button>
                                <input
                                  ref={fileRef}
                                  type="file"
                                  accept=".txt,.docx"
                                  hidden
                                  aria-label="Chọn tệp truyện (.txt, .docx)"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = "";
                                    if (f) void loadFile(f);
                                  }}
                                />
                              </div>
                            </div>
                            <StoryFields
                              form={form}
                              onChange={(p) => setForm((f) => ({ ...f, ...p }))}
                              onSelect={setSelection}
                              selectHint="Đặt con trỏ ở chỗ muốn chèn đoạn AI viết"
                              showDeclarations={false}
                            />
                            <SentenceEndHint
                              content={form.content}
                              onFix={(content) =>
                                setForm((f) => ({ ...f, content }))
                              }
                            />
                          </fieldset>
                          {pasting && (
                            <Dialog
                              title="Dán văn bản"
                              onClose={() => setPasting(false)}
                              wide
                            >
                              <label className="field">
                                <span className="lbl">
                                  Nội dung{" "}
                                  <InfoTip text="Dán cả bài. Nếu bài theo tệp mẫu (Tên truyện:, Nội dung:) thì sẽ tự tách vào từng ô." />
                                </span>
                                <textarea
                                  className="inp"
                                  rows={12}
                                  value={pasteText}
                                  onChange={(e) => setPasteText(e.target.value)}
                                  placeholder="Dán truyện vào đây"
                                  autoFocus
                                />
                              </label>
                              <div className="row pa-dialog-foot">
                                <button
                                  className="btn btn-g"
                                  onClick={() => setPasting(false)}
                                >
                                  Hủy
                                </button>
                                <button
                                  className="btn btn-p"
                                  disabled={reading || !pasteText.trim()}
                                  onClick={() => void loadPaste()}
                                >
                                  <Eye className="ic" />
                                  {reading ? "Đang đọc…" : "Xem trước"}
                                </button>
                              </div>
                            </Dialog>
                          )}
                          {importing && (
                            <ParentImportPreview
                              key={importing.preview.previewToken}
                              storyId={story.storyId}
                              pending={importing}
                              defaults={{
                                title: form.title,
                                sourceDeclaration: form.sourceDeclaration,
                                rightsDeclaration: form.rightsDeclaration,
                              }}
                              beforeConfirm={async () =>
                                !dirty ||
                                (await confirmDialog(
                                  "Phần đang soạn chưa lưu sẽ được thay bằng nội dung nhập. Tiếp tục?",
                                ))
                              }
                              onFill={(f) => void fillImport(f)}
                              onSaved={importSaved}
                              onConflict={() => {
                                setImporting(null);
                                void h.load(story.storyId);
                              }}
                              onClose={() => setImporting(null)}
                            />
                          )}
                          {stepNav(
                            null,
                            nextAfterWrite,
                            saved ||
                              (dirty &&
                                !!form.content.trim() &&
                                canWrite &&
                                !h.busy),
                            reselectMode && multi
                              ? dirty
                                ? "Lưu và chọn lại thành phần gói"
                                : "Chọn lại thành phần gói"
                              : dirty
                                ? "Lưu và tiếp tục"
                                : "Bước tiếp theo",
                            dirty ? saveThenNext : undefined,
                          )}
                        </section>
                      </div>

                      <aside
                        className="pa-write-rail"
                        aria-label="Công cụ hỗ trợ soạn"
                      >
                        <WriteToolTabs tools={[{ id: "outline", label: "Mẫu dàn ý" }, { id: "guides", label: "Hỗ trợ diễn đạt" }, { id: "ai-outline", label: "AI viết đoạn" }]}>
                        <ToolPanel id="outline">
                          <fieldset className="pa-fieldset" disabled={!canWrite}>
                            <StoryOutlineTemplates purpose={h.draft?.purpose ?? "free"} ageBand={story.ageBand}
                              onInsert={text => setForm(f => ({ ...f, content: f.content ? `${f.content}\n\n${text}` : text }))} />
                          </fieldset>
                        </ToolPanel>
                        <ToolPanel id="guides">
                        <section
                          className="pa-card pa-rail-card"
                          aria-label="Câu hỏi và hướng dẫn soạn"
                        >
                          <fieldset
                            className="pa-fieldset"
                            disabled={!canWrite}
                          >
                            <AuthoringGuides key={h.draft?.purpose ?? "free"} purpose={h.draft?.purpose}
                              onInsert={(text) =>
                                setForm((f) => ({
                                  ...f,
                                  content: f.content
                                    ? `${f.content}\n\n${text}`
                                    : text,
                                }))
                              }
                            />
                          </fieldset>
                        </section>
                        </ToolPanel>
                        <ToolPanel id="ai-outline">
                          <ParentOutlineAiTab
                            key={story.storyId}
                            story={story}
                            snapshot={{ title: form.title, content: form.content }}
                            selection={selection}
                            canUseAi={!!h.draft?.canUseAiAssistance}
                            aiUnavailableReason={h.draft?.aiUnavailableReason ?? null}
                            disabled={!canWrite || h.busy}
                            onApply={(next, ref) => {
                              setForm((f) => ({ ...f, title: next.title, content: next.content }));
                              setAssistanceRefs((list) => addAssistanceRef(list, ref));
                            }}
                          />
                        </ToolPanel>
                        </WriteToolTabs>
                      </aside>
                    </div>
                  )}

                  {active.id === "confirm" && (
                    <section
                      className="pa-card"
                      aria-label="Xác nhận nội dung cho bé"
                    >
                      <div className="pa-head">
                        <h3>{step(2)}Xác nhận nội dung cho bé</h3>
                        {!grant && (
                          <button
                            className="btn btn-s"
                            disabled={h.busy || h.uncertain || mediaActive}
                            title={
                              mediaActive
                                ? "Đang tạo tranh và giọng đọc, chờ xong rồi chuyển"
                                : "Mỗi bé có gói học liệu, tranh và giọng đọc riêng, giao nhiều bé trong một lần"
                            }
                            onClick={async () => {
                              // Đã xác nhận theo cách một bé thì hỏi lại: cách nhiều bé kiểm tra và tạo học liệu riêng cho từng bé.
                              if (
                                confirmation &&
                                !(await confirmDialog(
                                  `Chuyển sang giao cho nhiều bé? Phần đã xác nhận cho ${kidName} không dùng ở cách này; mỗi bé được kiểm tra và tạo gói riêng.`,
                                ))
                              )
                                return;
                              oneChildStory.current = null;
                              setMulti(true);
                              setStepId("packages");
                            }}
                          >
                            <Users className="ic" />
                            Giao cho nhiều bé
                          </button>
                        )}
                      </div>
                      {h.version && (
                        <div className="pa-confirmed">
                          <b>{h.version.title || "Truyện chưa đặt tên"}</b>
                          <p>{h.version.content}</p>
                        </div>
                      )}
                      {confirmation ? (
                        <>
                          <StepDone />
                          {(
                            Object.keys(
                              CHECK_LABEL,
                            ) as (keyof B.ParentChecklist)[]
                          ).map((k) => (
                            <label className="pa-check" key={k}>
                              <input
                                type="checkbox"
                                checked={!!confirmation.checklist?.[k]}
                                disabled
                                readOnly
                              />
                              {CHECK_LABEL[k]}
                            </label>
                          ))}
                        </>
                      ) : (
                        <>
                          {!check && (
                            <span
                              className="pill wait pa-fit-pill"
                              role="status"
                            >
                              {h.busy
                                ? "Đang kiểm tra nội dung…"
                                : "Chưa kiểm tra bản đã lưu"}
                            </span>
                          )}
                          {check && (
                            <>
                              {check.grayZoneStatus && (
                                <span
                                  className={`pill ${assessmentStatusView(check.grayZoneStatus).tone} pa-fit-pill`}
                                >
                                  Kiểm tra an toàn (AI):{" "}
                                  {
                                    assessmentStatusView(check.grayZoneStatus)
                                      .label
                                  }
                                </span>
                              )}
                              <AssessmentWarnings warnings={safetyWarnings} />
                              {(check.errors.length > 0 ||
                                check.warnings.length > 0) && (
                                <ul className="pa-issues">
                                  {check.errors.map((e) => (
                                    <li className="err" key={e}>
                                      {/* AI chặn thì phụ huynh tự sửa được, không phải chờ kiểm duyệt viên. */}
                                      {issueText(
                                        safetyBlocked &&
                                          e === "SAFETY_MODERATION_REQUIRED"
                                          ? "MODERATION_HARD_BLOCK"
                                          : e,
                                      )}
                                    </li>
                                  ))}
                                  {check.warnings.map((e) => (
                                    <li className="warn" key={e}>
                                      {issueText(e)}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {check.errors.includes(
                                "READABILITY_POLICY_NOT_MET",
                              ) &&
                                h.version && (
                                  <ReadabilityHints
                                    content={h.version.content}
                                  />
                                )}
                              {check.canPrepare &&
                                check.errors.length === 0 &&
                                safetyWarnings.length === 0 && (
                                  <span className="pill ok pa-fit-pill">
                                    <Check className="ic" aria-hidden />
                                    Kiểm tra tự động: không có lỗi
                                  </span>
                                )}
                              <span className="pill draft">
                                {COVERAGE_VI[check.coverage] ?? check.coverage}
                              </span>
                            </>
                          )}
                          {check?.canPrepare && (
                            <>
                              {needsAck && (
                                <AssessmentAcknowledgement
                                  key={check.checkId}
                                  kidName={kidName}
                                  checked={acknowledged}
                                  disabled={!canWrite}
                                  onChange={(on) =>
                                    setAcknowledgedCheckId(
                                      on ? check.checkId : null,
                                    )
                                  }
                                />
                              )}
                              {(
                                Object.keys(
                                  checklist,
                                ) as (keyof B.ParentChecklist)[]
                              ).map((k) => (
                                <label className="pa-check" key={k}>
                                  <input
                                    type="checkbox"
                                    checked={checklist[k]}
                                    disabled={!canWrite}
                                    onChange={(e) =>
                                      setChecklist((c) => ({
                                        ...c,
                                        [k]: e.target.checked,
                                      }))
                                    }
                                  />
                                  {CHECK_LABEL[k]}
                                </label>
                              ))}
                            </>
                          )}
                          {check && !check.canPrepare && (
                            <p className="notice warn">
                              Quay lại bước 1 sửa nội dung rồi lưu, hệ thống sẽ
                              kiểm tra lại.
                            </p>
                          )}
                          {(!check ||
                            !check.canPrepare ||
                            check.grayZoneStatus === "Unavailable") && (
                            <div className="pa-actions">
                              <button
                                className="btn btn-s"
                                disabled={!canWrite}
                                onClick={() =>
                                  void h.write((id, cmd) =>
                                    service.check(id, cmd),
                                  )
                                }
                              >
                                <ShieldCheck className="ic" />
                                Kiểm tra lại
                              </button>
                            </div>
                          )}
                        </>
                      )}
                      {stepNav(
                        "write",
                        "media",
                        !!confirmation ||
                          (!!check?.canPrepare &&
                            canWrite &&
                            !!canApprove &&
                            (!needsAck || acknowledged) &&
                            Object.values(checklist).every(Boolean)),
                        confirmation
                          ? "Bước tiếp theo"
                          : "Xác nhận và tiếp tục",
                        confirmation ? undefined : confirmAndNext,
                      )}
                    </section>
                  )}

                  {active.id === "media" && (
                    <>
                      {confirmation && story.selectedVersionId && (
                        <ParentManualMedia
                          key={`media:${story.storyId}:${story.selectedVersionId}`}
                          storyId={story.storyId}
                          versionId={story.selectedVersionId}
                          active={mediaActive}
                          onWorkingChange={(working) => { if (working) setMediaReady(false); }}
                          onReady={() => setMediaReady(true)}
                          disabled={
                            !canWrite ||
                            !canApprove ||
                            !h.draft?.canUseAiAssistance
                          }
                          onGenerate={(narrationMode) =>
                            void h.write((id, cmd) =>
                              service.generateMedia(id, {
                                ...cmd,
                                contentConfirmationId:
                                  confirmation.confirmationId,
                                ...(narrationMode === 'directed' ? { narrationMode } : {}),
                              }),
                            )
                          }
                          onChanged={() => {
                            setPreview(null);
                            void h.load(story.storyId);
                          }}
                        />
                      )}
                      {stepNav("confirm", "deliver", true)}
                    </>
                  )}

                  {inPackages && story.selectedVersionId && (
                    <>
                      <FamilyPackages
                        key={story.storyId}
                        view={
                          active.id === "pk-make"
                            ? "make"
                            : active.id === "pk-media"
                              ? "media"
                            : active.id === "pk-send"
                              ? "send"
                              : "choose"
                        }
                        onCreated={() => setStepId("pk-make")}
                        story={story}
                        kids={kids}
                        defaultChildId={h.draft?.childProfileId ?? null}
                        workflow={h.workflow}
                        canWrite={
                          !h.busy && !h.uncertain && !!canApprove && !!canAssign
                        }
                        reselectMode={reselectMode}
                        onReselectDone={() => {
                          setReselectMode(false);
                          setStepId("pk-make");
                        }}
                        onCancelReselect={() => setReselectMode(false)}
                        onBusyChange={setPackageCommandBusy}
                        onReload={() => h.load(story.storyId)}
                        onList={onPkList}
                        onBack={
                          hasPackages
                            ? undefined
                            : () => {
                                oneChildStory.current = story.storyId;
                                setMulti(false);
                                setStepId("confirm");
                              }
                        }
                      />
                      <div className="pa-actions bar">
                        <button
                          className="btn btn-g"
                          disabled={pkBusy || h.busy || h.uncertain}
                          onClick={() => {
                            setReselectMode(true);
                            setViewId(null);
                            setStepId("write");
                          }}
                        >
                          <ArrowLeft className="ic" />
                          Chỉnh sửa truyện và gói
                        </button>
                        {(active.id === "pk-make" ||
                          active.id === "pk-media") && (
                          <button
                            className="btn btn-p push"
                            // Có ít nhất một bé xong bước này là đi tiếp; bé bị chặn không giữ chân các bé khác.
                            disabled={
                              pkBusy ||
                              h.busy ||
                              !(active.id === "pk-make"
                                ? pk.learning
                                : pk.prepared)
                            }
                            onClick={() => {
                              setViewId(null);
                              setStepId(
                                active.id === "pk-make" ? "pk-media" : "pk-send",
                              );
                            }}
                          >
                            Bước tiếp theo
                            <ArrowRight className="ic" />
                          </button>
                        )}
                        {grant && onDone && (
                          <button className="btn btn-p push" onClick={onDone}>
                            Về Truyện của tôi
                            <ArrowRight className="ic" />
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {active.id === "deliver" && (
                    <section
                      className="pa-card"
                      aria-label="Giao truyện cho bé"
                    >
                      <div className="pa-head">
                        <h3>
                          {step(4)}Giao truyện cho {kidName}{" "}
                          <InfoTip text="Chuẩn bị bản đọc từ nội dung đã xác nhận, xem trước đúng như bé sẽ thấy, rồi mới giao cho bé." />
                        </h3>
                      </div>
                      {confirmation && !grant && (
                        <div className="pa-step">
                          <div className="pa-actions">
                            {canWrite && (
                              <button
                                className="btn btn-s"
                                onClick={() => {
                                  setPreview(null);
                                  void h.write((id, cmd) =>
                                    service.prepare(id, {
                                      ...cmd,
                                      contentConfirmationId:
                                        confirmation.confirmationId,
                                      segmentEnds: null,
                                    }),
                                  );
                                }}
                              >
                                <FileText className="ic" />
                                {preparation
                                  ? "Chuẩn bị lại"
                                  : "Chuẩn bị bản đọc"}
                              </button>
                            )}
                            {preparation && (
                              <button
                                className="btn btn-s"
                                disabled={h.busy}
                                onClick={loadPreview}
                              >
                                <Eye className="ic" />
                                Xem trước
                              </button>
                            )}
                          </div>
                          {previewBlock}
                          {preparation &&
                            preview &&
                            preview.storyVersionId ===
                              story.selectedVersionId && (
                              <div className="pa-actions">
                                <button
                                  className="btn btn-ok"
                                  disabled={
                                    !canWrite ||
                                    !canApprove ||
                                    !canAssign ||
                                    !preview.isReady
                                  }
                                  onClick={async () => {
                                    if (
                                      !(await confirmDialog(
                                        `Giao truyện này cho ${kidName} đọc? Sau khi giao, nội dung chỉ xem được cho tới khi bạn thu hồi.`,
                                      ))
                                    )
                                      return;
                                    void h.write((id, cmd) =>
                                      service.confirmFamily(id, {
                                        ...cmd,
                                        preparationId: preview.preparationId,
                                      }),
                                    );
                                  }}
                                >
                                  <Send className="ic" />
                                  Giao cho bé
                                </button>
                              </div>
                            )}
                        </div>
                      )}
                      {grant && (
                        <div className="pa-step">
                          <StepDone label={`Đã giao cho ${kidName}`} />
                          {preparation && (
                            <div className="pa-actions">
                              <button
                                className="btn btn-s"
                                disabled={h.busy}
                                onClick={loadPreview}
                              >
                                <Eye className="ic" />
                                Xem lại bản đã giao
                              </button>
                            </div>
                          )}
                          {previewBlock}
                          <div className="pa-actions">
                            <button
                              className="btn btn-no"
                              disabled={
                                h.busy ||
                                h.uncertain ||
                                !canApprove ||
                                !canAssign
                              }
                              onClick={async () => {
                                if (
                                  !(await confirmDialog(
                                    `Thu hồi quyền đọc của ${kidName}? Truyện sẽ biến mất khỏi thư viện của bé cho tới khi bạn giao lại.`,
                                  ))
                                )
                                  return;
                                void h.write((id, cmd) =>
                                  service.revokeFamily(id, {
                                    ...cmd,
                                    confirmationId: grant.confirmationId,
                                  }),
                                );
                              }}
                            >
                              <Undo2 className="ic" />
                              Thu hồi quyền đọc
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="pa-actions bar">
                        <button
                          className="btn btn-g"
                          onClick={() => setStepId("media")}
                        >
                          <ArrowLeft className="ic" />
                          Quay lại
                        </button>
                        {grant && onDone && (
                          <button className="btn btn-p push" onClick={onDone}>
                            Về Truyện của tôi
                            <ArrowRight className="ic" />
                          </button>
                        )}
                      </div>
                    </section>
                  )}
                </StepReview>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
