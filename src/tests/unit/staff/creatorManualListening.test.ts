import { describe, expect, it, vi } from 'vitest';
import { generateListeningSequence } from '@/app/features/staff/CreatorListeningPanel';
import type { CreatorResult, ManualListeningStatus } from '@/app/types/creator';

const status = (done: string[]): ManualListeningStatus => ({ storyId: 4, versionId: 7, age: 9,
  types: ['FindWrongDetail', 'RelationshipMap', 'StoryEditor'].map(type => ({ type, done: done.includes(type) })),
  complete: false });
const ok = (data: ManualListeningStatus): CreatorResult<ManualListeningStatus> =>
  ({ ok: true, status: 200, message: '', data });

describe('Creator manual listening generation', () => {
  it('runs missing interaction types in order and reports each result', async () => {
    const generate = vi.fn(async (type: string) => ok(status([type])));
    const onStatus = vi.fn();
    expect(await generateListeningSequence(['FindWrongDetail', 'RelationshipMap'], 7, generate, onStatus)).toBeNull();
    expect(generate.mock.calls.map(([type]) => type)).toEqual(['FindWrongDetail', 'RelationshipMap']);
    expect(onStatus).toHaveBeenCalledTimes(2);
  });

  it('stops on the first failed request', async () => {
    const generate = vi.fn(async (type: string): Promise<CreatorResult<ManualListeningStatus>> =>
      type === 'RelationshipMap' ? { ok: false, status: 409, message: 'LISTENING_PLAN_INFEASIBLE', data: null } : ok(status([type])));
    const onStatus = vi.fn();
    expect(await generateListeningSequence(['FindWrongDetail', 'RelationshipMap', 'StoryEditor'], 7, generate, onStatus))
      .toBe('LISTENING_PLAN_INFEASIBLE');
    expect(generate.mock.calls.map(([type]) => type)).toEqual(['FindWrongDetail', 'RelationshipMap']);
    expect(onStatus).toHaveBeenCalledTimes(1);
  });
});
