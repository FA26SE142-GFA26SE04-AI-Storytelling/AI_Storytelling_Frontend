"use client";
import StoryHistory from "@/app/features/review/StoryHistory";

import { useEffect, useRef, type ReactNode } from "react";
import {
  BookOpen,
  CalendarDays,
  Eye,
  Flag,
  Heart,
  PencilLine,
  Route,
  Sparkles,
  Star,
  Tag,
  User,
  Users,
  WandSparkles,
} from "lucide-react";
import Dialog from "@/app/components/Dialog";
import PartnerBadge from "@/app/components/PartnerBadge";
import StoryHandoverButton from "@/app/features/kid/StoryHandoverButton";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import { lessonToShow } from "@/app/lib/storyRules";
import { storyAgeLabel, type StoryCard } from "@/app/lib/storyView";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import { StarRating } from "@/app/components/StarRating";
import "@/app/styles/components/StoryRatingDialog.css";
import { fmtDate } from "@/app/lib/guardian";
import { displayAuthorOf, SOURCE_LABEL, sourceOf, statusOf, topicsOf } from "./libraryFilters";

export type LibraryDetailDialogProps = {
  story: StoryCard;
  go: WorkspaceProps["go"];
  onKid?: WorkspaceProps["onKid"];
  onClose: () => void;
  onPreview: () => void;
  onAddRoadmap: () => void;
  onReport: () => void;
  /** Chỉ truyện Creator có đánh giá; `rating` là số liệu mới nhất (ghi đè sau khi phụ huynh gửi/xoá). */
  onRate: () => void;
  rating: { averageRating: number | null; ratingCount: number };
  /** Bạn đã báo cáo truyện này và báo cáo còn đang xử lý: khoá nút để không gửi trùng. */
  reported?: boolean;
};

/**
 * Khung hộp chi tiết truyện dùng chung (Thư viện phụ huynh và Thư viện Creator): bìa, thống kê, thẻ thông tin, tóm tắt & bài học.
 * `children` là hàng thao tác riêng của từng vai trò; không có `onRate` thì dòng đánh giá chỉ để xem.
 */
export function LibraryDetailShell({
  story,
  onClose,
  rating,
  onRate,
  children,
}: {
  story: StoryCard;
  onClose: () => void;
  rating: { averageRating: number | null; ratingCount: number };
  onRate?: () => void;
  children: ReactNode;
}) {
  const detailRef = useRef<HTMLDivElement>(null);
  const lesson = lessonToShow(story.raw.lessonMessage, story.raw.moralLesson);
  const hasViews = typeof story.viewCount === "number" && !Number.isNaN(story.viewCount);
  const hasFavorites = typeof story.favoriteCount === "number" && !Number.isNaN(story.favoriteCount);
  const ratingSummary =
    rating.ratingCount > 0 && rating.averageRating != null ? (
      <>
        <StarRating value={rating.averageRating} size={16} />
        <span className="lib-num">
          {rating.averageRating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · {rating.ratingCount} đánh giá
        </span>
      </>
    ) : (
      <span>Chưa có đánh giá</span>
    );

  useEffect(() => {
    const modal = detailRef.current?.closest('[role="dialog"]');
    if (!modal) return;
    const tabbable = () =>
      Array.from(
        modal.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]',
        ),
      ).filter((element) => element.getClientRects().length > 0);
    tabbable()[0]?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== modal) return;
      const items = tabbable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (!modal.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Dialog title={story.title} onClose={onClose} wide className="lib-detail">
      <div ref={detailRef} className="lib-detail-layout">
        <div className="lib-detail-aside">
          <div className="lib-detail-cover" style={{ background: story.cover }} aria-hidden="true" />
          <div className="lib-detail-aside-meta">
            <span className={`pill ${story.tone} lib-detail-status`}>{story.statusLabel}</span>
            {(hasViews || hasFavorites) && (
              <div className="lib-detail-stats" aria-label="Thống kê cộng đồng">
                {hasViews && (
                  <span className="lib-detail-stat">
                    <Eye className="ic" aria-hidden="true" />
                    <b className="lib-num">{story.viewCount!.toLocaleString("vi-VN")}</b>
                    <span>lượt đọc</span>
                  </span>
                )}
                {hasFavorites && (
                  <span className="lib-detail-stat fav">
                    <Heart className="ic" aria-hidden="true" />
                    <b className="lib-num">{story.favoriteCount!.toLocaleString("vi-VN")}</b>
                    <span>yêu thích</span>
                  </span>
                )}
              </div>
            )}
            {story.creator && (onRate ? (
              <button type="button" className="rating-line" onClick={onRate} aria-label="Xem đánh giá của phụ huynh">
                {ratingSummary}
              </button>
            ) : (
              <span className="rating-line">{ratingSummary}</span>
            ))}
          </div>
        </div>

        <div className="lib-detail-main">
          <div className="lib-detail-tags" aria-label="Thông tin truyện">
            {storyAgeLabel(story.raw) && (
              <span className="lib-tag">
                <Users className="ic" aria-hidden="true" />
                {storyAgeLabel(story.raw)}
              </span>
            )}
            {topicsOf(story).map((topic) => (
              <span key={topic} className="lib-tag">
                <Tag className="ic" aria-hidden="true" />
                {topic}
              </span>
            ))}
            <span className="lib-tag">{SOURCE_LABEL[sourceOf(story)]}</span>
            {story.words > 0 && (
              <span className="lib-tag lib-num">
                <BookOpen className="ic" aria-hidden="true" />
                {story.words.toLocaleString("vi-VN")} chữ
              </span>
            )}
          </div>

          <p className="lib-detail-author">
            <User className="ic" aria-hidden="true" />
            <span>Người tạo:</span>
            <b>{displayAuthorOf(story)}</b>
            {story.raw.authorIsPartner && <PartnerBadge />}
          </p>

          {story.raw?.publishedAt && (
            <p className="lib-detail-author">
              <CalendarDays className="ic" aria-hidden="true" />
              <span>Ngày xuất bản:</span>
              <b>{fmtDate(story.raw.publishedAt)}</b>
            </p>
          )}

          {(story.raw.description || lesson.text) && (
            <div className="lib-detail-prose">
              {story.raw.description && <p className="lib-detail-desc">{story.raw.description}</p>}
              {lesson.text && (
                <div className="lib-detail-moral">
                  <span className="lib-detail-moral-h">
                    <Sparkles className="ic" aria-hidden="true" />
                    {lesson.label}
                  </span>
                  <p>{lesson.text}</p>
                </div>
              )}
            </div>
          )}

          <div className="lib-detail-actions">{children}</div>
        </div>
      </div>
    </Dialog>
  );
}

