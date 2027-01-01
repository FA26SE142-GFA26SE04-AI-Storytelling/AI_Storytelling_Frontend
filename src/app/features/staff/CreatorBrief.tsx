"use client";

import { useEffect, useState } from "react";
import { CircleAlert, ShieldAlert, Sparkles } from "lucide-react";
import type * as B from "@/app/types/backendContracts";
import type { GenerationMode, VocabularyLevel } from "@/app/types/aiStory";
import GenerationOptions from "@/app/features/studio/GenerationOptions";
import { CharacterFields, FieldError, GenrePicker, invalidProps } from "@/app/features/studio/BriefForm";
import { labelIdsForGenre } from "@/app/features/story-workflow/publicationLabelSelection";
import { copyrightHits, genreGroupsFor, GENRES, OUTPUT_MODE, topicProblem } from "@/app/lib/storyRules";
import { aiStoryConcurrencyMessage } from "@/app/services/aiStoryCreationService";
import { childProfileService } from "@/app/services/childProfileService";
import type { ContentCategory } from "@/app/types/childProfile";
import { READING_LEVELS, countWords, levelAboveAge, readingLevelInfo, storyLengthFor } from "@/app/lib/guardian";
import { BRIEF_FIELDS, briefFieldErrors, type BriefField, characterError, clampTargetLength, lengthPresets, MIN_TARGET_LENGTH, vocabularyTone, type LengthPreset } from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { detectPii, piiMessage } from "@/app/features/story-workflow/piiHints";
import CreatorQuotaChip from "./CreatorQuotaChip";
import { useElementSuggestion, useInputWarningsGate, warningsBody } from "@/app/features/story-workflow/useInputWarningsGate";
import InputWarningsNotice from "@/app/features/studio/InputWarningsNotice";
import { creatorInputService } from "@/app/services/creatorPublicationService";

const LENGTHS: [LengthPreset, string][] = [["short", "Ngắn"], ["medium", "Vừa"], ["long", "Dài"]];
const TONE_LABEL = { familiar: "Quen thuộc", default: "Theo trình độ", extended: "Mở rộng" } as const;
const TONE_HINT = {
  familiar: "dùng từ quen thuộc, giảm từ khó.",
  default: "thêm vài từ mới vừa sức với mức đọc đang chọn.",
  extended: "thêm nhiều từ mới hơn, có giải nghĩa trong phần từ vựng.",
} as const;
const FIELD_LABEL: Record<BriefField, string> = { topic: "Ý tưởng câu chuyện", lesson: "Bài học", genre: "Thể loại", setting: "Bối cảnh" };

export type CreatorBriefValues = { topic: string; lesson: string; genre: string; charactersText: string; setting: string; targetLength: number; vocabularyLevel: string; outputMode: string };
type CreatorGenerationOptions = { generationMode?: GenerationMode; quizQuestionCount?: number };
type Props = {
  values: CreatorBriefValues & CreatorGenerationOptions;
  context: B.CreatorAIStoryInputContextDto | null;
  contextError: string;
  onRetryContext?: () => void;
  /** Đã đủ số truyện AI đang tạo cùng lúc: chưa gửi được truyện mới. */
  atLimit?: boolean;
  /** Số truyện AI được làm cùng lúc do máy chủ trả; chưa tải được thì bỏ trống. */
  limit?: number;
  busy: boolean;
  ageBand: string;
  /** Tuổi cụ thể 6–10 của bé đọc; quyết định bộ tương tác của truyện học tập. */
  age: number;
  onAge: (age: number) => void;
  readingLevel: number;
  onAudience: (ageBand: string, readingLevel: number) => void;
  onChange: (patch: Partial<CreatorBriefValues> & CreatorGenerationOptions) => void;
  onSubmit: () => void;
  /** Mở trang Gói và lượt khi hết lượt AI. */
  onBuyCredits?: () => void;
  sourceStoryId?: number | null;
  reuseError?: string | null;
  onExitReuse?: () => void;
};

