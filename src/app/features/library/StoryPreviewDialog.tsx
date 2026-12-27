"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useRiseIn, useSwap } from "@/app/lib/motion";
import AudioRing from "./AudioRing";
import { usePreviewPages, type PreviewStory } from "./usePreviewPages";
import { usePreviewLearning, learningByPage, previewEndPages } from "./usePreviewLearning";
import { PreviewAgeChips, PreviewLearningCards, PreviewLessonPage, PreviewQuizPage } from "./PreviewLearning";

export type { PreviewStory };

/** `loadContent`: nguồn chữ riêng (Content Creator đọc qua /creator/stories); không truyền thì dùng API của phụ huynh. */
export function Preview({
  story,
  onClose,
  loadContent,
  headerAction,
}: {
  story: PreviewStory;
  onClose: () => void;
  loadContent?: () => Promise<string>;
  headerAction?: ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [shot, setShot] = useState(0);
  const [broken, setBroken] = useState<string | null>(null);
  /** Ảnh đã tải xong; chưa khớp ảnh đang chọn thì hiện vòng tải thay vì ảnh cũ. */
  const [loaded, setLoaded] = useState<string | null>(null);
  const pageRef = useRiseIn<HTMLDivElement>(".preview-head", []);
  const bodyRef = useSwap<HTMLDivElement>(page);

  const { pages, invalidateCache } = usePreviewPages(story, page, loadContent);
  const { ages, age, setAge, interactions, quiz } = usePreviewLearning(story, loadContent);

  const learningMap = useMemo(() => learningByPage(pages ?? [], interactions), [pages, interactions]);

  const lesson = story.raw?.lessonMessage?.trim() ?? "";
  const endPages = previewEndPages(lesson, quiz.length);
  const totalPages = pages ? pages.length + endPages.length : 0;

  useEffect(() => {
    if (totalPages > 0) {
      if (page >= totalPages) setPage(totalPages - 1);
      else if (page < 0) setPage(0);
    }
  }, [page, totalPages]);

  useEffect(() => {
    setPage(0);
    setShot(0);
    setBroken(null);
    setLoaded(null);
  }, [story.id]);

  const go = (to: number) => {
    const max = totalPages > 0 ? totalPages - 1 : 0;
    setPage(Math.max(0, Math.min(to, max)));
    setShot(0);
    setBroken(null);
  };

  const endPage = pages ? endPages[page - pages.length] : undefined;
  const current = pages?.[page];
  const image = current?.images[shot];
  const shown = image && broken !== image ? image : null;

  return (
    <section className="ws dock preview-page">
      <div className="pane">
        <div className="preview-page-in" ref={pageRef}>
          <div className="row preview-head">
            <button type="button" className="btn btn-g" onClick={onClose}>
              <ArrowLeft className="ic" aria-hidden />
              Quay lại
            </button>
            <h2 className="display grow preview-title">{story.title}</h2>
            {headerAction}
            <PreviewAgeChips ages={ages} age={age} onChange={setAge} />
            <span className="pill draft">Xem trước, không tính lượt đọc</span>
          </div>
          <div className="preview-body" ref={bodyRef}>
            {endPage === "lesson" ? (
              <PreviewLessonPage text={lesson} />
            ) : endPage === "quiz" ? (
              <PreviewQuizPage questions={quiz} />
            ) : (
              <div className="preview-cols">
                <div className="preview-col-media">
                  <div className="preview-media">
                    {shown ? (
                      // Ảnh là URL có chữ ký của backend, nên dùng thẻ img thường.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={shown}
                        className={`preview-img${loaded === shown ? "" : " loading"}`}
                        src={shown}
                        alt={`Tranh minh hoạ trang ${page + 1}`}
                        ref={(el) => {
                          if (el?.complete && el.naturalWidth > 0 && loaded !== shown) setLoaded(shown);
                        }}
                        onLoad={() => setLoaded(shown)}
                        onError={() => {
                          invalidateCache();
                          setBroken(shown);
                        }}
                      />
                    ) : (
                      <div
                        className="cover preview-cover"
                        style={{ background: story.cover }}
                        role="img"
                        aria-label="Chưa có tranh minh hoạ cho trang này"
                      />
                    )}
                    {(pages === null || (shown && loaded !== shown)) && (
                      <div className="preview-loading preview-skel" role="status" aria-label={pages === null ? "Đang mở truyện" : "Đang tải tranh"}>
                        <span className="preview-spin" aria-hidden="true" />
                      </div>
                    )}
                    {/* Nút nghe tròn ở góc phải trên của hình; key theo trang để đổi trang thì dừng tiếng và chạy lại từ đầu. */}
                    {current && current.audio.length > 0 && (
                      <AudioRing key={page} urls={current.audio.map((a) => a.url)} label={`Nghe giọng đọc trang ${page + 1}`} />
                    )}
                  </div>
                  {current && current.images.length > 1 && (
                    <div className="row preview-shots" aria-label="Chọn tranh trong trang">
                      {current.images.map((u, i) => (
                        <button
                          key={u}
                          type="button"
                          className="btn btn-s"
                          aria-pressed={i === shot}
                          onClick={() => {
                            setShot(i);
                            setBroken(null);
                          }}
                        >
                          Tranh {i + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="preview-col-text">
                  {pages === null ? (
                    <div className="preview-text-skel" aria-hidden="true">
                      {[92, 100, 84, 96, 60].map((w) => (
                        <span key={w} className="preview-skel" style={{ width: `${w}%` }} />
                      ))}
                    </div>
                  ) : (
                    <>
                      <p className="display preview-text">{current?.text || "Truyện chưa có nội dung."}</p>
                      <PreviewLearningCards items={learningMap.get(page) ?? []} />
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="row">
            <button
              type="button"
              className="btn btn-s"
              disabled={page === 0}
              onClick={() => go(page - 1)}
              aria-label="Trang trước"
            >
              <ChevronLeft className="ic" aria-hidden="true" />
            </button>
            <span className="grow sub" style={{ textAlign: "center" }}>
              {pages?.length ? `Trang ${page + 1} / ${totalPages}` : ""}
            </span>
            <button
              type="button"
              className="btn btn-s"
              disabled={!pages || page >= totalPages - 1}
              onClick={() => go(page + 1)}
              aria-label="Trang sau"
            >
              <ChevronRight className="ic" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
