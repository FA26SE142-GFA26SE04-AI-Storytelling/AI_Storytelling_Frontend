"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ListChecks, ListX, TriangleAlert, X } from "lucide-react";
import type { ContentCategory, LearningProfile, ReadingMode, SetLearningProfileRequest } from "@/app/types/childProfile";
import type { RoadmapSkillCatalogDto } from "@/app/types/backendContracts";
import { childProfileService } from "@/app/services/childProfileService";
import { AGE_BANDS, READING_LEVELS, READING_MODES, countWords, defaultReadingLevel, defaultReadingMode, groupCategories, levelAboveAge, storyLengthFor, type CategoryGroupId } from "@/app/lib/guardian";
import { FavoriteConflictsNotice, GroupIcon } from "./SafetyBlocks";
import { NO_CONFLICTS, type FavoriteConflicts } from "./topicRules";

/** `targetSkills`: mã kỹ năng mục tiêu đọc hiểu (cùng danh mục kỹ năng của lộ trình). */
export type LearningValue = { readingLevel: number; readingMode: ReadingMode; targetSkills: string[]; favorites: string[] };

/** Backend nhận tối đa 3 kỹ năng mục tiêu. */
export const MAX_TARGET_SKILLS = 3;

const isMode = (m?: string | null): m is ReadingMode => READING_MODES.some((x) => x.id === m);

// Danh mục nội dung lấy từ backend, dùng chung cho mọi form để khỏi tải lại.
const loadCategories = () => childProfileService.getContentCategoriesCached();

/** `hidden`: số danh mục của nhóm bị ẩn vì chặn mặc định cho nhóm tuổi của bé (vẫn hiện đủ ở tab An toàn). */
type TopicGroup = { id: CategoryGroupId; label: string; topics: string[]; hidden: number };

/** Gợi ý chủ đề theo nhóm: danh mục đang bật và không bị chặn mặc định cho nhóm tuổi của bé. Backend lỗi thì không có gợi ý, phụ huynh vẫn tự nhập được. */
function useTopicSuggestions(ageBand?: string): TopicGroup[] {
  const [cats, setCats] = useState<ContentCategory[] | null>(null);
  useEffect(() => { let alive = true; void loadCategories().then((c) => { if (alive) setCats(c); }); return () => { alive = false; }; }, []);
  if (!cats) return [];
  const blocked = (c: ContentCategory) => !!ageBand && !!c.defaultBlockedAgeBands?.includes(ageBand);
  return groupCategories(cats.filter((c) => c.isActive)).map((g) => {
    const usable = g.items.filter((c) => !blocked(c));
    return { id: g.id, label: g.label, topics: usable.map((c) => c.displayName), hidden: g.items.length - usable.length };
  });
}

/** Hồ sơ học tập đang lưu, hoặc giá trị mặc định theo nhóm tuổi khi bé chưa có hồ sơ học tập. */
export const learningFrom = (lp: LearningProfile | null, ageBand: string): LearningValue => ({
  readingLevel: lp?.readingLevel ?? defaultReadingLevel(ageBand),
  readingMode: isMode(lp?.readingMode) ? (lp?.readingMode as ReadingMode) : defaultReadingMode(ageBand),
  targetSkills: lp?.targetSkills?.map((s) => s.code) ?? [],
  favorites: lp?.topics.filter((t) => t.relation === "FavoriteTopic").map((t) => t.topic) ?? [],
});

export const learningRequest = (v: LearningValue): SetLearningProfileRequest => ({
  readingLevel: v.readingLevel,
  readingMode: v.readingMode,
  targetSkillCodes: v.targetSkills,
  topics: v.favorites.map((topic) => ({ topic, relation: "FavoriteTopic" as const })),
});

/** Danh mục kỹ năng theo tuổi của bé; chưa có tuổi cụ thể thì không tải. `null` khi đang tải hoặc lỗi. */
function useTargetSkillCatalog(age?: number | null) {
  const [state, setState] = useState<{ age: number; catalog: RoadmapSkillCatalogDto | null } | null>(null);
  useEffect(() => {
    if (!age) return;
    let alive = true;
    void childProfileService.getTargetSkillsCached(age).then((catalog) => { if (alive) setState({ age, catalog }); });
    return () => { alive = false; };
  }, [age]);
  if (!age || state?.age !== age) return { loading: !!age, catalog: null };
  return { loading: false, catalog: state.catalog };
}

