import { describe, expect, it } from 'vitest';
import { keepStableUrls } from '@/app/features/staff/useReviewItem';
import { storyAgeLabel } from '@/app/features/staff/PublicReviewEvidence';

const url = (token: string) => `https://cdn.test/object/sign/media/story/1.png?token=${token}`;

describe('keepStableUrls', () => {
  it('keeps the first signed link for the same file when the package is reloaded', () => {
    const seen = new Map();
    const first = keepStableUrls({ cover: url('a'), scenes: [{ pics: [url('a')] }] }, seen, 1_000);
    const second = keepStableUrls({ cover: url('b'), scenes: [{ pics: [url('b')] }] }, seen, 2_000);
    expect(first.cover).toBe(url('a'));
    expect(second.cover).toBe(url('a'));
    expect(second.scenes[0].pics[0]).toBe(url('a'));
  });

  it('takes a fresh link once the old one is close to expiring', () => {
    const seen = new Map();
    keepStableUrls({ cover: url('a') }, seen, 0);
    expect(keepStableUrls({ cover: url('b') }, seen, 31 * 60_000).cover).toBe(url('b'));
  });

  it('leaves other files, plain text and links without a token untouched', () => {
    const seen = new Map();
    keepStableUrls({ cover: url('a') }, seen, 0);
    const other = 'https://cdn.test/object/sign/media/story/2.png?token=z';
    const out = keepStableUrls({ other, plain: 'https://cdn.test/a.png', text: 'Xin chào', n: 3, none: null }, seen, 1);
    expect(out).toEqual({ other, plain: 'https://cdn.test/a.png', text: 'Xin chào', n: 3, none: null });
  });
});

describe('storyAgeLabel', () => {
  it('shows the exact age when the story pins one, otherwise the age band', () => {
    expect(storyAgeLabel({ age: 6, ageBand: '6-8' })).toBe('6 tuổi');
    expect(storyAgeLabel({ age: null, ageBand: '6-8' })).toBe('6–8 tuổi');
    expect(storyAgeLabel({ ageBand: '9-10' })).toBe('9–10 tuổi');
  });
});
