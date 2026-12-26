import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { creatorPublicationState } from '@/app/features/staff/creatorPublicationState';
import { filterActiveStories, formatTrashTime, restoreUntilNote, retentionDays, trashCountdownLabel } from '@/app/features/staff/creatorTrash';
import CreatorTrashView from '@/app/features/staff/CreatorTrashView';
import StoryTrashView from '@/app/features/trash/StoryTrashView';
import type { CreatorDraft, CreatorTrashedStoryDto } from '@/app/types/creator';

it('restoreUntilNote names the real deadline in Vietnam time, or says nothing', () => {
  const iso = '2026-12-16T18:30:00Z';
  expect(restoreUntilNote(iso)).toBe(` Khôi phục được đến ${formatTrashTime(iso)}.`);
  expect(formatTrashTime(iso)).toContain('17/12/2026');
  for (const missing of [null, undefined, '', 'abc']) expect(restoreUntilNote(missing)).toBe('');
});

it('retentionDays counts the days each story is really kept, or null when a date is unusable', () => {
  expect(retentionDays('2026-12-01T08:00:00Z', '2026-12-31T08:00:00Z')).toBe(30);
  expect(retentionDays('2026-12-01T08:00:00Z', '2026-12-08T08:00:00Z')).toBe(7);
  for (const [from, to] of [['', '2026-12-31T08:00:00Z'], ['2026-12-01T08:00:00Z', 'abc'], ['2026-12-01T08:00:00Z', '2026-12-01T08:00:00Z']])
    expect(retentionDays(from, to)).toBeNull();
});

