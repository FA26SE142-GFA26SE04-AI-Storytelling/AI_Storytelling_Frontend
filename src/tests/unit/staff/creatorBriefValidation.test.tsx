import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CreatorBrief, { type CreatorBriefValues } from '@/app/features/staff/CreatorBrief';
import type * as B from '@/app/types/backendContracts';

const context: B.CreatorAIStoryInputContextDto = {
  availableOutputModes: ['learning', 'reading_media_only'],
  ageBand: '6-8', readingLevel: 2, defaultLanguage: 'vi', availableLanguages: ['vi'], availableVocabularyLevels: ['level_2'],
  maximumLength: 2000, recommendedTargetLength: 550, requiredApprovalMode: 'manual', safetyScoreThreshold: 70, blockedCategoryCodes: [],
};
const valid: CreatorBriefValues = {
  topic: 'Chú mèo nhỏ đi tìm quả bóng', lesson: 'Biết chia sẻ với bạn', genre: 'Động vật', charactersText: 'Mèo Mướp\nCún Bông',
  setting: 'Khu vườn xanh', targetLength: 550, vocabularyLevel: 'level_2', outputMode: 'learning',
};

function render(patch: Partial<CreatorBriefValues>) {
  const html = renderToStaticMarkup(
    <CreatorBrief values={{ ...valid, ...patch }} context={context} contextError="" busy={false} ageBand="6-8" age={6}
      onAge={vi.fn()} readingLevel={2} onAudience={vi.fn()} onChange={vi.fn()} onSubmit={vi.fn()} />,
  );
  const tag = (pattern: RegExp) => html.match(pattern)?.[0] ?? '';
  return {
    lesson: tag(/<input[^>]*id="cbrief-lesson"[^>]*>/),
    setting: tag(/<textarea[^>]*id="cbrief-setting"[^>]*>/),
    lessonError: tag(/<small id="cbrief-lesson-err".*?<\/small>/),
    settingError: tag(/<small id="cbrief-setting-err".*?<\/small>/),
    submitDisabled: / disabled=""/.test(tag(/<button type="submit"[^>]*>/)),
    reason: tag(/<span id="cbrief-go-why".*?<\/span>/),
  };
}

describe('CreatorBrief báo rõ ô sai', () => {
  it('bài học quá dài: lỗi dưới đúng ô, khoá nút và nêu lý do', () => {
    const r = render({ lesson: 'a'.repeat(501) });
    expect(r.lessonError).toContain('Tối đa 500 ký tự (đang có 501).');
    expect(r.lesson).toContain('aria-invalid="true"');
    expect(r.lesson).toContain('aria-describedby="cbrief-lesson-err"');
    expect(r.settingError).toBe('');
    expect(r.submitDisabled).toBe(true);
    expect(r.reason).toContain('Bài học: Tối đa 500 ký tự (đang có 501).');
  });

  it('bối cảnh quá dài: lỗi dưới đúng ô, khoá nút và nêu lý do', () => {
    const r = render({ setting: 'a'.repeat(301) });
    expect(r.settingError).toContain('Tối đa 300 ký tự (đang có 301).');
    expect(r.setting).toContain('aria-invalid="true"');
    expect(r.submitDisabled).toBe(true);
    expect(r.reason).toContain('Bối cảnh: Tối đa 300 ký tự (đang có 301).');
  });

  it('nhiều ô sai: lý do nêu đủ theo thứ tự trên form', () => {
    expect(render({ lesson: 'a'.repeat(501), setting: 'a'.repeat(301) }).reason)
      .toContain('Bài học: Tối đa 500 ký tự (đang có 501). Bối cảnh: Tối đa 300 ký tự (đang có 301).');
  });

  it('đúng giới hạn, kể cả kèm khoảng trắng hai đầu, thì gửi được', () => {
    const r = render({ lesson: ` ${'a'.repeat(500)} `, setting: 'a'.repeat(300) });
    expect(r.lessonError + r.settingError).toBe('');
    expect(r.submitDisabled).toBe(false);
  });

  it('bài học quá ngắn: nêu lý do cạnh nút, chưa báo đỏ dưới ô', () => {
    const r = render({ lesson: 'a' });
    expect(r.lessonError).toBe('');
    expect(r.submitDisabled).toBe(true);
    expect(r.reason).toContain('Bài học: Cần ít nhất 2 ký tự.');
  });

  it('nhân vật quá dài: khoá nút kèm lý do', () => {
    const r = render({ charactersText: 'a'.repeat(501) });
    expect(r.submitDisabled).toBe(true);
    expect(r.reason).toContain('Nhân vật 1 dài quá 500 ký tự.');
  });

  it('không để trình duyệt tự cắt nội dung dán vào', () => {
    const r = render({});
    expect(r.lesson).not.toBe('');
    expect(r.setting).not.toBe('');
    expect(r.lesson + r.setting).not.toMatch(/maxlength/i);
  });
});

describe('CreatorBrief khi chưa gửi được', () => {
  const html = (props: Partial<Parameters<typeof CreatorBrief>[0]>) => renderToStaticMarkup(
    <CreatorBrief values={valid} context={context} contextError="" busy={false} ageBand="6-8" age={6} onAge={vi.fn()} readingLevel={2}
      onAudience={vi.fn()} onChange={vi.fn()} onSubmit={vi.fn()} onRetryContext={vi.fn()} atLimit={false} {...props} />,
  );
  const submit = (markup: string) => markup.match(/<button type="submit"[^>]*>/)?.[0] ?? '';
  const why = (markup: string) => markup.match(/<span id="cbrief-go-why".*?<\/span>/)?.[0] ?? '';

  it('đủ số truyện đang tạo: khoá nút và nêu lý do; còn chỗ thì gửi được', () => {
    const full = html({ atLimit: true, limit: 3 });
    expect(submit(full)).toContain('disabled=""');
    expect(why(full)).toContain('tối đa 3 truyện AI cùng lúc');
    expect(submit(html({}))).not.toContain('disabled=""');
  });

  it('tải cấu hình lỗi: lỗi nằm trong form kèm nút Thử lại, không ghi là đang tải', () => {
    const failed = html({ context: null, contextError: 'Không tải được bối cảnh sáng tác.' });
    expect(failed).toMatch(/role="alert" data-inline-notice="true"[^>]*>Không tải được bối cảnh sáng tác\..*?Thử lại<\/button>/);
    expect(why(failed)).not.toContain('Đang tải');
    expect(submit(failed)).toContain('disabled=""');
    expect(why(html({ context: null }))).toContain('Đang tải cấu hình tạo truyện…');
  });
});
