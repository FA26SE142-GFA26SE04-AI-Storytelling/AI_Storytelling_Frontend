import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArtifactItems } from '@/app/features/review/ArtifactList';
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

  it('marks quiz questions whose story passage was edited', () => {
    const html = renderToStaticMarkup(
      <ArtifactItems kind="quiz" items={[{ id: 1, type: 'ShortAnswer', question: 'Na làm gì?', correctAnswer: 'Tưới cây', needsReview: true }]} />,
    );
    expect(html).toContain('Cần xem lại');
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
