"use client";

import "@/app/styles/features/library/library.css";
import "@/app/styles/features/review/review-tools.css";
import "@/app/styles/features/studio/workflow.css";
import { useEffect, useRef, useState } from "react";
import { FilePlus2 } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { creatorService, newOperationId } from "@/app/services/creatorService";
import type { CreateDraftInput, ManualOutputMode } from "@/app/types/creator";
import { GENRES, OUTPUT_MODE, genreGroupsFor } from "@/app/lib/storyRules";
import { GenrePicker } from "@/app/features/studio/BriefForm";
import { childProfileService } from "@/app/services/childProfileService";
import type { ContentCategory } from "@/app/types/childProfile";
import type { StaffRole } from "@/app/types/auth";
import { READING_LEVELS, levelAboveAge } from "@/app/lib/guardian";
import { readCreatorIdeaReuse, writeCreatorIdeaReuse } from "@/app/features/story-workflow/storyStudioSession";
import { isIdeaReuseDeniedResponse, startIdeaReuseFlow } from "./creatorIdeaReuse";
import { Notice, Page } from "./ui";
import { useUnsavedGuard } from "@/app/lib/leaveGuard";
import CreatorGeneration from "./CreatorGeneration";
import { useAuth } from "@/app/context/AuthContext";
import CreatorEditor from "./CreatorEditor";

const AGE_VALUES = [6, 7, 8, 9, 10] as const;
const OUTPUT_MODES: ManualOutputMode[] = ["learning", "reading_media_only"];
const defaultLevelFor = (age: number) => Math.min(5, Math.max(1, age - 5));
const ageBandFor = (age: number): CreateDraftInput["ageBand"] => (age <= 8 ? "6-8" : "9-10");
const blank = (): CreateDraftInput => ({
  title: "",
  description: "",
  age: 7,
  ageBand: "6-8",
  readingLevel: 2,
  outputMode: "learning",
  genre: GENRES[0],
  experienceMode: "combined",
});

/** Props mà khu nhân viên (StaffApp) truyền cho các trang của Content Creator. */
export type CreatorPageProps = { go: (pageId: string, target?: number | null, query?: Record<string, string | number>) => void; target: number | null; /** Tăng mỗi lần chọn lại từ thông báo để mở lại chi tiết truyện. */ focusTick?: number; /** Truyện AI đang soạn dở trước khi tải lại trang (chỉ trang "Dùng AI" dùng). */ resumeId?: number | null; reuseFrom?: number | null; /** Vai trò đang mở trang, cho màn dùng chung của nhiều vai trò. */ role?: StaffRole };

/** Trang "Dùng AI": tạo truyện mẫu mới bằng AI, hoặc mở lại truyện AI từ Thư viện (`target`). */
export function CreatorCreateAi({ go, target, resumeId = null, reuseFrom = null }: CreatorPageProps) {
  const { user } = useAuth();
  const [eventId, setEventId] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("eventId");
    const id = Number(raw);
    setEventId(raw && Number.isSafeInteger(id) && id > 0 ? id : null);
  }, []);
  if (eventId === undefined) return <p role="status">Đang chuẩn bị trang sáng tác…</p>;
  const hasPendingReuse = reuseFrom != null || (user?.id != null && readCreatorIdeaReuse(user.id) !== null);
  const initialId = target ?? (eventId || hasPendingReuse ? null : resumeId);
  return (
    <CreatorGeneration
      key={`${user?.id}:${initialId ?? "new"}:${eventId ?? "ordinary"}:${reuseFrom ?? "none"}`}
      eventId={eventId}
      initialId={initialId}
      reuseFrom={reuseFrom}
      onBack={() => go("library")}
      onOpenMyStories={() => go("my-stories")}
      onBuyCredits={() => go("account-plan")}
      onReuseIdea={(sid) => void startIdeaReuseFlow({ storyId: sid, userId: user?.id, onNavigate: (pageId) => go(pageId) })}
    />
  );
}

