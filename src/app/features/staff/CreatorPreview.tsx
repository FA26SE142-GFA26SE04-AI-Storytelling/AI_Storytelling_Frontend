"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import Dialog from "@/app/components/Dialog";
import { Preview } from "@/app/features/library/StoryPreviewDialog";
import { creatorService } from "@/app/services/creatorService";
import { coverFor } from "@/app/lib/storyView";
import type { CreatorDraft, CreatorSavedStoryInput } from "@/app/types/creator";
import { canReuseStoryIdea } from "./creatorIdeaReuse";

/**
 * "Xem trước" cho Content Creator: dùng chung hộp xem trước của phụ huynh (tranh, chữ, giọng đọc từ gói media),
 * nhưng chữ lấy qua API /creator/stories của chính creator.
 */
export default function CreatorPreview({ story, onReuseIdea, onClose }: { story: CreatorDraft; onReuseIdea?: () => void; onClose: () => void }) {
  const [inputOpen, setInputOpen] = useState(false);
  const preview = useMemo(() => ({ id: story.storyId, title: story.title || "Truyện chưa đặt tên", cover: coverFor() }), [story.storyId, story.title]);
  const loadContent = useCallback(async () => {
    const draft = await creatorService.get(story.storyId);
    const versionId = draft.ok ? draft.data?.selectedVersionId : null;
    const version = versionId ? await creatorService.version(story.storyId, versionId) : null;
    return version?.ok ? version.data?.content ?? "" : "";
  }, [story.storyId]);
  const allowReuse = canReuseStoryIdea(story);
  return (
    <>
      <Preview
        story={preview}
        loadContent={loadContent}
        onClose={onClose}
        headerAction={story.source?.toLowerCase() === "ai" && (
          <button type="button" className="btn btn-s" onClick={() => setInputOpen(true)}>
            Đầu vào tạo truyện
          </button>
        )}
      />
      {inputOpen && <SavedStoryInputDialog key={story.storyId} storyId={story.storyId} canReuse={allowReuse} onReuseIdea={onReuseIdea} onClose={() => setInputOpen(false)} />}
    </>
  );
}

function SavedStoryInputDialog({ storyId, canReuse = false, onReuseIdea, onClose }: { storyId: number; canReuse?: boolean; onReuseIdea?: () => void; onClose: () => void }) {
  const [result, setResult] = useState<{ input: CreatorSavedStoryInput | null; error?: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void creatorService.getSavedInput(storyId, controller.signal).then(response => {
      if (controller.signal.aborted) return;
      setResult(response.success
        ? { input: response.data ?? null }
        : { input: null, error: response.message || "Không tải được thông tin đầu vào." });
    });
    return () => controller.abort();
  }, [storyId]);

  const input = result?.input;
  return (
    <Dialog title="Đầu vào tạo truyện" onClose={onClose}>
      {result === null ? <p role="status">Đang tải thông tin đầu vào…</p>
        : result.error ? <p role="alert">{result.error}</p>
        : input ? (
          <div>
            <label className="lbl" htmlFor="saved-story-topic">Ý tưởng câu chuyện</label>
            <textarea className="inp" id="saved-story-topic" rows={4} readOnly value={input.topic} />
            <label className="lbl" htmlFor="saved-story-lesson">Bài học</label>
            <textarea className="inp" id="saved-story-lesson" rows={2} readOnly value={input.lesson} />
            <label className="lbl" htmlFor="saved-story-genre">Thể loại</label>
            <input className="inp" id="saved-story-genre" readOnly value={input.genre ?? ""} />
            <label className="lbl" htmlFor="saved-story-characters">Nhân vật</label>
            <input className="inp" id="saved-story-characters" readOnly value={input.characters.join(", ")} />
            <label className="lbl" htmlFor="saved-story-setting">Bối cảnh</label>
            <textarea className="inp" id="saved-story-setting" rows={2} readOnly value={input.setting ?? ""} />
            {canReuse && onReuseIdea && (
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
                <button type="button" className="btn btn-p" onClick={onReuseIdea}>
                  <Sparkles className="ic" />Dùng lại ý tưởng
                </button>
              </div>
            )}
          </div>
        ) : <p>Truyện này chưa có đầu vào đã được chấp nhận và lưu lại.</p>}
    </Dialog>
  );
}
