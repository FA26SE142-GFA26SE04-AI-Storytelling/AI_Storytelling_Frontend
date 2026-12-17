import { describe, expect, it } from 'vitest';
import { AIStoryInputContextDto, AIStoryInputProgressDto } from '@/app/types/aiStory';
import {
  applyElementSuggestion,
  missingElementFields,
  TOPIC_DIALOGUE_ERROR,
  BRIEF_LIMITS,
  briefFieldErrors,
  briefFieldOfMessage,
  buildSubmitRequest,
  characterError,
  characterList,
  joinCharacters,
  createDefaultFormValues,
  lengthPresets,
  phaseFromProgress,
  restoreFormValues,
  shouldPollInput,
  vocabularyTone,
} from '@/app/features/story-workflow/aiStoryInputFlowUtils';

const context: AIStoryInputContextDto = {
  childProfileId: 7,
  childNickname: 'Mây',
  ageBand: '6-8',
  readingLevel: 2,
  defaultVocabularyLevel: 'level_2',
  availableVocabularyLevels: ['level_1', 'level_2'],
  defaultLanguage: 'vi',
  availableLanguages: ['vi'],
  maximumLength: 500,
  requiredApprovalMode: 'manual',
  parentalGateEnabled: true,
  safetyScoreThreshold: 0.8,
  readabilityScoreThreshold: 0.7,
  comprehensionGoal: null,
  interests: ['vũ trụ'],
  allowedCategoryCodes: ['EDU'],
  restrictedCategoryCodes: [],
  blockedCategoryCodes: ['VIOLENCE'],
  characterModes: ['specified', 'ai_suggested'],
  settingModes: ['specified', 'ai_suggested'],
};

function progress(inputStatus: AIStoryInputProgressDto['inputStatus']): AIStoryInputProgressDto {
  return {
    storyId: 11,
    requestId: 12,
    inputStatus,
    handoffStatus: 'none',
    handoffJobId: null,
    attemptCount: 1,
    maxAttempts: 3,
    reasonCode: null,
    fallbackMessage: null,
    canRetry: false,
    createdAt: '2026-09-29T00:00:00Z',
    updatedAt: null,
    guardrailCheckedAt: null,
    handoffCreatedAt: null,
  };
}

