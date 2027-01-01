"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, CircleAlert, Lock, Plus, Search, ShieldAlert, Sparkles, X } from "lucide-react";
import InfoTip from "@/app/components/InfoTip";
import GenerationOptions from "./GenerationOptions";
import type { UseAIStoryInputFlowResult } from "@/app/features/story-workflow/useAIStoryInputFlow";
import { childProfileService } from "@/app/services/childProfileService";
import { paymentService } from "@/app/services/paymentService";
import type { ContentCategory, TokenQuotaStatus } from "@/app/types/childProfile";
import { copyrightHits, genreGroupsFor, GENRE_MAX_LENGTH, GENRE_MAX_PICKS, GENRE_SEPARATOR, GENRES, splitGenres, topicProblem } from "@/app/lib/storyRules";
import { readingLevelInfo } from "@/app/lib/guardian";
import { takeLandingIdea } from "@/app/features/landing/landingIdea";
import {
  BRIEF_FIELDS, BRIEF_LIMITS, briefFieldErrors, briefFieldOfMessage, type BriefField, CHARACTER_MAX_COUNT, CHARACTER_MAX_LENGTH, characterError, characterList,
  clampTargetLength, DEFAULT_GENRE, lengthPresets, MIN_TARGET_LENGTH, outputModesOf, vocabularyTone,
  type AIStoryInputFormValues, type LengthPreset,
} from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { OUTPUT_MODE } from "@/app/lib/storyRules";
import { detectPii, piiMessage } from "@/app/features/story-workflow/piiHints";
import { useElementSuggestion, useInputWarningsGate, warningsBody } from "@/app/features/story-workflow/useInputWarningsGate";
import InputWarningsNotice from "./InputWarningsNotice";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import { useRiseIn } from "@/app/lib/motion";

const LENGTHS: [LengthPreset, string][] = [["short", "Ngắn"], ["medium", "Vừa"], ["long", "Dài"]];
const TONE_LABEL = { familiar: "Quen thuộc", default: "Theo trình độ", extended: "Mở rộng" } as const;
const TONE_HINT = {
  familiar: "dùng từ bé đã quen, không thêm từ mới.",
  default: "thêm vài từ mới vừa sức bé.",
  extended: "thêm nhiều từ mới hơn, có giải nghĩa trong phần từ vựng.",
} as const;

type TextKey = "charactersText" | "setting" | "lesson";

/** Cuộn tới ô cần sửa và đặt con trỏ vào đó. */
function focusField(field: BriefField) {
  const el = document.getElementById(`brief-${field}`);
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
  el?.focus({ preventScroll: true });
}

/** Dòng lỗi ngay dưới ô; id dùng cho aria-describedby của ô. Form creator dùng chung với `prefix` riêng. */
export const FieldError = ({ field, message, prefix = "brief" }: { field: BriefField; message?: string; prefix?: string }) =>
  message ? <small id={`${prefix}-${field}-err`} className="field-err" role="alert"><CircleAlert aria-hidden />{message}</small> : null;
export const invalidProps = (field: BriefField, message?: string, prefix = "brief") =>
  message ? { "aria-invalid": true as const, "aria-describedby": `${prefix}-${field}-err` } : {};
type GenreGroupItem = { id: string; label: string; names: string[] };

/**
 * Ô nhập nhân vật dùng chung cho phụ huynh và Content Creator: mỗi nhân vật một ô (tối đa 10, mỗi ô tối đa 500 ký tự),
 * nên mô tả nhân vật có dấu phẩy vẫn giữ nguyên. `value` lưu mỗi nhân vật một dòng (xem `characterList`).
 * Enter thêm nhân vật ngay sau ô đang gõ; Backspace ở ô trống thì bỏ ô đó.
 */