/** Trang "Thủ công" (Luồng 5 Bước 5.8): tạo bản nháp mới rồi soạn, hoặc mở bản nháp có sẵn từ Thư viện (`target`). Mỗi lần lưu là một phiên bản. */
export function CreatorCreateManual({ go, target, reuseFrom = null }: CreatorPageProps) {
  const { user } = useAuth();
  const [openId, setOpenId] = useState<number | null>(target);
  const [form, setForm] = useState<CreateDraftInput>(blank);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [reuseRevoked, setReuseRevoked] = useState(false);
  // Tạo truyện mất mạng thì thử lại đúng thao tác cũ (cùng operationId) để không tạo trùng.
  const createOp = useRef<{ op: string; input: CreateDraftInput } | null>(null);
  // Mô tả lấy từ ý tưởng dùng lại thì không tính là chữ người dùng vừa gõ.
  const typed = !!form.title.trim() || (form.sourceStoryId == null && !!form.description.trim());
  useUnsavedGuard(openId === null && typed, "Bỏ bản nháp chưa tạo? Thông tin bạn vừa nhập sẽ mất.");
  // Creator không bị giới hạn theo hồ sơ bé: tải toàn bộ danh mục đang hoạt động, chia nhóm, có lọc và tìm kiếm.
  const [cats, setCats] = useState<ContentCategory[]>([]);
  useEffect(() => {
    let alive = true;
    void childProfileService.getContentCategoriesCached().then((list) => { if (alive) setCats(list); });
    return () => { alive = false; };
  }, []);
  const genreGroups = cats.length > 0 ? genreGroupsFor(cats, [], []) : [];

  useEffect(() => {
    if (target != null) return;
    const cached = user?.id != null ? readCreatorIdeaReuse(user.id) : null;
    if (cached && (!reuseFrom || cached.sourceStoryId === reuseFrom)) {
      if (user?.id != null) writeCreatorIdeaReuse(user.id, null);
      setForm((prev) => ({
        ...prev,
        description: cached.input.topic ?? prev.description,
        genre: cached.input.genre?.trim() || prev.genre,
        sourceStoryId: cached.sourceStoryId,
      }));
      return;
    }
    if (reuseFrom == null) return;
    const controller = new AbortController();
    void creatorService.getSavedInput(reuseFrom, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      if (!r.success || !r.data) {
        setNote({ ok: false, text: r.message || "Không thể dùng lại ý tưởng từ truyện này." });
        return;
      }
      setForm((prev) => ({
        ...prev,
        description: r.data!.topic ?? prev.description,
        genre: r.data!.genre?.trim() || prev.genre,
        sourceStoryId: reuseFrom,
      }));
    });
    return () => controller.abort();
  }, [target, reuseFrom, user?.id]);

  const create = async () => {
    if (busy || reuseRevoked || !form.title.trim() || (reuseFrom && form.sourceStoryId !== reuseFrom)) return;
    const same = createOp.current && JSON.stringify(createOp.current.input) === JSON.stringify(form);
    if (!same) createOp.current = { op: newOperationId("create"), input: { ...form } };
    const { op, input } = createOp.current!;
    setBusy(true);
    setNote(null);
    setReuseRevoked(false);
    const r = await creatorService.create(op, { ...input, title: input.title.trim(), description: input.description.trim() });
    setBusy(false);
    if (r.ok && r.data) {
      createOp.current = null;
      setOpenId(r.data.storyId);
    } else {
      if (isIdeaReuseDeniedResponse(r)) setReuseRevoked(true);
      setNote({ ok: false, text: r.message });
    }
  };

  if (openId !== null) {
    return (
      <Page title="Soạn truyện mẫu" sub="Truyện mẫu dành cho Thư viện chung, bằng tiếng Việt và không chứa thông tin cá nhân của người thật.">
        <CreatorEditor key={openId} storyId={openId} onBack={() => go("library")} onBuyCredits={() => go("account-plan")} onReuseIdea={(sid) => void startIdeaReuseFlow({ storyId: sid, userId: user?.id, onNavigate: (pageId) => go(pageId) })} />
      </Page>
    );
  }

  const set = (p: Partial<CreateDraftInput>) => setForm((f) => ({ ...f, ...p }));
  const onAgeChange = (age: number) => {
    set({ age, ageBand: ageBandFor(age), readingLevel: defaultLevelFor(age) });
  };
  const modeHint = OUTPUT_MODE[form.outputMode]?.hint ?? "";
  // Giống trang Tạo bằng AI: chọn độ tuổi lẻ (6–10), mức đọc (1–5) và kiểu truyện (Kèm học liệu / Chỉ đọc & nghe).
  return (
    <Page title="Tạo truyện thủ công" sub="Điền thông tin truyện mới rồi mở trình soạn để tự viết nội dung.">
      <Dialog title="Tạo bản nháp truyện mới" wide onClose={() => { if (!busy) go("library"); }}>
        <form className="ce-create" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <Notice note={note} />
          {form.sourceStoryId != null && (
            <div className="notice" role="status" data-inline-notice style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span>Đang dùng lại ý tưởng từ truyện #{form.sourceStoryId}.</span>
            </div>
          )}
          {reuseRevoked && (
            <div className="notice err" role="alert" data-inline-notice style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button type="button" className="btn btn-g" disabled={busy} onClick={() => go("my-stories")}>
                Quay lại Truyện của tôi
              </button>
            </div>
          )}
          <label className="field"><span className="lbl">Tên truyện</span><input className="inp" autoFocus maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <div className="ce-create-row" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            <label className="field"><span className="lbl">Độ tuổi</span>
              <select className="inp" aria-label="Độ tuổi" value={form.age} onChange={(e) => onAgeChange(Number(e.target.value))}>
                {AGE_VALUES.map((age) => <option key={age} value={age}>{age} tuổi</option>)}
              </select>
            </label>
            <div className="field"><label className="lbl" htmlFor="cm-genre">Thể loại</label><GenrePicker id="cm-genre" multiple value={form.genre} groups={genreGroups} fallbackGenres={GENRES} onChange={(v) => set({ genre: v })} /></div>
          </div>
          <label className="field">
            <span className="lbl">Mức đọc</span>
            <select className="inp" aria-label="Mức đọc" value={form.readingLevel} onChange={(e) => set({ readingLevel: Number(e.target.value) })}>
              {READING_LEVELS.map((l) => <option key={l.level} value={l.level}>{l.optionLabel}</option>)}
            </select>
            {levelAboveAge(form.ageBand, form.readingLevel) && (
              <small className="hint" style={{ color: "var(--gold-deep)" }}>
                Mức {form.readingLevel} cao hơn mặt bằng 6–8 tuổi, phù hợp bé đã tự đọc tốt.
              </small>
            )}
          </label>
          <div className="field">
            <span className="lbl" id="cm-output-mode">Kiểu truyện</span>
            <div className="seg" role="group" aria-labelledby="cm-output-mode">
              {OUTPUT_MODES.map((m) => (
                <button type="button" key={m} aria-pressed={form.outputMode === m} className={form.outputMode === m ? "on" : ""} onClick={() => set({ outputMode: m })}>
                  {OUTPUT_MODE[m].label}
                </button>
              ))}
            </div>
            <small className="hint">
              {form.outputMode === "learning"
                ? `Bạn tự viết truyện; AI sẽ hỗ trợ tạo Từ vựng, Câu hỏi đọc hiểu và bộ Tương tác khi nghe riêng cho bé ${form.age} tuổi, cùng Tranh và Giọng đọc.`
                : modeHint}
            </small>
          </div>
          <label className="field"><span className="lbl">Mô tả ngắn</span><textarea className="inp" rows={2} maxLength={1000} value={form.description} onChange={(e) => set({ description: e.target.value })} /></label>
          <p className="notice warn" data-inline-notice>Độ tuổi và kiểu truyện không đổi được sau khi tạo.</p>
          <div className="ce-create-actions">
            <button type="button" className="btn btn-g" disabled={busy} onClick={() => go("library")}>Huỷ</button>
            <button type="submit" className="btn btn-p" disabled={busy || reuseRevoked || !form.title.trim() || (!!reuseFrom && form.sourceStoryId !== reuseFrom)}><FilePlus2 className="ic" />{busy ? "Đang tạo…" : "Tạo bản nháp"}</button>
          </div>
        </form>
      </Dialog>
    </Page>
  );
}