it('StoryTrashView does not promise a fixed number of days', () => {
  const html = renderToStaticMarkup(<StoryTrashView role="parent" onBack={vi.fn()} />);
  expect(html).toContain('trước hạn của từng truyện');
  expect(html).not.toMatch(/\d+ ngày/);
});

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
  it('computes restoreDeadlineAt countdown, shows it in Vietnam time and exact expiry boundary', () => {
    const deadline = '2026-12-16T08:30:00Z';
    const threeDaysBefore = Date.parse('2026-12-13T04:30:00Z');
    const c1 = trashCountdownLabel(deadline, threeDaysBefore);
    expect(c1.expired).toBe(false);
    expect(c1.label).toBe('Còn 3 ngày 4 giờ');
    expect(c1.deadlineLabel).toBe('15:30 16/12/2026');

    const twoHoursBefore = Date.parse('2026-12-16T06:15:00Z');
    const c2 = trashCountdownLabel(deadline, twoHoursBefore);
    expect(c2.expired).toBe(false);
    expect(c2.label).toBe('Còn 2 giờ 15 phút');

    const exactDeadline = Date.parse(deadline);
    expect(trashCountdownLabel(deadline, exactDeadline)).toEqual({
      expired: true,
      label: 'Đã hết hạn khôi phục',
      deadlineLabel: '15:30 16/12/2026',
    });

    const pastDeadline = Date.parse('2026-12-16T08:30:01Z');
    expect(trashCountdownLabel(deadline, pastDeadline).expired).toBe(true);
  });

  it('shows trashed time and restore deadline in the same Vietnam timezone', () => {
    // 18:30 UTC đã sang ngày hôm sau ở Việt Nam.
    const trashedAt = '2026-12-01T18:30:00Z';
    const restoreDeadlineAt = '2026-12-16T18:30:00Z';
    expect(formatTrashTime(trashedAt)).toBe('01:30 02/12/2026');
    expect(formatTrashTime(null)).toBe('—');
    expect(formatTrashTime('không phải ngày')).toBe('—');

    const html = renderToStaticMarkup(
      <CreatorTrashView
        items={[{ storyId: 1, title: 'Thỏ Bông', source: 'Manual', lastVersionNo: 1, trashKind: 'UnsentDraft', trashedAt, restoreDeadlineAt, canRestore: true } as CreatorTrashedStoryDto]}
        loading={false} error="" busyId={null} onReload={() => {}} onRestore={() => {}} nowMs={Date.parse('2026-12-10T00:00:00Z')} />,
    );
    expect(html).toContain('Chuyển vào lúc 01:30 02/12/2026');
    expect(html).toContain('Hạn khôi phục: 01:30 17/12/2026');
    expect(html).not.toContain('UTC');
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
    expect(html).toContain('trước hạn ghi ở từng truyện');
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

  it('explains an unfinished purge instead of counting down when the story cannot be restored', () => {
    const render = (canRestore: boolean, nowIso: string, onPurge?: () => void) => renderToStaticMarkup(
      <CreatorTrashView
        items={[{
          storyId: 1, title: 'Thỏ Bông', source: 'Ai', status: 'Draft', trashKind: 'UnsentDraft',
          trashedAt: '2026-12-01T00:00:00Z', restoreDeadlineAt: '2026-12-16T00:00:00Z', coverImageUrl: null, lastVersionNo: 1, canRestore,
        }]}
        loading={false} error="" busyId={null} nowMs={Date.parse(nowIso)}
        onReload={vi.fn()} onRestore={vi.fn()} onPurge={onPurge} />,
    );
    const label = 'Đang xóa dở, không khôi phục được';
    const hint = 'Bấm “Xóa ngay” để xóa nốt.';

    const stuck = render(false, '2026-12-10T00:00:00Z', vi.fn());
    expect(stuck).toContain(label);
    expect(stuck).toContain(hint);
    expect(stuck).toContain('disabled=""');
    expect(stuck).not.toContain('Còn 6 ngày');
    expect(stuck).not.toContain('Hạn khôi phục');

    // Không có nút "Xóa ngay" thì không gợi ý bấm nút đó.
    const noPurge = render(false, '2026-12-10T00:00:00Z');
    expect(noPurge).toContain(label);
    expect(noPurge).not.toContain(hint);

    const restorable = render(true, '2026-12-10T00:00:00Z', vi.fn());
    expect(restorable).toContain('Còn 6 ngày 0 giờ');
    expect(restorable).not.toContain(label);

    const expired = render(false, '2026-12-17T00:00:00Z', vi.fn());
    expect(expired).toContain('Đã hết hạn khôi phục');
    expect(expired).not.toContain(label);
  });

  it('labels the button of the action that is running: purge or restore', () => {
    const buttons = (busyId: number | null, purging?: boolean) => {
      const html = renderToStaticMarkup(
        <CreatorTrashView
          items={[1, 2].map((storyId): CreatorTrashedStoryDto => ({
            storyId, title: `Bản nháp ${storyId}`, source: 'Manual', status: 'Draft', trashKind: 'UnsentDraft',
            trashedAt: '2026-12-01T00:00:00Z', restoreDeadlineAt: '2026-12-16T00:00:00Z', coverImageUrl: null, lastVersionNo: 1, canRestore: true,
          }))}
          loading={false} error="" busyId={busyId} purging={purging} nowMs={Date.parse('2026-12-10T00:00:00Z')}
          onReload={vi.fn()} onRestore={vi.fn()} onPurge={vi.fn()} />,
      );
      const cards = html.split('class="story-trash-card"').slice(1).join('');
      return [...cards.matchAll(/<button([^>]*)>(.*?)<\/button>/g)]
        .map(([, attrs, body]) => `${body.replace(/<[^>]+>/g, '')}${attrs.includes('disabled=""') ? ' (mờ)' : ''}`);
    };

    expect(buttons(null)).toEqual(['Khôi phục', 'Xóa ngay', 'Khôi phục', 'Xóa ngay']);
    expect(buttons(1, true)).toEqual(['Khôi phục (mờ)', 'Đang xóa… (mờ)', 'Khôi phục (mờ)', 'Xóa ngay (mờ)']);
    expect(buttons(1, false)).toEqual(['Đang khôi phục… (mờ)', 'Xóa ngay (mờ)', 'Khôi phục (mờ)', 'Xóa ngay (mờ)']);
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