export function CharacterFields({ id, value, disabled, showError = true, learning = false, onChange }: {
  id: string;
  value: string;
  disabled?: boolean;
  /** Truyện có tương tác lúc nghe: đã nhập thì cần ít nhất 2 nhân vật. */
  learning?: boolean;
  /** Tắt khi màn cha tự hiện lỗi. */
  showError?: boolean;
  onChange: (next: string) => void;
}) {
  const rows = value === "" ? [""] : value.split("\n");
  const listRef = useRef<HTMLOListElement>(null);
  const focusRow = useRef<number | null>(null);
  useEffect(() => {
    if (focusRow.current === null) return;
    const el = listRef.current?.querySelectorAll("textarea")[focusRow.current];
    focusRow.current = null;
    el?.focus();
  });
  const set = (next: string[], focus?: number) => {
    if (focus !== undefined) focusRow.current = focus;
    onChange(next.length === 1 && next[0] === "" ? "" : next.join("\n"));
  };
  const full = rows.length >= CHARACTER_MAX_COUNT;
  const add = (at: number) => { if (!full) set([...rows.slice(0, at), "", ...rows.slice(at)], at); };
  const remove = (at: number) => set(rows.length === 1 ? [""] : rows.filter((_, i) => i !== at), Math.max(0, at - 1));
  const filled = characterList(value).length;
  const error = characterError(value, learning);
  const errId = `${id}-err`;
  return (
    <div className="char-fields">
      <ol className="char-list" ref={listRef}>
        {rows.map((row, i) => (
          <li className="char-row" key={i}>
            <span className="char-no" aria-hidden>{i + 1}</span>
            <textarea id={i === 0 ? id : `${id}-${i + 1}`} className="inp char-inp" rows={1} autoComplete="off" disabled={disabled}
              maxLength={CHARACTER_MAX_LENGTH} value={row} aria-label={`Nhân vật ${i + 1}`}
              placeholder={i === 0 ? "Ví dụ: Sóc Bông – chú sóc nhỏ hay giúp đỡ bạn bè" : "Tên – mô tả ngắn của nhân vật"}
              {...(error && showError ? { "aria-invalid": true as const, "aria-describedby": errId } : {})}
              onChange={(e) => {
                // Dán nhiều dòng thì mỗi dòng thành một nhân vật.
                const parts = e.target.value.split(/\r?\n/);
                set([...rows.slice(0, i), ...parts, ...rows.slice(i + 1)]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(i + 1); }
                else if (e.key === "Backspace" && row === "" && rows.length > 1) { e.preventDefault(); remove(i); }
              }} />
            {row.length > CHARACTER_MAX_LENGTH * 0.8 && <small className="char-count" aria-live="polite">{row.length}/{CHARACTER_MAX_LENGTH}</small>}
            {(rows.length > 1 || row !== "") && !disabled && (
              <button type="button" className="btn btn-g icon-only char-remove" aria-label={`Bỏ nhân vật ${i + 1}`} title="Bỏ nhân vật này" onClick={() => remove(i)}><X className="ic" /></button>
            )}
          </li>
        ))}
      </ol>
      <div className="char-foot">
        {!disabled && <button type="button" className="btn btn-s" disabled={full} onClick={() => add(rows.length)}><Plus className="ic" />Thêm nhân vật</button>}
        <small className="hint">{filled}/{CHARACTER_MAX_COUNT} nhân vật, mỗi nhân vật tối đa {CHARACTER_MAX_LENGTH} ký tự. Nhấn Enter để thêm nhân vật mới.</small>
      </div>
      {error && showError && <small id={errId} className="field-err" role="alert"><CircleAlert aria-hidden />{error}</small>}
    </div>
  );
}

