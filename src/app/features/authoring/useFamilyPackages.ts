'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { showToast } from '@/app/lib/toast';
import { parentPackageService as svc, type ParentPackage, type ParentPackagePreview } from '@/app/services/parentPackageService';
import { runningBannerText } from './packageAssessment';

/** Nhịp hỏi danh sách khi còn gói đang chạy; lỗi tạm thời thì giãn gấp đôi tới mức tối đa. */
const POLL_MS = 3_000;
const POLL_MAX_MS = 30_000;
/** Khoảng cách ít nhất giữa hai lần tải bản xem trước của một gói, và số lần tự thử lại liên tiếp khi lỗi. */
const PREVIEW_GAP_MS = 5_000;
const PREVIEW_RETRIES = 3;

const hidden = () => document.visibilityState === 'hidden';
/** Mất mạng hoặc máy chủ lỗi: tự thử lại. Lỗi quyền, phiên, không tìm thấy thì dừng. */
const isTransient = (status: number | undefined) => !status || status >= 500;

/** Gói đang dùng của mỗi bé: bản (revision) mới nhất. */
export function latestByChild(list: ParentPackage[]) {
  const map = new Map<number, ParentPackage>();
  for (const p of list) { const cur = map.get(p.childProfileId); if (!cur || p.revision > cur.revision || (p.revision === cur.revision && p.packageId > cur.packageId)) map.set(p.childProfileId, p); }
  return [...map.values()].sort((a, b) => a.childProfileId - b.childProfileId);
}

/**
 * Danh sách gói của truyện. Component gọi `reload()` để tải lần đầu và sau mỗi lệnh; hook tự hỏi lại khi còn gói đang chạy
 * và tab đang hiện, mỗi lúc một request.
 */
export function usePackageList(storyId: number) {
  const [loaded, setLoaded] = useState<{ storyId: number; list: ParentPackage[] } | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Tăng sau mỗi lượt xong để hẹn lượt kế tiếp, kể cả khi lỗi và danh sách không đổi.
  const [round, setRound] = useState(0);
  const latest = useRef(0);
  const loading = useRef(false);
  const failures = useRef(0);
  const stopped = useRef(false);

  const load = useCallback(async (manual: boolean) => {
    const id = ++latest.current;
    loading.current = true;
    const r = await svc.list(storyId);
    // Đã có lượt mới hơn, đổi truyện hoặc rời màn.
    if (id !== latest.current) return;
    loading.current = false;
    const transient = !r.success && isTransient(r.status);
    failures.current = transient ? failures.current + 1 : 0;
    stopped.current = !r.success && !transient;
    if (r.success) setLoaded({ storyId, list: r.data ?? [] });
    else {
      if (manual) setLoaded((cur) => (cur?.storyId === storyId ? cur : { storyId, list: [] }));
      if (manual || !transient) showToast(r.message, 'err');
    }
    setRetrying(transient);
    setRound((n) => n + 1);
  }, [storyId]);
  const reload = useCallback(() => load(true), [load]);

  useEffect(() => () => { latest.current += 1; loading.current = false; failures.current = 0; stopped.current = false; }, [storyId]);

  const list = loaded?.storyId === storyId ? loaded.list : null;
  const running = useMemo(() => runningBannerText(latestByChild(list ?? [])) !== null, [list]);
  useEffect(() => {
    if (!running) return;
    const poll = () => { if (!loading.current && !stopped.current && !hidden()) void load(false); };
    const delay = Math.min(POLL_MS * 2 ** Math.max(0, failures.current - 1), POLL_MAX_MS);
    const timer = window.setTimeout(poll, delay);
    const onVisibility = () => { window.clearTimeout(timer); poll(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [running, round, load]);

  return { list, retrying: running && retrying, reload };
}

/** Khoá đổi khi nội dung bản xem trước có thể đã đổi. Cần cả các số đếm vì worker lưu từng phần học liệu mà không đổi `packageToken`. */
export function packageContentKey(p: ParentPackage) {
  const parts = Object.entries(p.componentStatus ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([p.packageId, p.packageToken, p.status, parts, p.vocabularyCount, p.quizCount, p.listeningCount, p.mediaRevision ?? '']);
}

type PreviewResult = Awaited<ReturnType<typeof svc.preview>>;

/** Bộ tải bản xem trước của một gói: mỗi lúc một request, cách nhau ít nhất 5 giây, tự thử lại khi lỗi. */
function createPreviewLoader(fetchPreview: () => Promise<PreviewResult>, onResult: (r: PreviewResult) => void) {
  let wanted: string | null = null;
  let tried: string | null = null;
  let startedAt = -Infinity;
  let failures = 0;
  let loading = false;
  let forced = false;
  let disposed = false;
  let timer: number | undefined;

  const start = async () => {
    window.clearTimeout(timer);
    loading = true;
    forced = false;
    startedAt = Date.now();
    tried = wanted;
    const r = await fetchPreview();
    if (disposed) return;
    loading = false;
    failures = r.success && r.data ? 0 : failures + 1;
    onResult(r);
    if (forced) await start(); else next();
  };
  const next = () => {
    window.clearTimeout(timer);
    if (disposed || loading) return;
    const changed = wanted !== tried;
    const retry = failures > 0 && failures <= PREVIEW_RETRIES;
    if (!changed && (!retry || hidden())) return;
    const wait = startedAt + PREVIEW_GAP_MS - Date.now();
    if (wait > 0) { timer = window.setTimeout(next, wait); return; }
    if (changed) failures = 0;
    void start();
  };
  return {
    /** Nhận gói mới nhất từ danh sách; đã hết lượt tự thử thì mỗi lần danh sách được tải lại cho thử thêm một lần. */
    update(key: string) {
      wanted = key;
      if (failures > PREVIEW_RETRIES) failures = PREVIEW_RETRIES;
      next();
    },
    async refresh() {
      if (loading) { forced = true; return; }
      failures = 0;
      await start();
    },
    resume: next,
    dispose() { disposed = true; window.clearTimeout(timer); },
  };
}

/** Bản xem trước của gói; chỉ tải lại khi `pkg` lấy từ danh sách cho thấy nội dung đã đổi. */
export function usePackagePreview(storyId: number, pkg: ParentPackage) {
  const { packageId } = pkg;
  const [state, setState] = useState<{ packageId: number; data: ParentPackagePreview | null; error: string } | null>(null);
  const loader = useRef<ReturnType<typeof createPreviewLoader> | null>(null);
  useEffect(() => {
    const current = createPreviewLoader(() => svc.preview(storyId, packageId), (r) => setState((prev) => {
      if (r.success && r.data) return { packageId, data: r.data, error: '' };
      return { packageId, data: prev?.packageId === packageId ? prev.data : null, error: r.message };
    }));
    loader.current = current;
    const onVisibility = () => { if (!hidden()) current.resume(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { current.dispose(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [storyId, packageId]);
  // Chạy sau effect tạo bộ tải ở trên, mỗi khi danh sách trả về gói mới.
  useEffect(() => { loader.current?.update(packageContentKey(pkg)); }, [storyId, pkg]);

  const refresh = useCallback(async () => { await loader.current?.refresh(); }, []);
  const mine = state?.packageId === packageId ? state : null;
  return { data: mine?.data ?? null, error: mine?.error ?? '', refresh };
}
