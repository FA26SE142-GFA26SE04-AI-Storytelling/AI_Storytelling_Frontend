'use client';
import type * as B from '@/app/types/backendContracts';
import SafeImage from '@/app/components/SafeImage';
import type { ReactNode } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { coverFor } from '@/app/lib/storyView';
import { readingLevelBadgeText } from '@/app/lib/guardian';
import ModerationEvidence, { ModerationFlagHeader } from './ModerationEvidence';
import { formatFlagName } from './moderationFlagDisplay';
import { CreatorOutlineStrip, ManuscriptCard } from './ModerationInspectionPrimitives';
import { LISTENING_TYPE_LABELS, listeningOptionLabels, listeningPromptLabel } from '@/app/types/aiStory';

/** Dấu ! báo mục còn thiếu; rê chuột để xem lý do. */
export const Warn = ({ why }: { why: string }) => <span className="st-warn" role="img" aria-label={why} title={why}>!</span>;

const AGE: Record<string, string> = { '6-8': '6–8 tuổi', '9-10': '9–10 tuổi' };

/** Tuổi cụ thể của truyện (vd "6 tuổi") khi đã ghim lúc tạo; chưa có thì dùng nhóm tuổi. */
export const storyAgeLabel = (story: { age?: number | null; ageBand: string }) =>
  story.age ? `${story.age} tuổi` : AGE[story.ageBand] ?? story.ageBand;

export type CheckKey = 'safety' | 'ageFit' | 'education' | 'language' | 'copyright' | 'image' | 'audio' | 'interaction';

const isAi = (source?: string | null) => !source || source === 'AiGenerated';

/** Căn cứ ngắn cho từng tiêu chí, lấy từ gói duyệt, để Moderator biết cần xem gì trước khi chấm. */
export function criterionEvidence(d: B.PublicReviewPackageDto, key: CheckKey): string {
  const pics = d.scenes.flatMap((s) => s.illustrations);
  const segs = d.scenes.flatMap((s) => s.segments);
  const interactions = d.listeningInteractions ?? [];
  const openFlags = d.flags.filter((f) => !f.resolved).length;
  switch (key) {
    case 'safety': {
      if (d.flags.length) return `${d.flags.length} cờ AI, còn ${openFlags} chưa xử lý`;
      const scan = d.safetyScan;
      if (scan?.status === 'Safe') {
        const score = scan.riskScore != null ? ` · điểm rủi ro ${scan.riskScore}` : '';
        const adv = scan.advisoryFindings?.length ? ` · ${scan.advisoryFindings.length} lưu ý nhẹ` : ' · 0 cờ';
        return `Đã quét AI: An toàn (Safe)${score}${adv}`;
      }
      if (scan?.status === 'HardBlock') return 'AI đánh dấu chặn (HardBlock)';
      return 'Chưa có kết quả quét AI trên phiên bản này';
    }
    case 'ageFit': return [storyAgeLabel(d.story), d.story.readingLevel ? `mức đọc ${d.story.readingLevel}` : null, d.story.vocabularyLevel ? `từ vựng ${d.story.vocabularyLevel}` : null].filter(Boolean).join(' · ');
    case 'education': return d.readingMediaOnly ? 'Đánh giá giá trị giáo dục qua nội dung và bài học của truyện.' : `${d.vocabulary.length} từ vựng · ${d.quizzes.length} câu đố${d.story.moralLesson || d.version.lesson ? ' · có bài học' : ' · chưa có bài học'}`;
    case 'language': { const warn = segs.filter((s) => s.hasPronunciationWarning).length; return `${d.story.language === 'vi' ? 'Tiếng Việt' : d.story.language}${warn ? ` · ${warn} đoạn cảnh báo phát âm` : ''}`; }
    case 'copyright': { const up = pics.filter((p) => !isAi(p.source)).length + segs.filter((s) => !isAi(s.audioSource)).length; return up ? `${up} tệp do nhà sáng tạo tải lên, xem cam kết ở từng cảnh` : 'Tranh và âm thanh đều do AI của nền tảng tạo'; }
    case 'image': return `${pics.filter((p) => p.url).length}/${pics.length} tranh · đã xem ${d.scenes.filter((s) => s.viewed).length}/${d.scenes.length} cảnh`;
    case 'audio': return `${segs.filter((s) => s.audioUrl).length}/${segs.length} đoạn có âm thanh · đã nghe ${segs.filter((s) => s.heard).length}`;
    case 'interaction': return interactions.length ? `${interactions.length} tương tác khi nghe, xem mục bên dưới` : 'Truyện không có tương tác khi nghe';
  }
}

/**
 * Ảnh bìa trong gói duyệt có thể là tham chiếu nội bộ `scene:{mã ảnh}#crop=…` (backend chưa đổi sang link).
 * Bìa luôn là một tranh trong truyện, nên lấy link của tranh có cùng mã ảnh trong gói và giữ nguyên vùng cắt.
 */
