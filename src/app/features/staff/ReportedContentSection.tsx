'use client';
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type * as B from '@/app/types/backendContracts';
import { PartMarker } from './ChangePartsEditor';
import type { ChangePartDraft } from './changeRequestOptions';
import LearningMaterials from './LearningMaterials';
import { ManuscriptCard, SceneCardShell, countWords } from './ModerationInspectionPrimitives';
import ReviewPicture, { ZoomLightbox } from './ReviewPicture';
import { ListeningList, Warn } from './PublicReviewEvidence';
import SegmentAudio from './SegmentAudio';

/** Khoá một tệp âm thanh theo vị trí (URL có chữ ký đổi mỗi lần tải lại). */
export const audioKey = (sceneIndex: number, idx: number) => `${sceneIndex}-${idx}`;

const SCOPE_LABELS: Record<string, string> = {
  Parent: 'Truyện gia đình (ẩn danh)',
  Creator: 'Truyện nhà sáng tạo',
  Public: 'Thư viện công khai',
};

const AGE_LABELS: Record<string, string> = { '6-8': '6–8 tuổi', '9-10': '9–10 tuổi' };

/** Khối Nội dung bị báo cáo (cảnh, tranh, âm thanh, học liệu, thảo luận) tách gọn khỏi quyết định xử lý. */
export default function ReportedContentSection({
  detail: d,
  disabled,
  onAllViewedChange,
  heard,
  onHeard,
  marks,
  onMarksChange,
  coverUrl,
}: {
  detail: B.ContentReportDetailDto;
  disabled?: boolean;
  /** Các đoạn âm thanh đã phát hết (khoá `audioKey`); panel dùng để khoá nút quyết định. */
  heard: ReadonlySet<string>;
  onHeard: (key: string) => void;
  /** Báo cho panel quyết định khi mọi cảnh (hoặc toàn văn nếu không chia cảnh) đã được xác nhận đã xem. */
  onAllViewedChange: (allViewed: boolean) => void;
  /** Các vị trí cần sửa đã đánh dấu; phần Quyết định chỉ tóm tắt lại. */
  marks: ChangePartDraft[];
  onMarksChange: (next: ChangePartDraft[]) => void;
  /** Ảnh bìa lấy từ hàng đợi (gói báo cáo không kèm ảnh bìa). */
  coverUrl?: string | null;
}) {
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);
  const [viewed, setViewed] = useState<ReadonlySet<number>>(() => new Set());
  const sortedScenes = d.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex);
  const hasText = !!d.version?.content?.trim();
  // Không chia cảnh: dùng khóa -1 cho toàn văn; không có gì để đọc thì coi như đã xem.
  const requiredKeys = sortedScenes.length > 0 ? sortedScenes.map(sc => sc.sceneIndex) : hasText ? [-1] : [];
  const allViewed = requiredKeys.every(k => viewed.has(k));
  const markViewed = (key: number) => setViewed(prev => new Set(prev).add(key));

  const markProps = { marks, onChange: onMarksChange, disabled: !!disabled };
  // Truyện chỉ đọc/nghe: học liệu không thuộc phạm vi duyệt nên không đánh dấu.
  const markLearning = !d.readingMediaOnly;

  useEffect(() => {
    onAllViewedChange(allViewed);
  }, [allViewed, onAllViewedChange]);

  return (
    <div id="cr-sec-content" className="st-group mod-anchor-target">
      <b className="st-group-title">Nội dung bị báo cáo</b>
      <div className="st-facts">
        <div><small>Phiên bản báo cáo</small><b>{d.version ? `Bản ${d.version.versionNo}` : 'Không gắn phiên bản cụ thể'}</b></div>
        <div><small>Độ tuổi</small><b>{AGE_LABELS[d.story.ageBand] ?? d.story.ageBand}</b></div>
        <div><small>Mức đọc</small><b>{d.story.readingLevel ?? '—'}</b></div>
        <div><small>Thể loại</small><b>{d.story.genre ?? '—'}</b></div>
        <div><small>Ngôn ngữ</small><b>{d.story.language === 'vi' ? 'Tiếng Việt' : d.story.language}</b></div>
        <div><small>Nguồn truyện</small><b>{SCOPE_LABELS[d.story.scope] ?? d.story.scope}</b></div>
        <div><small>Trạng thái lưu trữ</small><b>{d.story.isArchived ? 'Đã đánh dấu lưu trữ / gỡ' : 'Chưa gắn lưu trữ'}</b></div>
      </div>

      {d.story.labels.length > 0 && (
        <div className="st-label-pills">
          {d.story.labels.map(l => <span key={l.code} className="pill ok">{l.displayName}</span>)}
        </div>
      )}
      {(d.story.description || d.version?.lesson || d.version?.lessonMessage) && (
        <div className="mod-brief-pair">
          {d.story.description && <ManuscriptCard variant="brief" label="Mô tả truyện" text={d.story.description} />}
          {d.version?.lesson && <ManuscriptCard variant="brief" label="Bài học" text={d.version.lesson} />}
          {d.version?.lessonMessage && <ManuscriptCard variant="brief" label="Bài học cho bé" text={d.version.lessonMessage} />}
        </div>
      )}

      <div className="st-scene-part">
        <b className="st-scene-label">Lỗi ở tên, mô tả, nhãn hoặc bài học?</b>
        <PartMarker partType="metadata" label="thông tin chung" {...markProps} />
      </div>

      <div className="st-scene-part">
        <b className="st-scene-label">Ảnh bìa</b>
        {coverUrl
          ? <div className="st-pics"><ReviewPicture url={coverUrl} alt="Ảnh bìa truyện" onZoom={(u, alt) => setZoom({ url: u, alt })} /></div>
          : <p className="sub">Không có ảnh bìa để xem trong hồ sơ này.</p>}
        <PartMarker partType="cover" label="ảnh bìa" {...markProps} />
      </div>

      {sortedScenes.length > 0 && d.version?.content?.trim() && (
        <details className="mod-fulltext-acc">
          <summary>Đọc toàn văn phiên bản bị báo cáo ({countWords(d.version.content)} từ)</summary>
          <ManuscriptCard variant="story" label="Văn bản phiên bản bị báo cáo" text={d.version.content} />
        </details>
      )}

      {sortedScenes.length > 0 ? (
        <div className="st-scenes">
          {sortedScenes.map(sc => {
            const hasMedia = sc.imageUrls.length > 0 || sc.audioUrls.length > 0;
            return (
              <SceneCardShell
                key={sc.sceneIndex}
                sceneNumber={sc.sceneIndex + 1}
                viewed={viewed.has(sc.sceneIndex)}
                headerBadge={!viewed.has(sc.sceneIndex) ? <Warn why="Chưa xác nhận đã xem cảnh này" /> : null}
                actionSlot={
                  <button type="button" className="btn btn-s" disabled={disabled || viewed.has(sc.sceneIndex)} onClick={() => markViewed(sc.sceneIndex)}>
                    <Check className="ic" aria-hidden="true" />
                    {viewed.has(sc.sceneIndex) ? 'Đã xem' : 'Xác nhận đã xem'}
                  </button>
                }
                prose={sc.text}
                proseExtra={sc.sceneId != null && <PartMarker partType="scene_text" targetId={sc.sceneId} label="chữ" {...markProps} />}
                hasMedia={hasMedia}
                mediaSlot={
                  <>
                    {sc.imageUrls.length > 0 && (
                      <div className="st-scene-part st-scene-pics">
                        <b className="st-scene-label">Tranh minh họa</b>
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
                            <SegmentAudio url={url} heard={heard.has(audioKey(sc.sceneIndex, idx))} onHeard={() => onHeard(audioKey(sc.sceneIndex, idx))} />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                }
                mediaExtra={sc.sceneId != null && sc.imageUrls.length > 0 && <PartMarker partType="scene_image" targetId={sc.sceneId} label="tranh" {...markProps} />}
              />
            );
          })}
        </div>
      ) : hasText ? (
        <>
          <ManuscriptCard variant="story" label="Văn bản phiên bản bị báo cáo" text={d.version!.content!} />
          <div className="row st-wrap">
            <button type="button" className="btn btn-s" disabled={disabled || viewed.has(-1)} onClick={() => markViewed(-1)}>
              <Check className="ic" aria-hidden="true" />
              {viewed.has(-1) ? 'Đã đọc toàn văn' : 'Xác nhận đã đọc toàn văn'}
            </button>
          </div>
        </>
      ) : (
        <p className="sub">Phiên bản bị báo cáo chưa có nội dung cảnh hoặc văn bản.</p>
      )}

      <ListeningList
        items={d.listening ?? []}
        itemExtra={markLearning ? (itemId, no) => <PartMarker partType="listening" targetId={itemId} label={`tương tác ${no}`} {...markProps} /> : undefined}
      />

      <details open={d.vocabulary.length > 0 || d.quizzes.length > 0}>
        <summary>Học liệu đi kèm</summary>
        <LearningMaterials
          vocabulary={d.vocabulary}
          quizzes={d.quizzes}
          vocabularyExtra={markLearning ? (wordId, term) => <PartMarker partType="vocabulary" targetId={wordId} label={`từ “${term}”`} {...markProps} /> : undefined}
          quizExtra={markLearning ? (quizId, no) => <PartMarker partType="quiz" targetId={quizId} label={`câu đố ${no}`} {...markProps} /> : undefined}
        />
      </details>

      <ZoomLightbox zoom={zoom} onClose={() => setZoom(null)} />
    </div>
  );
}
