import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LearningMaterials from '@/app/features/staff/LearningMaterials';

describe('LearningMaterials', () => {
  it('marks the right choice and readable answer of a true/false question', () => {
    const html = renderToStaticMarkup(<LearningMaterials vocabulary={[]} quizzes={[{ question: 'Na tưới cây.', correctAnswer: 'false', choices: ['Đúng', 'Sai'] }]} />);
    expect(html).toContain('<li class="">Đúng</li><li class="ok">Sai</li>');
    expect(html).toContain('Đáp án đúng: <b>Sai</b>');
  });
});
