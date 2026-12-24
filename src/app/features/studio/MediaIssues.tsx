'use client';
import { RefreshCw } from 'lucide-react';
import type { MediaGenerationIssue, MediaProgressDto, StoryMediaPackage } from '@/app/types/aiStory';
import { friendlyMediaDetails, mediaIssueLabel, mediaIssueMessage, mediaIssueReason, mediaIssuesOf, mediaItemStopped, mediaWaitNotice } from '@/app/features/story-workflow/mediaIssues';
import { mediaCanRetry, mediaIsGenerating } from '@/app/features/story-workflow/mediaPackage';

/**
 * Thử lại các mục đã dừng. Backend chỉ cho tạo lại (regenerate) mục đã Ready; mục hỏng phải qua POST retry,
 * và retry chỉ nhận khi gói media, nhánh tranh hoặc nhánh giọng đọc đã Failed. `blockedReason`: lý do chưa cho bấm; null thì bấm được.
 */
export type MediaIssueRetry = {
  run: () => void;
  disabled: boolean;
  blockedReason: string | null;
};

const isWaiting = (issue: MediaGenerationIssue) => ['Pending', 'Processing'].includes(issue.status);
const timeOf = (value: string | null | undefined) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

export default function MediaIssues({ progress, pack, onSelectScene, retry, skip }: {
  progress: MediaProgressDto | null; pack?: StoryMediaPackage | null; onSelectScene?: (sceneId: number, sceneIndex: number) => void;
  retry?: MediaIssueRetry;
  /** Bỏ tương tác lúc nghe bị kẹt; backend cho biết tương tác nào bỏ được. */
  skip?: { busy: boolean; note: string; run: (interactionId: number) => void };
}) {
  const issues = mediaIssuesOf(progress, pack ?? null);
  if (progress?.isReady || progress?.isGenerated) return null;
  const missingAges = progress?.missingListeningAges ?? [];
  // Thiếu bộ tương tác theo tuổi không phải lỗi tranh/giọng đọc: thử lại media sẽ tạo bổ sung các bộ còn thiếu.
  if (missingAges.length && !issues.length) {
    const ages = missingAges.join(', ');
    return <section className="media-issues" aria-label="Các mục media cần kiểm tra" aria-live="polite">
      <b>Chưa đủ bộ tương tác nghe</b>
      {progress && mediaIsGenerating(progress)
        ? <p className="notice warn">Đang tạo bổ sung bộ tương tác nghe cho bé {ages} tuổi. Tranh và giọng đọc đã có được giữ nguyên,
          gói media sẽ tự hoàn tất khi xong. Bạn không cần làm gì.</p>
        : <p className="notice err">Thiếu bộ tương tác nghe cho bé {ages} tuổi. Tranh và giọng đọc không bị ảnh hưởng.
          Bấm Thử lại để hệ thống tạo bổ sung các bộ còn thiếu.</p>}
    </section>;
  }
  // Mục của tương tác lúc nghe không nằm trong cảnh nào nên phải nêu riêng; đang tự thử lại thì chưa báo.
  const listening = progress && mediaCanRetry(progress) ? progress.listeningIssues ?? [] : [];
  const waitNotice = mediaWaitNotice(progress, Date.now());
  const waitLine = waitNotice && <p className="notice warn" role="status">{waitNotice}</p>;
  if (!issues.length && !listening.length && !progress?.errorCode) return waitLine || null;

  const waiting = issues.filter(isWaiting);
  const failed = issues.filter(issue => !isWaiting(issue));
  // Các mục đang chờ thường cùng một nguyên nhân (vd. bị giới hạn lượt): gom lại thay vì lặp một thẻ cho mỗi mục.
  const reasons = [...new Set(waiting.map(issue => mediaIssueReason(issue.errorCode)).filter((x): x is string => !!x))];
  const retryTimes = waiting.map(issue => timeOf(issue.nextRetryAt)).filter((x): x is Date => !!x).sort((a, b) => a.getTime() - b.getTime());
  // Các mục lỗi cùng một thông báo (vd. bị giới hạn lượt) gom vào một thẻ, các cảnh bị ảnh hưởng hiện thành chip.
  const failedGroups = [...failed.reduce((map, issue) => {
    const message = mediaIssueMessage(issue);
    map.set(message, [...(map.get(message) ?? []), issue]);
    return map;
  }, new Map<string, MediaGenerationIssue[]>())].map(([message, items]) => ({ message, items }));

  const title = !issues.length && !listening.length ? 'Chưa hoàn thành gói media'
    : failed.length || listening.length ? `${issues.length + listening.length} mục media cần kiểm tra`
    : `Đang hoàn thiện ${waiting.length} mục media`;
  const pick = (issue: MediaGenerationIssue) => onSelectScene
    ? <button key={issue.assetId} className="chip" onClick={() => onSelectScene(issue.sceneId, issue.sceneIndex)}>{mediaIssueLabel(issue)}</button>
    : <span key={issue.assetId} className="chip">{mediaIssueLabel(issue)}</span>;

  return <section className="media-issues" aria-label="Các mục media cần kiểm tra" aria-live="polite">
    <b>{title}</b>
    {waitLine}
    {skip?.note && <p className="notice" role="status">{skip.note}</p>}
    {listening.length > 0 && <ul>{listening.map((item, index) => <li className="notice err" key={item.assetId}>
      <p>{[item.message, mediaIssueReason(item.errorCode)].filter(Boolean).join(' ')}</p>
      {skip && item.canSkip && listening.findIndex(other => other.interactionId === item.interactionId) === index && <div className="media-chips">
        <button className="btn btn-s" disabled={skip.busy || retry?.disabled} onClick={() => skip.run(item.interactionId)}>{skip.busy ? 'Đang bỏ…' : 'Bỏ tương tác này'}</button>
      </div>}
    </li>)}</ul>}
    {issues.length || listening.length ? <>
      {waiting.length > 0 && <div className="notice warn media-wait">
        <p><strong>{waiting.length} mục đang chờ hệ thống tự thử lại</strong>{reasons.length > 0 && <> · {reasons.join(' ')}</>}</p>
        {retryTimes[0] && <small>Thử lại sớm nhất lúc {retryTimes[0].toLocaleTimeString('vi-VN')}. Bạn không cần làm gì, có thể để màn hình này mở.</small>}
        <div className="media-chips">{waiting.map(pick)}</div>
        <details><summary>Xem thêm thông tin</summary>
          <small>{friendlyMediaDetails(waiting)}</small></details>
      </div>}
      {failedGroups.length > 0 && <ul>{failedGroups.map(group => {
        const retryAt = group.items.map(issue => timeOf(issue.nextRetryAt)).filter((x): x is Date => !!x).sort((x, y) => x.getTime() - y.getTime())[0];
        return <li className="notice err" key={group.message}>
          <p>{group.message}</p>
          <div className="media-chips">{group.items.map(pick)}</div>
          {retryAt && <small>Thử lại từ {retryAt.toLocaleTimeString('vi-VN')}.</small>}
          {retry && group.items.some(issue => mediaItemStopped(issue.status)) && <>
            <div className="media-chips">
              <button className="btn btn-s" disabled={retry.disabled || !!retry.blockedReason} onClick={retry.run}>
                <RefreshCw className="ic" aria-hidden />{group.items.every(issue => issue.type === 'Illustration') ? 'Vẽ lại tranh lỗi' : 'Thử lại mục lỗi'}
              </button>
            </div>
            {retry.blockedReason && <small>{retry.blockedReason}</small>}
          </>}
          <details><summary>Xem thêm thông tin</summary>
            <small>{friendlyMediaDetails(group.items)}</small></details>
        </li>;
      })}</ul>}
    </> : <p className="notice err">{mediaIssueReason(progress?.errorCode ?? '') ?? 'Hệ thống chưa hoàn tất tạo hình ảnh và giọng đọc.'} Hiện chưa thể xác định cảnh bị ảnh hưởng, bạn vui lòng thử lại sau ít phút.</p>}
  </section>;
}
