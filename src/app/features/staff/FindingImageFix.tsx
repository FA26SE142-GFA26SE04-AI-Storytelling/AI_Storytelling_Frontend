"use client";

import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import SafeImage from '@/app/components/SafeImage';
import { showToast } from '@/app/lib/toast';
import { aiStoryCreationService } from '@/app/services/aiStoryCreationService';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type { FindingImageOptionsDto, ModerationFindingDto } from '@/app/types/backendContracts';

export const imageFixBlockedMessage = (code: string | null): string => ({
  AI_FIX_REVISION_REQUIRED: 'Hãy bấm "Tạo bản chỉnh sửa" trước khi tạo lại ảnh.',
  AI_FIX_MEDIA_NOT_READY: 'Hãy chuẩn bị và duyệt media cho bản sửa trước khi tạo lại ảnh.',
  AI_FIX_TARGET_CHANGED: 'Cảnh này đã thay đổi so với bản được yêu cầu sửa. Hãy tạo lại ảnh thủ công.',
  AI_FIX_ATTEMPTS_EXHAUSTED: 'Đã dùng hết lượt tạo lại ảnh cho mục này. Hãy thay ảnh thủ công.',
} as Record<string, string>)[code ?? ''] ?? 'Chưa thể tạo lại ảnh lúc này.';

export const imageAttemptsLabel = (used: number, max: number): string => `Còn ${Math.max(max - used, 0)}/${max} lần`;

type Urls = Record<number, string>;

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

export default function FindingImageFixCard({ storyId, finding, onStarted }: {
  storyId: number;
  finding: ModerationFindingDto;
  onStarted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [options, setOptions] = useState<FindingImageOptionsDto | null>(null);
  const [urls, setUrls] = useState<Urls>({});
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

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
      setStarted(true);
      showToast('Đã gửi yêu cầu. Mở bước duyệt media để xem và chọn ảnh mới.', 'ok');
      onStarted?.();
    } finally { setBusy(false); }
  };

  return (
    <div className="st-ai-fix">
      <button type="button" className="btn btn-s" onClick={() => void load()}>
        <ImagePlus className="ic" />Tạo lại ảnh theo ghi chú
      </button>
      {started && <p className="sub" role="status">Đã gửi yêu cầu. Hãy mở bước duyệt media để xem và xác nhận ảnh mới trước khi phản hồi.</p>}
      {open && (
        <Dialog title="Tạo lại ảnh theo ghi chú" className="st-dlg" onClose={() => {
          if (!busy) { pending.current?.abort(); setOpen(false); }
        }}>
          <p className="mod-pre"><b>Ghi chú kiểm duyệt</b> {finding.note}</p>
          {error ? (
            <div role="alert">{error} <button type="button" className="btn btn-s" onClick={() => void load()}>Tải lại</button></div>
          ) : options ? (
            <ImageChoices options={options} urls={urls} selected={selected} onSelect={setSelected}
              onSubmit={() => void submit()} busy={busy} />
          ) : <p role="status">Đang tải ảnh…</p>}
        </Dialog>
      )}
    </div>
  );
}