describe('AI Story Input Phase 1 contract', () => {
  it('uses the backend 900-word recommendation in both the new form and submitted request', () => {
    const current = { ...context, maximumLength: 1500, recommendedTargetLength: 900 };
    const values = createDefaultFormValues(current);
    expect(values.targetLength).toBe(900);
    expect(buildSubmitRequest(7, values, current, 'recommended-length').targetLength).toBe(900);
    // Nút "Dài" = mức của bé + 10% (khớp trần backend UpperBound), không vượt trần.
    expect(lengthPresets(1500, 2, 900)).toEqual({ short: 720, medium: 900, long: 990 });
    expect(lengthPresets(990, 2, 900).long).toBe(990);
    expect(lengthPresets(1650, 4, 1500).long).toBe(1650);
  });

  it('honors server recommendations for older children and clamps them to safety limits', () => {
    expect(createDefaultFormValues({ ...context, maximumLength: 2000, recommendedTargetLength: 1500 }).targetLength).toBe(1500);
    expect(createDefaultFormValues({ ...context, recommendedTargetLength: 900 }).targetLength).toBe(500);
    expect(lengthPresets(500, 2, 900).long).toBe(500);
    expect(lengthPresets(1500, 2, Number.NaN).medium).toBe(550);
  });

  it('preserves explicit lengths in saved drafts despite a new backend default', () => {
    const current = { ...context, maximumLength: 1500, recommendedTargetLength: 900 };
    expect(restoreFormValues({ targetLength: 550 }, current).targetLength).toBe(550);
    expect(restoreFormValues({}, current).targetLength).toBe(900);
  });

  it('maps context defaults and clamps target length to maximumLength', () => {
    const values = createDefaultFormValues(context);
    expect(values.topic).toContain('vũ trụ');
    expect(values.targetLength).toBe(500);
  });

  it('keeps one character per line, commas included, and enforces 10 characters of at most 500 chars', () => {
    expect(characterList('Sóc Bông, chú sóc nhỏ hay giúp bạn\n\n  Thỏ Trắng ')).toEqual(['Sóc Bông, chú sóc nhỏ hay giúp bạn', 'Thỏ Trắng']);
    expect(joinCharacters(['A', 'B'])).toBe('A\nB');
    expect(characterError('')).toBeNull();
    expect(characterError(joinCharacters(Array.from({ length: 10 }, (_, i) => `Bạn ${i}`)))).toBeNull();
    expect(characterError(joinCharacters(Array.from({ length: 11 }, (_, i) => `Bạn ${i}`)))).toBe('Tối đa 10 nhân vật. Hãy bớt 1 nhân vật.');
    expect(characterError('a'.repeat(500))).toBeNull();
    expect(characterError(`Mèo\n${'a'.repeat(501)}`)).toBe('Nhân vật 2 dài quá 500 ký tự.');
  });

  it('builds the exact submit contract with specified characters', () => {
    const request = buildSubmitRequest(
      7,
      {
        topic: '  Phiêu lưu trong rừng  ',
        genre: 'Kỳ ảo',
        lesson: '  Biết chia sẻ  ',
        charactersText: 'Sóc Bông\n  Thỏ Trắng  \n',
        setting: '  ',
        vocabularyLevel: 'level_2',
        targetLength: 900,
        outputMode: 'learning',
      },
      context,
      'ai-story-fixed-key',
      20
    );

    expect(request).toEqual({
      topic: 'Phiêu lưu trong rừng',
      genre: 'Kỳ ảo',
      characterMode: 'specified',
      characters: ['Sóc Bông', 'Thỏ Trắng'],
      settingMode: 'ai_suggested',
      setting: undefined,
      lesson: 'Biết chia sẻ',
      vocabularyLevel: 'level_2',
      language: 'vi',
      targetLength: 500,
      outputMode: 'learning',
      childProfileId: 7,
      existingStoryId: 20,
      idempotencyKey: 'ai-story-fixed-key',
    });
  });

  it('gửi chế độ "Chỉ để đọc" khi backend cho phép, ngược lại quay về "learning"', () => {
    const values = { ...createDefaultFormValues(context), outputMode: 'reading_media_only' as const };
    expect(buildSubmitRequest(7, values, { ...context, availableOutputModes: ['learning', 'reading_media_only'] }, 'ai-story-fixed-key').outputMode).toBe('reading_media_only');
    expect(buildSubmitRequest(7, values, { ...context, availableOutputModes: ['learning'] }, 'ai-story-fixed-key').outputMode).toBe('learning');
  });

  it('sends the quick quiz target only when the output includes learning material', () => {
    const supported: AIStoryInputContextDto = { ...context, availableOutputModes: ['learning', 'reading_media_only'] };
    const values = restoreFormValues({ generationMode: 'quick', quizQuestionCount: 6 }, supported);
    expect(buildSubmitRequest(7, values, supported, 'quick-learning')).toMatchObject({
      generationMode: 'quick',
      quizQuestionCount: 6,
    });
    const reading = buildSubmitRequest(7, { ...values, outputMode: 'reading_media_only' }, supported, 'quick-reading');
    expect(reading.generationMode).toBe('quick');
    expect(reading).not.toHaveProperty('quizQuestionCount');
  });

  it('uses ai_suggested when no characters are provided', () => {
    const request = buildSubmitRequest(
      7,
      { ...createDefaultFormValues(context), charactersText: '' },
      context,
      'ai-story-fixed-key'
    );
    expect(request.characterMode).toBe('ai_suggested');
    expect(request.characters).toEqual([]);
  });

  it('sends a specified setting and an allowed vocabulary level', () => {
    const request = buildSubmitRequest(
      7,
      { ...createDefaultFormValues(context), setting: ' Khu rừng tre ', vocabularyLevel: 'level_1' },
      context,
      'k'
    );
    expect(request.settingMode).toBe('specified');
    expect(request.setting).toBe('Khu rừng tre');
    expect(request.vocabularyLevel).toBe('level_1');
  });

  it('falls back to the profile vocabulary level when the chosen one is not allowed', () => {
    const request = buildSubmitRequest(7, { ...createDefaultFormValues(context), vocabularyLevel: 'level_5' }, context, 'k');
    expect(request.vocabularyLevel).toBe('level_2');
  });

  it('splits the reading-level length range into short / medium / long presets', () => {
    // Mức 2: 400–700 tiếng (Luồng 2 mục 5.3b).
    expect(lengthPresets(2000, 2)).toEqual({ short: 450, medium: 550, long: 650 });
    expect(lengthPresets(500, 2).long).toBe(500);
    const tiny = lengthPresets(120, 3);
    expect(Math.max(tiny.short, tiny.medium, tiny.long)).toBeLessThanOrEqual(120);
  });

  it('labels vocabulary levels relative to the profile level', () => {
    expect(vocabularyTone('level_1', 'level_2')).toBe('familiar');
    expect(vocabularyTone('level_2', 'level_2')).toBe('default');
    expect(vocabularyTone('level_3', 'level_2')).toBe('extended');
  });

  it('restores a previous idea within the current safety limits', () => {
    const restored = restoreFormValues({ topic: 'Rùa học bơi', setting: 'Hồ sen', targetLength: 900, vocabularyLevel: 'level_5' }, context);
    expect(restored).toMatchObject({ topic: 'Rùa học bơi', setting: 'Hồ sen', targetLength: 500, vocabularyLevel: 'level_2' });
    expect(restored.lesson).toBe(createDefaultFormValues(context).lesson);
    expect(restoreFormValues(null, context)).toEqual(createDefaultFormValues(context));
  });

  it('polls only pending/checking and advances only accepted', () => {
    expect(shouldPollInput(progress('pending_input'))).toBe(true);
    expect(shouldPollInput(progress('checking_input'))).toBe(true);
    expect(shouldPollInput(progress('input_accepted'))).toBe(false);
    expect(phaseFromProgress(progress('input_accepted'))).toBe('input_accepted');
    expect(phaseFromProgress(progress('input_blocked'))).toBe('input_blocked');
    expect(phaseFromProgress(progress('input_check_failed'))).toBe('input_check_failed');
  });
});

