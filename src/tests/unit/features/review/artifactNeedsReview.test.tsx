import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArtifactItems, QuizHintField } from '@/app/features/review/ArtifactList';
import { LearningEditor } from '@/app/features/review/ReviewTools';

describe('ArtifactItems needs-review label', () => {
  it('marks only vocabulary items whose story passage was edited', () => {
    const html = renderToStaticMarkup(
      <ArtifactItems kind="vocabulary" items={[
        { id: 1, term: 'vườn', definition: 'Nơi trồng cây', needsReview: false },
        { id: 2, term: 'bánh', definition: 'Món ăn', needsReview: true },
      ]} />,
    );
    expect(html.match(/Cần xem lại/g)).toHaveLength(1);
    expect(html.indexOf('Cần xem lại')).toBeGreaterThan(html.indexOf('bánh'));
  });

  it('nói rõ câu ví dụ không có trong truyện', () => {
    const word = { id: 1, term: 'rộn rã', definition: 'Vui vẻ', sourceQuote: 'Sân trường rộn rã tiếng cười đùa.', example: 'Sân trường rộn rã tiếng cười nói.', needsReview: true };
    const html = (item: object) => renderToStaticMarkup(<ArtifactItems kind="vocabulary" items={[item]} content="Sân trường rộn rã tiếng cười đùa." />);
    expect(html(word)).toContain('Ví dụ: ');
    expect(html(word)).toContain('Câu ví dụ này không có trong truyện nên cần bỏ.');
    expect(html({ ...word, example: word.sourceQuote, needsReview: false })).not.toContain('Ví dụ: ');
  });

  it('marks quiz questions whose story passage was edited', () => {
    const html = renderToStaticMarkup(
      <ArtifactItems kind="quiz" items={[{ id: 1, type: 'ShortAnswer', question: 'Na làm gì?', correctAnswer: 'Tưới cây', needsReview: true }]} />,
    );
    expect(html).toContain('Cần xem lại');
  });
});

describe('Gợi ý câu đố ở bước duyệt', () => {
  it('shows the hint the child will see so the adult can approve or edit it', () => {
    const items = [{ id: 1, type: 'ShortAnswer', question: 'Na làm gì?', correctAnswer: 'Tưới cây', hint: 'Bé nhớ lúc Na ra vườn.' }];
    expect(renderToStaticMarkup(<ArtifactItems kind="quiz" items={items} />)).toContain('Gợi ý cho bé: Bé nhớ lúc Na ra vườn.');
    expect(renderToStaticMarkup(<ArtifactItems kind="quiz" items={[{ ...items[0], hint: null }]} />)).not.toContain('Gợi ý cho bé');
    expect(renderToStaticMarkup(<QuizHintField value="Bé nhớ lúc Na ra vườn." onChange={() => {}} />)).toContain('value="Bé nhớ lúc Na ra vườn."');
  });
});

describe('ArtifactItems true/false answer', () => {
  it.each([['true', 'Đúng'], ['false', 'Sai']])('shows %s as %s', (stored, shown) => {
    const html = renderToStaticMarkup(
      <ArtifactItems kind="quiz" items={[{ id: 1, type: 'TrueFalse', question: 'Na tưới cây.', choices: null, correctAnswer: stored }]} />,
    );
    expect(html).toContain(`Đáp án: ${shown}`);
    expect(html).not.toContain(`Đáp án: ${stored}`);
  });
});

describe('LearningEditor AI regeneration', () => {
  it('shows the waiting message inside the dialog', () => {
    const r = { busy: true, aiTask: 'AI đang soạn lại học liệu…', bundle: { summary: { storyId: 1, storyVersionId: 1 }, vocabulary: { items: [] }, quiz: { items: [] } } };
    expect(renderToStaticMarkup(<LearningEditor r={r as never} ageBand="Age_6_8" onClose={() => {}} />)).toContain('AI đang soạn lại học liệu…');
  });
});

describe('LearningEditor initial tab', () => {
  it('opens on the quiz when the adult edits from the quiz tab', () => {
    const quiz = [{ id: 1, type: 'ShortAnswer', question: 'Na làm gì?', correctAnswer: 'Tưới cây', hint: 'Bé nhớ lúc Na ra vườn.' }];
    const r = { bundle: { summary: { storyId: 1, storyVersionId: 2 }, vocabulary: { items: [] }, quiz: { items: quiz } }, busy: false, error: null, aiTask: null };
    expect(renderToStaticMarkup(<LearningEditor r={r as never} ageBand="Age_6_8" initialTab="quiz" onClose={() => {}} />)).toContain('value="Bé nhớ lúc Na ra vườn."');
  });
});

describe('LearningEditor needs-review confirmation', () => {
  it('offers "Vẫn đúng" only on flagged items', () => {
    const items = [
      { id: 1, term: 'vườn', definition: 'Nơi trồng cây', needsReview: false },
      { id: 2, term: 'bánh', definition: 'Món ăn', needsReview: true },
    ];
    const r = { busy: false, bundle: { summary: { storyId: 1, storyVersionId: 1 }, vocabulary: { items }, quiz: { items: [] } } };
    const html = renderToStaticMarkup(<LearningEditor r={r as never} ageBand="Age_6_8" onClose={() => {}} />);
    expect(html.match(/Vẫn đúng/g)).toHaveLength(1);
    expect(html.indexOf('Vẫn đúng')).toBeGreaterThan(html.indexOf('value="bánh"'));
  });
});