/** Mục tiêu đọc hiểu: chọn tối đa 3 kỹ năng mục tiêu của lộ trình đúng tuổi bé, gom theo lĩnh vực. */
function TargetSkillPicker({ value, onChange, disabled, age }: { value: string[]; onChange: (codes: string[]) => void; disabled?: boolean; age?: number | null }) {
  const uid = useId();
  const { loading, catalog } = useTargetSkillCatalog(age);
  const [activeDomain, setActiveDomain] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  const skills = catalog?.domains.flatMap((d) => d.skills) ?? [];
  const nameOf = (code: string) => skills.find((s) => s.code === code)?.name ?? code;

  // Đổi tuổi (hoặc kỹ năng cũ không còn đúng tuổi): bỏ các kỹ năng không thuộc danh mục mới, backend sẽ từ chối chúng.
  useEffect(() => {
    if (!catalog || disabled) return;
    const valid = new Set(catalog.domains.flatMap((d) => d.skills.map((s) => s.code)));
    const kept = value.filter((c) => valid.has(c));
    if (kept.length !== value.length) {
      setDropped(value.length - kept.length);
      onChange(kept);
    }
  }, [catalog, value, onChange, disabled]);

  const full = value.length >= MAX_TARGET_SKILLS;
  const toggle = (code: string) => {
    setDropped(0);
    if (value.includes(code)) onChange(value.filter((c) => c !== code));
    else if (!full) onChange([...value, code]);
  };

  return (
    <div className="field topic-section">
      <div className="topic-head-row">
        <span className="lbl" id={`${uid}-lbl`}>Mục tiêu đọc hiểu (không bắt buộc)</span>
        {value.length > 0 && <span className="pill ok">Đã chọn {value.length}/{MAX_TARGET_SKILLS}</span>}
      </div>
      <p className="sub">Chọn tối đa {MAX_TARGET_SKILLS} kỹ năng muốn bé rèn. Đây là các kỹ năng mục tiêu trong lộ trình đúng tuổi của bé; truyện tạo sau sẽ nhấn vào các kỹ năng này.</p>
      {!age ? (
        <p className="sub">Chọn tuổi cụ thể của bé (6–10 tuổi) để chọn kỹ năng mục tiêu.</p>
      ) : loading ? (
        <p className="sub">Đang tải danh sách kỹ năng…</p>
      ) : !catalog ? (
        <p className="sub">Chưa tải được danh sách kỹ năng. Vui lòng thử lại sau.</p>
      ) : (
        <>
          <div className="topic-selected-box">
            {value.length === 0 ? (
              <p className="sub">Chưa chọn kỹ năng nào.</p>
            ) : (
              <div className="chips">
                {value.map((code) => (
                  <span key={code} className="chip on">{nameOf(code)}{!disabled && <button type="button" aria-label={`Bỏ ${nameOf(code)}`} onClick={() => toggle(code)}><X size={12} /></button>}</span>
                ))}
              </div>
            )}
          </div>
          {dropped > 0 && <p className="sub" role="status">Đã bỏ {dropped} kỹ năng không còn đúng tuổi của bé.</p>}
          {!disabled && catalog.domains.length > 0 && (() => {
            const current = catalog.domains.find((d) => d.code === activeDomain) ?? catalog.domains[0];
            const bodyId = `${uid}-${current.code}`;
            return (
              <div className="topic-picker" role="group" aria-labelledby={`${uid}-lbl`}>
                <div className="topic-tabs" role="tablist" aria-label="Nhóm kỹ năng">
                  {catalog.domains.map((d) => {
                    const picked = d.skills.filter((s) => value.includes(s.code)).length;
                    const isOn = d.code === current.code;
                    return (
                      <button key={d.code} type="button" role="tab" aria-selected={isOn} aria-controls={bodyId}
                        className={`topic-tab${isOn ? " on" : ""}`} onClick={() => setActiveDomain(d.code)}>
                        <span>{d.name}</span>
                        <small>{picked > 0 ? `${picked}/${d.skills.length}` : d.skills.length}</small>
                      </button>
                    );
                  })}
                </div>
                <div className="topic-picker-body" id={bodyId}>
                  <div className="chips">
                    {current.skills.filter((s) => !value.includes(s.code)).map((s) => (
                      <button type="button" key={s.code} className="chip topic-suggest-chip" disabled={full}
                        aria-label={`Thêm kỹ năng ${s.name}`} onClick={() => toggle(s.code)}>
                        {s.name}
                      </button>
                    ))}
                  </div>
                  {full && <p className="topic-group-note">Đã đủ {MAX_TARGET_SKILLS} kỹ năng. Bỏ bớt một kỹ năng để chọn kỹ năng khác.</p>}
                </div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}

/** Mô tả mức đọc đang chọn: độ dài câu, câu ví dụ và độ dài cả truyện theo nhóm tuổi. */
function LevelInfo({ level, ageBand }: { level: number; ageBand?: string }) {
  const info = READING_LEVELS.find((l) => l.level === level);
  if (!info) return null;
  const story = storyLengthFor(ageBand, level);
  const above = levelAboveAge(ageBand, level);
  const age = AGE_BANDS.find((a) => a.id === ageBand)?.label;
  const fmt = (n: number) => n.toLocaleString("vi-VN");
  const basis = above ? " theo mức đọc 4–5" : age ? ` với bé ${age}` : "";
  return (
    <div className="level-info" aria-live="polite">
      <b className="display">{info.label} · {info.grade} — {info.title}</b>
      <dl>
        <div><dt>Câu dài tối đa</dt><dd>trung bình {info.maxWords} từ/câu</dd></div>
        <div><dt>Câu thường dài</dt><dd>khoảng {info.typicalWords} từ</dd></div>
        <div><dt>Cả truyện</dt><dd>khoảng {fmt(story.target)} từ ({fmt(story.min)}–{fmt(story.max)}){basis}</dd></div>
      </dl>
      <p className="sub">Đây là độ dài mặc định theo mức đọc. Bạn chỉnh lại được ở phần An toàn.</p>
      <p className="level-sample">Ví dụ: “{info.sample}” <small>({countWords(info.sample)} từ)</small></p>
      {above && (
        <p className="notice warn" data-inline-notice>
          <TriangleAlert className="ic" aria-hidden />
          <span>Mức 4–5 dành cho bé 9–10 tuổi: câu dài hơn, truyện khoảng {fmt(story.target)} từ, có thêm từ vựng và câu hỏi. Hãy chọn nếu bé đã tự đọc tốt.</span>
        </p>
      )}
    </div>
  );
}

/** Bước 1.3 — mức đọc, chế độ đọc, mục tiêu đọc hiểu, chủ đề yêu thích. */
/** `age`: tuổi cụ thể của bé, quyết định danh sách kỹ năng mục tiêu. `conflicts`: chủ đề yêu thích bé không đọc được theo phần An toàn; `onAllowTopics`: cho phép chúng, chỉ có khi nơi dùng sửa được phần An toàn. */
export default function LearningForm({ value, onChange, disabled, ageBand, age, conflicts = NO_CONFLICTS, onAllowTopics }: { value: LearningValue; onChange: (v: LearningValue) => void; disabled?: boolean; ageBand?: string; age?: number | null; conflicts?: FavoriteConflicts; onAllowTopics?: (categoryIds: number[]) => void }) {
  const suggestions = useTopicSuggestions(ageBand);
  const uid = useId();
  const [activeGroup, setActiveGroup] = useState<CategoryGroupId | null>(null);
  const set = (patch: Partial<LearningValue>) => onChange({ ...value, ...patch });
  const setTargetSkills = (targetSkills: string[]) => set({ targetSkills });
  // Chip bị xoá thu nhỏ trước (160ms) rồi mới bỏ khỏi danh sách.
  const [leaving, setLeaving] = useState<string[]>([]);
  const latest = useRef(value);
  // Cập nhật sau mỗi lần render để timeout xoá chip đọc giá trị mới nhất (không gán ref trong lúc render).
  useEffect(() => {
    latest.current = value;
  });
  const removeChip = (kind: "favorites", text: string) => {
    const key = `${kind}:${text}`;
    setLeaving((l) => [...l, key]);
    window.setTimeout(() => {
      onChange({ ...latest.current, [kind]: latest.current[kind].filter((x) => x !== text) });
      setLeaving((l) => l.filter((k) => k !== key));
    }, 160);
  };
  const chipClass = (kind: "favorites", text: string) => `chip on${leaving.includes(`${kind}:${text}`) ? " leaving" : ""}`;
  const addTopic = (t: string) => {
    const clean = t.trim().slice(0, 150);
    if (clean && !value.favorites.includes(clean)) set({ favorites: [...value.favorites, clean] });
  };
  /** Thêm một lần mọi chủ đề còn lại của nhóm đang mở. */
  const addTopics = (topics: string[]) => {
    const fresh = topics.filter((t) => !value.favorites.includes(t));
    if (fresh.length > 0) set({ favorites: [...value.favorites, ...fresh] });
  };
  /** Bỏ một lần mọi chủ đề đã chọn của nhóm đang mở; chủ đề tự nhập hoặc của nhóm khác giữ nguyên. */
  const removeTopics = (topics: string[]) => set({ favorites: value.favorites.filter((t) => !topics.includes(t)) });

  return (
    <div className="learn-grid">
      <div className="learn-col">
      <div className="field">
        <span className="lbl">Mức đọc</span>
        <div className="level-row" role="radiogroup" aria-label="Mức đọc">
          {READING_LEVELS.map((l) => (
            <button key={l.level} type="button" role="radio" aria-checked={value.readingLevel === l.level} disabled={disabled}
              className={`level${value.readingLevel === l.level ? " on" : ""}`} onClick={() => set({ readingLevel: l.level })}>
              <b className="display">{l.level}</b>
              <small>Lớp {l.level}</small>
            </button>
          ))}
        </div>
        <LevelInfo level={value.readingLevel} ageBand={ageBand} />
      </div>

      <div className="field">
        <span className="lbl">Chế độ đọc</span>
        <div className="mode-row" role="radiogroup" aria-label="Chế độ đọc">
          {READING_MODES.map((m) => (
            <label key={m.id} className={`opt${value.readingMode === m.id ? " on" : ""}`}>
              <input type="radio" name="reading-mode" disabled={disabled} checked={value.readingMode === m.id} onChange={() => set({ readingMode: m.id })} />
              <span><b>{m.label}</b><small>{m.hint}</small></span>
            </label>
          ))}
        </div>
      </div>

      <TargetSkillPicker value={value.targetSkills} onChange={setTargetSkills} disabled={disabled} age={age} />

      </div>

      <div className="learn-col">

      <div className="field topic-section">
        <div className="topic-head-row">
          <span className="lbl">Bé thích đọc về (để gợi ý truyện)</span>
          {value.favorites.length > 0 && <span className="pill ok">Đã chọn {value.favorites.length}</span>}
        </div>
        <div className="topic-selected-box">
          {value.favorites.length === 0 ? (
            <p className="sub">Chưa chọn chủ đề nào.</p>
          ) : (
            <div className="chips">
              {value.favorites.map((t) => (
                <span key={t} className={chipClass("favorites", t)}>{t}{!disabled && <button type="button" aria-label={`Bỏ ${t}`} onClick={() => removeChip("favorites", t)}><X size={12} /></button>}</span>
              ))}
            </div>
          )}
        </div>
        <FavoriteConflictsNotice conflicts={conflicts} onRemove={disabled ? undefined : removeTopics} onAllow={onAllowTopics} />
        {!disabled && (
          <>
            {suggestions.length > 0 && (() => {
              // Nhóm đã chọn hết vẫn giữ tab để còn bỏ chọn được; chỉ ẩn nhóm không có chủ đề dùng được.
              const visibleGroups = suggestions.filter((g) => g.topics.length > 0);
              if (visibleGroups.length === 0) return null;
              const current = visibleGroups.find((g) => g.id === activeGroup) ?? visibleGroups[0];
              const left = current.topics.filter((t) => !value.favorites.includes(t));
              const pickedHere = current.topics.filter((t) => value.favorites.includes(t));
              const titleId = `${uid}-${current.id}`;
              return (
                <div className="topic-picker" role="group" aria-labelledby={titleId}>
                  <div className="topic-tabs" role="tablist" aria-label="Nhóm chủ đề gợi ý">
                    {visibleGroups.map((g) => {
                      const picked = g.topics.filter((t) => value.favorites.includes(t)).length;
                      const isOn = g.id === current.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          role="tab"
                          aria-selected={isOn}
                          className={`topic-tab${isOn ? " on" : ""}`}
                          onClick={() => setActiveGroup(g.id)}
                        >
                          <GroupIcon id={g.id} />
                          <span>{g.label}</span>
                          <small>{picked > 0 ? `${picked}/${g.topics.length}` : g.topics.length}</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="topic-picker-body" id={titleId}>
                    <div className="chips">
                      {left.length > 1 && (
                        <button type="button" className="chip topic-suggest-chip topic-select-all"
                          aria-label={`Chọn tất cả ${left.length} chủ đề nhóm ${current.label}`} onClick={() => addTopics(left)}>
                          <ListChecks size={14} aria-hidden />Chọn tất cả ({left.length})
                        </button>
                      )}
                      {pickedHere.length > 0 && (
                        <button type="button" className="chip topic-suggest-chip topic-select-all topic-clear-all"
                          aria-label={`Bỏ chọn tất cả ${pickedHere.length} chủ đề nhóm ${current.label}`} onClick={() => removeTopics(pickedHere)}>
                          <ListX size={14} aria-hidden />Bỏ chọn tất cả ({pickedHere.length})
                        </button>
                      )}
                      {left.map((t) => (
                        <button type="button" key={t} className="chip topic-suggest-chip" aria-label={`Thêm chủ đề ${t}`} onClick={() => addTopic(t)}>
                          {t}
                        </button>
                      ))}
                    </div>
                    {left.length === 0 && <p className="topic-group-note">Đã chọn hết chủ đề của nhóm này.</p>}
                    {current.hidden > 0 && (
                      <p className="topic-group-note">
                        Đã ẩn {current.hidden} chủ đề chặn mặc định cho {AGE_BANDS.find((a) => a.id === ageBand)?.label ? `bé ${AGE_BANDS.find((a) => a.id === ageBand)?.label}` : "nhóm tuổi này"}. Danh sách đầy đủ nằm ở tab An toàn.
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </div>
    </div>
    </div>
  );
}
