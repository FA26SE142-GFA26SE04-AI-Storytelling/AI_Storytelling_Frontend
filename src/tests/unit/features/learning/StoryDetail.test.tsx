import { isValidElement, cloneElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import StoryDetail from '@/app/features/learning/StoryDetail';
import type { ParentReadingFeedbackItem } from '@/app/types/childReading';

vi.mock('@/app/lib/motion', () => ({
  useRiseIn: () => ({ current: null }),
  useDrawDonut: () => ({ current: null }),
}));
vi.mock('@/app/features/learning/learningData', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/app/features/learning/learningData')>(),
  useReadingFeedback: () => ({ data: null, loading: false, error: '' }),
}));

type Props = { children?: ReactNode; className?: string; onClick?: () => void };

// Không có DOM: gọi thẳng các component hàm để ra cây phần tử thuần, rồi tìm nút và gọi onClick.
function expand(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!isValidElement<Props>(node)) return node;
  if (typeof node.type === 'function') return expand((node.type as (p: Props) => ReactNode)(node.props));
  return cloneElement(node, { children: expand(node.props.children) });
}
function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Props>(node)) return [];
  return [node, ...elements(node.props.children)];
}

const run = (over: Partial<ParentReadingFeedbackItem>): ParentReadingFeedbackItem => ({
  sessionId: 1, storyId: 9, title: 'Sóc Bông', completedAt: '2026-11-27T08:00:00Z', feeling: null, feelingLabel: null,
  quizTotalQuestions: 3, quizBestPercent: 90, status: 'Completed', startedAt: '2026-11-27T07:00:00Z', timeSpentSeconds: 60,
  pagesCompleted: 5, totalPages: 6, readCount: 2, readOrdinal: 2, laterCompleted: false, quizRunCount: 4, quizLatestPercent: 80,
  readAloud: null, readAloudPractice: null, readAloudRecordingCount: 0, reflection: null, expEarned: 0, readingMode: null, retell: null,
  ...over,
} as ParentReadingFeedbackItem);

const setup = (items: ParentReadingFeedbackItem[]) => {
  const onSelect = vi.fn();
  const tree = expand(StoryDetail({ storyId: 9, items, childId: 1, filter: { status: 'Completed', range: 'all' }, cover: 'red', onBack: vi.fn(), onSelect }));
  return { tree, onSelect, html: renderToStaticMarkup(<>{tree}</>) };
};

describe('StoryDetail', () => {
  const items = [run({ sessionId: 2, readOrdinal: 2 }), run({ sessionId: 1, readOrdinal: 1, status: 'Abandoned', pagesCompleted: 2, quizRunCount: 0, quizBestPercent: null })];

  it('vòng của lần đọc tốt nhất (không phải lần mới nhất) kèm vòng Câu đố tốt nhất', () => {
    // Lần 2 (mới nhất) dừng giữa chừng 33%, lần 1 đọc 83% nên lần 1 là tốt nhất.
    const { html } = setup([run({ sessionId: 2, readOrdinal: 2, pagesCompleted: 2 }), run({ sessionId: 1, readOrdinal: 1 })]);
    expect(html).toContain('Sóc Bông');
    expect(html).toContain('Lần tốt nhất · Lần 1');
    expect(html).toContain('83%');
    expect(html).not.toContain('trang, 33%'); // vòng không lấy lần mới nhất
    expect(html).toContain('Lần gần nhất');
    expect(html.match(/Tốt nhất<\/span>/g)).toHaveLength(1);
    expect(html).toContain('90%');
    expect(html).toContain('Tốt nhất · 4 lần làm');
  });

  it('mọi lần đều 0%: vòng lấy lần gần nhất, không có nhãn Tốt nhất', () => {
    const { html } = setup([run({ sessionId: 2, readOrdinal: 2, pagesCompleted: 0 }), run({ sessionId: 1, readOrdinal: 1, pagesCompleted: 0 })]);
    expect(html).toContain('Lần gần nhất · Lần 2');
    expect(html).not.toContain('Lần tốt nhất');
    expect(html).not.toContain('Tốt nhất</span>');
  });

  it('không có vòng Câu đố khi bé chưa làm', () => {
    const { html } = setup([run({ quizRunCount: 0, quizBestPercent: null })]);
    expect(html).not.toContain('Câu đố</b>');
  });

  it('mỗi lần đọc một dòng, dòng dở có nhãn dừng; bấm dòng gọi onSelect', () => {
    const { tree, onSelect, html } = setup(items);
    const rows = elements(tree).filter((e) => e.type === 'button' && e.props.className === 'lr-run');
    expect(rows).toHaveLength(2);
    expect(html).toContain('Dừng ở 2/6 trang');
    rows[1].props.onClick?.();
    expect(onSelect).toHaveBeenCalledWith(items[1]);
  });
});
