'use client';

import { useRef, useState } from 'react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { StorytellingPackageDto } from '@/app/types/aiStory';
import StorytellingFactsSection from './StorytellingFactsSection';

/** Quy tắc duyệt gói hội thoại: gói đã xác nhận hoặc lệch nội dung truyện thì không sửa được, chưa duyệt đủ dữ kiện hoặc chưa tích "đã kiểm tra" thì không xác nhận được. */
export function storytellingReviewRules(pack: StorytellingPackageDto | undefined, disabled: boolean, busy: boolean, reviewed: boolean) {
  const facts = pack?.facts ?? [];
  const staleItemSource = !!pack?.items.some(item => !item.sourceMatches);
  const staleFactCount = facts.filter(fact => !fact.sourceMatches).length;
  const unapprovedFactCount = facts.filter(fact => !fact.isApproved || !fact.sourceMatches).length;
  const staleSource = staleItemSource || staleFactCount > 0;
  const effectivelyConfirmed = !!pack?.isConfirmed && !staleSource;
  const editable = !disabled && !busy && !effectivelyConfirmed;
  const allFactsApproved = unapprovedFactCount === 0;
  return {
    editable,
    effectivelyConfirmed,
    staleSource,
    staleFactCount,
    unapprovedFactCount,
    canEditItem: editable && !staleItemSource,
    showGenerate: !!pack && !effectivelyConfirmed,
    showConfirm: !!pack?.canConfirm && allFactsApproved && !effectivelyConfirmed,
    canSubmitConfirm: editable && reviewed && !!pack?.canConfirm && allFactsApproved,
  };
}

type StorytellingItem = StorytellingPackageDto['items'][number];
export type StorytellingGroup = 'invite' | 'summary' | 'question' | 'character' | 'shared';

const GROUPS: { group: StorytellingGroup; label: string; match: (partKey: string) => boolean }[] = [
  { group: 'invite', label: 'Lời mời', match: key => key === 'st:invite' },
  { group: 'summary', label: 'Tóm tắt / Giải thích', match: key => key === 'st:recap' || key === 'st:explain' },
  { group: 'question', label: 'Hỏi – đáp', match: key => /^st:qa\d+$/.test(key) },
  { group: 'character', label: 'Nhân vật', match: key => /^st:char\d+$/.test(key) },
  { group: 'shared', label: 'Lời đáp chung', match: () => true },
];

const ITEM_LABELS: Record<string, string> = {
  'st:recap': 'Tóm tắt', 'st:explain': 'Giải thích', 'st:agree': 'Khi bé đồng ý',
  'st:decline': 'Khi bé không muốn', 'st:afraid': 'Khi bé thấy sợ', 'st:fallback': 'Khi chưa nghe rõ',
  'st:fallback-no-answer': 'Khi chưa có lời đáp', 'st:fallback-future': 'Khi chi tiết chưa được kể',
};

/** Chỉ mục hỏi–đáp và nhân vật (AI soạn) được xoá; các mục khác là bắt buộc trong gói. */
export const isDeletableStorytellingItem = (partKey: string) => /^st:(qa|char)\d+$/.test(partKey);

/** Gom mục theo cảnh (tăng dần) rồi theo nhóm (lời mời → tóm tắt → hỏi–đáp → nhân vật → lời đáp chung), bỏ nhóm rỗng. */
export function groupStorytellingItems(items: StorytellingItem[]) {
  const scenes = [...new Set(items.map(item => item.sceneIndex))].sort((a, b) => a - b);
  return scenes.map(sceneIndex => {
    const sceneItems = items.filter(item => item.sceneIndex === sceneIndex);
    const used = new Set<string>();
    const groups = GROUPS.map(({ group, label, match }) => {
      const grouped = sceneItems.filter(item => !used.has(item.itemId) && match(item.partKey ?? ''));
      grouped.forEach(item => used.add(item.itemId));
      return { group, label, items: grouped };
    }).filter(g => g.items.length > 0);
    return { sceneIndex, groups };
  });
}

