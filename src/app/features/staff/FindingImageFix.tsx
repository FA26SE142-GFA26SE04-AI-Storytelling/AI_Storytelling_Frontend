"use client";

import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import { showToast } from '@/app/lib/toast';
import { aiStoryCreationService } from '@/app/services/aiStoryCreationService';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type { StoryMediaPackage } from '@/app/types/aiStory';
import type { FindingImageOptionsDto, ModerationFindingDto } from '@/app/types/backendContracts';

export const imageFixBlockedMessage = (code: string | null): string => ({
  AI_FIX_REVISION_REQUIRED: 'Hãy bấm "Tạo bản chỉnh sửa" trước khi tạo lại ảnh.',
  AI_FIX_MEDIA_NOT_READY: 'Dùng được ở bước 7 “Tranh & giọng đọc”, sau khi xác nhận nội dung và tạo tranh cho bản sửa.',
  AI_FIX_TARGET_CHANGED: 'Cảnh này đã thay đổi so với bản được yêu cầu sửa. Hãy tạo lại ảnh thủ công.',
  AI_FIX_ATTEMPTS_EXHAUSTED: 'Đã dùng hết lượt tạo lại ảnh cho mục này. Hãy thay ảnh thủ công.',
} as Record<string, string>)[code ?? ''] ?? 'Chưa thể tạo lại ảnh lúc này.';

export const imageAttemptsLabel = (used: number, max: number): string => `Còn ${Math.max(max - used, 0)}/${max} lần`;

type Urls = Record<number, string>;

/** Tranh đang dùng của cảnh bị đánh dấu ở bản sửa. `changed`: cảnh không còn dùng tranh bị đánh dấu nữa. */
export type SceneImages = { images: { assetId: number | null; url: string; alt: string }[]; changed: boolean };

/** Link đã ký đổi phần sau dấu "?" ở mỗi lần tải, nên chỉ so đường dẫn tệp. */
const filePath = (url: string) => url.split('?')[0];

/** Ghép tranh hiện tại của cảnh với tranh bị đánh dấu; null khi cảnh không còn tranh nào xem được. */
export function sceneImagesOf(finding: ModerationFindingDto, images: SceneImages['images']): SceneImages | null {
  if (images.length === 0) return null;
  const marked = finding.snapshot?.url;
  return { images, changed: typeof marked === 'string' && images.every(i => filePath(i.url) !== filePath(marked)) };
}

export function currentSceneImages(finding: ModerationFindingDto, pack: StoryMediaPackage | null | undefined): SceneImages | null {
  if (!pack || finding.sceneIndex == null || pack.storyVersionId === finding.storyVersionId) return null;
  const images = (pack.scenes.find(scene => scene.sceneIndex === finding.sceneIndex)?.illustrations ?? [])
    .flatMap(i => (i.url && i.status === 'Ready' ? [{ assetId: i.assetId, url: i.url, alt: i.visualFocus }] : []));
  return sceneImagesOf(finding, images);
}

/** Tranh bị đánh dấu đặt cạnh tranh đang dùng, để người viết thấy ngay bản mới. */
export function SceneImageCompare({ finding, current }: { finding: ModerationFindingDto; current: SceneImages }) {
  const marked = finding.snapshot?.url;
  return (
    <div className="st-quote st-finding-preview st-finding-pair">
      {typeof marked === 'string' && <figure><SafeImage className="st-finding-img" src={marked} alt="Tranh bị đánh dấu" /><figcaption>Tranh bị đánh dấu</figcaption></figure>}
      {current.images.map(i => (
        <figure key={i.url}><SafeImage className="st-finding-img" src={i.url} alt={i.alt} /><figcaption><b>Tranh mới</b></figcaption></figure>
      ))}
    </div>
  );
}

/** Hai lý do này nghĩa là bản hiện tại không có cảnh tương ứng để so tranh. */
const NO_SAME_SCENE = ['AI_FIX_REVISION_REQUIRED', 'AI_FIX_TARGET_CHANGED'];
const POLL_MS = 5000;
const MAX_POLLS = 60;

export async function requestImageFix(storyId: number, findingId: number, options: FindingImageOptionsDto, beatId: number) {
  const { storyVersionId, packageRevision, confirmed } = options;
  if (!options.eligible || storyVersionId == null || packageRevision == null || confirmed == null ||
      !options.items.some(item => item.beatId === beatId)) return imageFixBlockedMessage(options.blockedReason);
  const result = await creatorPublicationService.regenerateFindingImage(storyId, findingId, {
    beatId, storyVersionId, packageRevision, expectedConfirmed: confirmed, operationId: crypto.randomUUID(),
  });
  if (result.success) return null;
  const code = result.errors?.find(error => error.startsWith('AI_FIX_'));
  return code ? imageFixBlockedMessage(code) : result.message || 'Không tạo lại được ảnh.';
}

