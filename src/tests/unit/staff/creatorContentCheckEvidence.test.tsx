import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { continuableSafetyZone, CreatorCheckResultPanel, CreatorManualConfirmSection } from '@/app/features/staff/CreatorContentCheck';
import type * as B from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';

describe('CreatorCheckResultPanel', () => {
  it('accepts a current Safe or advisory GrayZone result and blocks pending, hard-blocked or stale results', () => {
    const result: B.GrayZoneContentCheckDto = { storyVersionId: 12, status: 'GrayZone', waitingForModeration: false };

    expect(continuableSafetyZone(result, 12)).toBe('GrayZone');
    expect(continuableSafetyZone({ ...result, status: 'Safe' }, 12)).toBe('Safe');
    expect(continuableSafetyZone({ ...result, status: 'HardBlock' }, 12)).toBeNull();
    expect(continuableSafetyZone({ ...result, waitingForModeration: true }, 12)).toBeNull();
    expect(continuableSafetyZone(result, 13)).toBeNull();
  });

  it('renders inline explanation, risk score, violation criterion, quote and context for GrayZone', () => {
    const content = 'Mở đầu nhẹ nhàng.\n\nBạn nhỏ nói lời thô tục với bạn cùng lớp.';
    const result: B.GrayZoneContentCheckDto = {
      storyVersionId: 12,
      status: 'GrayZone',
      waitingForModeration: false,
      riskScore: 62,
      findings: [
        {
          kind: 'paragraph',
          name: 'paragraph:1',
          criterionCode: 'GZ03',
          reason: 'Ngôn từ thô tục chưa phù hợp với trẻ em.',
          evidenceQuote: 'nói lời thô tục',
          contextNote: 'Nên đổi sang cách nhắc nhở lịch sự hơn.',
          startOffset: 20,
          endOffset: content.length,
        },
      ],
    };

    const html = renderToStaticMarkup(
      <CreatorCheckResultPanel
        result={result}
        mode="check-only"
        storyContent={content}
        onEditContent={vi.fn()}
      />,
    );

    expect(html).toContain('data-inline-notice');
    expect(html).toContain('Kết quả: Vùng xám');
    expect(html).toContain('Kiểm duyệt viên sẽ xem các điểm vùng xám khi bạn gửi duyệt xuất bản.');
    expect(html).toContain('Điểm rủi ro: 62/100');
    expect(html).toContain('Đoạn 2');
    expect(html).toContain('GZ03 · Phù hợp độ tuổi');
    expect(html).toContain('Ngôn từ thô tục chưa phù hợp với trẻ em.');
    expect(html).toContain('“nói lời thô tục”');
    expect(html).toContain('<mark class="gz-hl">nói lời thô tục</mark>');
    expect(html).toContain('Nên đổi sang cách nhắc nhở lịch sự hơn.');
    expect(html).toContain('Quay lại Bước 1 sửa nội dung');
  });

  it('renders fallback guidance when GrayZone has no returned findings', () => {
    const html = renderToStaticMarkup(
      <CreatorCheckResultPanel
        result={{ storyVersionId: 12, status: 'GrayZone', waitingForModeration: false, findings: [] }}
      />,
    );

    expect(html).toContain('data-inline-notice');
    expect(html).toContain('chưa có đoạn trích cụ thể');
  });
});

describe('CreatorManualConfirmSection', () => {
  it('keeps the blocking reason inline so re-checking safety does not pop it as a toast', () => {
    const draft = { storyId: 7, selectedVersionId: 12, status: 'Draft', revisionToken: 'r' } as unknown as CreatorDraft;
    const html = renderToStaticMarkup(
      <CreatorManualConfirmSection
        draft={draft}
        disabled={false}
        missing={[]}
        safetyPassed={false}
        readyToConfirm={false}
        blockingReason="Hãy hoàn thành kiểm tra an toàn (An toàn) ở bước 2 trước khi tạo học liệu hoặc chốt nội dung."
        onWorkingChange={vi.fn()}
        onConfirmed={vi.fn()}
        embedded
      />,
    );

    expect(html).toMatch(/data-inline-notice[^>]*>Hãy hoàn thành kiểm tra an toàn/);
  });
});
