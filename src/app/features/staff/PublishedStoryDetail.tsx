'use client';
import { useState } from 'react';
import { Flag } from 'lucide-react';
import type * as B from '@/app/types/backendContracts';
import { coverFor } from '@/app/lib/storyView';
import { useRiseIn } from '@/app/lib/motion';
import LearningMaterials from './LearningMaterials';
import ReviewPicture from './ReviewPicture';
import { ListeningList } from './PublicReviewEvidence';
import { EditorialReviewSplit, ManuscriptCard, ReadingFilterBar, SceneCardShell } from './ModerationInspectionPrimitives';

type Tab = 'all' | 'brief' | 'scenes' | 'learning';

/** Chi tiết truyện đang công khai ở Rà soát thư viện: cùng bố cục với màn Duyệt truyện (khung đầu, tab đọc, cột chính, cột phải). */
export default function PublishedStoryDetail({
  story,
  coverUrl,
  publishedDate,
  ageLabel,
  onZoom,
  report,
}: {
  story: B.PublishedStoryContentDto;
  coverUrl: string | null;
  publishedDate: string | null;
  ageLabel: string;
  onZoom: (url: string, alt: string) => void;
  /** Chỉ có khi người xem được tạo mục rà soát (Moderator). */
  report?: { busy: boolean; createdReportId: number | null; onCreate: () => void; onOpenReports?: () => void };
}) {
  const [tab, setTab] = useState<Tab>('all');
  const riseRef = useRiseIn<HTMLDivElement>('.st-group', [story.story.storyId], { delay: 40, distance: 10 });
  const s = story.story;
  const scenes = story.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex);
  const hide = (t: Tab) => (tab === 'all' || tab === t ? '' : ' mod-hidden-section');

  const header = (
    // Cùng khung đầu với màn Duyệt truyện (ReviewPanelHeader): tên truyện là tiêu đề lớn nhất trang.
    <div className="st-group">
      <h3 className="st-detail-title">{s.title ?? `Truyện #${s.storyId}`}</h3>
      {s.authorName && <span className="st-item-author">Tác giả: {s.authorName}</span>}
      <div className="row st-wrap">
        <span className="pill ok">Đang công khai</span>
        {story.version?.versionNo != null && <span className="pill draft">Phiên bản V{story.version.versionNo}</span>}
        {publishedDate && <span className="st-review-meta">Ngày công khai: {publishedDate}</span>}
        {s.labels.map(l => <span key={l.code} className="pill draft">{l.displayName}</span>)}
      </div>
    </div>
  );

  const left = (
    <>
      <div className={`st-group${hide('brief')}`}>
        <b className="st-group-title">Thông tin truyện</b>
        <div className="pr-facts">
          <div className="pr-cover" role="img" aria-label="Ảnh bìa" style={{ background: coverFor(coverUrl) }} />
          <div className="st-facts">
            <div><small>Độ tuổi</small><b>{ageLabel}</b></div>
            <div><small>Mức đọc</small><b>{s.readingLevel ?? '—'}</b></div>
            <div><small>Thể loại</small><b>{s.genre ?? '—'}</b></div>
            {story.version?.versionNo != null && <div><small>Phiên bản</small><b>V{story.version.versionNo}</b></div>}
            {publishedDate && <div><small>Ngày công khai</small><b>{publishedDate}</b></div>}
          </div>
        </div>
        <div className="mod-brief-pair">
          {s.description && <ManuscriptCard variant="brief" label="Mô tả truyện" text={s.description} />}
          <ManuscriptCard variant="brief" label="Bài học" text={story.version?.lesson} emptyText="Chưa ghi bài học." />
        </div>
      </div>

      <div className={`st-group${hide('scenes')}`}>
        <b className="st-group-title">Nội dung &amp; media</b>
        {scenes.length === 0 ? (
          story.version?.content?.trim()
            ? <ManuscriptCard variant="story" label="Toàn văn tác phẩm" text={story.version.content} />
            : <p className="sub">Chưa có nội dung.</p>
        ) : scenes.map(sc => (
          <SceneCardShell
            key={sc.sceneIndex}
            sceneNumber={sc.sceneIndex + 1}
            prose={sc.text}
            hasMedia={sc.imageUrls.length > 0 || sc.audioUrls.length > 0}
            mediaSlot={<>
              {sc.imageUrls.length > 0 && (
                <div className="st-scene-part st-scene-pics">
                  <b className="st-scene-label">Tranh minh hoạ</b>
                  <div className="st-pics">
                    {sc.imageUrls.map((url, i) => <ReviewPicture key={i} url={url} alt={`Cảnh ${sc.sceneIndex + 1}`} onZoom={onZoom} />)}
                  </div>
                </div>
              )}
              {sc.audioUrls.length > 0 && (
                <div className="st-scene-part st-scene-audio">
                  <b className="st-scene-label">Âm thanh</b>
                  {sc.audioUrls.map((url, i) => <div key={i} className="st-seg"><audio controls preload="none" src={url} /></div>)}
                </div>
              )}
            </>}
          />
        ))}
      </div>

      <div className={hide('learning').trim()}>
        <ListeningList items={story.listening ?? []} />
        <div className="st-group">
          <b className="st-group-title">Học liệu</b>
          <LearningMaterials vocabulary={story.vocabulary} quizzes={story.quizzes} />
        </div>
      </div>
    </>
  );

  const right = report ? (
    <div className="st-group mod-decision-dock">
      <b className="st-group-title">Báo cáo nội dung</b>
      <p className="sub">Thấy nội dung cần xem lại? Tạo mục rà soát để chuyển sang Báo cáo nội dung.</p>
      <div className="row st-wrap">
        <button type="button" className="btn btn-s" disabled={report.busy} onClick={report.onCreate}>
          <Flag className="ic" />Tạo mục rà soát
        </button>
        {report.createdReportId != null && report.onOpenReports && (
          <button type="button" className="btn btn-g" onClick={report.onOpenReports}>Mở Báo cáo nội dung</button>
        )}
      </div>
    </div>
  ) : (
    <div className="st-group">
      <b className="st-group-title">Trạng thái</b>
      <div className="st-label-pills"><span className="pill ok">Đang công khai</span></div>
      {publishedDate && <p className="sub">Ngày công khai: {publishedDate}</p>}
    </div>
  );

  return (
    <EditorialReviewSplit
      innerRef={riseRef}
      header={header}
      readingControls={
        <ReadingFilterBar
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'Tất cả nội dung' },
            { id: 'brief', label: 'Thông tin truyện' },
            { id: 'scenes', label: `Cảnh & Media (${scenes.length})` },
            { id: 'learning', label: 'Tương tác & Học liệu' },
          ]}
        />
      }
      left={left}
      right={right}
      railMode="stacked"
    />
  );
}