/** Hộp chi tiết truyện của Thư viện phụ huynh: bìa đứng 3:4, tóm tắt & bài học trên nền giấy, hàng thao tác rõ thứ bậc. */
export default function LibraryDetailDialog({
  story,
  go,
  onKid,
  onClose,
  onPreview,
  onAddRoadmap,
  onReport,
  onRate,
  rating,
  reported = false,
}: LibraryDetailDialogProps) {
  const storyStatus = statusOf(story);
  const access = useAccessLookup();
  const can = (code: string) => access(code).state !== "Hidden";
  const canAuthor = can("parent.story.author");
  const canKids = can("child.profile.manage");
  const canRate = can("story.rating.write");
  return (
    <LibraryDetailShell story={story} onClose={onClose} rating={rating} onRate={canRate ? onRate : undefined}>
      {canAuthor && !story.creator && <StoryHistory actor="parent" storyId={story.id}/>}
      {/* Truyện tự soạn đi qua API riêng: kiểm tra, giao cho bé, thu hồi đều làm ở trang Tự soạn. */}
      {story.family ? (
        canAuthor && <div className="lib-detail-primary">
          <button
            type="button"
            className="btn btn-p btn-c"
            onClick={() => go("authoring", { storyId: story.id })}
          >
            <PencilLine className="ic" aria-hidden="true" />
            Mở trong trang Thủ công
          </button>
        </div>
      ) : (
        <>
          {storyStatus === "moderation" && (
            <span className="pill wait lib-state" title="Truyện đang chờ kiểm duyệt viên xem">
              Đang chờ kiểm duyệt
            </span>
          )}
          {(storyStatus === "ready" ||
            storyStatus === "review" ||
            (story.fromAi &&
              ["draft", "generating", "outline", "review", "media", "moderation"].includes(storyStatus))) && (
            <div className="lib-detail-primary">
              {canAuthor && storyStatus === "review" && (
                <button
                  type="button"
                  className="btn btn-p btn-c"
                  onClick={() => go(story.fromAi ? "studio" : "authoring", { storyId: story.id })}
                >
                  <WandSparkles className="ic" aria-hidden="true" />
                  Mở để duyệt
                </button>
              )}
              {canAuthor && story.fromAi &&
                ["draft", "generating", "outline", "review", "media", "moderation"].includes(storyStatus) && (
                  <button
                    type="button"
                    className="btn btn-p btn-c"
                    onClick={() => go("studio", { storyId: story.id })}
                  >
                    <WandSparkles className="ic" aria-hidden="true" />
                    Tiếp tục trong Studio
                  </button>
                )}
              {canKids && storyStatus === "ready" && (
                <StoryHandoverButton storyId={story.id} title={story.title} onKid={onKid} />
              )}
              {canKids && storyStatus === "ready" && (
                <button type="button" className="btn btn-p btn-c" onClick={onAddRoadmap}>
                  <Route className="ic" aria-hidden="true" />
                  Thêm vào lộ trình
                </button>
              )}
            </div>
          )}
          {storyStatus === "ready" && (
            <div className="lib-detail-secondary">
              <button type="button" className="btn btn-s" onClick={onPreview}>
                <Eye className="ic" aria-hidden="true" />
                Xem trước
              </button>
              {canRate && story.creator && (
                <button type="button" className="btn btn-s" onClick={onRate}>
                  <Star className="ic" aria-hidden="true" />
                  Đánh giá
                </button>
              )}
              {can("content.report.submit") && <button type="button" className={`btn btn-g lib-report-btn${reported ? " reported" : ""}`} disabled={reported} onClick={onReport}
                title={reported ? "Báo cáo của bạn đang chờ kiểm duyệt viên xử lý" : undefined}>
                {reported ? <Flag className="ic" fill="currentColor" aria-hidden="true" /> : <Flag className="ic" aria-hidden="true" />}
                {reported ? "Đã báo cáo" : "Báo cáo nội dung"}
              </button>}
            </div>
          )}
        </>
      )}
    </LibraryDetailShell>
  );
}
