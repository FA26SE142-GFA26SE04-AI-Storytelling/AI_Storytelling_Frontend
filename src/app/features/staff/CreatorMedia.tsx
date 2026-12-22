"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, CircleAlert, Image as ImageIcon, Images, Volume2, RefreshCw } from "lucide-react";
import AsidePane from "@/app/components/shell/AsidePane";
import Frog from "@/app/components/brand/Frog";
import { useRiseIn } from "@/app/lib/motion";
import { showToast } from "@/app/lib/toast";
import { useStudioMediaPreview } from "@/app/features/story-workflow/useStudioMediaPreview";
import { useStudioCompletion } from "@/app/features/story-workflow/useStudioCompletion";
import { useMediaPackage } from "@/app/features/story-workflow/useMediaPackage";
import MediaIssues from "@/app/features/studio/MediaIssues";
import StudioScenePreview from "@/app/features/studio/StudioScenePreview";
import StorytellingWorkspace, { StorytellingSummary, StorytellingTabs, type StorytellingView } from "@/app/features/studio/StorytellingWorkspace";
import { useStorytellingPackage } from "@/app/features/studio/useStorytellingPackage";
import { mediaCanRetry, mediaImagesStopped, mediaIsGenerating } from "@/app/features/story-workflow/mediaPackage";
import { audioBranchDisplay, mediaSceneList, sceneMediaReady } from "@/app/features/story-workflow/studioMediaState";
import { PublicationDock } from "./CreatorPublication";
import { CreatorFindingsDialog, firstOpenFindingId } from "./CreatorFindingsPanel";
import { creatorPublicationService } from "@/app/services/creatorPublicationService";
import type { CreatorPublicationStatus } from "@/app/types/backendContracts";
import type { MediaProgressDto } from "@/app/types/aiStory";

type Props = {
  storyId: number;
  versionId: number | null;
  media: { data: MediaProgressDto | null; error: string | null; timedOut?: boolean; refresh: () => void };
  /** Đang bị khóa chỉnh sửa (đã gửi duyệt / đã xuất bản). */
  locked: boolean;
  busy: boolean;
  onRetry: () => void;
  onChanged: () => void;
  publication?: CreatorPublicationStatus | null;
  /** Đóng hộp phản hồi mở từ nút Xác nhận: phần Phát hành cần đọc lại số mục đã phản hồi. */
  onFindingsClosed?: () => void;
  /** Phần phát hành (kiểm tra vùng xám, gửi duyệt) đặt cuối cột phải để không phải cuộn dọc cả trang. */
  children?: ReactNode;
};

/**
 * Bước "Tranh & giọng đọc" của Content Creator, cùng bố cục với phụ huynh (StudioMedia):
 * khung giữa là cảnh đang xem (hình trái; chữ, nút nghe và nút tạo lại phải); cột phải chia nhóm Tiến độ, Cảnh trong truyện, rồi phần phát hành.
 */