describe('lỗi theo từng ô của form ý tưởng (khớp backend)', () => {
  const base = { topic: 'Rùa Bông mang đèn lồng', lesson: 'Biết giúp bạn', setting: '', genre: 'Phiêu lưu' };

  it('hợp lệ thì không có lỗi; khoảng trắng hai đầu không tính', () => {
    expect(briefFieldErrors(base, true)).toEqual({});
    expect(briefFieldErrors({ ...base, topic: `  ${'a'.repeat(200)}  ` }, true)).toEqual({});
  });

  it('quá dài: báo ngay ở đúng ô kèm số ký tự đang có', () => {
    // Ý tưởng không giới hạn độ dài để phụ huynh đưa nhiều bối cảnh cho AI.
    expect(briefFieldErrors({ ...base, topic: 'a'.repeat(5000) }, false)).toEqual({});
    expect(BRIEF_LIMITS.topic).toBeUndefined();
    expect(briefFieldErrors({ ...base, lesson: 'a'.repeat(501), setting: 'a'.repeat(301), genre: 'a'.repeat(51) }, false)).toEqual({
      lesson: 'Tối đa 500 ký tự (đang có 501).',
      setting: 'Tối đa 300 ký tự (đang có 301).',
      genre: 'Tối đa 50 ký tự (đang có 51).',
    });
  });

  it('ô bắt buộc trống hoặc quá ngắn chỉ báo sau khi bấm gửi', () => {
    const empty = { ...base, topic: ' ', lesson: 'a' };
    expect(briefFieldErrors(empty, false)).toEqual({});
    expect(briefFieldErrors(empty, true)).toEqual({ topic: 'Hãy nhập ý tưởng câu chuyện.', lesson: 'Cần ít nhất 2 ký tự.' });
    // Đã bỏ "Để AI chọn": thể loại bắt buộc.
    expect(briefFieldErrors({ ...base, genre: ' ' }, true)).toEqual({ genre: 'Hãy chọn thể loại cho truyện.' });
  });

  it('gắn lỗi từ server vào đúng ô theo nhãn tiếng Việt hoặc tên trường', () => {
    expect(briefFieldOfMessage('Ý tưởng câu chuyện từ 2 đến 200 ký tự.')).toBe('topic');
    expect(briefFieldOfMessage('Topic: tối đa 200 ký tự.')).toBe('topic');
    expect(briefFieldOfMessage('Bài học từ 2 đến 500 ký tự.')).toBe('lesson');
    expect(briefFieldOfMessage('Setting: tối đa 300 ký tự.')).toBe('setting');
    expect(briefFieldOfMessage('Thể loại tối đa 50 ký tự.')).toBe('genre');
    expect(briefFieldOfMessage('Bạn đã hết lượt tạo truyện AI.')).toBeNull();
    expect(briefFieldOfMessage(null)).toBeNull();
  });
});

describe('field separation (mỗi ô một vai trò)', () => {
  it('does not prefill characters by default', () => {
    expect(createDefaultFormValues(context).charactersText).toBe('');
  });

  it('blocks quoted dialogue in the idea field immediately', () => {
    const values = { topic: 'Mít nói “xin lỗi mẹ”', lesson: 'Dám nhận lỗi', genre: 'Đời thường', setting: '' };
    expect(briefFieldErrors(values, false).topic).toBe(TOPIC_DIALOGUE_ERROR);
    expect(briefFieldErrors({ ...values, topic: 'Làm vỡ bình và nhận lỗi' }, false).topic).toBeUndefined();
    expect(briefFieldOfMessage(TOPIC_DIALOGUE_ERROR)).toBe('topic');
  });

  it('needs at least two characters for learning stories once the field is filled', () => {
    expect(characterError('Mít', true)).toContain('ít nhất 2 nhân vật');
    expect(characterError('Mít', false)).toBeNull();
    expect(characterError('', true)).toBeNull();
    expect(characterError('Mít\nNa', true)).toBeNull();
  });

  it('lists empty character/setting fields and merges suggestions without overwriting user input', () => {
    expect(missingElementFields({ charactersText: '', setting: ' ' })).toEqual(['characters', 'setting']);
    expect(missingElementFields({ charactersText: 'Mít', setting: 'Vườn' })).toEqual([]);
    const merged = applyElementSuggestion({ charactersText: 'Mít – cậu bé tò mò', setting: 'Sân trường' },
      { characters: [{ text: 'Na – cô bé chăm chỉ' }], setting: 'Khu rừng' });
    expect(merged).toEqual({ charactersText: 'Mít – cậu bé tò mò\nNa – cô bé chăm chỉ', setting: 'Sân trường' });
  });
});
