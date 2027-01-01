import type { StoryReviewBundle } from './useStoryReview';
import type { GenerateArtifactsRequestDto, ListeningReviewDto } from '@/app/types/aiStory';
import { isReadingOnly } from '@/app/lib/storyRules';

/**
 * Giống InspectAsync của backend: mỗi (tuổi, loại) trong kế hoạch phải có đúng số tương tác và không lỗi thời.
 * Loại đang bỏ (người duyệt bỏ hoặc AI soạn không đạt) không tính là thiếu, nên không chặn duyệt.
 * Tương tác của tuổi ngoài kế hoạch (backend vẫn trả để xem) không được tính. Backend cũ không có targetAge thì tuổi = null.
 */
export function listeningIncomplete(listening: ListeningReviewDto): boolean {
  if (!listening.required) return false;
  if (listening.issues.length > 0) return true;
  const age = (value: number | null | undefined) => value ?? null;
  const planned = new Set(listening.plan.map(p => age(p.targetAge)));
  const items = listening.ageSets?.length
    ? listening.ageSets.filter(set => planned.has(set.targetAge)).flatMap(set => set.items.map(item => ({ ...item, targetAge: set.targetAge })))
    : listening.items.filter(item => planned.has(age(item.targetAge)));
  const skipped = (p: { targetAge?: number | null; type: string }) =>
    listening.skipped?.some(s => s.targetAge === age(p.targetAge) && s.type === p.type) ?? false;
  return items.some(item => item.isStale) || listening.plan.some(p => !skipped(p) &&
    items.filter(item => age(item.targetAge) === age(p.targetAge) && item.type === p.type).length !== p.count);
}

export function missingLearning(bundle: StoryReviewBundle): GenerateArtifactsRequestDto {
  return {
    storyVersionId: bundle.summary.storyVersionId,
    includeVocabulary: bundle.vocabulary.items.length === 0,
    includeQuiz: bundle.quiz.items.length === 0,
    includeListening: !bundle.listening || listeningIncomplete(bundle.listening),
  };
}

/** Truyện "Chỉ để đọc" không có học liệu nên không bao giờ thiếu. */
export function hasMissingLearning(bundle: StoryReviewBundle): boolean {
  if (isReadingOnly(bundle.summary.outputMode)) return false;
  const missing = missingLearning(bundle);
  return !!(missing.includeVocabulary || missing.includeQuiz || missing.includeListening);
}
