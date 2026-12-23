'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, Crop, Download, RefreshCw, RotateCcw, Sparkles, Upload } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import CoverCropper from '@/app/features/created/CoverCropper';
import { useMediaPackage } from '@/app/features/story-workflow/useMediaPackage';
import type { CoverCrop } from '@/app/lib/storyView';
import { showToast } from '@/app/lib/toast';
import SafeImage from "@/app/components/SafeImage";
import '@/app/styles/features/created/created.css';
import '@/app/styles/features/studio/media-assets.css';

/** Trạng thái từng tranh / đoạn âm thanh của backend: [tông pill, chữ]. */
const ASSET: Record<string, [string, string]> = {
  Queued: ['wait', 'Đang chờ'], Processing: ['wait', 'Đang tạo'], Ready: ['ok', 'Sẵn sàng'], Failed: ['flag', 'Bị lỗi'], Generated: ['ok', 'Đã tạo'], ManualReview: ['wait', 'Cần xem lại'],
  AwaitingSelection: ['wait', 'Chờ bạn chọn'],
};
const AssetPill = ({ status }: { status: string }) => { const [tone, label] = ASSET[status] ?? ['draft', status]; return <span className={`pill ${tone}`}>{label}</span>; };

/**
 * Giới hạn tệp Creator tải lên theo Backend: ảnh JPEG/PNG/WebP ≤ 10 MiB (Backend so loại tệp khai báo với nội dung thật), âm thanh MP3/WAV ≤ 25 MiB.
 * Ảnh luôn qua bước căn chỉnh rồi được vẽ lại thành JPEG/PNG/WebP ≤ 10 MiB, nên nhận mọi ảnh trình duyệt mở được và tệp gốc lớn hơn.
 */
const UPLOAD = {
  image: { accept: 'image/*', max: 40 * 1024 * 1024, label: 'ảnh tối đa 40 MB' },
  audio: { accept: '.mp3,.wav', max: 25 * 1024 * 1024, label: 'âm thanh MP3 hoặc WAV, tối đa 25 MB' },
} as const;
const IMAGE_MAX = 10 * 1024 * 1024;
/** Tranh truyện AI tạo theo 16:9 (Backend `ImageGeneration:AspectRatio`) và trang đọc của bé hiển thị khung 16:9. */
const SCENE_RATIO = 16 / 9;
/** Cạnh dài nhất của ảnh sau khi cắt: đủ nét cho trang đọc, giữ tệp dưới giới hạn. */
const MAX_EDGE = 2048;
type Kind = keyof typeof UPLOAD;
type Target = { kind: Kind; id: number; name: string };
/**
 * Tệp đang chờ tải lên. Ảnh: `src` để căn chỉnh, `crop` vùng đã chọn.
 * `sent` + `operationId`: tệp (đã căn chỉnh) đã gửi đi; khi lỗi, "Tải lên lại" gửi đúng tệp và mã đó, không phải chọn lại.
 */
type Pending = Target & { file: File; src?: string; crop: CoverCrop | null; sent?: File; sentSrc?: string; operationId?: string; error?: string };

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img); img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
  img.src = src;
});
const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Cắt ảnh theo vùng đã chọn (chưa chỉnh thì lấy vùng giữa lớn nhất đúng tỉ lệ), thu nhỏ nếu quá lớn rồi xuất lại.
 * Loại tệp lấy theo dữ liệu thật trình duyệt xuất ra, nên luôn khớp nội dung khi Backend kiểm tra.
 */