export function ImageChoices({ options, urls, selected, onSelect, onSubmit, busy }: {
  options: FindingImageOptionsDto;
  urls: Urls;
  selected: number | null;
  onSelect: (id: number) => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  const canSend = options.eligible && options.items.some(item => item.beatId === selected && urls[item.assetId]);
  return (
    <>
      <p className="sub">{imageAttemptsLabel(options.attemptsUsed, options.attemptsMax)} · Không trừ lượt tạo ảnh của gói.</p>
      {!options.eligible ? <p role="status">{imageFixBlockedMessage(options.blockedReason)}</p> : (
        <fieldset className="field" disabled={busy}>
          <legend>Chọn một ảnh trong cảnh cần sửa</legend>
          {options.items.map(({ beatId, assetId, visualFocus }, index) => (
            <label key={beatId} className="row st-wrap">
              <input type="radio" name="finding-image" value={beatId} checked={selected === beatId}
                disabled={!urls[assetId]} onChange={() => onSelect(beatId)} />
              <SafeImage src={urls[assetId]} alt={visualFocus} width={128} />
              <span>Ảnh {index + 1} · {visualFocus}</span>
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" className="btn btn-p" disabled={!canSend || busy} onClick={onSubmit}>
        {busy ? 'Đang gửi…' : 'Tạo lại ảnh đã chọn'}
      </button>
    </>
  );
}

/** Bản sửa chưa tới lúc sửa tranh; các lý do khác thì người viết vẫn thay tranh tay được. */
export const IMAGE_NOT_YET = ['AI_FIX_MEDIA_NOT_READY', 'AI_FIX_REVISION_REQUIRED'];

/** Nút mở phần tạo lại ảnh: mờ khi đang kiểm tra hoặc không dùng được, kèm lý do ngay bên dưới. Chưa tới lúc sửa tranh thì không hiện nút. */
export function ImageFixButton({ checked, blockedReason, open = false, busy = false, onClick }: { checked: boolean; blockedReason: string | null; /** Phần chọn ảnh đang mở: nút chuyển thành nút đóng. */ open?: boolean; busy?: boolean; onClick: () => void }) {
  if (IMAGE_NOT_YET.includes(blockedReason ?? '')) return null;
  return (
    <>
      <button type="button" className="btn btn-s" aria-expanded={open} disabled={busy || (!open && (!checked || !!blockedReason))} onClick={onClick}>
        <ImagePlus className="ic" />{open ? 'Đóng phần chọn ảnh' : 'Tạo lại ảnh theo ghi chú'}
      </button>
      {blockedReason && <p className="sub">{imageFixBlockedMessage(blockedReason)}</p>}
    </>
  );
}

export default function FindingImageFixCard({ storyId, finding, onStarted, onBlocked, onImages }: {
  storyId: number;
  finding: ModerationFindingDto;
  onStarted?: () => void;
  /** Báo cho danh sách biết vì sao chưa tạo lại được ảnh (null = dùng được). */
  onBlocked?: (reason: string | null) => void;
  /** Báo tranh đang dùng của cảnh, lúc mở và ngay khi có tranh mới. */
  onImages?: (images: SceneImages) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Tranh đang được thay (đã gửi yêu cầu tạo lại); null = không chờ gì. */
  const [replacing, setReplacing] = useState<number | null>(null);
  /** Đang tải tranh hiện tại lần đầu: tranh hiện phía trên vẫn là tranh bị đánh dấu. */
  const [comparing, setComparing] = useState(false);
  const [outcome, setOutcome] = useState<'waiting' | 'done' | 'stopped'>('waiting');
  const [options, setOptions] = useState<FindingImageOptionsDto | null>(null);
  const [urls, setUrls] = useState<Urls>({});
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  // Hỏi trước khi mở để làm mờ nút; hỏi lỗi thì vẫn cho bấm, phần chọn ảnh sẽ báo lỗi và cho tải lại.
  const [gate, setGate] = useState<{ checked: boolean; blockedReason: string | null }>({ checked: false, blockedReason: null });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const check = async () => {
      const r = await creatorPublicationService.findingImageOptions(storyId, finding.id, signal);
      if (signal.aborted) return;
      const blockedReason = r.success && r.data && !r.data.eligible ? r.data.blockedReason ?? 'UNKNOWN' : null;
      setGate({ checked: true, blockedReason });
      onBlocked?.(blockedReason);
      if (blockedReason && NO_SAME_SCENE.includes(blockedReason)) return;
      if (replacing === null) setComparing(true);
      const pack = (await aiStoryCreationService.getMediaPackage(storyId, signal)).data;
      if (signal.aborted) return;
      setComparing(false);
      const current = currentSceneImages(finding, pack);
      if (current) onImages?.(current);
      if (replacing === null) return;
      if (current && current.images.every(i => i.assetId !== replacing)) return setOutcome('done');
      const failed = pack?.replacements?.some(x => x.previousAssetId === replacing && ['Failed', 'ManualReview'].includes(x.status));
      if (failed || ++polls >= MAX_POLLS) return setOutcome('stopped');
      timer = setTimeout(() => void check(), POLL_MS);
    };
    void check();
    return () => { controller.abort(); clearTimeout(timer); };
    // onBlocked, onImages là hàm mới ở mỗi lần vẽ; chỉ hỏi lại khi đổi truyện, đổi mục lỗi hoặc vừa gửi tạo lại ảnh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyId, finding.id, replacing]);

  const load = async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setOpen(true);
    setOptions(null);
    setSelected(null);
    setError('');
    const result = await creatorPublicationService.findingImageOptions(storyId, finding.id, signal);
    if (signal.aborted) return;
    if (!result.success || !result.data) return setError(result.message || 'Không tải được ảnh.');
    const data = result.data;
    if (data.eligible) {
      const media = await aiStoryCreationService.getMediaPackage(storyId, signal);
      if (signal.aborted) return;
      const pack = media.data;
      if (!media.success || !pack) return setError(media.message || 'Không tải được gói media.');
      if (pack.storyVersionId !== data.storyVersionId || pack.packageRevision !== data.packageRevision ||
          pack.isConfirmed !== data.confirmed) return setError('Gói media đã thay đổi. Hãy tải lại danh sách ảnh.');
      const pictures = pack.scenes.flatMap(scene => scene.illustrations);
      const byAsset: Urls = {};
      for (const item of data.items) {
        const picture = pictures.find(p => p.beatId === item.beatId && p.assetId === item.assetId);
        if (picture?.url) byAsset[item.assetId] = picture.url;
      }
      if (!data.items.length || data.items.some(item => !byAsset[item.assetId]))
        return setError('Không tìm thấy đủ ảnh trong bản nháp. Hãy tải lại danh sách ảnh.');
      setUrls(byAsset);
      if (data.items.length === 1) setSelected(data.items[0].beatId);
    }
    setOptions(data);
  };

  const submit = async () => {
    if (busy || !options || selected == null) return;
    setBusy(true);
    try {
      const failure = await requestImageFix(storyId, finding.id, options, selected);
      if (failure) {
        setError(failure);
        setOptions(null);
        showToast(failure, 'err');
        return;
      }
      setOpen(false);
      setOutcome('waiting');
      setReplacing(options.items.find(item => item.beatId === selected)?.assetId ?? null);
      showToast('Đã gửi yêu cầu tạo lại ảnh.', 'ok');
      onStarted?.();
    } finally { setBusy(false); }
  };

  const close = () => {
    if (busy) return;
    pending.current?.abort();
    setOpen(false);
  };

  return (
    <div className="st-ai-fix">
      <ImageFixButton checked={gate.checked} blockedReason={gate.blockedReason} open={open} busy={busy} onClick={() => { if (open) close(); else void load(); }} />
      {comparing && <p className="sub" role="status">Tranh ở trên là tranh bị đánh dấu. Đang tải tranh hiện tại…</p>}
      {replacing !== null && outcome !== 'done' && (
        <p className="sub" role="status">
          {outcome === 'waiting' ? 'Đang tạo ảnh mới. Vẽ xong, ảnh sẽ tự hiện ở đây.' : 'Chưa có ảnh mới. Hãy đóng hộp này và xem cảnh ở bước 7 “Tranh & giọng đọc”.'}
        </p>
      )}
      {open && (
        <div className="st-image-pick" role="group" aria-label="Tạo lại ảnh theo ghi chú" onKeyDown={event => {
          if (event.key !== 'Escape') return;
          event.preventDefault(); // Escape chỉ đóng phần này, không đóng cả hộp.
          close();
        }}>
          {error ? (
            <div role="alert">{error} <button type="button" className="btn btn-s" onClick={() => void load()}>Tải lại</button></div>
          ) : options ? (
            <ImageChoices options={options} urls={urls} selected={selected} onSelect={setSelected}
              onSubmit={() => void submit()} busy={busy} />
          ) : <p role="status">Đang tải ảnh…</p>}
        </div>
      )}
    </div>
  );
}
