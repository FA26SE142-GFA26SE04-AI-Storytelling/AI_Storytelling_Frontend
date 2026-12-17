import { beforeEach, describe, expect, it, vi } from 'vitest';

// Giả lập các hook tối thiểu để gọi lại hook qua nhiều lần render mà không cần DOM.
const store = vi.hoisted(() => ({ refs: [] as { current: unknown }[], at: 0 }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (value: unknown) => [value, () => {}],
  useRef: (value: unknown) => (store.refs[store.at++] ??= { current: value }),
  useEffect: (effect: () => void) => effect(),
}));

import { useElementSuggestion } from '@/app/features/story-workflow/useInputWarningsGate';

const values = { topic: 'Đi học', lesson: 'Chăm chỉ', genre: '', charactersText: 'Mít', setting: '', outputMode: 'learning' };

describe('useElementSuggestion', () => {
  beforeEach(() => { store.refs = []; });

  it('keeps text typed while waiting and only fills the requested field', async () => {
    let answer: (value: unknown) => void = () => {};
    const suggest = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
    const apply = vi.fn();
    const useRender = (current: typeof values) => {
      store.at = 0;
      return useElementSuggestion(current, {}, suggest as never, apply);
    };

    const pending = useRender(values).suggest(['setting']);
    useRender({ ...values, charactersText: 'Mít, Na' });
    answer({ success: true, data: { characters: [], setting: 'Sân trường' } });

    expect(await pending).toBe(true);
    expect(apply).toHaveBeenCalledWith({ setting: 'Sân trường' });
  });

  it('adds suggested characters to the latest character list', async () => {
    let answer: (value: unknown) => void = () => {};
    const apply = vi.fn();
    const useRender = (current: typeof values) => {
      store.at = 0;
      return useElementSuggestion(current, {}, (() => new Promise((resolve) => { answer = resolve; })) as never, apply);
    };

    const pending = useRender(values).suggest(['characters']);
    useRender({ ...values, charactersText: 'Mít, Na' });
    answer({ success: true, data: { characters: [{ name: 'Tin', description: 'vui tính', text: 'Tin – vui tính' }], setting: null } });
    await pending;

    const next = apply.mock.calls[0][0] as { charactersText: string; setting?: string };
    expect(next.charactersText).toContain('Na');
    expect(next.charactersText).toContain('Tin');
    expect(next).not.toHaveProperty('setting');
  });
});