/** Bộ chọn thể loại/chủ đề gọn nhẹ thay thế dropdown native dài: hỗ trợ lọc theo nhóm và tìm nhanh. */
export function GenrePicker({
  id, value, groups, fallbackGenres, disabled, multiple, customProblem, onChange,
}: {
  id: string;
  value: string;
  groups: GenreGroupItem[];
  fallbackGenres: readonly string[];
  disabled?: boolean;
  /** Chọn nhiều thể loại, ghép thành "A, B" (không vượt GENRE_MAX_LENGTH). */
  multiple?: boolean;
  /** Có thì được tự nhập chủ đề ngoài danh sách; trả về lý do nếu chủ đề đó không dùng được. */
  customProblem?: (name: string) => string | null;
  onChange: (next: string) => void;
}) {
  const picked = multiple ? splitGenres(value) : value ? [value] : [];
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>(groups[0]?.id ?? "all");
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const effectiveGroups: GenreGroupItem[] = groups.length > 0
    ? groups
    : [{ id: "all", label: "Thể loại", names: [...fallbackGenres] }];
  const activeGroup = effectiveGroups.find((g) => g.id === tab) ?? effectiveGroups[0];
  const q = query.trim().toLowerCase();
  const visibleNames = q
    ? effectiveGroups.flatMap((g) => g.names).filter((n, i, a) => a.indexOf(n) === i && n.toLowerCase().includes(q))
    : activeGroup?.names ?? [];

  const allNames = effectiveGroups.flatMap((g) => g.names);
  // Chủ đề tự nhập: chỉ mời dùng khi chữ đang gõ không trùng tên nào trong danh sách.
  const typed = query.trim().replace(/\s+/g, " ");
  const exact = allNames.find((n) => n.toLowerCase() === typed.toLowerCase());
  const custom = customProblem && typed.length >= 2 && !exact ? typed : null;
  const pickedCustoms = customProblem && !q ? picked.filter((n) => !allNames.includes(n)) : [];

  const joinedWith = (n: string) => [...picked, n].join(GENRE_SEPARATOR);
  const pickedIn = (g: GenreGroupItem) => g.names.filter((n) => picked.includes(n)).length;
  const full = picked.length >= GENRE_MAX_PICKS;
  /** Chọn nhiều thì mục tự nhập còn phải là một tên riêng (dấu phẩy ngăn các mục), chưa chọn và còn chỗ. */
  const multipleProblem = (n: string) =>
    n.includes(",") ? "Mỗi lần chỉ nhập một thể loại, không dùng dấu phẩy."
    : picked.some((g) => g.toLowerCase() === n.toLowerCase()) ? `Đã chọn “${n}” rồi.`
    : full ? `Chỉ chọn tối đa ${GENRE_MAX_PICKS} mục, bỏ bớt một mục để thêm mục này.`
    : joinedWith(n).length > GENRE_MAX_LENGTH ? `Tên các mục cộng lại tối đa ${GENRE_MAX_LENGTH} ký tự. Hãy bỏ bớt một mục hoặc nhập ngắn hơn.`
    : null;
  const problem = custom ? (multiple ? multipleProblem(custom) : null) ?? customProblem?.(custom) ?? null : null;
  const pick = (next: string) => {
    if (multiple) {
      // Mục tự nhập xong thì xoá chữ đang gõ để thấy mục vừa thêm.
      if (next === custom) setQuery("");
      onChange(picked.includes(next) ? picked.filter((g) => g !== next).join(GENRE_SEPARATOR) : joinedWith(next));
      return;
    }
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={wrapRef} className="genre-picker">
      <div className="genre-trigger-row">
        <button
          id={id}
          type="button"
          className={`inp genre-trigger${open ? " open" : ""}`}
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((o) => !o)}
        >
          <span className={value ? "genre-val" : "genre-ph"}>
            {value || "Chọn thể loại"}
          </span>
          <ChevronDown className="ic genre-chev" aria-hidden />
        </button>
      </div>

      {open && !disabled && (
        <div className="genre-pop" role="listbox" aria-label="Chọn thể loại hoặc chủ đề">
          <div className="genre-pop-top">
            <div className="genre-search">
              <Search className="ic" aria-hidden />
              <input
                type="text"
                className="genre-search-inp"
                placeholder={customProblem ? "Tìm hoặc tự nhập chủ đề…" : "Tìm nhanh…"}
                aria-label={customProblem ? "Tìm hoặc tự nhập chủ đề" : "Tìm thể loại hoặc chủ đề"}
                maxLength={customProblem ? GENRE_MAX_LENGTH : undefined}
                value={query}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  // Không để Enter trong ô tìm gửi cả form.
                  e.preventDefault();
                  if (exact && !picked.includes(exact) && !(multiple && (full || joinedWith(exact).length > GENRE_MAX_LENGTH))) pick(exact);
                  else if (custom && !problem) pick(custom);
                }}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
              {query && (
                <button type="button" aria-label="Xoá tìm kiếm" onClick={() => setQuery("")}><X size={13} /></button>
              )}
            </div>
            {multiple && <span className={`genre-count${full ? " full" : ""}`} aria-live="polite">Đã chọn {picked.length}/{GENRE_MAX_PICKS}</span>}
          </div>

          {!q && effectiveGroups.length > 1 && (
            <div className="genre-tabs" role="tablist">
              {effectiveGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={g.id === activeGroup?.id}
                  className={`genre-tab${g.id === activeGroup?.id ? " on" : ""}`}
                  onClick={() => setTab(g.id)}
                >
                  <span>{g.label}</span>
                  <small>{multiple ? pickedIn(g) : g.names.length}</small>
                </button>
              ))}
            </div>
          )}

          <div className="genre-chips">
            {pickedCustoms.map((n) => (
              <button key={n} type="button" role="option" aria-selected className="chip genre-chip on"
                title={multiple ? "Bấm để bỏ chọn" : undefined} onClick={() => multiple ? pick(n) : setOpen(false)}>
                <Check size={12} aria-hidden />{n} (tự nhập)
              </button>
            ))}
            {visibleNames.length === 0 ? (
              <p className="sub" style={{ margin: "4px 2px" }}>{custom ? "Không có sẵn trong danh sách." : "Không tìm thấy chủ đề phù hợp."}</p>
            ) : (
              visibleNames.map((n) => {
                const selected = picked.includes(n);
                const tooLong = multiple && !selected && (full || joinedWith(n).length > GENRE_MAX_LENGTH);
                return (
                  <button
                    key={n}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`chip genre-chip${selected ? " on" : ""}`}
                    disabled={tooLong}
                    title={tooLong ? (full ? `Chỉ chọn tối đa ${GENRE_MAX_PICKS} mục, bỏ bớt một mục để chọn mục này` : "Tên các mục đã chọn quá dài, bỏ bớt một mục để chọn thêm") : undefined}
                    onClick={() => pick(n)}
                  >
                    {selected && <Check size={12} aria-hidden />}
                    {n}
                  </button>
                );
              })
            )}
          </div>
          {custom && (problem
            ? <p className="genre-custom-err" role="alert"><CircleAlert aria-hidden />{problem}</p>
            : <button type="button" className="btn btn-s genre-custom" onClick={() => pick(custom)}><Plus className="ic" />Dùng chủ đề “{custom}”</button>)}
        </div>
      )}
    </div>
  );
}