async function cropImage(file: File, src: string, crop: CoverCrop | null, ratio: number): Promise<File> {
  const img = await loadImage(src);
  const nw = img.naturalWidth, nh = img.naturalHeight, a = nw / nh;
  const mw = Math.min(1, ratio / a), mh = (mw * a) / ratio;
  const c = crop ?? { x: (1 - mw) / 2, y: (1 - mh) / 2, w: mw, h: mh };
  const sw = c.w * nw, sh = c.h * nh, scale = Math.min(1, MAX_EDGE / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale)); canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
  if (!keepAlpha) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, c.x * nw, c.y * nh, sw, sh, 0, 0, canvas.width, canvas.height);
  let blob = await toBlob(canvas, keepAlpha ? file.type : 'image/jpeg', 0.92);
  if (blob && blob.size > IMAGE_MAX) {
    // Ảnh PNG quá lớn: xuất JPEG (nền trắng) để vừa giới hạn.
    ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    blob = await toBlob(canvas, 'image/jpeg', 0.85);
  }
  if (!blob || !['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw new Error('IMAGE_ENCODE_FAILED');
  if (blob.size > IMAGE_MAX) throw new Error('IMAGE_TOO_LARGE');
  const ext = blob.type === 'image/png' ? '.png' : blob.type === 'image/webp' ? '.webp' : '.jpg';
  return new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'tranh'}${ext}`, { type: blob.type });
}

/**
 * Xem, tạo lại từng tranh / đoạn giọng đọc và xác nhận gói media.
 * `autoOpen`: mở sẵn và tự tải gói (khi đang chờ người dùng xác nhận); không cần bấm tải.
 * `showConfirmation`: tắt khi màn cha đã có nút xác nhận gói riêng.
 * `selectable`: Creator chọn chế độ tự chọn media; tranh / đoạn đang chờ chọn có nút Tải lên và AI tạo.
 */
export default function MediaAssets({ storyId, versionId, onChanged, disabled = false, autoOpen = false, showConfirmation = true, selectable = false }: {
  storyId: number; versionId?: number | null; onChanged: () => void; disabled?: boolean; autoOpen?: boolean; showConfirmation?: boolean; selectable?: boolean;
}) {
  const { pack, busy, note, reviewed, setReviewed, uncertain, load, regenerate, confirm, keepCurrent, choose, limits } = useMediaPackage({storyId,versionId,onChanged,disabled});
  const noImageLeft = limits.images?.remaining === 0;
  const noAudioLeft = limits.audio?.remaining === 0;
  // Mở sẵn thì tự tải gói khi chưa có (kể cả sau mỗi lần chọn / tạo lại); có lỗi thì dừng, chờ người dùng bấm tải lại.
  useEffect(() => { if (autoOpen && !pack && !busy && !note) void load(); }, [autoOpen, pack, busy, note, load]);
  // Tệp đang chờ khai báo nguồn / quyền trước khi tải lên; khai báo giữ lại cho các lần tải sau.
  const [upload, setUpload] = useState<Pending | null>(null);
  // Giải phóng ảnh xem trước khi đóng hộp thoại hoặc chọn ảnh khác.
  useEffect(() => () => { if (upload?.src) URL.revokeObjectURL(upload.src); }, [upload?.src]);
  useEffect(() => () => { if (upload?.sentSrc) URL.revokeObjectURL(upload.sentSrc); }, [upload?.sentSrc]);
  const [decl, setDecl] = useState({ sourceDeclaration: 'Tự sáng tác', rightsDeclaration: 'Tôi có quyền sử dụng tệp này' });
  const fileRef = useRef<HTMLInputElement>(null);
  const pickFor = useRef<Target | null>(null);
  const pick = (t: Target) => { pickFor.current = t; if (fileRef.current) { fileRef.current.accept = UPLOAD[t.kind].accept; fileRef.current.click(); } };
  const onFile = (file: File | undefined) => {
    const t = pickFor.current;
    if (!file || !t) return;
    if (file.size > UPLOAD[t.kind].max) { showToast(`Tệp quá lớn. Chỉ nhận ${UPLOAD[t.kind].label}.`, 'err'); return; }
    if (t.kind === 'image' && file.type && !file.type.startsWith('image/')) { showToast('Tệp này không phải ảnh. Hãy chọn ảnh JPEG, PNG hoặc WebP.', 'err'); return; }
    setUpload({ ...t, file, crop: null, src: t.kind === 'image' ? URL.createObjectURL(file) : undefined });
  };
  const runChoose = async (t: Target, file: File | null) => {
    const r = await choose(t.kind, t.id, file, file ? decl : undefined);
    if (r.ok) void load(); else if (r.message) showToast(r.message, 'err');
  };
  /** Tải lên lần đầu: căn chỉnh ảnh thành tệp mới. Đã gửi mà lỗi: gửi lại đúng tệp và mã lệnh cũ. */
  const send = async (p: Pending) => {
    let sent = p.sent, sentSrc = p.sentSrc;
    if (!sent) {
      if (p.kind !== 'image' || !p.src) sent = p.file;
      else {
        try { sent = await cropImage(p.file, p.src, p.crop, SCENE_RATIO); sentSrc = URL.createObjectURL(sent); }
        catch (e) {
          setUpload({ ...p, error: e instanceof Error && e.message === 'IMAGE_TOO_LARGE' ? 'Ảnh sau khi căn chỉnh vẫn lớn hơn 10 MB. Hãy phóng to vùng chọn hoặc chọn ảnh nhỏ hơn.' : 'Không đọc được ảnh này. Hãy chọn ảnh JPEG, PNG hoặc WebP khác.' });
          return;
        }
      }
    }
    const operationId = p.operationId ?? crypto.randomUUID();
    const next = { ...p, sent, sentSrc, operationId, error: undefined };
    setUpload(next);
    const r = await choose(p.kind, p.id, sent, decl, operationId);
    if (r.ok) { setUpload(null); void load(); return; }
    setUpload({ ...next, error: r.message || 'Chưa tải được tệp lên.' });
  };
  const waiting = (status: string) => selectable && status === 'AwaitingSelection';
  /** Hai nút chọn nguồn cho một tranh / đoạn đang chờ chọn. */
  const choice = (t: Target) => <span className="ma-choose">
    <button className="btn btn-s" disabled={busy || disabled || uncertain} onClick={() => pick(t)}><Upload className="ic" />Tải lên</button>
    <button className="btn btn-g" disabled={busy || disabled || uncertain} onClick={() => void runChoose(t, null)}><Sparkles className="ic" />AI tạo</button>
  </span>;

  const images = pack?.scenes.reduce((n, s) => n + s.illustrations.length, 0) ?? 0;
  const audios = pack?.scenes.reduce((n, s) => n + (s.audio?.length ?? 0), 0) ?? 0;
  return <details className="ma" {...(autoOpen ? { open: true } : {})}><summary>Ảnh và âm thanh thực tế</summary>
    <div className="ma-bar">
      {pack
        ? <span className="sub grow">{pack.scenes.length} cảnh · {images} tranh · {audios} đoạn âm thanh</span>
        : <span className="sub grow">{busy ? 'Đang tải gói media…' : 'Chưa tải gói media.'}</span>}
      {pack
        ? <button className="btn btn-g icon-only" aria-label="Tải lại gói media" title="Tải lại gói media" disabled={busy} onClick={() => void load()}><RefreshCw className="ic" /></button>
        : !busy && <button className="btn btn-s" onClick={() => void load()}><Download className="ic" />Tải gói media</button>}
    </div>
    {note && <p className="notice" role="status">{note}</p>}
    {(limits.images || limits.audio) && <p className="sub">Còn tạo lại miễn phí: {limits.images ? `${limits.images.remaining}/${limits.images.limit} tranh` : "—"}, {limits.audio ? `${limits.audio.remaining}/${limits.audio.limit} lần giọng đọc` : "—"}.</p>}
    {uncertain && <p className="notice warn" role="status">Chưa rõ kết quả thao tác. Tải lại gói và đồng bộ trạng thái trước khi gửi lệnh mới.</p>}
    {selectable && pack?.isAwaitingSelection && <p className="notice warn ma-select-hint">Còn tranh hoặc đoạn giọng đọc chưa chọn nguồn. Với mỗi phần, bấm <b>Tải lên</b> để dùng tệp của bạn hoặc <b>AI tạo</b>.</p>}
    {pack?.scenes.map(s => <article className="ma-scene" key={s.sceneId}>
      <b className="ma-title">Cảnh {s.sceneIndex + 1}</b>
      <p className="ma-text">{s.text}</p>
      <div className="ma-grid">
        {s.illustrations.map((i, n) => <figure className="ma-item" key={i.beatId}>
          {/* Signed storage URLs are returned by the API. */}
          {i.url && i.status === 'Ready' ? <SafeImage loading="lazy" src={i.url} alt={i.visualFocus} title={i.visualFocus} /> : <div className="ma-empty">{waiting(i.status) ? i.visualFocus || 'Chưa chọn tranh' : 'Tranh chưa sẵn sàng'}</div>}
          <figcaption><span>Tranh {n + 1}</span><AssetPill status={i.status} />{i.source === 'UserUpload' && <span className="pill">Tự tải lên</span>}
            {waiting(i.status) ? choice({ kind: 'image', id: i.beatId, name: `Tranh ${n + 1} · cảnh ${s.sceneIndex + 1}` })
              : <button className="btn btn-g icon-only" aria-label={`Tạo lại tranh ${n + 1}`} title={limits.images ? `Tạo lại tranh (còn ${limits.images.remaining}/${limits.images.limit} tranh miễn phí)` : "Tạo lại tranh"} disabled={busy || disabled || uncertain || noImageLeft} onClick={() => void regenerate('illustration', i.beatId)}><RefreshCw className="ic" /></button>}</figcaption>
        </figure>)}
      </div>
      {s.audio?.map(a => <div className="ma-audio" key={a.segmentId}>
        <span>Giọng đọc đoạn {a.segmentOrder + 1}</span><AssetPill status={a.status} />{a.source === 'UserUpload' && <span className="pill">Tự tải lên</span>}
        {a.url && a.status === 'Ready' && <audio controls preload="none" src={a.url} aria-label={`Nghe đoạn ${a.segmentOrder + 1}`} />}
        {waiting(a.status) ? choice({ kind: 'audio', id: a.segmentId, name: `Giọng đọc đoạn ${a.segmentOrder + 1} · cảnh ${s.sceneIndex + 1}` })
          : <button className="btn btn-g icon-only" aria-label={`Tạo lại giọng đoạn ${a.segmentOrder + 1}`} title={limits.audio ? `Tạo lại giọng đọc (còn ${limits.audio.remaining}/${limits.audio.limit} lần miễn phí)` : "Tạo lại giọng đọc"} disabled={busy || disabled || uncertain || noAudioLeft} onClick={() => void regenerate('audio', a.segmentId)}><RefreshCw className="ic" /></button>}
      </div>)}
    </article>)}
    {pack?.replacements?.filter(r=>['Failed','ManualReview'].includes(r.status)).map(r=><div className="notice" role="status" key={r.candidateAssetId}><p>Bản tạo lại {r.type === 'Illustration' ? 'tranh' : 'âm thanh'} chưa đạt yêu cầu.</p><button className="btn btn-s" disabled={busy||disabled||uncertain} onClick={()=>void keepCurrent(r.candidateAssetId)}>Giữ bản cũ</button></div>)}
    {showConfirmation && pack?.isAwaitingConfirmation && <div className="ma-confirm"><label className="row"><input type="checkbox" checked={reviewed} disabled={busy || disabled || uncertain} onChange={e => setReviewed(e.target.checked)} />Tôi đã xem tranh và nghe các đoạn âm thanh của gói này</label>
      <button className="btn btn-ok" disabled={busy || disabled || uncertain || !reviewed} onClick={() => void confirm()}><Check className="ic" />Xác nhận media</button>
    </div>}
    {pack?.isConfirmed && <p className="ma-done"><Check className="ic" aria-hidden />Đã xác nhận gói media</p>}
    <input ref={fileRef} type="file" hidden aria-label="Chọn tệp media" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
    {upload && <Dialog title={`Tải lên: ${upload.name}`} wide={upload.kind === 'image'} onClose={() => { if (!busy) setUpload(null); }} closeOnBackdrop={!busy}>
      <div className="st-form">
        <p className="notice">Tệp <b>{upload.file.name}</b> được kiểm tra an toàn{upload.kind === 'image' ? ' và độ khớp với nội dung cảnh' : ''} trước khi dùng. Kiểm duyệt viên sẽ nghe lại mọi giọng đọc bạn tải lên.</p>
        {upload.kind === 'image' && upload.src && (upload.sent
          ? <figure className="ma-crop-result">
              {/* Ảnh vừa căn chỉnh là blob cục bộ, không đi qua trình tối ưu ảnh của Next. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={upload.sentSrc} alt="Ảnh đã căn chỉnh sẽ được tải lên" />
              <figcaption className="sub">Ảnh đã căn chỉnh. Bấm <b>Tải lên lại</b> để gửi lại đúng ảnh này.</figcaption>
            </figure>
          : <div className="ma-crop">
              <span className="lbl">Căn chỉnh ảnh theo khung tranh 16:9: kéo khung tới phần muốn giữ, kéo thanh để phóng to.</span>
              <CoverCropper key={upload.src} src={upload.src} value={upload.crop} ratio={SCENE_RATIO} alt="Ảnh bạn chọn" label="Vùng ảnh dùng làm tranh"
                onChange={(crop) => setUpload((u) => u && { ...u, crop })}
                onBroken={() => setUpload((u) => u && { ...u, src: undefined, error: 'Không đọc được ảnh này. Hãy chọn ảnh JPEG, PNG hoặc WebP khác.' })} />
            </div>)}
        <label className="field"><span className="lbl">Nguồn của tệp</span><input className="inp" maxLength={2000} disabled={!!upload.sent} value={decl.sourceDeclaration} onChange={(e) => setDecl({ ...decl, sourceDeclaration: e.target.value })} /></label>
        <label className="field"><span className="lbl">Cam kết quyền sử dụng</span><input className="inp" maxLength={2000} disabled={!!upload.sent} value={decl.rightsDeclaration} onChange={(e) => setDecl({ ...decl, rightsDeclaration: e.target.value })} /></label>
        {upload.error && <p className="notice err" role="alert">{upload.error}</p>}
        <div className="row"><button className="btn btn-g" disabled={busy} onClick={() => setUpload(null)}>Huỷ</button>
          {upload.sent && upload.kind === 'image' && <button className="btn btn-s" disabled={busy} onClick={() => setUpload({ ...upload, sent: undefined, sentSrc: undefined, operationId: undefined, error: undefined })}><Crop className="ic" />Căn chỉnh lại</button>}
          <span className="grow" />
          {upload.sent
            ? <button className="btn btn-p" disabled={busy} onClick={() => void send(upload)}><RotateCcw className="ic" />{busy ? 'Đang tải lên…' : 'Tải lên lại'}</button>
            : <button className="btn btn-p" disabled={busy || (upload.kind === 'image' && !upload.src) || !decl.sourceDeclaration.trim() || !decl.rightsDeclaration.trim()} onClick={() => void send(upload)}><Upload className="ic" />{busy ? 'Đang tải lên…' : 'Tải lên'}</button>}</div>
      </div>
    </Dialog>}
  </details>;
}