function resolveCover(d: B.PublicReviewPackageDto): string | null {
  const raw = d.story.coverImageUrl;
  const m = raw?.match(/^scene:(\d+)(#crop=.*)?$/);
  if (!m) return raw;
  const pic = d.scenes.flatMap((s) => s.illustrations).find((i) => i.assetId === Number(m[1]) && i.url);
  return pic ? `${pic.url}${m[2] ?? ''}` : null;
}

const formatVocabularyLevel = (raw?: string | null) => {
  if (!raw?.trim()) return '—';
  const m = raw.trim().match(/^level_(\d+)$/i);
  return m ? `Mức ${m[1]}` : raw.trim();
};

/** Thông tin chung của truyện: ảnh bìa, độ tuổi, mức đọc, thể loại, dàn ý, mô tả, bài học. */
export function StoryFacts({ d }: { d: B.PublicReviewPackageDto }) {
  const lesson = d.story.moralLesson || d.version.lesson;
  return <div className="st-group"><b className="st-group-title">Thông tin truyện</b>
    <div className="pr-facts">
      <div className="pr-cover" role="img" aria-label="Ảnh bìa" style={{ background: coverFor(resolveCover(d)) }} />
      <div className="st-facts">
        <div><small>Độ tuổi</small><b>{storyAgeLabel(d.story)}</b></div>
        <div><small>Mức đọc</small><b>{readingLevelBadgeText(d.story.readingLevel)}</b></div>
        <div><small>Mức từ vựng</small><b>{formatVocabularyLevel(d.story.vocabularyLevel)}</b></div>
        <div><small>Thể loại</small><b>{d.story.genre ?? '—'}</b></div>
        <div><small>Phiên bản</small><b>V{d.versionNo}{d.isResubmission ? ' · gửi lại' : ''}</b></div>
      </div>
    </div>
    <CreatorOutlineStrip
      opening={d.version.outlineOpening}
      development={d.version.outlineDevelopment}
      ending={d.version.outlineEnding}
    />
    <div className="mod-brief-pair">
      {d.story.description && <ManuscriptCard variant="brief" label="Mô tả truyện" text={d.story.description} />}
      <ManuscriptCard variant="brief" label="Bài học" text={lesson} emptyText="Nhà sáng tạo chưa ghi bài học." />
      {d.version.lessonMessage && <ManuscriptCard variant="brief" label="Bài học cho bé" text={d.version.lessonMessage} />}
    </div>
  </div>;
}

/** Khối kiểm tra an toàn AI & cờ cần xử lý: luôn hiện trạng thái quét AI kể cả khi Safe (0 cờ) hoặc chưa quét. */
export function SafetyScanSection({
  packageData,
  content,
  busy,
  onResolveFlag,
}: {
  packageData: B.PublicReviewPackageDto;
  content: string | null | undefined;
  busy: boolean;
  onResolveFlag: (flagId: string, name: string) => void;
}) {
  const { flags, safetyScan } = packageData;
  const unresolved = flags.some((f) => !f.resolved);
  const status = flags.length > 0 ? 'GrayZone' : (safetyScan?.status ?? 'NotChecked');
  const pill = status === 'Safe'
    ? { cls: 'ok', label: 'Đã quét AI: An toàn (Safe)' }
    : status === 'GrayZone'
      ? { cls: 'wait', label: 'Đã quét AI: Vùng xám (GrayZone)' }
      : status === 'HardBlock'
        ? { cls: 'flag', label: 'AI đánh dấu chặn (HardBlock)' }
        : { cls: 'wait', label: 'Chưa có kết quả quét AI' };
  const metaParts = [
    safetyScan?.riskScore != null ? `Điểm rủi ro: ${safetyScan.riskScore}/100` : null,
    safetyScan?.provider && safetyScan?.model ? `${safetyScan.provider} · ${safetyScan.model}` : safetyScan?.model ?? null,
    safetyScan?.phase ? `Giai đoạn: ${safetyScan.phase}` : null,
  ].filter(Boolean);
  const advisory = flags.length === 0 ? (safetyScan?.advisoryFindings ?? []) : [];

  return <div className="st-group">
    <b className="st-group-title">Cờ cần xử lý{unresolved && <Warn why="Còn cờ chưa xử lý" />}</b>
    <div className="row st-wrap">
      <span className={`pill ${pill.cls}`} title={metaParts.length > 0 ? metaParts.join(' · ') : undefined}>{pill.label}</span>
      {status !== 'Safe' && metaParts.length > 0 && <span className="st-review-meta">{metaParts.join(' · ')}</span>}
    </div>
    {flags.length > 0
      ? flags.map((f) => {
          const displayName = formatFlagName(f.name, f.kind);
          return <div className="st-scene mod-flag-card" key={f.flagId}>
            <ModerationFlagHeader flag={f} trailing={!f.resolved && <Warn why="Cờ chưa xử lý" />} />
            <ModerationEvidence flag={f} content={content} />
            {f.resolved && f.resolvedReason && <p className="sub mod-flag-note">Ghi chú xử lý: {f.resolvedReason}</p>}
            <button className="btn btn-s" disabled={busy || f.resolved} onClick={() => onResolveFlag(f.flagId, displayName)}>
              <ShieldCheck className="ic" />{f.resolved ? 'Đã xử lý' : 'An toàn'}
            </button>
          </div>;
        })
      : <>
          {status !== 'Safe' && <p className="sub">
            {status === 'HardBlock'
              ? 'AI đánh dấu mức chặn; kiểm duyệt viên không nên duyệt công khai khi chưa xử lý vấn đề an toàn.'
              : 'Phiên bản này chưa có kết quả quét an toàn bằng AI. Hãy rà soát kỹ toàn bộ nội dung trước khi quyết định.'}
          </p>}
          {advisory.length > 0 && <>
            <b className="st-scene-label">Lưu ý nhẹ do AI ghi nhận, không chặn duyệt</b>
            {advisory.map((f) => <div className="st-scene mod-flag-card" key={f.flagId}>
              <ModerationFlagHeader flag={f} />
              <ModerationEvidence flag={f} content={content} />
            </div>)}
          </>}
        </>}
  </div>;
}

/** Nguồn của một tranh / đoạn âm thanh: AI tạo hay Creator tải lên (kèm cam kết). */
export function SourceNote({ source, sourceDeclaration, rightsDeclaration }: { source?: string | null; sourceDeclaration?: string | null; rightsDeclaration?: string | null }) {
  if (isAi(source)) return <span className="pill draft">AI tạo</span>;
  return <span className="pill wait" title={[sourceDeclaration && `Nguồn: ${sourceDeclaration}`, rightsDeclaration && `Cam kết: ${rightsDeclaration}`].filter(Boolean).join('\n') || 'Nhà sáng tạo chưa ghi nguồn'}>Nhà sáng tạo tải lên</span>;
}

type ListeningOptionView = Pick<B.PublicReviewListeningOptionDto, 'text' | 'isMatch' | 'role' | 'correctOrder' | 'imageUrl' | 'imageDescription'> & { id?: number; sortOrder?: number };
/** Đủ cho cả gói duyệt (có id) lẫn nội dung bị báo cáo / đang công khai (ReportedListeningDto, không có id). */
type ListeningItemView = Pick<B.PublicReviewListeningDto, 'type' | 'characterName' | 'sourceQuote' | 'prompt' | 'hiddenWord' | 'hint' | 'explanation'> & { id?: number; options: ListeningOptionView[] };

/** Từng lựa chọn kèm vai trò: đáp án đúng, lựa chọn sai, nơi cần đặt vào… */
function ListeningOptions({ type, options }: { type: string; options: ListeningOptionView[] }) {
  const sorted = [...options].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const labels = listeningOptionLabels(type, sorted);
  return <ul className="pr-options">{sorted.map((o, i) => <li key={o.id ?? i} className={o.isMatch ? 'ok' : ''}>
    {o.isMatch && <Check className="ic" aria-hidden />}<span><b>{labels[i]}:</b> {o.text}</span>
    {o.imageUrl && <SafeImage loading="lazy" className="pr-thumb" src={o.imageUrl} alt={o.imageDescription ?? o.text} />}
  </li>)}</ul>;
}

/** Danh sách tương tác khi nghe để chấm tiêu chí "Tương tác". `itemExtra` thêm nút dưới từng mục có mã. */
export function ListeningList({ items, itemExtra }: { items: ListeningItemView[]; itemExtra?: (id: number, no: number) => ReactNode }) {
  return <div className="st-group"><b className="st-group-title">Tương tác khi nghe ({items.length})</b>
    {items.length === 0 ? <p className="sub">Truyện không có tương tác khi nghe.</p>
      : <div className="pr-list">{items.map((it, i) => <article className="pr-item" key={it.id ?? i}>
        <div className="row"><b>{i + 1}. {LISTENING_TYPE_LABELS[it.type] ?? it.type}</b>{it.characterName && <span className="pill draft">{it.characterName}</span>}</div>
        {it.sourceQuote && <blockquote className="pr-quote">{it.sourceQuote}</blockquote>}
        {it.prompt && <p><b>{listeningPromptLabel(it.type)}:</b> {it.prompt}</p>}
        {it.hiddenWord && <p><b>Từ cần điền:</b> {it.hiddenWord}{it.hint ? ` (gợi ý: ${it.hint})` : ''}</p>}
        {it.options.length > 0 && <ListeningOptions type={it.type} options={it.options} />}
        {it.explanation && <p className="sub">Giải thích: {it.explanation}</p>}
        {it.id != null && itemExtra?.(it.id, i + 1)}
      </article>)}</div>}
  </div>;
}
