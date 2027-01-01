"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, RotateCcw, Save, Volume2, X } from "lucide-react";
import { showToast } from "@/app/lib/toast";
import { wordAt } from "@/app/features/kid/scenePictures";
import { useNarrator } from "@/app/features/kid/useNarrator";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import type { ContentGenerationProgressDto, DraftNarrationDto, StoryReviewDto } from "@/app/types/aiStory";
import type { AssistanceReference } from "@/app/types/backendContracts";
import AssistancePanel from "@/app/features/authoring/AssistancePanel";
import type { AssistanceSelection } from "@/app/features/story-workflow/assistanceSelection";
import { safetyHighlightRanges, splitParagraphHighlights } from "@/app/features/story-workflow/safetyWarnings";
import type { SafetyHighlightRange } from "@/app/features/story-workflow/safetyWarnings";
import {
  normalizeSelection, overlapInParagraph, paragraphSelection, paragraphsWithOffsets, type StorySelection,
} from "@/app/features/story-workflow/storySelection";

type ViewProps = {
  story: StoryReviewDto;
  selection: StorySelection | null;
  selectable: boolean;
  showSafetyWarnings?: boolean;
  /** Đoạn Kiểm duyệt viên đánh dấu, tô cùng kiểu với lưu ý an toàn. */
  notes?: SafetyHighlightRange[];
  /** Đoạn đang được đọc to (tính từ 0). */
  readingIndex?: number | null;
  /** Vị trí chữ đang đọc trong đoạn đó. */
  readingChar?: number | null;
  onSelect: (s: StorySelection | null) => void;
};

/** Các phần đọc to khi duyệt: tiêu đề, từng đoạn văn, rồi bài học bé sẽ nghe. Thứ tự phải khớp DraftNarrationParts ở Backend. */
export function listeningParts(story: Pick<StoryReviewDto, "title" | "content" | "lesson" | "lessonMessage">): string[] {
  return [story.title, ...paragraphsWithOffsets(story.content).map((p) => p.text), story.lessonMessage?.trim() || story.lesson || ""];
}

/**
 * Nghe bản thảo bằng đúng giọng sẽ kể cho bé, từng phần một để tạm dừng rồi nghe tiếp đúng đoạn. Máy chủ tạo giọng cho từng phần
 * và giữ lại, nên lần đầu phải chờ còn nghe lại thì có ngay. `active` tắt thì tự dừng.
 */