/**
 * Form ý tưởng một cột, cuộn từ trên xuống: hai trường bắt buộc → chi tiết không bắt buộc → tuỳ chọn truyện → nút "Viết dàn ý".
 * Mục có nhiều lựa chọn (thể loại, mức từ vựng, gợi ý) dùng ô xổ xuống thay vì một dãy nút.
 */
export default function BriefForm({ flow, locked }: { flow: UseAIStoryInputFlowResult; locked: boolean }) {
  const { values, context, updateValues, submit, isBusy, errorMessage } = flow;
  const [quota, setQuota] = useState<TokenQuotaStatus | null>(null);

  useEffect(() => {
    if (!context) return;
    let alive = true;
    const quotaChildId = context.childProfileId > 0
      ? context.childProfileId
      : (context.childProfileIds?.find((id) => id > 0) ?? 0);
    if (quotaChildId > 0) {
      void childProfileService.getTokenQuotaForChild(quotaChildId).then((r) => {
        if (alive) setQuota(r.success ? r.data : null);
      });
    } else {
      void paymentService.myQuota().then((r) => {
        if (!alive) return;
        setQuota(r.success && r.data ? { isUnlimited: false, scope: "Personal", remaining: r.data.totalRemaining } : null);
      });
    }
    return () => { alive = false; };
  }, [context]);

  // Thể loại theo các chủ đề bé được phép (Cài đặt an toàn), chia nhóm; chưa tải được danh mục thì dùng danh sách dự phòng.
  const [cats, setCats] = useState<ContentCategory[]>([]);
  useEffect(() => {
    let alive = true;
    void childProfileService.getContentCategoriesCached().then((list) => { if (alive) setCats(list); });
    return () => { alive = false; };
  }, []);
  const genreGroups = context && cats.length > 0 ? genreGroupsFor(cats, context.allowedCategoryCodes, context.blockedCategoryCodes) : [];
  const genreNames = genreGroups.length > 0 ? genreGroups.flatMap((g) => g.names) : GENRES;

  const genreProblem = (name: string) => context ? topicProblem(name, cats, context.allowedCategoryCodes, context.blockedCategoryCodes) : null;
  // Thể loại điền sẵn mà bé không được đọc thì để trống cho phụ huynh tự chọn.
  useEffect(() => {
    if (!locked && values?.genre === DEFAULT_GENRE && genreProblem(DEFAULT_GENRE)) updateValues({ genre: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cats, context, locked, values?.genre]);

  // Ý tưởng khách gõ ở trang giới thiệu trước khi có tài khoản (chỉ khi form đang trống).
  const [prefilled, setPrefilled] = useState<"landing" | null>(null);
  useEffect(() => {
    if (!context || locked) return;
    if (values?.topic.trim()) return;
    const idea = takeLandingIdea();
    if (!idea) return;
    updateValues({ topic: idea.topic, ...(idea.genre ? { genre: idea.genre } : {}) });
    setPrefilled("landing");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context]);

  // Bước này nút "Viết dàn ý" chỉ nằm trong form (không đăng ký lên thanh tiến trình) để không có hai nút cùng việc.
  const loaded = !!values && !!context;
  const missingText = !values?.topic.trim() || !values?.lesson.trim() || !values?.genre.trim();
  const outOfQuota = !!quota && !quota.isUnlimited && (quota.remaining ?? 1) <= 0;

  // Lỗi hiện ngay dưới từng ô. Quá dài báo ngay (kể cả nội dung điền sẵn); ô bắt buộc trống chỉ báo sau khi bấm gửi.
  const [submitted, setSubmitted] = useState(false);
  // Lỗi server gắn được vào một ô: chỉ hiện ở ô đó cho tới khi phụ huynh sửa giá trị đã gửi.
  const [serverErr, setServerErr] = useState<{ field: BriefField; message: string; value: string } | null>(null);
  useEffect(() => {
    const field = briefFieldOfMessage(errorMessage);
    if (!field || !errorMessage || !values) { setServerErr(null); return; }
    setServerErr({ field, message: errorMessage, value: values[field] });
    focusField(field);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorMessage]);
  const genreErr = !locked && values ? genreProblem(values.genre) : null;
  const blocking = values ? { ...briefFieldErrors(values, true), ...(genreErr ? { genre: genreErr } : {}) } : {};
  const serverField = serverErr && values && values[serverErr.field] === serverErr.value ? serverErr : null;
  const fieldErrors: Partial<Record<BriefField, string>> = {
    ...(serverField ? { [serverField.field]: serverField.message } : {}),
    ...(values ? briefFieldErrors(values, submitted) : {}),
    ...(genreErr ? { genre: genreErr } : {}),
  };
  const learning = values?.outputMode === "learning";
  const charError = values ? characterError(values.charactersText, learning) : null;
  // Ô Nhân vật/Bối cảnh trống thì nhờ AI gợi ý để phụ huynh xem trước; không để AI chọn ngầm lúc viết truyện.
  const family = Boolean(context?.childProfileIds?.length);
  const suggestion = useElementSuggestion(values, family ? { childProfileIds: context?.childProfileIds ?? undefined } : { childProfileId: context?.childProfileId },
    aiStoryCreationService.suggestElements, (next) => updateValues(next));
  const invalidCount = Object.keys(fieldErrors).length + (charError ? 1 : 0);

  // Nhắc khi ý tưởng dễ làm truyện thiếu tương tác (không có thoại trong ngoặc kép / nhân vật có tên); vẫn cho tạo.
  const warnGate = useInputWarningsGate(
    warningsBody(values?.topic ?? "", values?.charactersText ?? "", values?.outputMode ?? "learning"),
    aiStoryCreationService.getInputWarnings,
  );
  const submitDisabled = !loaded || isBusy || warnGate.checking || !!suggestion.busy || outOfQuota;
  const submitReason = !loaded ? "Đang tải cấu hình của bé…"
    : outOfQuota ? "Bạn đã hết lượt tạo truyện AI."
    : invalidCount > 0 ? `Còn ${invalidCount} ô cần sửa (đánh dấu đỏ).`
    : missingText ? "Hãy nhập ý tưởng, bài học và chọn thể loại trước." : null;
  const onSubmit = async () => {
    if (submitDisabled) return;
    const first = BRIEF_FIELDS.find((k) => blocking[k]);
    if (!first && charError) { document.getElementById("brief-charactersText")?.focus(); return; }
    if (first) { setSubmitted(true); focusField(first); return; }
    if (!(await suggestion.fillMissing())) return;
    if (await warnGate.passes()) void submit();
  };
  const formRef = useRiseIn<HTMLFormElement>(".kv, .field, button[type=submit], .btn-p", [!!values && !!context], { delay: 50 });

  if (!values || !context) {
    return <div className="pb"><p className="sub">{errorMessage ?? "Đang tải cấu hình tạo truyện của bé…"}</p></div>;
  }
  const max = Math.min(context.maximumLength, 5000);
  const presets = lengthPresets(max, context.readingLevel, context.recommendedTargetLength);
  const preset = LENGTHS.find(([k]) => presets[k] === values.targetLength)?.[0] ?? null;
  const pii = piiMessage(detectPii([values.topic, values.charactersText, values.setting, values.lesson].join("\n"), context.childNickname));
  const tone = vocabularyTone(values.vocabularyLevel, context.defaultVocabularyLevel);
  const copyright = copyrightHits([values.topic, values.charactersText, values.setting, values.lesson].join("\n"));
  const modes = outputModesOf(context);
  const levelMeta = readingLevelInfo(context.readingLevel);

  // Ô nhập tự do + ô "Gợi ý" xổ xuống bên cạnh để chọn nhanh (chọn xong ô gợi ý tự trở về trống).
  const text = (k: TextKey, label: string, placeholder: string, opts: { required?: boolean; hint?: string; suggestions?: string[]; onPick?: (v: string) => void; multiline?: boolean } = {}) => {
    const field = k === "charactersText" ? null : k;
    const error = field ? fieldErrors[field] : undefined;
    const common = {
      id: `brief-${k}`, name: k, autoComplete: "off", disabled: locked, required: opts.required, value: values[k], placeholder,
      maxLength: field ? BRIEF_LIMITS[field] : undefined, ...(field ? invalidProps(field, error) : {}),
    };
    return (
    <div className="field">
      <label className="lbl" htmlFor={`brief-${k}`}>{label}</label>
      <div className="brief-combo">
        {opts.multiline
          // Ô dài thì tự xuống dòng và giãn cao theo nội dung; Enter không tạo dòng mới để giá trị vẫn một dòng.
          ? <textarea {...common} className="inp brief-wrap" rows={1}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault(); }}
              onChange={(e) => updateValues({ [k]: e.target.value.replace(/\r?\n/g, " ") } as Partial<AIStoryInputFormValues>)} />
          : <input {...common} className="inp"
              onChange={(e) => updateValues({ [k]: e.target.value } as Partial<AIStoryInputFormValues>)} />}
        {!locked && !!opts.suggestions?.length && (
          <select className="inp brief-suggest" aria-label={`Gợi ý ${label.toLowerCase()}`} value="" onChange={(e) => e.target.value && opts.onPick?.(e.target.value)}>
            <option value="" disabled>Gợi ý…</option>
            {opts.suggestions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>
      {field && <FieldError field={field} message={error} />}
      {opts.hint && <small className="hint">{opts.hint}</small>}
    </div>
    );
  };

  return (
    <form ref={formRef} className="pb brief" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div className="brief-head">
        <h3 className="display">{locked ? "Yêu cầu đã gửi" : `Truyện mới cho ${context.childNickname}`}</h3>
        <span className="brief-tag" title={family ? "Theo hồ sơ của tất cả bé đã chọn" : "Lấy từ hồ sơ của bé, đổi trong Cài đặt an toàn"}><Lock aria-hidden />{family ? "Nhóm bé đã chọn" : `${context.age ?? context.ageBand.replace("Age_", "").replace("_", "–")} tuổi`}</span>
        <span className="brief-tag" title={levelMeta ? `${levelMeta.grade} — ${levelMeta.title}: câu thường ~${levelMeta.typicalWords} từ, ví dụ “${levelMeta.sample}”. Đổi trong Cài đặt an toàn` : "Lấy từ hồ sơ của bé, đổi trong Cài đặt an toàn"}>
          <Lock aria-hidden />Mức đọc {context.readingLevel}{levelMeta ? ` · Lớp ${levelMeta.level}` : ""}
        </span>
      </div>

      {prefilled && <div className="notice ok">Đã điền sẵn ý tưởng bạn nhập ở trang giới thiệu.</div>}

      <div className="brief-flow">
          <fieldset className="brief-group">
            <legend className="display">Câu chuyện về điều gì?</legend>
            <div className="field">
              <label className="lbl row" htmlFor="brief-topic" style={{ justifyContent: "space-between" }}>
                <span>Ý tưởng câu chuyện</span>
                <small className="brief-count" aria-live="polite">{values.topic.trim().length} ký tự</small>
              </label>
              <textarea id="brief-topic" name="topic" className="inp brief-topic" rows={4} disabled={locked} required value={values.topic} onChange={(e) => updateValues({ topic: e.target.value })} placeholder="Ví dụ: Làm vỡ chiếc bình của mẹ và dám nhận lỗi… (chỉ ghi sự việc chính; nhân vật, bối cảnh, bài học nhập ở ô riêng)"
                {...invalidProps("topic", fieldErrors.topic)} />
              <FieldError field="topic" message={fieldErrors.topic} />
            </div>
            {text("lesson", "Bài học muốn gửi tới con", "Ví dụ: Biết chia sẻ cùng bạn bè…", {
              required: true,
            })}
            <div className="field">
              <label className="lbl" htmlFor="brief-genre">Thể loại hoặc chủ đề {genreGroups.length > 0 && <InfoTip text={`Chỉ gồm ${genreNames.length} chủ đề ${context?.childNickname ?? "bé"} được phép trong Cài đặt an toàn, chia theo nhóm. Không có chủ đề bạn muốn thì gõ tên vào ô tìm để tự nhập, AI sẽ viết theo chủ đề đó.`} />}</label>
              <GenrePicker
                id="brief-genre"
                value={values.genre}
                groups={genreGroups}
                fallbackGenres={GENRES}
                disabled={locked}
                customProblem={genreProblem}
                onChange={(genre) => updateValues({ genre })}
              />
              <FieldError field="genre" message={fieldErrors.genre} />
            </div>
          </fieldset>

          <fieldset className="brief-group">
            <legend className="display">Nhân vật và bối cảnh <InfoTip text="Để trống thì bấm Gợi ý, hoặc khi bấm tạo AI sẽ gợi ý để bạn xem lại trước." /></legend>
            <div className="field">
              <label className="lbl row" htmlFor="brief-charactersText" style={{ justifyContent: "space-between" }}>
                <span>Nhân vật{learning ? ` (ít nhất 2)` : ""}</span>
                {!locked && <button type="button" className="btn btn-g" disabled={!!suggestion.busy} onClick={() => void suggestion.suggest(["characters"])}>
                  <Sparkles className="ic" />{suggestion.busy?.includes("characters") ? "Đang gợi ý…" : "Gợi ý"}</button>}
              </label>
              <CharacterFields id="brief-charactersText" value={values.charactersText} disabled={locked} learning={learning} onChange={(charactersText) => updateValues({ charactersText })} />
            </div>
            {text("setting", "Bối cảnh", "Ví dụ: Khu rừng tre ven hồ sen, buổi chiều…", { multiline: true })}
            {!locked && <button type="button" className="btn btn-g" disabled={!!suggestion.busy} onClick={() => void suggestion.suggest(["setting"])}>
              <Sparkles className="ic" />{suggestion.busy?.includes("setting") ? "Đang gợi ý bối cảnh…" : "Gợi ý bối cảnh"}</button>}
            {suggestion.message && <div className={`notice ${suggestion.message.tone}`} role={suggestion.message.tone === "err" ? "alert" : "status"} data-inline-notice>{suggestion.message.text}</div>}
          </fieldset>

          {copyright.length > 0 && (
            <div className="notice err" role="status"><CircleAlert className="ic" /> “{copyright.join(", ")}” là nhân vật có bản quyền. AI sẽ không tái tạo nhân vật này. Hãy dùng nhân vật của riêng bạn, ví dụ “chú mèo máy” thay cho tên cụ thể.</div>
          )}
          {pii && <div className="notice warn" role="status"><ShieldAlert className="ic" />{pii}</div>}

        <fieldset className="brief-group">
          <legend className="display">Tuỳ chọn truyện</legend>
          <div className="field">
            <span className="lbl row" style={{ justifyContent: "space-between" }}><span id="brief-length">Độ dài <InfoTip text={`${context.recommendedTargetLength ? `Mức vừa theo đề xuất máy chủ: ${presets.medium} từ` : `Ngắn / Vừa / Dài theo mức đọc ${context.readingLevel} của bé`}; tối đa ${max} từ theo cài đặt an toàn.`} /></span><b style={{ color: "var(--text)" }}>khoảng {values.targetLength} từ</b></span>
            <div className="seg" role="group" aria-labelledby="brief-length">{LENGTHS.map(([k, label]) => (
              <button type="button" key={k} disabled={locked} aria-pressed={preset === k} className={preset === k ? "on" : ""} onClick={() => updateValues({ targetLength: presets[k] })}>{label}<small>{presets[k]}</small></button>
            ))}</div>
            <input type="range" className="range" disabled={locked} min={MIN_TARGET_LENGTH} max={max} step={10} value={clampTargetLength(values.targetLength, max)} onChange={(e) => updateValues({ targetLength: +e.target.value })} aria-label="Chỉnh độ dài chi tiết" />
          </div>

          {context.availableVocabularyLevels.length > 1 && (
            <div className="field">
              <label className="lbl" htmlFor="brief-vocab">Mức từ vựng <InfoTip text={`${TONE_LABEL[tone]}: ${TONE_HINT[tone]}`} /></label>
              <select id="brief-vocab" name="vocabularyLevel" className="inp" disabled={locked} value={values.vocabularyLevel} onChange={(e) => updateValues({ vocabularyLevel: e.target.value as typeof values.vocabularyLevel })}>
                {context.availableVocabularyLevels.map((v) => (
                  <option key={v} value={v}>
                    {v.replace("level_", "Mức ")}: {TONE_LABEL[vocabularyTone(v, context.defaultVocabularyLevel)]}{v === context.defaultVocabularyLevel ? " (theo hồ sơ)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {modes.length > 1 && (
            <div className="field"><span className="lbl" id="brief-mode">{family ? 'Tương tác khi nghe' : 'Kiểu truyện'} <InfoTip text={family ? 'Học liệu vẫn được tạo riêng cho từng bé. Nếu bắt buộc tương tác nghe, bản chung phải có chỗ đặt tương tác cho mọi tuổi đã chọn.' : OUTPUT_MODE[values.outputMode].hint} /></span>
              <div className="seg" role="group" aria-labelledby="brief-mode">{modes.map((m) => (
                <button type="button" key={m} disabled={locked} aria-pressed={values.outputMode === m} className={values.outputMode === m ? "on" : ""} onClick={() => updateValues({ outputMode: m })}>{family ? (m === 'learning' ? 'Bắt buộc cho cả nhóm' : 'Chọn sau cho từng bé') : OUTPUT_MODE[m].label}</button>
              ))}</div>
            </div>
          )}
          {!family && <GenerationOptions mode={values.generationMode} quizCount={values.quizQuestionCount} hasQuiz={values.outputMode === "learning"} disabled={locked} onChange={updateValues} />}
        </fieldset>

          {!locked && (
            <div className="brief-submit">
              {errorMessage && !serverField && <div className="notice err" role="alert">{errorMessage}</div>}
              <InputWarningsNotice warnings={warnGate.warnings} busy={isBusy}
                onEdit={() => { warnGate.dismiss(); focusField("topic"); }}
                onConfirm={() => { warnGate.confirm(); void submit(); }} />
              {outOfQuota && <div className="notice err row" role="alert" data-inline-notice style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}><span>Bạn đã hết lượt tạo truyện AI. Hãy mua thêm lượt hoặc chọn gói có truyện AI.</span><Link className="btn btn-s" href="/app/account-payment">Mua thêm lượt</Link></div>}
              {!warnGate.warnings.length && <button type="submit" className="btn btn-p brief-go" disabled={submitDisabled} aria-describedby={submitReason ? "brief-go-why" : undefined}>
                <Sparkles className="ic" aria-hidden />{isBusy ? "Đang gửi ý tưởng…" : warnGate.checking ? "Đang kiểm tra ý tưởng…" : "Viết dàn ý"}
              </button>}
              <div className="brief-submit-info">
                {submitReason && <span id="brief-go-why" className="brief-why">
                  <CircleAlert aria-hidden />{submitReason}
                </span>}
                {quota && !quota.isUnlimited && (
                  <span className={`pill ${(quota.remaining ?? 0) <= 1 ? "brief-quota-low" : "draft"}`} title="Mỗi truyện có 3 lần sửa bằng AI miễn phí">Còn {quota.remaining ?? 0} lượt AI</span>
                )}
                {quota && !quota.isUnlimited && <span className="hint">Khi AI đã tạo dàn ý, lượt sẽ không được hoàn lại. Nếu hệ thống lỗi, bạn được thử lại miễn phí.</span>}
              </div>
            </div>
          )}
      </div>
    </form>
  );
}
