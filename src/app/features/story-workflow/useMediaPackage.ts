'use client';
import { confirmDialog } from "@/app/lib/confirm";
import { useCallback, useEffect, useRef, useState } from 'react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type { RegenerationCounter, StoryMediaPackage } from '@/app/types/aiStory';
import { mediaMutationSnapshot } from '@/app/features/story-workflow/mediaPackage';
import { regenerationMessage } from '@/app/lib/storyRules';

/** `source`: gói media mà màn hình đã có sẵn (vd. bản xem trước của Studio); truyền vào thì tạo lại / giữ bản cũ dùng luôn gói đó, không cần bấm tải riêng. */
export function useMediaPackage({ storyId, versionId, onChanged, disabled = false, source = null }: {
  storyId: number; versionId?: number | null; onChanged: () => void; disabled?: boolean; source?: StoryMediaPackage | null;
}) {
  const [loadedPack, setPack] = useState<StoryMediaPackage | null>(null);
  /** Số lần tạo lại tranh / giọng đọc còn lại (Luồng 2, 3); null khi backend chưa trả. */
  const [limits, setLimits] = useState<{ images: RegenerationCounter | null; audio: RegenerationCounter | null }>({ images: null, audio: null });
  const loadLimits = useCallback(async () => {
    const r = await api.getMediaProgress(storyId);
    if (r.success && r.data) setLimits({ images: r.data.imageRegeneration ?? null, audio: r.data.audioRegeneration ?? null });
  }, [storyId]);
  const pack = source ?? loadedPack;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const scope = useRef(Symbol());
  const lock = useRef(false);
  useEffect(() => {
    scope.current = Symbol(); lock.current = false;
    setPack(null); setReviewed(false); setBusy(false); setUncertain(false);
    return () => { scope.current = Symbol(); };
  }, [storyId, versionId]);
  const load = useCallback(async () => {
    if (lock.current) return;
    const run = scope.current; lock.current = true; setBusy(true); setPack(null); setReviewed(false);
    const r = await api.getMediaPackage(storyId);
    if (run !== scope.current) return;
    lock.current = false; setBusy(false);
    if (r.success && r.data && r.data.storyId === storyId && mediaMutationSnapshot(r.data, versionId)) {
      setPack(r.data); setUncertain(false); setNote('');
      void loadLimits();
    } else setNote(r.message || 'Gói media không còn khớp phiên bản. Hãy đồng bộ trạng thái.');
  }, [storyId, versionId, loadLimits]);
  const regenerate = async (kind: 'illustration' | 'audio', assetId: number, narrationPreview = false) => {
    if (lock.current || disabled || uncertain || !pack) return;
    const body = mediaMutationSnapshot(pack, versionId);
    const run = scope.current;
    if (!body || !await confirmDialog(narrationPreview
      ? 'Tạo bản kể diễn cảm để nghe thử trước khi xác nhận gói media?'
      : 'Tạo lại mục này sẽ cần xác nhận lại toàn bộ gói media. Tiếp tục?')) return;
    if (run !== scope.current || lock.current) return;
    lock.current = true; setBusy(true); setReviewed(false);
    const command = {...body,operationId:crypto.randomUUID(),...(narrationPreview ? { narrationPreview: true } : {})};
    const r = kind === 'audio' ? await api.regenerateAudio(storyId, assetId, command) : await api.regenerateIllustration(storyId, assetId, command);
    if (run !== scope.current) return;
    lock.current = false; setBusy(false); setPack(null);
    setUncertain(r.status === 0 || (r.status ?? 0) >= 500);
    setNote(r.success ? 'Đã đưa vào hàng đợi. Theo dõi trạng thái rồi tải gói mới để xem và xác nhận.' : regenerationMessage(r.message));
    onChanged();
  };
  const confirm = async () => {
    if (lock.current || disabled || uncertain || !reviewed || !pack?.isAwaitingConfirmation || !pack.isGenerated) return;
    const body = mediaMutationSnapshot(pack, versionId);
    if (!body || body.packageRevision <= 0) return;
    const run = scope.current; lock.current = true; setBusy(true);
    const r = await api.confirmMedia(storyId, { storyVersionId:body.storyVersionId, packageRevision:body.packageRevision });
    if (run !== scope.current) return;
    lock.current = false; setBusy(false); setPack(null); setReviewed(false);
    setUncertain(r.status === 0 || (r.status ?? 0) >= 500);
    setNote(r.success && r.data?.isReady && r.data.isConfirmed && r.data.approvedStoryVersionId === body.storyVersionId && r.data.packageRevision === body.packageRevision ? 'Đã xác nhận tranh và giọng đọc của phiên bản này.' : r.message || 'Hãy tải lại gói và kiểm tra trạng thái xác nhận.');
    onChanged();
  };
  const keepCurrent = async (candidateAssetId:number) => {
    if(lock.current || disabled || uncertain || !pack)return;
    const snapshot=mediaMutationSnapshot(pack,versionId);
    const candidate=pack.replacements?.find(r=>r.candidateAssetId===candidateAssetId);
    const preview=candidate?.status==='Applied' && !pack.isConfirmed &&
      pack.scenes.some(scene=>scene.audio?.some(audio=>audio.assetId===candidateAssetId && audio.isNarrationPreview));
    const failed=candidate && ['Failed','ManualReview'].includes(candidate.status);
    const run=scope.current;
    if(!snapshot || snapshot.packageRevision<1 || (!preview && !failed) || !await confirmDialog(preview
      ? 'Khôi phục giọng đọc trước đó và bỏ bản kể thử?'
      : 'Giữ media trước đó và bỏ bản tạo lại bị lỗi?'))return;
    if(run!==scope.current || lock.current)return;
    lock.current=true;setBusy(true);setReviewed(false);
    const r=await api.keepCurrentMedia(storyId,candidateAssetId,{storyVersionId:snapshot.storyVersionId,packageRevision:snapshot.packageRevision,operationId:crypto.randomUUID()});
    if(run!==scope.current)return;
    lock.current=false;setBusy(false);setPack(null);
    setUncertain(r.status===0 || (r.status ?? 0)>=500);
    setNote(r.success?'Đã giữ media trước đó. Tải lại gói để kiểm tra và xác nhận.':r.message);
    onChanged();
  };
  /**
   * Creator chế độ tự chọn: tải tệp lên (có `file`) hoặc nhờ AI tạo cho một tranh / đoạn đang chờ chọn.
   * `operationId`: gửi lại đúng lệnh trước (cùng tệp, cùng mã) sau khi lỗi; server tự nhận ra nếu lần trước đã ghi,
   * nên được phép gửi lại cả khi chưa rõ kết quả lần trước.
   */
  const choose = async (kind: 'image' | 'audio', targetId: number, file: File | null, decl?: { sourceDeclaration: string; rightsDeclaration: string }, operationId?: string): Promise<{ ok: boolean; message: string }> => {
    const stop = { ok: false, message: '' };
    if (lock.current || disabled || (uncertain && !operationId) || !pack) return stop;
    const body = mediaMutationSnapshot(pack, versionId);
    if (!body) return stop;
    const run = scope.current; lock.current = true; setBusy(true);
    const command = { ...body, operationId: operationId ?? crypto.randomUUID() };
    const r = file && decl
      ? await creatorPublicationService.uploadMedia(storyId, kind, targetId, file, command, decl)
      : await creatorPublicationService.generateMedia(storyId, kind, targetId, command);
    if (run !== scope.current) return stop;
    lock.current = false; setBusy(false);
    setUncertain(r.status === 0 || (r.status ?? 0) >= 500);
    setNote(r.success ? (file ? 'Đã tải lên, đang kiểm tra tệp. Trang tự cập nhật khi xong.' : 'Đã nhờ AI tạo. Trang tự cập nhật khi xong.') : r.message);
    if (r.success) { setPack(null); onChanged(); }
    return { ok: r.success, message: r.success ? '' : r.message || (file ? 'Chưa tải được tệp lên.' : 'Chưa nhờ AI tạo được.') };
  };
  return { pack, busy, note, reviewed, setReviewed, uncertain, load, regenerate, confirm, keepCurrent, choose, limits };
}