/** Form ý tưởng cho Content Creator: cùng bố cục và kiểu chữ với form của phụ huynh trong Studio (xem studio/BriefForm). */
export default function CreatorBrief({ values, context, contextError, onRetryContext, atLimit = false, limit, busy, ageBand, age, onAge, readingLevel, onAudience, onChange, onSubmit, onBuyCredits, sourceStoryId = null, reuseError = null, onExitReuse }: Props) {
  const loaded = !!context;
  // Creator không bị giới hạn theo hồ sơ bé: tải toàn bộ danh mục đang hoạt động, chia nhóm; lỗi thì dùng danh sách dự phòng.
  const [cats, setCats] = useState<ContentCategory[]>([]);
  useEffect(() => {
    let alive = true;
    void childProfileService.getContentCategoriesCached().then((list) => { if (alive) setCats(list); });
    return () => { alive = false; };
  }, []);
  const genreGroups = cats.length > 0 ? genreGroupsFor(cats, [], []) : [];
  // Thể loại tự nhập: chặn sớm chủ đề không an toàn cho nhóm tuổi; máy chủ kiểm lại khi gửi.
  const customGenreProblem = (name: string) => topicProblem(name, cats, [], context?.blockedCategoryCodes ?? [])
    ? "Thể loại này không phù hợp với quy định an toàn cho trẻ. Hãy nhập thể loại khác." : null;
  // Lúc gửi duyệt cần ít nhất một thể loại trong danh mục; chỉ có thể loại tự nhập thì nhắc chọn thêm ngay từ đây.
  const needsCatalogGenre = cats.length > 0 && !!values.genre.trim() && labelIdsForGenre(values.genre, cats).length === 0;
  const max = context ? Math.min(context.maximumLength, 5000) : 1000;
  const presets = lengthPresets(max, context?.readingLevel ?? 2, context?.recommendedTargetLength);
  const preset = LENGTHS.find(([k]) => presets[k] === values.targetLength)?.[0] ?? null;
  const missingText = !values.topic.trim() || !values.lesson.trim() || !values.genre.trim();
  const learning = values.outputMode === "learning";
  // Quá dài thì báo ngay dưới ô; mọi lỗi (kể cả quá ngắn) đều nêu cạnh nút gửi. Không đặt maxLength vì trình duyệt sẽ âm thầm cắt nội dung dán.
  const fieldErrors = briefFieldErrors(values, false);
  const blocking = briefFieldErrors(values, true);
  const invalidReason = BRIEF_FIELDS.filter((k) => blocking[k]).map((k) => `${FIELD_LABEL[k]}: ${blocking[k]}`).join(" ")
    || characterError(values.charactersText, learning);
  // Báo sớm khi các ô lấn vai trò của nhau (lời thoại trong Ý tưởng, thiếu nhân vật cho lời thoại).
  const warnGate = useInputWarningsGate(warningsBody(values.topic, values.charactersText, values.outputMode), creatorInputService.inputWarnings);
  // Ô Nhân vật/Bối cảnh trống thì nhờ AI gợi ý để Creator xem trước; không để AI chọn ngầm lúc viết truyện.
  const suggestion = useElementSuggestion(values, { ageBand, readingLevel }, creatorInputService.suggestElements, (next) => onChange(next));
  const disabled = !loaded || atLimit || busy || warnGate.checking || !!suggestion.busy || missingText || !!reuseError || !!invalidReason;
  const reason = atLimit ? aiStoryConcurrencyMessage(limit)
    : contextError ? "Chưa tải được cấu hình tạo truyện. Hãy bấm Thử lại ở đầu form."
    : !loaded ? "Đang tải cấu hình tạo truyện…" : missingText ? "Hãy nhập ý tưởng, bài học và chọn thể loại trước." : invalidReason;
  // Còn ô sai thì hiện lại nút gửi đang khoá kèm lý do, không cho "Vẫn viết dàn ý".
  const warnings = invalidReason || atLimit || !loaded ? [] : warnGate.warnings;
  const pii = piiMessage(detectPii([values.topic, values.charactersText, values.setting, values.lesson].join("\n"), ""));
  const copyright = copyrightHits([values.topic, values.charactersText, values.setting, values.lesson].join("\n"));
  // "Kèm học liệu" đứng bên trái, "Chỉ đọc/nghe" bên phải (thứ tự máy chủ trả về không đổi lựa chọn mặc định).
  const modes = (context?.availableOutputModes ?? []).filter((m): m is keyof typeof OUTPUT_MODE => m in OUTPUT_MODE)
    .sort((a, b) => Number(b === "learning") - Number(a === "learning"));
  const levelMeta = readingLevelInfo(readingLevel);
  const defaultVocab = `level_${Math.min(5, Math.max(1, readingLevel))}` as VocabularyLevel;
  const vocabTone = vocabularyTone(values.vocabularyLevel as VocabularyLevel, defaultVocab);

  return (
    <form className="pb brief" onSubmit={(e) => {
      e.preventDefault();
      if (disabled) return;
      void suggestion.fillMissing().then((filled) => filled ? warnGate.passes() : false).then((ok) => { if (ok) onSubmit(); });
    }}>
      <div className="brief-head">
        <h3 className="display">Truyện mẫu mới</h3>
        <CreatorQuotaChip kind="ai" onBuy={onBuyCredits} />
      </div>
      {contextError && <div className="notice err" role="alert" data-inline-notice>{contextError}{' '}
        {onRetryContext && <button type="button" className="btn btn-g" onClick={onRetryContext}>Thử lại</button>}</div>}
      {sourceStoryId != null && (
        <div className="notice" role="status" data-inline-notice style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span>Đang dùng lại ý tưởng từ truyện #{sourceStoryId}.</span>
        </div>
      )}
      {reuseError && (
        <div className="notice err" role="alert" data-inline-notice style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span>{reuseError}</span>
          <div className="row st-wrap">
            {onExitReuse && (
              <button type="button" className="btn btn-g" disabled={busy} onClick={onExitReuse}>Quay lại Truyện của tôi</button>
            )}
          </div>
        </div>
      )}

      <div className="brief-flow">
        <fieldset className="brief-group">
          <legend className="display">Câu chuyện về điều gì?</legend>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-topic">Ý tưởng câu chuyện</label>
            <textarea id="cbrief-topic" className="inp brief-topic" rows={4} required value={values.topic} onChange={(e) => onChange({ topic: e.target.value })}
              placeholder="Ví dụ: Làm vỡ chiếc bình và dám nhận lỗi… (chỉ ghi sự việc chính; nhân vật, bối cảnh, bài học nhập ở ô riêng)"
              {...invalidProps("topic", fieldErrors.topic, "cbrief")} />
            <FieldError field="topic" message={fieldErrors.topic} prefix="cbrief" />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-lesson">Bài học muốn gửi tới các bé</label>
            <div className="brief-combo">
              <input id="cbrief-lesson" autoComplete="off" className="inp" required value={values.lesson} placeholder="Ví dụ: Biết chia sẻ cùng bạn bè…" onChange={(e) => onChange({ lesson: e.target.value })} {...invalidProps("lesson", fieldErrors.lesson, "cbrief")} />
            </div>
            <FieldError field="lesson" message={fieldErrors.lesson} prefix="cbrief" />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-genre">Thể loại</label>
            <GenrePicker id="cbrief-genre" multiple value={values.genre} groups={genreGroups} fallbackGenres={GENRES} customProblem={customGenreProblem} onChange={(genre) => onChange({ genre })} />
            <FieldError field="genre" message={fieldErrors.genre} prefix="cbrief" />
            {needsCatalogGenre && !fieldErrors.genre && <small className="hint" role="status">Nên chọn thêm một thể loại có sẵn gần nhất. Nếu chưa chọn, bạn sẽ chọn ở bước cuối trước khi gửi duyệt.</small>}
          </div>
        </fieldset>

        <fieldset className="brief-group">
          <legend className="display">Nhân vật và bối cảnh <small>để trống thì bấm Gợi ý, hoặc AI gợi ý khi bấm tạo để bạn xem lại</small></legend>
          <div className="field">
            <label className="lbl row" htmlFor="cbrief-characters" style={{ justifyContent: "space-between" }}>
              <span>Nhân vật{learning ? " (ít nhất 2)" : ""}</span>
              <button type="button" className="btn btn-g" disabled={busy || !!suggestion.busy} onClick={() => void suggestion.suggest(["characters"])}>
                <Sparkles className="ic" />{suggestion.busy?.includes("characters") ? "Đang gợi ý…" : "Gợi ý"}</button>
            </label>
            <CharacterFields id="cbrief-characters" value={values.charactersText} disabled={busy} learning={learning} onChange={(charactersText) => onChange({ charactersText })} />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-setting">Bối cảnh</label>
            <textarea id="cbrief-setting" autoComplete="off" className="inp brief-wrap" rows={1} value={values.setting} placeholder="Ví dụ: Khu rừng tre ven hồ sen…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault(); }}
              onChange={(e) => onChange({ setting: e.target.value.replace(/\r?\n/g, " ") })} {...invalidProps("setting", fieldErrors.setting, "cbrief")} />
            <FieldError field="setting" message={fieldErrors.setting} prefix="cbrief" />
            <button type="button" className="btn btn-g" disabled={busy || !!suggestion.busy} onClick={() => void suggestion.suggest(["setting"])}>
              <Sparkles className="ic" />{suggestion.busy?.includes("setting") ? "Đang gợi ý bối cảnh…" : "Gợi ý bối cảnh"}</button>
          </div>
          {suggestion.message && <div className={`notice ${suggestion.message.tone}`} role={suggestion.message.tone === "err" ? "alert" : "status"} data-inline-notice>{suggestion.message.text}</div>}
        </fieldset>

        {copyright.length > 0 && <div className="notice err" role="status"><CircleAlert className="ic" /> “{copyright.join(", ")}” là nhân vật có bản quyền. AI sẽ không tái tạo nhân vật này, hãy dùng nhân vật của riêng bạn.</div>}
        {pii && <div className="notice warn" role="status"><ShieldAlert className="ic" />{pii}</div>}

        <fieldset className="brief-group">
          <legend className="display">Tuỳ chọn truyện</legend>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-age">Độ tuổi</label>
            <select id="cbrief-age" className="inp" value={age} onChange={(e) => onAge(Number(e.target.value))}>
              {[6, 7, 8, 9, 10].map((a) => <option key={a} value={a}>{a} tuổi</option>)}
            </select>
            <small className="hint">Truyện học tập sẽ có bộ tương tác viết riêng cho đúng tuổi này.</small>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="cbrief-level">Mức đọc</label>
            <select id="cbrief-level" className="inp" value={readingLevel} onChange={(e) => onAudience(ageBand, Number(e.target.value))}>
              {READING_LEVELS.map((l) => (
                <option key={l.level} value={l.level}>{l.optionLabel}</option>
              ))}
            </select>
            {levelMeta && (
              <small className="hint">
                {levelMeta.grade} ({levelMeta.title}) · Câu thường khoảng {levelMeta.typicalWords} từ (trung bình tối đa {levelMeta.maxWords} từ/câu) · Ví dụ: “{levelMeta.sample}” ({countWords(levelMeta.sample)} từ).
              </small>
            )}
            {levelAboveAge(ageBand, readingLevel) && (
              <small className="hint" style={{ color: "var(--gold-deep)" }}>
                Mức {readingLevel} tương đương lớp {readingLevel} (dành cho bé 6–8 tuổi đã tự đọc tốt; độ dài gợi ý khoảng {storyLengthFor(ageBand, readingLevel).target.toLocaleString("vi-VN")} từ và lượng học liệu tăng theo chuẩn 9–10 tuổi).
              </small>
            )}
          </div>
          <div className="field">
            <span className="lbl row" style={{ justifyContent: "space-between" }}><span id="cbrief-length">Độ dài</span><b style={{ color: "var(--text)" }}>khoảng {values.targetLength} từ</b></span>
            <div className="seg" role="group" aria-labelledby="cbrief-length">{LENGTHS.map(([k, label]) => (
              <button type="button" key={k} aria-pressed={preset === k} className={preset === k ? "on" : ""} onClick={() => onChange({ targetLength: presets[k] })}>{label}<small>{presets[k]}</small></button>
            ))}</div>
            <input type="range" className="range" min={MIN_TARGET_LENGTH} max={max} step={10} value={clampTargetLength(values.targetLength, max)} onChange={(e) => onChange({ targetLength: +e.target.value })} aria-label="Chỉnh độ dài chi tiết" />
            <small className="hint">Tối đa {max} từ.</small>
          </div>

          {(context?.availableVocabularyLevels.length ?? 0) > 1 && (
            <div className="field">
              <label className="lbl" htmlFor="cbrief-vocab">Mức từ vựng</label>
              <select id="cbrief-vocab" className="inp" value={values.vocabularyLevel} onChange={(e) => onChange({ vocabularyLevel: e.target.value })}>
                {context!.availableVocabularyLevels.map((v) => {
                  const t = vocabularyTone(v as VocabularyLevel, defaultVocab);
                  return (
                    <option key={v} value={v}>
                      {v.replace("level_", "Mức ")}: {TONE_LABEL[t]}{v === defaultVocab ? ` (khớp mức đọc ${readingLevel})` : ""}
                    </option>
                  );
                })}
              </select>
              <small className="hint">{TONE_LABEL[vocabTone]}: {TONE_HINT[vocabTone]}</small>
            </div>
          )}

          {modes.length > 1 && (
            <div className="field"><span className="lbl" id="cbrief-mode">Kiểu truyện</span>
              <div className="seg" role="group" aria-labelledby="cbrief-mode">{modes.map((m) => (
                <button type="button" key={m} aria-pressed={values.outputMode === m} className={values.outputMode === m ? "on" : ""} onClick={() => onChange({ outputMode: m })}>{OUTPUT_MODE[m].label}</button>
              ))}</div>
              {values.outputMode in OUTPUT_MODE && <small className="hint">{OUTPUT_MODE[values.outputMode as keyof typeof OUTPUT_MODE].hint}</small>}
            </div>
          )}
          <GenerationOptions mode={values.generationMode} quizCount={values.quizQuestionCount} hasQuiz={values.outputMode === "learning"} disabled={busy} onChange={onChange} />
        </fieldset>

        <div className="brief-submit">
          <InputWarningsNotice warnings={warnings} busy={busy}
            onEdit={() => { warnGate.dismiss(); document.getElementById("cbrief-topic")?.focus(); }}
            onConfirm={() => { warnGate.confirm(); onSubmit(); }} />
          {!warnings.length && <>
            <button type="submit" className="btn btn-p brief-go" disabled={disabled} aria-describedby="cbrief-go-why">
              <Sparkles className="ic" aria-hidden />{busy ? "Đang gửi ý tưởng…" : warnGate.checking ? "Đang kiểm tra ý tưởng…" : "Viết dàn ý"}
            </button>
            <div className="brief-submit-info">
              <span id="cbrief-go-why" className={reason ? "brief-why" : "hint"}>
                {reason && <CircleAlert aria-hidden />}{reason ?? "AI viết dàn ý trước để bạn duyệt, rồi mới viết truyện."}
              </span>
            </div>
          </>}
        </div>
      </div>
    </form>
  );
}
