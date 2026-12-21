import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import KidVocabWord from '@/app/features/kid/KidVocabWord';

describe('KidVocabWord', () => {
  it('renders inline word button closed by default without breaking SSR', () => {
    const html = renderToStaticMarkup(
      <KidVocabWord
        id={5}
        definition={null}
        busy={false}
        disabled={false}
        initialAudioUrl="https://cdn.test/vocab-5.mp3"
        onEnsureAudio={async () => 'https://cdn.test/vocab-5.mp3'}
        onLookup={() => {}}
        onSave={() => {}}
      >
        vườn
      </KidVocabWord>,
    );
    expect(html).toContain('class="kid-vocab"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('vườn');
    expect(html).not.toContain('role="tooltip"');
  });
});
