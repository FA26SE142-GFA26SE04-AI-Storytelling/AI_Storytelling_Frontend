'use client';

import { useEffect, useState } from 'react';
import { BookOpenText, Check } from 'lucide-react';
import type * as B from '@/app/types/backendContracts';
import { moderationService } from '@/app/services/moderationService';
import { SceneCardShell } from './ModerationInspectionPrimitives';
import { Warn } from './PublicReviewEvidence';
import ReviewPicture, { ZoomLightbox } from './ReviewPicture';

const AGE_LABEL: Record<string, string> = { '6-8': '6–8 tuổi', '9-10': '9–10 tuổi' };

/** Hiển thị nội dung câu chuyện công khai mà Creator yêu cầu gỡ để Moderator đối chiếu trước khi quyết định. */
export default function RemovalStoryPreview({
  storyId,
  disabled,
  onAllViewedChange,
}: {
  storyId?: number | null;
  disabled?: boolean;
  /**
   * Bỏ trống khi chỉ xem trước (chưa nhận hồ sơ): không hiện nút xác nhận.
   * Có giá trị: báo `true` khi mọi cảnh đã được xác nhận đã xem, hoặc khi không có nội dung để đọc
   * (chưa gắn truyện / không tải được) để hồ sơ không bị kẹt.
   */
  onAllViewedChange?: (allViewed: boolean) => void;
}) {
  const [story, setStory] = useState<B.PublishedStoryContentDto | null>(null);
  const [viewed, setViewed] = useState<ReadonlySet<number>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);

  useEffect(() => {
    if (storyId == null) {
      setStory(null);
      setLoading(false);
      setError('');
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    setStory(null);
    setViewed(new Set());
    moderationService.publishedStory(storyId).then(
      (r) => {
        if (!alive) return;
        setLoading(false);
        if (r.success && r.data) setStory(r.data);
        else setError(r.message || 'Không tải được nội dung công khai của truyện (truyện có thể đã được gỡ hoặc chưa công khai).');
      },
      (err) => {
        if (!alive) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Không tải được nội dung truyện.');
      },
    );
    return () => {
      alive = false;
    };
  }, [storyId]);

  const confirmable = !!onAllViewedChange;
  const scenes = story ? story.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex) : [];
  const hasText = !!story?.version?.content?.trim();
  const requiredKeys = scenes.length > 0 ? scenes.map(sc => sc.sceneIndex) : hasText ? [-1] : [];
  const nothingToRead = storyId == null || (!loading && (!!error || (!!story && requiredKeys.length === 0)));
  const allViewed = nothingToRead || (!!story && requiredKeys.every(k => viewed.has(k)));
  const markViewed = (key: number) => setViewed(prev => new Set(prev).add(key));

  useEffect(() => {
    onAllViewedChange?.(allViewed);
  }, [allViewed, onAllViewedChange]);

  const confirmButton = (key: number, label: string, doneLabel: string) => (
    <button type="button" className="btn btn-s" disabled={disabled || viewed.has(key)} onClick={() => markViewed(key)}>
      <Check className="ic" aria-hidden="true" />
      {viewed.has(key) ? doneLabel : label}
    </button>
  );

  if (storyId == null) {
    return (
      <div className="st-group">
        <b className="st-group-title">Nội dung câu chuyện yêu cầu gỡ</b>
        <p className="sub">Hồ sơ này chưa gắn mã truyện nên chưa thể tải nội dung.</p>
      </div>
    );
  }

  return (
    <div className="st-group">
      <b className="st-group-title row">
        <BookOpenText className="ic" aria-hidden />
        <span>Nội dung câu chuyện yêu cầu gỡ</span>
      </b>
      {loading && <p className="sub" role="status">Đang tải nội dung truyện…</p>}
      {!loading && error && (
        <div className="notice" role="status" data-inline-notice>
          <span>{error}</span>
        </div>
      )}
      {!loading && story && (
        <>
          <div className="st-facts">
            <div><small>Tên truyện</small><b>{story.story.title ?? `Truyện #${story.story.storyId}`}</b></div>
            <div><small>Độ tuổi</small><b>{AGE_LABEL[story.story.ageBand] ?? story.story.ageBand}</b></div>
            <div><small>Mức đọc</small><b>{story.story.readingLevel ?? '—'}</b></div>
            <div><small>Thể loại</small><b>{story.story.genre ?? '—'}</b></div>
            {story.version?.versionNo != null && <div><small>Phiên bản</small><b>V{story.version.versionNo}</b></div>}
          </div>
          {story.story.description && (
            <div className="st-quote"><small>Mô tả</small><p>{story.story.description}</p></div>
          )}
          {story.version?.lesson && (
            <div className="st-quote"><small>Bài học</small><p>{story.version.lesson}</p></div>
          )}
          {scenes.length > 0 ? (
            <div className="st-scenes">
              {scenes.map((sc) => {
                const hasMedia = sc.imageUrls.length > 0 || sc.audioUrls.length > 0;
                const isViewed = viewed.has(sc.sceneIndex);
                return (
                  <SceneCardShell
                    key={sc.sceneIndex}
                    sceneNumber={sc.sceneIndex + 1}
                    viewed={confirmable && isViewed}
                    headerBadge={confirmable && !isViewed ? <Warn why="Chưa xác nhận đã xem cảnh này" /> : null}
                    actionSlot={confirmable ? confirmButton(sc.sceneIndex, 'Xác nhận đã xem', 'Đã xem') : undefined}
                    prose={sc.text}
                    hasMedia={hasMedia}
                    mediaSlot={
                      <>
                        {sc.imageUrls.length > 0 && (
                          <div className="st-scene-part st-scene-pics">
                            <b className="st-scene-label">Tranh minh hoạ</b>
                            <div className="st-pics">
                              {sc.imageUrls.map((url, idx) => (
                                <ReviewPicture key={idx} url={url} alt={`Cảnh ${sc.sceneIndex + 1}`} onZoom={(u, alt) => setZoom({ url: u, alt })} />
                              ))}
                            </div>
                          </div>
                        )}
                        {sc.audioUrls.length > 0 && (
                          <div className="st-scene-part st-scene-audio">
                            <b className="st-scene-label">Âm thanh</b>
                            {sc.audioUrls.map((url, idx) => (
                              <div key={idx} className="st-seg">
                                <audio controls preload="none" src={url} />
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    }
                  />
                );
              })}
            </div>
          ) : (
            <>
              <p className="mod-pre">{story.version?.content || 'Chưa có nội dung.'}</p>
              {confirmable && hasText && (
                <div className="row st-wrap">{confirmButton(-1, 'Xác nhận đã đọc toàn văn', 'Đã đọc toàn văn')}</div>
              )}
            </>
          )}
        </>
      )}
      <ZoomLightbox zoom={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}
