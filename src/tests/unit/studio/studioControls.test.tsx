import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const get = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/storyAiBudgetService', () => ({ storyAiBudgetService: { get, topUp: vi.fn() } }));
vi.mock('@/app/lib/motion', () => ({ usePop: () => null }));
const voice = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn(), speaking: false, charIndex: null }));
vi.mock('@/app/features/kid/useNarrator', () => ({ useNarrator: () => voice }));
import StudioControls from '@/app/features/studio/StudioControls';
import { usePreparedNarration, useStoryListening } from '@/app/features/review/StoryTab';
import { aiStoryCreationService } from '@/app/services/aiStoryCreationService';
import { GenrePicker } from '@/app/features/studio/BriefForm';

const budget = { hasBudget: true, budgetTokens: 1, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: true };

describe('StudioControls: câu về lượt trong hộp xác nhận', () => {
  let host: ReturnType<typeof createHost>;
  const onRestart = vi.fn(async () => null);
  const open = async (button: string, localOnly = false) => {
    host = createHost(() => <StudioControls storyId={7} stage="outline" valuesKnown onEditIdea={() => {}} onRestart={onRestart}
      onLeave={() => {}} onStartNew={() => {}} approve={null} localOnly={localOnly} />);
    expect(get).not.toHaveBeenCalled();
    host.button(button)!.onClick();
    host.render();
    await host.settle();
  };
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => host.unmount());

  it('nói trước là được trả lượt', async () => {
    get.mockResolvedValue({ success: true, data: budget });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).toContain('Bạn sẽ được trả lại 1 lượt.');
  });

  it('API lỗi thì dùng câu dự phòng và vẫn huỷ được', async () => {
    get.mockResolvedValue({ success: false, data: null });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).toContain('Lượt này có thể không được hoàn lại.');
    expect(host.button('Huỷ truyện')?.disabled).toBe(false);
  });

  it('API chưa trả lời thì vẫn bấm được', async () => {
    get.mockReturnValue(new Promise(() => {}));
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
    host.button('Huỷ truyện')!.onClick();
    expect(onRestart).toHaveBeenCalledWith(false);
  });

  it('truyện không còn giữ lượt thì không nói về lượt', async () => {
    get.mockResolvedValue({ success: true, data: { ...budget, hasBudget: false } });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
  });

  it('nhà sáng tạo quay lại ý tưởng không bỏ truyện nên không nói về lượt', async () => {
    await open('Quay lại ý tưởng', true);
    expect(get).not.toHaveBeenCalled();
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
  });
});

describe('GenrePicker: tự nhập thể loại khi chọn nhiều', () => {
  let host: ReturnType<typeof createHost>;
  let value: string;
  const mount = (initial: string, customProblem?: (name: string) => string | null) => {
    value = initial;
    host = createHost(() => <GenrePicker id="g" multiple value={value} groups={[]} fallbackGenres={['Cổ tích', 'Phiêu lưu']}
      customProblem={customProblem} onChange={(next) => { value = next; }} />);
    (host.find((type, props) => type === 'button' && props.id === 'g') as { onClick: () => void }).onClick();
    host.render();
  };
  const type = (text: string) => {
    (host.input('Tìm hoặc tự nhập chủ đề') ?? host.input('Tìm thể loại hoặc chủ đề'))!.onChange({ target: { value: text } });
    host.render();
  };
  const offer = (name: string) => host.button(`Dùng chủ đề “${name}”`);
  beforeEach(() => { vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() }); });
  afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

  it('thêm thể loại ngoài danh sách cạnh mục đã chọn, rồi bấm lại để bỏ', () => {
    mount('Cổ tích', () => null);
    type('Trinh thám – Khám phá');
    offer('Trinh thám – Khám phá')!.onClick();
    host.render();
    expect(value).toBe('Cổ tích, Trinh thám – Khám phá');
    host.button('Trinh thám – Khám phá (tự nhập)')!.onClick();
    expect(value).toBe('Cổ tích');
  });

  it.each([
    ['Cổ tích, Trinh thám', 'trinh THÁM', 'Đã chọn'],
    ['Cổ tích', 'Trinh thám, Khám phá', 'không dùng dấu phẩy'],
    ['Cổ tích, Phiêu lưu, Trinh thám', 'Khủng long', 'tối đa 3 mục'],
    ['Cổ tích', 'a'.repeat(45), 'tối đa 50 ký tự'],
    ['Cổ tích', 'Bắt nạt', 'Không an toàn'],
  ])('đã chọn "%s" thì không nhận "%s"', (initial, typed, message) => {
    mount(initial, (name) => name === 'Bắt nạt' ? 'Không an toàn' : null);
    type(typed);
    expect(host.text()).toContain(message);
    expect(offer(typed)).toBeUndefined();
  });

  it('màn không bật tự nhập thì chỉ tìm trong danh sách', () => {
    mount('');
    type('Khủng long');
    expect(host.text()).toContain('Không tìm thấy chủ đề phù hợp.');
    expect(offer('Khủng long')).toBeUndefined();
  });
});

