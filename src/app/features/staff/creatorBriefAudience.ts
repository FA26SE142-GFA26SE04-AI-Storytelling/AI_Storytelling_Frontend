import { clampTargetLength, lengthPresets } from '@/app/features/story-workflow/aiStoryInputFlowUtils';
import type { CreatorAIStoryInputContextDto } from '@/app/types/backendContracts';

export const DEFAULT_CREATOR_AGE = 6;
/** Mức đọc tương ứng tuổi (6 tuổi = mức 1 … 10 tuổi = mức 5), giống trang Tự viết và backend. */
export const readingLevelForAge = (age: number) => Math.min(5, Math.max(1, age - 5));
export const ageBandForAge = (age: number) => (age >= 9 ? '9-10' : '6-8');

/** Độ dài và từ vựng Creator đã chọn trước khi quay lại sửa ý tưởng. */
export type BriefChoice = { targetLength: number; vocabularyLevel: string };

/**
 * Độ dài và từ vựng sau khi tải cấu hình: giữ lựa chọn cũ nếu còn hợp lệ,
 * không thì lấy độ dài gợi ý và mức từ vựng khớp mức đọc.
 */
export function briefChoiceFor(context: CreatorAIStoryInputContextDto, previous: BriefChoice | null): BriefChoice {
  const levels = context.availableVocabularyLevels;
  const matching = `level_${context.readingLevel}`;
  return {
    targetLength: previous
      ? clampTargetLength(previous.targetLength, context.maximumLength)
      : lengthPresets(context.maximumLength, context.readingLevel, context.recommendedTargetLength).medium,
    vocabularyLevel: previous && levels.includes(previous.vocabularyLevel) ? previous.vocabularyLevel
      : levels.includes(matching) ? matching : levels[0] ?? 'basic',
  };
}