export function useStoryListening(storyId: number, parts: string[], versionId: number | undefined, active: boolean) {
  const { speak, stop: stopVoice, speaking, charIndex } = useNarrator();
  const [at, setAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const clips = useRef(new Map<number, Promise<DraftNarrationDto>>());
  // Mỗi lần bấm nghe hoặc dừng là một lượt mới; giọng về trễ của lượt cũ bị bỏ qua.
  const turn = useRef(0);
  const stop = useCallback(() => { turn.current += 1; setLoading(false); stopVoice(); }, [stopVoice]);

  function load(i: number): Promise<DraftNarrationDto> {
    const saved = clips.current.get(i);
    if (saved) return saved;
    const clip = api.getDraftNarration(storyId, versionId ?? 0, i).then((r) => {
      if (!r.success || !r.data?.audioUrl) throw new Error(r.message);
      return r.data;
    });
    const cache = clips.current;
    cache.set(i, clip);
    // Lỗi thì quên đi để bấm lại là thử lại.
    clip.catch(() => { if (cache.get(i) === clip) cache.delete(i); });
    return clip;
  }
  const nextPart = (from: number) => parts.findIndex((text, i) => i >= from && !!text.trim());
  /** Tạo sẵn giọng của `count` phần kế sau phần `i`; lỗi thì bỏ qua, tới lượt phần đó sẽ thử lại. Trả về khi phần kế ngay sau đã xong. */
  function loadAhead(i: number, count: number): Promise<unknown> {
    const next = nextPart(i + 1);
    if (next < 0 || count < 1) return Promise.resolve();
    const clip = load(next).catch(() => {});
    void loadAhead(next, count - 1);
    return clip;
  }

  async function play(from: number) {
    const i = nextPart(from);
    stop();
    if (i < 0) { setAt(null); return; }
    const mine = turn.current;
    setAt(i);
    setLoading(true);
    try {
      const clip = load(i);
      // Tiêu đề đọc xong rất nhanh: tạo giọng đoạn đầu cùng lúc và chờ cả hai, để không khựng ngay sau tiêu đề.
      if (i === 0) await Promise.all([clip, loadAhead(i, 1)]);
      const { audioUrl, wordTimings } = await clip;
      if (mine !== turn.current) return;
      setLoading(false);
      speak(parts[i], {
        audioUrl,
        followJson: wordTimings ?? null,
        onEnd: () => { if (mine === turn.current) void play(i + 1); },
        onError: () => { clips.current.delete(i); showToast("Không phát được đoạn này. Hãy kiểm tra mạng rồi bấm Nghe tiếp.", "warn"); },
      });
      // Tạo sẵn hai phần kế tiếp trong lúc đang nghe để ít phải chờ giữa các đoạn.
      void loadAhead(i, 2);
    } catch (error) {
      if (mine !== turn.current) return;
      setLoading(false);
      showToast((error as Error).message || "Chưa tạo được giọng đọc. Hãy bấm Nghe tiếp để thử lại.", "warn");
    }
  }
  useEffect(() => { if (!active) stop(); }, [active, stop]);
  // Bản thảo đổi (kể cả sửa chữ tại chỗ) thì vị trí đang nghe và giọng đã tải không còn đúng.
  const script = parts.join("\n");
  useEffect(() => { stop(); setAt(null); clips.current = new Map(); }, [storyId, versionId, script, stop]);
  // Rời trang thì bỏ giọng đang chờ, không để phát lên sau đó.
  useEffect(() => () => { turn.current += 1; }, []);
  return { at, charIndex, speaking, loading, toggle: () => { if (speaking || loading) stop(); else void play(at ?? 0); }, restart: () => { void play(0); } };
}

/**
 * Tạo sẵn giọng đọc cả bản thảo ngay khi truyện đã viết xong và đạt kiểm tra an toàn (lúc AI soạn học liệu), để tới bước Duyệt
 * bấm nghe là có. Máy chủ giữ giọng theo từng phần nên bấm nghe sẽ lấy lại đúng bản này. Làm lần lượt từng phần để không chiếm
 * hết lượt gọi AI mỗi phút của tài khoản, và chạy tiếp khi đã sang bước Duyệt. Lỗi thì dừng: phần còn lại được tạo lúc bấm nghe.
 */
export function usePreparedNarration(storyId: number | null, generating: boolean, generation: ContentGenerationProgressDto | null | undefined) {
  const run = useRef<object | null>(null);
  const versionId = generating && generation?.content === "stable" && !generation.waitingForModeration ? generation.stableStoryVersionId : null;
  // Đổi truyện hoặc rời trang thì thôi tạo tiếp.
  useEffect(() => () => { run.current = null; }, [storyId]);
  useEffect(() => {
    if (!storyId || !versionId) return;
    const mine = {};
    run.current = mine;
    void (async () => {
      const story = await api.getStoryReview(storyId);
      if (!story.success || story.data?.versionId !== versionId) return;
      for (const [i, text] of listeningParts(story.data).entries()) {
        if (!text.trim()) continue;
        if (run.current !== mine) return;
        if (!(await api.getDraftNarration(storyId, versionId, i)).success) return;
      }
    })().catch(() => {});
  }, [storyId, versionId]);
}

export function ListenButtons({ at, speaking, loading, toggle, restart }: { at: number | null; speaking: boolean; loading: boolean; toggle: () => void; restart: () => void }) {
  return (
    <>
      {at !== null && <button type="button" className="btn btn-g" aria-label="Nghe lại từ đầu" title="Nghe lại từ đầu" onClick={restart}><RotateCcw className="ic" /></button>}
      <button type="button" className="btn btn-s" aria-busy={loading} title={loading ? "Bấm để dừng" : "Nghe bằng đúng giọng sẽ kể cho bé. Lần đầu cần chờ tạo giọng, nghe lại thì có ngay."} onClick={toggle}>
        {loading ? <><Loader2 className="ic spin" />Đang tạo giọng…</> : speaking ? <><Pause className="ic" />Tạm dừng</> : at !== null ? <><Play className="ic" />Nghe tiếp</> : <><Volume2 className="ic" />Nghe truyện</>}
      </button>
    </>
  );
}

/** Một mẩu chữ có tô chữ đang được đọc; `word` là khoảng [start, end) tính trong mẩu này. */
function withSpoken(text: string, word: { start: number; end: number } | null) {
  const from = Math.max(0, word?.start ?? 0), to = Math.min(text.length, word?.end ?? 0);
  return to > from ? <>{text.slice(0, from)}<span className="spoken">{text.slice(from, to)}</span>{text.slice(to)}</> : text;
}

/** Tiêu đề hoặc bài học, tô chữ ở vị trí `at` khi đang đọc. */
export const SpokenText = ({ text, at }: { text: string; at?: number | null }) => <>{withSpoken(text, at == null ? null : wordAt(text, at))}</>;

/** Vị trí ký tự trong nội dung gốc của một điểm DOM nằm trong đoạn văn p[data-start]. */
function offsetOf(node: Node | null, offset: number): number | null {
  const el = node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  const p = el?.closest<HTMLElement>("p[data-start]");
  if (!node || !p) return null;
  const range = document.createRange();
  range.setStart(p, 0);
  range.setEnd(node, offset);
  return Number(p.dataset.start) + range.toString().length;
}

/** Bản thảo để đọc và chọn đoạn: bôi đen để chọn một phần, chạm vào đoạn để chọn cả đoạn. */
export function StoryView({ story, selection, selectable, showSafetyWarnings = true, notes, readingIndex, readingChar, onSelect }: ViewProps) {
  // Đang kéo chuột bôi đen thì tạm không tô chữ: đổi chữ dưới con trỏ làm mất vùng đang bôi.
  const [dragging, setDragging] = useState(false);
  const hold = () => { setDragging(true); window.addEventListener("mouseup", () => setDragging(false), { once: true }); };
  const paragraphs = useMemo(() => paragraphsWithOffsets(story.content), [story.content]);
  const safetyRanges = useMemo(
    () => [...(showSafetyWarnings ? safetyHighlightRanges(story.content, story.safetyWarnings) : []), ...(notes ?? [])],
    [showSafetyWarnings, story.content, story.safetyWarnings, notes],
  );

  const pick = (e: React.MouseEvent) => {
    if (!selectable) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      const a = offsetOf(sel.anchorNode, sel.anchorOffset);
      const b = offsetOf(sel.focusNode, sel.focusOffset);
      if (a === null || b === null) return;
      onSelect(normalizeSelection(story.content, a, b));
      sel.removeAllRanges();
      return;
    }
    const p = (e.target as Element).closest<HTMLElement>("p[data-i]");
    if (!p) return;
    const next = paragraphSelection(story.content, paragraphs[Number(p.dataset.i)]);
    const same = next && selection && next.start === selection.start && next.endExclusive === selection.endExclusive;
    onSelect(same ? null : next);
  };

  return (
    <div className={`story-text${selectable ? " selectable" : ""}`} onMouseDown={selectable ? hold : undefined} onMouseUp={pick}>
      {paragraphs.map((p, i) => {
        const hit = overlapInParagraph(p, selection);
        const segments = splitParagraphHighlights(p, selection, safetyRanges);
        const word = readingIndex === i && readingChar != null && !dragging ? wordAt(p.text, readingChar) : null;
        let from = 0;
        return (
          <p key={`${p.start}-${i}`} data-i={i} data-start={p.start} className={`${hit ? "picked" : ""}${readingIndex === i ? " reading" : ""}`.trim()}>
            {segments.map((seg, j) => {
              const text = withSpoken(seg.text, word && { start: word.start - from, end: word.end - from });
              from += seg.text.length;
              if (seg.picked && seg.warningReasons.length > 0) {
                return <mark key={j} className="safety-hl picked" data-safety-warning="true" title={seg.warningReasons.join(" • ")}>{text}</mark>;
              }
              if (seg.picked) {
                return <mark key={j}>{text}</mark>;
              }
              if (seg.warningReasons.length > 0) {
                return <mark key={j} className="safety-hl" data-safety-warning="true" title={seg.warningReasons.join(" • ")}>{text}</mark>;
              }
              return <Fragment key={j}>{text}</Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}

/** Khớp StoryVersion.TitleMaxLength, Story.DescriptionMaxLength và StoryVersion.LessonMessageMaxLength ở Backend. */
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 1000;
const LESSON_MESSAGE_MAX = 600;

/** Bài học của truyện, đúng đoạn bé sẽ nghe sau khi đọc xong. Truyện cũ không có đoạn này thì chỉ hiện câu bài học ngắn. */
export function LessonCard({ message, lesson, reading = false, readingChar }: { message?: string | null; lesson?: string | null; reading?: boolean; readingChar?: number | null }) {
  if (message === null || message === undefined) return <p className={reading ? "reading" : undefined} style={{ margin: 0 }}><b>Bài học:</b> <SpokenText text={lesson || "—"} at={reading ? readingChar : null} /></p>;
  return (
    <section className="lesson-message" aria-label="Bài học cho bé">
      <b>Bài học cho bé</b>
      <p className="sub">Bé nghe đoạn này ngay sau khi đọc xong, trước phần cảm xúc và câu đố.</p>
      {message.trim()
        ? <p className={`lesson-message-text${reading ? " reading" : ""}`}><SpokenText text={message.trim()} at={reading ? readingChar : null} /></p>
        : <div className="notice warn" role="status">Truyện chưa có bài học cho bé. Hãy bấm “Tự sửa truyện” và viết vài câu trước khi duyệt.</div>}
    </section>
  );
}

type EditorProps = {
  story: StoryReviewDto;
  actor: 'parent' | 'creator';
  assistanceRevisionToken?: string | null;
  busy: boolean;
  onSave: (draft: { title: string; description?: string; content: string; lesson: string; lessonMessage?: string; assistanceReferences?: AssistanceReference[] }) => void;
  onCancel: () => void;
};

/** Chỉnh bản nháp; gợi ý AI chỉ được lưu khi người dùng áp dụng và xác nhận. */
export function StoryEditor({ story, actor, assistanceRevisionToken, busy, onSave, onCancel }: EditorProps) {
  const [draft, setDraft] = useState({ title: story.title, description: story.description === undefined ? undefined : story.description ?? "", content: story.content, lesson: story.lesson, lessonMessage: story.lessonMessage ?? undefined });
  const [selection, setSelection] = useState<AssistanceSelection | null>(null);
  const [references, setReferences] = useState<AssistanceReference[]>([]);
  const dirty = draft.title !== story.title || (draft.description !== undefined && draft.description !== (story.description ?? "")) || draft.content !== story.content || draft.lesson !== story.lesson || draft.lessonMessage !== (story.lessonMessage ?? undefined);
  // Đã có mô tả thì không để trống được; truyện vốn chưa có mô tả thì không bắt buộc.
  const descriptionMissing = !!story.description?.trim() && !draft.description?.trim();
  // Truyện cũ chưa có "Bài học cho bé": viết thêm hay không tuỳ người duyệt, để trống thì giữ câu bài học ngắn.
  const oldStory = story.lessonMessage === null || story.lessonMessage === undefined;
  const messageMissing = !oldStory && !draft.lessonMessage?.trim();

  return (
    <div className="story-editor">
      <label className="field"><span className="lbl">Tiêu đề</span>
        <input className="inp display" maxLength={TITLE_MAX} value={draft.title} disabled={busy} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      {draft.description !== undefined && (
        <label className="field"><span className="lbl">Mô tả truyện</span>
          <textarea className="inp" rows={3} maxLength={DESCRIPTION_MAX} value={draft.description} disabled={busy} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <span className="hint">Đoạn giới thiệu ngắn hiện ở thư viện, giúp bé và phụ huynh biết truyện nói về điều gì.</span></label>
      )}
      <label className="field"><span className="lbl">Nội dung (mỗi đoạn một dòng)</span>
        <textarea className="inp" rows={18} value={draft.content} disabled={busy} onChange={(e) => setDraft({ ...draft, content: e.target.value })}
          onSelect={e => { const t=e.currentTarget; setSelection({snapshot:{title:draft.title,content:t.value},start:t.selectionStart,length:t.selectionEnd-t.selectionStart}); }} /></label>
      {/* Câu bài học ngắn đã duyệt ở dàn ý (bước 3), chỉ sửa ở đây với truyện cũ không có "Bài học cho bé". */}
      {oldStory && (
        <label className="field"><span className="lbl">Bài học</span>
          <textarea className="inp" rows={2} value={draft.lesson} disabled={busy} onChange={(e) => setDraft({ ...draft, lesson: e.target.value })} /></label>
      )}
      <label className="field"><span className="lbl">Bài học cho bé</span>
        <textarea className="inp" rows={5} maxLength={LESSON_MESSAGE_MAX} value={draft.lessonMessage ?? ""} disabled={busy} onChange={(e) => setDraft({ ...draft, lessonMessage: oldStory && !e.target.value.trim() ? undefined : e.target.value })} />
        <span className="hint">{oldStory && "Truyện này chưa có phần này. Khi bạn viết thêm, phần này thay cho câu “Bài học” ở trên. "}Bé nghe đoạn này ngay sau khi đọc xong. Nên viết 3–5 câu ngắn: nhân vật đã làm gì, kết quả ra sao và bé học được gì.</span></label>
      {assistanceRevisionToken && <AssistancePanel actor={actor} story={{storyId:story.storyId,selectedVersionId:story.versionId,revisionToken:assistanceRevisionToken}}
        snapshot={{title:draft.title,content:draft.content}} selection={selection} disabled={busy}
        onApply={(next,reference) => {setDraft({...draft,...next});setSelection(null);setReferences(previous=>[...previous.filter(r=>r.taskId!==reference.taskId||r.stepId!==reference.stepId),reference]);}} />}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button className="btn btn-g" disabled={busy} onClick={onCancel}><X className="ic" />Huỷ</button>
        <button className="btn btn-p" disabled={busy || !dirty || descriptionMissing || messageMissing || !draft.content.trim() || !draft.title.trim()} onClick={() => onSave({...draft,assistanceReferences:references})}><Save className="ic" />Lưu bản sửa</button>
      </div>
    </div>
  );
}