describe('useStoryListening: tạo giọng trước để không khựng', () => {
  let host: ReturnType<typeof createHost>;
  let listening: ReturnType<typeof useStoryListening>;
  let waiting: Map<number, (ok: boolean) => void>;
  const parts = ['Tiêu đề', 'Đoạn 1', 'Đoạn 2', 'Đoạn 3', 'Bài học'];
  const asked = () => vi.mocked(aiStoryCreationService.getDraftNarration).mock.calls.map((call) => call[2]);
  const answer = async (part: number, ok = true) => { waiting.get(part)!(ok); await host.settle(); };
  const spoken = () => voice.speak.mock.calls.map((call) => call[0]);
  const finishSpeaking = async () => { voice.speak.mock.lastCall![1].onEnd(); await host.settle(); };

  beforeEach(() => {
    vi.clearAllMocks();
    waiting = new Map();
    vi.spyOn(aiStoryCreationService, 'getDraftNarration').mockImplementation((_id, storyVersionId, partIndex) => new Promise((resolve) => {
      waiting.set(partIndex, (ok) => resolve({ success: ok, message: ok ? '' : 'Lỗi', data: ok ? { storyVersionId, partIndex, audioUrl: `/${partIndex}.wav` } : null } as never));
    }));
    const Probe = () => { listening = useStoryListening(7, parts, 3, true); return null; };
    host = createHost(() => <Probe />);
  });
  afterEach(() => { host.unmount(); vi.restoreAllMocks(); });

  it('tạo tiêu đề và đoạn 1 cùng lúc, đủ cả hai mới đọc, rồi luôn tạo sẵn hai phần kế', async () => {
    listening.toggle();
    expect(asked()).toEqual([0, 1]);
    await answer(0);
    expect(spoken()).toEqual([]);
    await answer(1);
    expect(spoken()).toEqual(['Tiêu đề']);
    expect(asked()).toEqual([0, 1, 2]);
    await finishSpeaking();
    expect(spoken()).toEqual(['Tiêu đề', 'Đoạn 1']);
    expect(asked()).toEqual([0, 1, 2, 3]);
  });

  it('đoạn 1 tạo lỗi vẫn đọc tiêu đề, và tới lượt thì thử lại', async () => {
    listening.toggle();
    await answer(1, false);
    await answer(0);
    expect(spoken()).toEqual(['Tiêu đề']);
    expect(asked().filter((part) => part === 1)).toHaveLength(2);
  });

  it('bấm dừng khi đang chờ thì không phát nữa', async () => {
    listening.toggle();
    host.render();
    listening.toggle();
    await answer(0);
    await answer(1);
    expect(spoken()).toEqual([]);
  });
});

describe('usePreparedNarration: tạo sẵn giọng từ bước Học liệu', () => {
  let host: ReturnType<typeof createHost>;
  let props: { storyId: number | null; generating: boolean; generation: { content: string; stableStoryVersionId: number | null; waitingForModeration?: boolean } };
  let waiting: ((ok: boolean) => void)[];
  const stable = { content: 'stable', stableStoryVersionId: 3 };
  const asked = () => vi.mocked(aiStoryCreationService.getDraftNarration).mock.calls.map((call) => [call[0], call[1], call[2]]);
  const answer = async (ok = true) => { waiting.shift()!(ok); await host.settle(); };
  const mount = async (next: typeof props) => {
    props = next;
    const Probe = () => { usePreparedNarration(props.storyId, props.generating, props.generation as never); return null; };
    host = createHost(() => <Probe />);
    await host.settle();
  };
  beforeEach(() => {
    waiting = [];
    vi.spyOn(aiStoryCreationService, 'getStoryReview').mockResolvedValue({ success: true, message: '', data: {
      versionId: 3, title: 'Tiêu đề', content: 'Đoạn 1\n\nĐoạn 2', lesson: '', lessonMessage: null } } as never);
    vi.spyOn(aiStoryCreationService, 'getDraftNarration').mockImplementation(() => new Promise((resolve) => {
      waiting.push((ok) => resolve({ success: ok, message: '', data: null } as never));
    }));
  });
  afterEach(() => { host.unmount(); vi.restoreAllMocks(); });

  it('chưa có bản truyện chính thức, đang chờ kiểm duyệt hoặc không ở bước đang tạo thì chưa tạo giọng', async () => {
    for (const next of [
      { storyId: 7, generating: true, generation: { content: 'processing', stableStoryVersionId: null } },
      { storyId: 7, generating: true, generation: { ...stable, waitingForModeration: true } },
      { storyId: 7, generating: false, generation: stable },
    ]) {
      await mount(next);
      host.unmount();
    }
    expect(aiStoryCreationService.getStoryReview).not.toHaveBeenCalled();
    expect(asked()).toEqual([]);
  });

  it('tạo lần lượt từng phần, bỏ phần trống, và làm tiếp khi đã sang bước Duyệt', async () => {
    await mount({ storyId: 7, generating: true, generation: stable });
    expect(asked()).toEqual([[7, 3, 0]]);
    props = { ...props, generating: false };
    host.render();
    await answer();
    await answer();
    await answer();
    expect(asked()).toEqual([[7, 3, 0], [7, 3, 1], [7, 3, 2]]);
  });

  it('một phần lỗi hoặc đã rời truyện thì không tạo tiếp', async () => {
    await mount({ storyId: 7, generating: true, generation: stable });
    await answer(false);
    expect(asked()).toHaveLength(1);
    host.unmount();
    await mount({ storyId: 7, generating: true, generation: stable });
    expect(asked()).toHaveLength(2);
    props = { ...props, storyId: null };
    host.render();
    await answer();
    expect(asked()).toHaveLength(2);
  });
});