export default function CreatorMedia({ storyId, versionId, media, locked, busy, onRetry, onChanged, publication, onFindingsClosed, children }: Props) {
  const m = media.data?.storyId === storyId ? media.data : null;
  const preview = useStudioMediaPreview(storyId, versionId ?? m?.approvedStoryVersionId ?? null, m);
  const scenes = useMemo(() => preview.pack?.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex) ?? [], [preview.pack]);
  // Hội thoại với người kể: dữ liệu dùng chung cho tab giữa và phần tóm tắt cột phải.
  const canTalk = !!preview.pack?.canPrepareStorytelling;
  const conversation = useStorytellingPackage({ storyId, scope: preview.pack?.storyVersionId, disabled: locked, autoLoad: canTalk });
  const [view, setView] = useState<StorytellingView>("media");
  const talking = canTalk && view === "conversation";
  const sceneList = mediaSceneList(scenes, m);
  const [active, setActive] = useState(0);
  /** Ngăn cuối khung giữa để phần Phát hành vẽ khung Ảnh bìa và Nhãn nội dung vào đó. */
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const index = Math.min(active, Math.max(0, sceneList.length - 1));
  const scene = scenes[index];
  const sideRef = useRiseIn<HTMLDivElement>(".ck, .prep-scene", [sceneList.length > 0], { delay: 35, distance: 10 });
  const reload = () => { preview.refresh(); media.refresh(); };
  const c = useStudioCompletion(preview.pack, m, onChanged);
  // Kiểm duyệt viên yêu cầu sửa mà còn mục chưa phản hồi thì mở thẳng mục đó, chưa xác nhận gói media.
  const [findingsOpen, setFindingsOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const confirmPackage = async () => {
    if (checking) return;
    setChecking(true);
    const r = await creatorPublicationService.findings(storyId);
    setChecking(false);
    // Không đọc được danh sách thì vẫn cho xác nhận: backend chặn gửi duyệt lại khi còn mục chưa phản hồi.
    if (r.success && r.data && firstOpenFindingId(r.data) !== null) {
      setFindingsOpen(true);
      showToast("Chưa xác nhận gói media: còn mục chưa phản hồi cho Kiểm duyệt viên.", "err");
      return;
    }
    await c.confirm();
  };
  // Tạo lại tranh / giọng đọc và giữ bản cũ dùng luôn gói media đang xem (không cần bấm tải gói riêng).
  const mp = useMediaPackage({ storyId, versionId: m?.approvedStoryVersionId ?? versionId, disabled: locked, onChanged: () => { reload(); onChanged(); }, source: preview.pack });
  // Gói media đã xác nhận / truyện sẵn sàng thì ẩn nút tạo lại: gói đã chốt.
  const sceneActions = preview.pack && !m?.isConfirmed && !m?.isReady ? {
    busy: mp.busy, locked: locked || mp.uncertain, replacements: preview.pack.replacements ?? [],
    regenerate: (k: "illustration" | "audio", id: number, narrationPreview?: boolean) => void mp.regenerate(k, id, narrationPreview),
    keepCurrent: (id: number) => void mp.keepCurrent(id),
  } : undefined;
  // Tải sẵn tranh và giọng đọc của cảnh đang xem và cảnh kế để đổi cảnh không phải chờ.
  const warm = useRef<(HTMLImageElement | HTMLAudioElement)[]>([]);
  useEffect(() => {
    const items: (HTMLImageElement | HTMLAudioElement)[] = [];
    for (const s of [scenes[index], scenes[index + 1]]) {
      if (!s) continue;
      for (const x of s.illustrations) { if (x.status === "Ready" && x.url) { const im = new Image(); im.src = x.url; items.push(im); } }
      const au = s.audio?.find((a) => a.status === "Ready" && a.url);
      if (au?.url) { const el = new Audio(); el.preload = "auto"; el.src = au.url; items.push(el); }
    }
    warm.current = items;
  }, [scenes, index]);
  const total = m ? m.requiredIllustrations || m.sceneCount : 0;
  const step = (done: boolean, label: string, detail: string, Icon: typeof Check) => (
    <div className="ck"><span className={`st ${done ? "ok" : "warn"}`}>{done ? <Check /> : <Icon />}</span>{label}<small>{detail}</small></div>
  );
  const statusText = m
    ? m.isReady ? ""
      : m.isAwaitingConfirmation ? locked ? "Phiên bản hiện tại chưa có quyền xác nhận gói media." : ""
      : mediaCanRetry(m) ? ""
      : "Đang tạo, bạn có thể rời màn hình này. Cảnh có dấu tích đã xong, xem trước được ngay."
    : media.error ?? "Đang kiểm tra…";

  return (
    <>
      <div className="center">
        {m && mediaCanRetry(m) && <button className="btn btn-p studio-retry-corner" disabled={busy || locked} onClick={onRetry}><RefreshCw className="ic" />Thử lại</button>}
        {canTalk && <StorytellingTabs value={view} onChange={setView} conversation={conversation} />}
        {/* Ẩn chứ không gỡ: phần Phát hành vẽ Ảnh bìa và Nhãn nội dung vào center-dock bên trong. */}
        <div className="board" hidden={talking}>
          <div className="board-stack">
          {scenes.length > 0 ? (
            <div className="artwrap">
              {preview.error && <p className="notice err" role="alert">{preview.error}</p>}
              <StudioScenePreview key={`${storyId}:${preview.pack?.packageRevision}:${scene?.sceneId}`}
                scene={scene} text={scene?.text ?? ""} loading={preview.loading} onReload={reload} actions={sceneActions} generating={!!m && mediaIsGenerating(m)} imagesStopped={!!m && mediaImagesStopped(m)} />
            </div>
          ) : (
            // Chưa có cảnh: khối chờ ở giữa (không dùng khung cảnh vì nó co hẹp và nhãn bị chồng lên chữ).
            <div className="empty" role="status" aria-busy={preview.loading}>
              <Frog size={96} mood="think" />
              <b className="display">{sceneList.length > 0 ? `Cảnh ${index + 1}` : preview.loading ? "Đang tải tranh và giọng đọc…" : "Chưa có cảnh nào trong gói media"}</b>
              {(preview.error || !preview.loading) && <span>{preview.error ?? "Gói media chưa có ảnh hoặc giọng đọc để hiển thị."}</span>}
              {!preview.loading && <button className="btn btn-s" onClick={reload}><RefreshCw className="ic" />Tải lại</button>}
            </div>
          )}
          {/* Khung Ảnh bìa và Nhãn nội dung của phần Phát hành nằm ngay dưới cảnh, cùng kiểu khung với chữ truyện (rỗng thì ẩn). */}
          <div className="center-dock" ref={setDock} />
          </div>
        </div>
        {canTalk && <StorytellingWorkspace conversation={conversation} hidden={!talking} />}
      </div>

      <AsidePane title="Chuẩn bị media" icon={Images} bodyRef={sideRef}>
        <div className="studio-actions">
          {statusText && <p role="status">{statusText}</p>}
          {/* Mất kết nối khi theo dõi: trạng thái trên màn hình có thể đã cũ, cho người dùng chủ động lấy lại. */}
          {(media.timedOut || (media.error && m)) && <div className="notice warn" data-inline-notice role="status">
            <p>{media.timedOut ? "Chưa nhận được kết quả cuối cùng. Việc tạo media có thể vẫn đang chạy." : media.error}</p>
            <button className="btn btn-s" onClick={reload}><RefreshCw className="ic" />Tiếp tục theo dõi</button>
          </div>}
          {mp.note && <p className="notice" role="status">{mp.note}</p>}
          {mp.uncertain && <p className="notice warn" role="status">Chưa rõ kết quả thao tác. Hãy tải lại ảnh và giọng đọc rồi mới thử lại.</p>}
          <div className="studio-completion">
            {c.note && <p className="notice" role="status">{c.note}</p>}
            {c.canConfirm && <>
              <label className="row"><input type="checkbox" checked={c.reviewed} disabled={c.busy || c.blocked || locked} onChange={(e) => c.setReviewed(e.target.checked)} />Tôi đã xem tranh và nghe giọng đọc của gói media này</label>
              <button className="btn btn-p" disabled={!c.reviewed || c.busy || checking || c.blocked || locked} onClick={() => void confirmPackage()}>{c.busy || checking ? "Đang xác nhận…" : "Xác nhận gói media"}</button>
            </>}
            {c.blocked && <button className="btn btn-s" onClick={reload}>Tải lại</button>}
          </div>
        </div>
        <section className="prep-group" aria-label="Tiến độ">
          <div className="sec-h"><span>Tiến độ</span></div>
          <div className="prep-list">
            {step(true, "Đã duyệt nội dung", "", Check)}
            {step(!!m && total > 0 && m.readyIllustrations >= total, "Tranh minh hoạ", m ? `${m.readyIllustrations}/${total}` : "…", ImageIcon)}
            {step(!!m?.isGenerated, "Giọng đọc", m ? audioBranchDisplay(m).detail : "…", Volume2)}
            {step(!!m?.isConfirmed, m?.isConfirmed ? "Đã xác nhận gói media" : "Chờ xác nhận gói media", "", Check)}
          </div>
          <MediaIssues progress={m} pack={preview.pack} retry={m && !m.isConfirmed && !m.isReady ? {
            run: onRetry, disabled: busy || locked,
            blockedReason: mediaCanRetry(m) ? null : "Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.",
          } : undefined} onSelectScene={(id, i) => {
            const byId = sceneList.findIndex((s) => s.id === id);
            const position = byId >= 0 ? byId : sceneList.findIndex((s) => s.index === i);
            setView("media");
            if (position >= 0) setActive(position);
          }} />
        </section>
        {canTalk && <StorytellingSummary conversation={conversation} onOpen={() => setView("conversation")} />}
        <section className="prep-group" aria-label="Cảnh trong truyện">
          <div className="sec-h"><span>Cảnh trong truyện</span>{sceneList.length > 0 && <span className="pill ai">{sceneList.length} cảnh</span>}</div>
          {sceneList.length === 0 ? <p className="sub">{preview.loading ? "Đang tải danh sách cảnh…" : "Chưa có thông tin về các cảnh."}</p> : (
            <div className="prep-scenes">
              {sceneList.map((s, i) => {
                const done = !!m && mediaIsGenerating(m) && sceneMediaReady(scenes[i]);
                return <button key={s.index} className={`prep-scene${index === i ? " on" : ""}`} aria-pressed={index === i} aria-label={`Cảnh ${i + 1}${s.flagged ? ", cần kiểm tra" : done ? ", đã xong" : ""}`} onClick={() => { setActive(i); setView("media"); }}>
                  <span className="num">{i + 1}</span>
                  <span className="txt">{s.text || `Cảnh ${i + 1}`}</span>
                  {s.flagged ? <CircleAlert className="flag" aria-hidden="true" /> : done && <Check className="done" aria-hidden="true" />}
                </button>;
              })}
            </div>
          )}
        </section>
        {findingsOpen && <CreatorFindingsDialog publication={publication} storyId={storyId} beforeConfirm onClose={() => { setFindingsOpen(false); onFindingsClosed?.(); }} />}
        <PublicationDock.Provider value={dock}>{children}</PublicationDock.Provider>
      </AsidePane>
    </>
  );
}
