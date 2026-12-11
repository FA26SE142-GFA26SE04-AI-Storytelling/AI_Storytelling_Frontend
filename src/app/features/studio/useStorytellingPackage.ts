'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { StorytellingFactDto, StorytellingPackageDto } from '@/app/types/aiStory';

export type StorytellingItem = StorytellingPackageDto['items'][number];
export type StorytellingGroup = 'invite' | 'summary' | 'question' | 'character' | 'shared';

export const isPendingFact = (fact: StorytellingFactDto) => !fact.isApproved || !fact.sourceMatches;
export const isReadyItem = (item: StorytellingItem) => item.audioStatus === 'Ready' && item.sourceMatches;

/** Quy tắc duyệt gói hội thoại: gói đã xác nhận hoặc lệch nội dung truyện thì không sửa được, chưa duyệt đủ dữ kiện hoặc chưa tích "đã kiểm tra" thì không xác nhận được. */
export function storytellingReviewRules(pack: StorytellingPackageDto | undefined, disabled: boolean, busy: boolean, reviewed: boolean) {
  const facts = pack?.facts ?? [];
  const staleItemSource = !!pack?.items.some(item => !item.sourceMatches);
  const staleFactCount = facts.filter(fact => !fact.sourceMatches).length;
  const unapprovedFactCount = facts.filter(isPendingFact).length;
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

const GROUPS: { group: StorytellingGroup; label: string; match: (partKey: string) => boolean }[] = [
  { group: 'invite', label: 'Lời mời', match: key => key === 'st:invite' },
  { group: 'summary', label: 'Tóm tắt / Giải thích', match: key => key === 'st:recap' || key === 'st:explain' },
  { group: 'question', label: 'Hỏi – đáp', match: key => /^st:qa\d+$/.test(key) },
  { group: 'character', label: 'Nhân vật', match: key => /^st:char\d+$/.test(key) },
  { group: 'shared', label: 'Lời đáp chung', match: () => true },
];

const ITEM_LABELS: Record<string, string> = {
  'st:invite': 'Lời mời bé', 'st:recap': 'Tóm tắt', 'st:explain': 'Giải thích', 'st:agree': 'Khi bé đồng ý',
  'st:decline': 'Khi bé không muốn', 'st:afraid': 'Khi bé thấy sợ', 'st:fallback': 'Khi chưa nghe rõ',
  'st:fallback-no-answer': 'Khi chưa có lời đáp', 'st:fallback-future': 'Khi chi tiết chưa được kể',
  'st:wake': 'Khi bé gọi người kể',
};

export function storytellingGroupOf(partKey: string) {
  return GROUPS.find(g => g.match(partKey)) ?? GROUPS[GROUPS.length - 1];
}

/** Tên hiển thị: câu bé hay hỏi (hỏi–đáp), tên nhân vật, hoặc tình huống dùng câu đó. */
export function storytellingItemLabel(item: StorytellingItem): string {
  const { group, label } = storytellingGroupOf(item.partKey ?? '');
  if ((group === 'question' || group === 'character') && item.matchPhrases?.[0]) return item.matchPhrases[0];
  return ITEM_LABELS[item.partKey] ?? label;
}

/** Chỉ mục hỏi–đáp và nhân vật (AI soạn) được xoá; các mục khác là bắt buộc trong gói. */
export const isDeletableStorytellingItem = (partKey: string) => /^st:(qa|char)\d+$/.test(partKey);

/** Gom mục theo cảnh (tăng dần) rồi theo nhóm (lời mời → tóm tắt → hỏi–đáp → nhân vật → lời đáp chung), bỏ nhóm rỗng. */
export function groupStorytellingItems(items: StorytellingItem[]) {
  const scenes = [...new Set(items.map(item => item.sceneIndex))].sort((a, b) => a - b);
  return scenes.map(sceneIndex => {
    const sceneItems = items.filter(item => item.sceneIndex === sceneIndex);
    const groups = GROUPS.map(({ group, label }) => ({
      group, label, items: sceneItems.filter(item => storytellingGroupOf(item.partKey ?? '').group === group),
    })).filter(g => g.items.length > 0);
    return { sceneIndex, groups };
  });
}

export function storytellingProgress(pack: StorytellingPackageDto | undefined) {
  const items = pack?.items ?? [];
  const facts = pack?.facts ?? [];
  return {
    readyItems: items.filter(isReadyItem).length,
    totalItems: items.length,
    approvedFacts: facts.filter(fact => !isPendingFact(fact)).length,
    totalFacts: facts.length,
  };
}

/** Dữ kiện chờ duyệt kế tiếp sau `currentId` (hết danh sách thì quay lại đầu), không tính chính nó. */
export function nextPendingFactId(facts: StorytellingFactDto[], currentId: string): string | null {
  const at = facts.findIndex(fact => fact.factId === currentId);
  return [...facts.slice(at + 1), ...facts.slice(0, Math.max(0, at))].find(isPendingFact)?.factId ?? null;
}

/** Những việc còn thiếu trước khi xác nhận được gói; rỗng là đủ điều kiện. */
export function confirmBlockers(pack: StorytellingPackageDto): string[] {
  const { readyItems, totalItems, approvedFacts, totalFacts } = storytellingProgress(pack);
  const blockers: string[] = [];
  if (totalItems === 0) blockers.push('Chưa có lời mời và lời đáp.');
  else if (readyItems < totalItems) blockers.push(`Còn ${totalItems - readyItems} câu chưa có giọng đọc.`);
  if (approvedFacts < totalFacts) blockers.push(`Còn ${totalFacts - approvedFacts} dữ kiện chưa duyệt.`);
  if (blockers.length === 0 && !pack.canConfirm) blockers.push('Gói chưa đủ điều kiện xác nhận. Hãy tải lại gói hội thoại.');
  return blockers;
}

/** Máy chủ chỉ làm lại các câu lỗi khi truyện chưa đổi; các trường hợp khác AI soạn lại cả gói. */
export function generateMode(pack: StorytellingPackageDto): 'create' | 'retry' | 'rewrite' {
  if (pack.items.length === 0) return 'create';
  return pack.items.some(item => item.audioStatus === 'Failed') && pack.items.every(item => item.sourceMatches) ? 'retry' : 'rewrite';
}

const QUESTION_KINDS: Record<string, string> = {
  WHO: 'hỏi về ai', WHERE: 'hỏi ở đâu', WHEN: 'hỏi khi nào', WHY: 'hỏi vì sao', HOW_MANY: 'hỏi có mấy', COLOR: 'hỏi màu gì',
  HOW: 'hỏi như thế nào', WHAT: 'hỏi cái gì, làm gì', MEANING: 'hỏi nghĩa của từ',
};
export const questionKindLabel = (kind: string) => QUESTION_KINDS[kind] ?? 'câu hỏi khác';

/** Mỗi dòng một cách hỏi; bỏ dòng trống và dòng trùng. */
export const parsePhrases = (value: string) => [...new Set(value.split('\n').map(line => line.trim()).filter(Boolean))];

/** Mã lỗi máy chủ trả về khi gói hội thoại không ở đúng trạng thái. */
const ERROR_TEXT: Record<string, string> = {
  STORYTELLING_PACKAGE_ALREADY_CONFIRMED: 'Gói này đã được xác nhận. Bấm “Bổ sung câu hỏi” để mở lại.',
  STORYTELLING_PACKAGE_NOT_CONFIRMED: 'Gói này đang mở để sửa rồi. Hãy bấm “Tải lại”.',
  STORYTELLING_PACKAGE_MISSING: 'Chưa có gói hội thoại. Hãy tạo lời mời và lời đáp trước.',
  STORYTELLING_PACKAGE_INCOMPLETE: 'Gói chưa đủ điều kiện xác nhận. Hãy xem lại các câu chưa có giọng đọc và dữ kiện chưa duyệt.',
  STORYTELLING_REOPEN_UNAVAILABLE: 'Gói này đã giao cho bé nên không mở lại được.',
  STORYTELLING_REVIEW_UNAVAILABLE: 'Truyện chưa tới bước chuẩn bị hội thoại.',
  STORYTELLING_SCENES_NOT_READY: 'Truyện chưa chia cảnh xong. Hãy thử lại sau ít phút.',
  STORYTELLING_AUDIO_UNAVAILABLE: 'Hệ thống đang tắt phần tạo giọng đọc hội thoại.',
  STORYTELLING_QUESTION_SUGGESTION_UNAVAILABLE: 'AI chưa soạn được lúc này. Bạn thử lại sau hoặc tự thêm câu hỏi.',
  STORYTELLING_FACT_SUGGESTION_UNAVAILABLE: 'AI chưa đề xuất được dữ kiện lúc này. Bạn có thể tự thêm.',
  STALE_STORYTELLING_PACKAGE: 'Gói vừa được thay đổi ở nơi khác. Hãy bấm “Tải lại” rồi làm tiếp.',
  STALE_STORYTELLING_SOURCE: 'Nội dung truyện đã đổi. Hãy soạn lại các câu trước.',
  CREATOR_PUBLICATION_LOCKED: 'Truyện đang được kiểm duyệt nên chưa sửa được hội thoại.',
  STORY_IN_TRASH: 'Truyện đang ở thùng rác nên không sửa được.',
  STORY_REMOVED_AND_LOCKED: 'Truyện đã bị gỡ và khoá nên không sửa được.',
};
export const storytellingErrorText = (message?: string | null) =>
  (message && ERROR_TEXT[message]) || message || 'Chưa cập nhật được gói hội thoại.';

export type StorytellingConversation = {
  storyId: number;
  pack: StorytellingPackageDto | undefined;
  /** Thao tác đang chạy, ví dụ `fact:f1:approve`; null là đang rảnh. */
  action: string | null;
  /** Lỗi gần nhất kèm thao tác gây lỗi để hiện đúng chỗ người dùng vừa bấm. */
  error: { action: string; text: string } | null;
  reviewed: boolean;
  disabled: boolean;
  /** Gói đã xác nhận có mở lại để bổ sung được không (gói giao cho bé trong gia đình thì không). */
  canReopen: boolean;
  setReviewed: (value: boolean) => void;
  /** Chạy một thao tác (mỗi lúc một việc); true khi máy chủ đã lưu. */
  run: (action: string, request: () => ReturnType<typeof api.getStorytellingPackage>) => Promise<boolean>;
};

/** Giữ gói hội thoại của một phiên bản truyện để tab Hội thoại và cột phải dùng chung. Đổi `scope` thì bỏ dữ liệu cũ. */
export function useStorytellingPackage({ storyId, scope = '', disabled, autoLoad = false, canReopen = true, onConfirmedChange }: {
  storyId: number;
  scope?: string | number;
  disabled: boolean;
  autoLoad?: boolean;
  canReopen?: boolean;
  /** Báo khi biết gói hội thoại đã được xác nhận hay chưa (sau mỗi lần tải/cập nhật). */
  onConfirmedChange?: (confirmed: boolean) => void;
}): StorytellingConversation {
  const key = `${storyId}:${scope}`;
  const [loaded, setLoaded] = useState<{ key: string; pack: StorytellingPackageDto }>();
  const [action, setAction] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; action: string; text: string } | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [reload, setReload] = useState(0);
  const busyRef = useRef(false);
  const keyRef = useRef(key);
  const notify = useRef(onConfirmedChange);
  useEffect(() => { notify.current = onConfirmedChange; }, [onConfirmedChange]);

  const run = useCallback<StorytellingConversation['run']>(async (name, request) => {
    if (busyRef.current) return false;
    const started = keyRef.current;
    busyRef.current = true;
    setAction(name);
    setFailure(null);
    setReviewed(false);
    try {
      const result = await request();
      if (keyRef.current !== started) return false;
      if (!result.success || !result.data) {
        setFailure({ key: started, action: name, text: storytellingErrorText(result.message) });
        return false;
      }
      setLoaded({ key: started, pack: result.data });
      notify.current?.(result.data.isConfirmed);
      return true;
    } catch {
      if (keyRef.current === started) setFailure({ key: started, action: name, text: 'Chưa kết nối được để cập nhật gói hội thoại.' });
      return false;
    } finally {
      busyRef.current = false;
      setAction(null);
      // Phiên bản truyện đổi trong lúc chờ: kết quả vừa về bị bỏ, tải lại cho phiên bản mới.
      if (keyRef.current !== started) setReload(n => n + 1);
    }
  }, []);

  useEffect(() => {
    keyRef.current = key;
    if (autoLoad) void run('load', () => api.getStorytellingPackage(storyId));
  }, [key, storyId, autoLoad, reload, run]);

  return {
    storyId,
    pack: loaded?.key === key ? loaded.pack : undefined,
    action,
    error: failure?.key === key ? failure : null,
    reviewed,
    disabled,
    canReopen,
    setReviewed,
    run,
  };
}
