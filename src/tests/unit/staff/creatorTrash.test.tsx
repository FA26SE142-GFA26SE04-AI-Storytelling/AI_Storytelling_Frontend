import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { creatorPublicationState } from '@/app/features/staff/creatorPublicationState';
import { filterActiveStories, trashCountdownLabel } from '@/app/features/staff/creatorTrash';
import CreatorTrashView from '@/app/features/staff/CreatorTrashView';
import type { CreatorDraft, CreatorTrashedStoryDto } from '@/app/types/creator';

const makeDraft = (over: Partial<CreatorDraft>): CreatorDraft => ({
  storyId: 1,
  authorUserId: 7,
  title: 'Truyện mẫu',
  description: '',
  language: 'vi',
  ageBand: '6-8',
  genre: 'Phiêu lưu',
  experienceMode: 'reading',
  audienceRevision: 1,
  revisionToken: 'tok-1',
  selectedVersionId: 10,
  lastVersionNo: 1,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: null,
  status: 'Draft',
  ...over,
});

describe('Wave 3 Creator 15-Day Trash', () => {
  it('computes UTC restoreDeadlineAt countdown and exact expiry boundary', () => {
    const deadline = '2026-12-16T08:30:00Z';
    const threeDaysBefore = Date.parse('2026-12-13T04:30:00Z');
    const c1 = trashCountdownLabel(deadline, threeDaysBefore);
    expect(c1.expired).toBe(false);
    expect(c1.label).toBe('Còn 3 ngày 4 giờ');
    expect(c1.deadlineLabel).toBe('16/12/2026 08:30 UTC');

    const twoHoursBefore = Date.parse('2026-12-16T06:15:00Z');
    const c2 = trashCountdownLabel(deadline, twoHoursBefore);
    expect(c2.expired).toBe(false);
    expect(c2.label).toBe('Còn 2 giờ 15 phút');

    const exactDeadline = Date.parse(deadline);
    expect(trashCountdownLabel(deadline, exactDeadline)).toEqual({
      expired: true,
      label: 'Đã hết hạn khôi phục',
      deadlineLabel: '16/12/2026 08:30 UTC',
    });

    const pastDeadline = Date.parse('2026-12-16T08:30:01Z');
    expect(trashCountdownLabel(deadline, pastDeadline).expired).toBe(true);
  });

  it('filters trashed stories from active list and reports trashed publication state', () => {
    const list = [
      makeDraft({ storyId: 1 }),
      makeDraft({ storyId: 2, trashedAt: '2026-12-01T10:00:00Z' }),
      makeDraft({ storyId: 3, isTrashed: true }),
    ];
    expect(filterActiveStories(list).map((s) => s.storyId)).toEqual([1]);

    const state = creatorPublicationState({
      reviewStatus: 'None',
      isPublished: false,
      openItemType: null,
      openItemStatus: null,
      isTrashed: true,
      trashedAt: '2026-12-01T10:00:00Z',
    });
    expect(state?.kind).toBe('trashed');
    expect(state?.label).toBe('Trong thùng rác');
  });

  it('renders CreatorTrashView for UnsentDraft, RemovedAndLocked, and expired stories cleanly', () => {
    const nowMs = Date.parse('2026-12-10T00:00:00Z');
    const items: CreatorTrashedStoryDto[] = [
      {
        storyId: 11,
        title: 'Bản nháp chưa gửi',
        source: 'Manual',
        status: 'Draft',
        trashKind: 'UnsentDraft',
        trashedAt: '2026-12-01T00:00:00Z',
        restoreDeadlineAt: '2026-12-16T00:00:00Z',
        coverImageUrl: null,
        lastVersionNo: 1,
        canRestore: true,
      },
      {
        storyId: 12,
        title: 'Truyện đã gỡ khóa',
        source: 'Ai',
        status: 'Rejected',
        moderationOutcome: 'RemoveAndLock',
        trashKind: 'RemovedAndLocked',
        trashedAt: '2026-12-01T00:00:00Z',
        restoreDeadlineAt: '2026-12-16T00:00:00Z',
        coverImageUrl: null,
        lastVersionNo: 3,
        archivedReason: 'Copyright',
        violatedParts: ['cover'],
        canRestore: true,
      },
      {
        storyId: 13,
        title: 'Bản nháp hết hạn',
        source: 'Manual',
        status: 'Draft',
        trashKind: 'UnsentDraft',
        trashedAt: '2026-11-01T00:00:00Z',
        restoreDeadlineAt: '2026-11-16T00:00:00Z',
        coverImageUrl: null,
        lastVersionNo: 1,
        canRestore: false,
      },
    ];

    const html = renderToStaticMarkup(
      <CreatorTrashView
        items={items}
        loading={false}
        error=""
        busyId={null}
        nowMs={nowMs}
        onReload={vi.fn()}
        onRestore={vi.fn()}
      />,
    );
    expect(html).toContain('15 ngày');
    expect(html).toContain('Bản nháp chưa gửi');
    expect(html).toContain('Bản nháp');
    expect(html).toContain('Còn 6 ngày 0 giờ');
    expect(html).toContain('Truyện đã gỡ khóa');
    expect(html).toContain('Đã gỡ &amp; khóa');
    expect(html).toContain('Ảnh bìa');
    expect(html).toContain('Bản nháp hết hạn');
    expect(html).toContain('Đã hết hạn khôi phục');
    expect(html).toContain('disabled=""');

    const deadline = Date.parse(items[0].restoreDeadlineAt);
    const renderAt = (nowMs: number) => renderToStaticMarkup(
      <CreatorTrashView parent items={[items[0]]} loading={false} error="" busyId={null}
        nowMs={nowMs} onReload={vi.fn()} onRestore={vi.fn()} />,
    );
    expect(renderAt(deadline - 1)).not.toContain('disabled=""');
    expect(renderAt(deadline)).toContain('disabled=""');
  });

  it('shows 12 trashed stories per page and keeps "Xóa tất cả" for the whole trash', () => {
    const render = (count: number) => renderToStaticMarkup(
      <CreatorTrashView
        items={Array.from({ length: count }, (_, i): CreatorTrashedStoryDto => ({
          storyId: i + 1, title: `Bản nháp ${i + 1}.`, source: 'Manual', status: 'Draft', trashKind: 'UnsentDraft',
          trashedAt: '2026-12-01T00:00:00Z', restoreDeadlineAt: '2026-12-16T00:00:00Z', coverImageUrl: null, lastVersionNo: 1, canRestore: true,
        }))}
        loading={false} error="" busyId={null} nowMs={Date.parse('2026-12-10T00:00:00Z')}
        onReload={vi.fn()} onRestore={vi.fn()} onPurgeAll={vi.fn()} />,
    );
    const paged = render(13);
    expect(paged.match(/class="story-trash-card"/g)).toHaveLength(12);
    expect(paged).toContain('1/2');
    expect(paged).toContain('Xóa tất cả');
    expect(render(12)).not.toContain('class="pager"');
  });
});