export default function StorytellingMediaReview({ storyId, disabled, onConfirmedChange, hideHeading }: {
  storyId: number;
  disabled: boolean;
  /** Ẩn tiêu đề khi nơi dùng đã có tiêu đề riêng (màn gói gia đình). */
  hideHeading?: boolean;
  /** Báo khi biết gói hội thoại đã được xác nhận hay chưa (sau mỗi lần tải/cập nhật). */
  onConfirmedChange?: (confirmed: boolean) => void;
}) {
  const [pack, setPack] = useState<StorytellingPackageDto>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const busyRef = useRef(false);

  async function run(request: () => ReturnType<typeof api.getStorytellingPackage>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setReviewed(false);
    try {
      const result = await request();
      if (!result.success || !result.data) {
        setError(result.message || 'Chưa cập nhật được gói hội thoại.');
        return;
      }
      setPack(result.data);
      onConfirmedChange?.(result.data.isConfirmed);
    } catch {
      setError('Chưa kết nối được để cập nhật gói hội thoại.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const { editable, effectivelyConfirmed, staleSource, unapprovedFactCount, canEditItem, showGenerate, showConfirm, canSubmitConfirm } =
    storytellingReviewRules(pack, disabled, busy, reviewed);
  return (
    <section className="prep-group" aria-label="Hội thoại cùng người kể" aria-busy={busy}>
      {!hideHeading && <div className="sec-h"><span>Hội thoại cùng người kể</span></div>}
      <div className="studio-actions">
        <button type="button" className="btn btn-s" disabled={busy} onClick={() => void run(() => api.getStorytellingPackage(storyId))}>
          {pack ? 'Tải lại gói hội thoại' : 'Xem gói hội thoại'}
        </button>
        {busy && <p role="status">Đang xử lý gói hội thoại…</p>}
        {error && <p className="notice err" role="alert">{error}</p>}
        {staleSource && <p role="status">Nội dung truyện đã đổi. Hãy tạo lại gói hội thoại để duyệt theo nội dung mới.</p>}
        {pack && showGenerate && (
          <button type="button" className="btn btn-p" disabled={!editable} onClick={() => void run(() => api.generateStorytellingPackage(storyId))}>
            {pack.items.length === 0 ? 'Tạo lời mời và lời đáp' : 'Tạo lại gói hội thoại'}
          </button>
        )}
        {pack && groupStorytellingItems(pack.items).map(scene => (
          <div key={scene.sceneIndex} className="storytelling-scene">
            <h4>Cảnh {scene.sceneIndex + 1}</h4>
            {scene.groups.map(group => (
              <div key={group.group} className="storytelling-group">
                <h5>{group.label}</h5>
                {group.items.map(item => (
          <details key={item.itemId}>
            <summary>
              {group.group === 'character' && item.matchPhrases?.[0]
                ? item.matchPhrases[0]
                : group.group === 'question' && item.matchPhrases?.[0]
                  ? item.matchPhrases[0]
                  : ITEM_LABELS[item.partKey] ?? group.label}
              {item.origin === 'ai' && <span className="badge"> · AI soạn</span>}
            </summary>
            {group.group === 'question' && !!item.matchPhrases?.length && (
              <p>Bé có thể hỏi: {item.matchPhrases.join(' · ')}</p>
            )}
            <form onSubmit={event => {
              event.preventDefault();
              const next = String(new FormData(event.currentTarget).get('text') ?? '').trim();
              if (canEditItem && next && next !== item.text) void run(() => api.updateStorytellingItem(storyId, item.itemId, next));
            }}>
              <textarea key={item.text} name="text" aria-label="Lời thoại" maxLength={300} required defaultValue={item.text} disabled={!canEditItem} />
              {!effectivelyConfirmed && <button type="submit" className="btn btn-s" disabled={!canEditItem}>Lưu lời thoại</button>}
            </form>
            {item.triggerRatio != null && <p>Mời ở {Math.round(item.triggerRatio * 100)}% đoạn kể, chờ {(item.timeoutMs ?? 7000) / 1000} giây. Bé có thể bỏ qua và nghe tiếp.</p>}
            {item.audioUrl && item.sourceMatches
              ? <audio controls preload="none" src={item.audioUrl} aria-label="Nghe thử lời thoại" />
              : <p>{item.audioStatus === 'Failed' ? 'Tạo giọng đọc thất bại.' : 'Lời thoại cần tạo giọng đọc.'}</p>}
            {!effectivelyConfirmed && (
              <button type="button" className="btn btn-s" disabled={!canEditItem} onClick={() => void run(() => api.regenerateStorytellingItem(storyId, item.itemId))}>
                Tạo lại giọng đọc
              </button>
            )}
            {!effectivelyConfirmed && isDeletableStorytellingItem(item.partKey ?? '') && (
              <button type="button" className="btn btn-s" disabled={!canEditItem} onClick={() => void run(() => api.deleteStorytellingItem(storyId, item.itemId))}>
                Xoá mục này
              </button>
            )}
          </details>
                ))}
              </div>
            ))}
          </div>
        ))}
        {pack && (
          <StorytellingFactsSection
            facts={pack.facts ?? []}
            segments={pack.segments ?? []}
            isConfirmed={effectivelyConfirmed}
            editable={editable}
            onSuggest={() => void run(() => api.suggestStorytellingFacts(storyId))}
            onAdd={body => void run(() => api.addStorytellingFact(storyId, body))}
            onUpdate={(factId, body) => void run(() => api.updateStorytellingFact(storyId, factId, body))}
            onApprove={(factId, approved) => void run(() => api.approveStorytellingFact(storyId, factId, approved))}
            onDelete={factId => void run(() => api.deleteStorytellingFact(storyId, factId))}
          />
        )}
        {pack && !effectivelyConfirmed && unapprovedFactCount > 0 && (
          <p role="status">Còn {unapprovedFactCount} dữ kiện chưa duyệt. Hãy duyệt từng dữ kiện căn cứ trước khi xác nhận gói.</p>
        )}
        {effectivelyConfirmed && <p role="status">Đã xác nhận gói hội thoại.</p>}
        {pack && showConfirm && (
          <>
            <label className="row">
              <input type="checkbox" checked={reviewed} disabled={!editable} onChange={event => setReviewed(event.target.checked)} />
              Tôi đã kiểm tra lời thoại và nghe thử gói hội thoại này
            </label>
            <button type="button" className="btn btn-p" disabled={!canSubmitConfirm}
              onClick={() => void run(() => api.confirmStorytellingPackage(storyId, pack.storyVersionId, pack.packageRevision))}>
              Xác nhận gói hội thoại
            </button>
          </>
        )}
      </div>
    </section>
  );
}
