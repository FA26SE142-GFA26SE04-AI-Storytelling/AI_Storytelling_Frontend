import { describe, expect, it, vi } from 'vitest';
import { generateManualLearningSequence } from '@/app/features/staff/CreatorManualLearningPanel';
import type { CreatorResult, ManualLearningPackage } from '@/app/types/creator';

const makePackage = (overrides: {
  vocabValid?: boolean;
  quizValid?: boolean;
  listeningDone?: string[];
  listeningComplete?: boolean;
} = {}): ManualLearningPackage => {
  const done = overrides.listeningDone ?? [];
  return {
    storyId: 4,
    versionId: 7,
    outputMode: 'learning',
    age: 9,
    readingLevel: 4,
    vocabulary: { items: [], valid: overrides.vocabValid ?? false },
    quiz: { items: [], valid: overrides.quizValid ?? false },
    listening: {
      required: true,
      age: 9,
      plan: [
        { targetAge: 9, type: 'FindWrongDetail', count: 1, zones: [] },
        { targetAge: 9, type: 'RelationshipMap', count: 1, zones: [] },
        { targetAge: 9, type: 'StoryEditor', count: 1, zones: [] },
      ],
      items: done.map((type, idx) => ({
      kind: null, prompt: null, sourceQuote: null, characterName: null, hiddenWord: null, hint: null,
      revealBlockId: null, explanation: null, matchFeedback: null, noMatchFeedback: null, waitFeedback: null,
        id: idx + 1,
        targetAge: 9,
        type,
        anchorBlockId: `P${idx + 1}`,
        anchorOffset: idx,
        isStale: false,
        options: [],
      })),
      issues: [],
      complete: overrides.listeningComplete ?? false,
    },
    readyToConfirm: Boolean(overrides.vocabValid && overrides.quizValid && overrides.listeningComplete),
    blockingIssues: [],
  };
};

const ok = (data: ManualLearningPackage): CreatorResult<ManualLearningPackage> =>
  ({ ok: true, status: 200, message: '', data });

describe('Creator manual learning generation sequence', () => {
  it('generates missing vocabulary, quiz, and listening interactions in order', async () => {
    const order: string[] = [];
    const onPackage = vi.fn();
    const initial = makePackage();

    const error = await generateManualLearningSequence(
      initial,
      7,
      {
        generateVocabulary: async () => {
          order.push('vocab');
          return ok(makePackage({ vocabValid: true }));
        },
        generateQuiz: async () => {
          order.push('quiz');
          return ok(makePackage({ vocabValid: true, quizValid: true }));
        },
        generateListening: async (type) => {
          order.push(`listening:${type}`);
          const prev = order.filter((x) => x.startsWith('listening:')).map((x) => x.replace('listening:', ''));
          return ok(makePackage({
            vocabValid: true,
            quizValid: true,
            listeningDone: prev,
            listeningComplete: prev.length === 3,
          }));
        },
      },
      onPackage,
    );

    expect(error).toBeNull();
    expect(order).toEqual([
      'vocab',
      'quiz',
      'listening:FindWrongDetail',
      'listening:RelationshipMap',
      'listening:StoryEditor',
    ]);
    expect(onPackage).toHaveBeenCalledTimes(5);
  });

  it('skips already valid sections and stops on first failure', async () => {
    const generateVocabulary = vi.fn();
    const generateQuiz = vi.fn();
    const generateListening = vi.fn(async (type: string): Promise<CreatorResult<ManualLearningPackage>> =>
      type === 'RelationshipMap'
        ? { ok: false, status: 409, message: 'LISTENING_PLAN_INFEASIBLE', data: null }
        : ok(makePackage({ vocabValid: true, quizValid: true, listeningDone: [type] })));
    const onPackage = vi.fn();

    const error = await generateManualLearningSequence(
      makePackage({ vocabValid: true, quizValid: true }),
      7,
      { generateVocabulary, generateQuiz, generateListening },
      onPackage,
    );

    expect(generateVocabulary).not.toHaveBeenCalled();
    expect(generateQuiz).not.toHaveBeenCalled();
    expect(generateListening.mock.calls.map(([t]) => t)).toEqual(['FindWrongDetail', 'RelationshipMap']);
    expect(error).toContain('chưa đủ đoạn');
    expect(onPackage).toHaveBeenCalledTimes(1);
  });
});
