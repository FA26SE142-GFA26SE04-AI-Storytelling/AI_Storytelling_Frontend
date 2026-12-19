'use client';

import { useEffect, useState } from 'react';
import { authService } from '@/app/services/authService';
import { childAccessService } from '@/app/services/childAccessService';
import { API_BASE_URL } from '@/app/services/apiConfig';

/** Regex khớp route asset của phiên bé */
const CHILD_ASSET_RE = /^\/api\/v1\/child\/manual-stories\/\d+\/assets\/\d+$/;

/** Regex khớp route asset của phiên phụ huynh */
const PARENT_ASSET_RE = /^\/api\/v1\/parent\/stories\/\d+\/packages\/\d+\/assets\/\d+$/;

/**
 * Kiểm tra xem URL có phải là media cần xác thực qua Bearer token không.
 * Hỗ trợ cả đường dẫn tương đối lẫn tuyệt đối.
 */
export function isAuthedMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const { pathname } = new URL(url, 'http://x');
    return CHILD_ASSET_RE.test(pathname) || PARENT_ASSET_RE.test(pathname);
  } catch {
    return false;
  }
}

/** Trạng thái nội bộ của hook, gắn với key = `${url}|${token ?? ''}|${attempt}` */
interface MediaState {
  key: string;
  blobUrl: string | null;
  failed: boolean;
}

/** Tải media cần token theo token tự chọn (bé hoặc phụ huynh) và trả Blob URL; lỗi thì null. */
async function fetchBlobUrl(url: string): Promise<string | null> {
  const isChild = new URL(url, 'http://x').pathname.includes('/api/v1/child/');
  // Route bé BẮT BUỘC truyền chuỗi (kể cả rỗng) để không rơi vào nhánh làm mới token phụ huynh.
  const tokenToUse = isChild ? childAccessService.readSession()?.accessToken ?? '' : undefined;
  const absolute = new URL(url, new URL(API_BASE_URL).origin).toString();
  const res = await authService.authenticatedFetch(absolute, { cache: 'no-store' }, tokenToUse);
  if (!res.ok) return null;
  return URL.createObjectURL(await res.blob());
}

/**
 * Bộ nhớ chung cho media cần token (không truyền token riêng): tải sẵn trang sau rồi trang sau dùng lại, không tải lần hai.
 * `refs` = số component đang hiện; chỉ thu hồi Blob URL của mục không ai dùng khi vượt giới hạn.
 */
const shared = new Map<string, { p: Promise<string | null>; refs: number }>();
const SHARED_LIMIT = 24;

function sharedEntry(url: string) {
  let entry = shared.get(url);
  if (!entry) {
    const p = fetchBlobUrl(url).catch(() => null);
    const made = { p, refs: 0 };
    // Lỗi thì bỏ khỏi bộ nhớ để lần hiện sau thử tải lại.
    void p.then((blob) => { if (!blob && shared.get(url) === made) shared.delete(url); });
    shared.set(url, made);
    entry = made;
  }
  return entry;
}

function trimShared() {
  for (const [url, entry] of shared) {
    if (shared.size <= SHARED_LIMIT) break;
    if (entry.refs > 0) continue;
    shared.delete(url);
    void entry.p.then((blob) => { if (blob) URL.revokeObjectURL(blob); });
  }
}

/**
 * Tải sẵn media (tranh, giọng đọc) để khi hiện không phải chờ: URL cần token vào bộ nhớ chung, URL thường nhờ cache trình duyệt.
 * Trả phần tử đang tải (URL thường) để nơi gọi giữ lại, tránh trình duyệt huỷ tải giữa chừng.
 */
export function prefetchMedia(
  url: string | null | undefined,
  kind: 'image' | 'audio' = 'image',
): HTMLImageElement | HTMLAudioElement | null {
  if (!url) return null;
  if (isAuthedMediaUrl(url)) { sharedEntry(url); trimShared(); return null; }
  if (kind === 'image') { const im = new Image(); im.src = url; return im; }
  const au = new Audio(); au.preload = 'auto'; au.src = url;
  return au;
}

/**
 * Hook tải media cần xác thực và trả về Blob URL tạm thời.
 *
 * - Nếu url trống: trả `{ src: null, loading: false, failed: false }`.
 * - Nếu url không thuộc route proxy: trả ngay url gốc (không fetch).
 * - Nếu là route proxy: fetch với Bearer token phù hợp, tạo Blob URL, tự thu hồi khi unmount.
 *
 * Hook LUÔN gọi useState và useEffect ở mọi lần render (không return sớm trước hook),
 * đảm bảo số lượng hook không đổi dù url chuyển giữa proxy và URL thường.
 *
 * @param url   URL của tài nguyên (tương đối hoặc tuyệt đối).
 * @param token Token ghi đè; nếu không truyền thì hook tự lấy token phù hợp.
 * @param attempt Tăng số này để tải lại cùng một url sau khi tải lỗi.
 */
export function useAuthedMediaUrl(
  url: string | null | undefined,
  token?: string,
  attempt = 0,
): { src: string | null; loading: boolean; failed: boolean } {
  // key dùng để phát hiện khi url hoặc token thay đổi
  const key = `${url ?? ''}|${token ?? ''}|${attempt}`;

  // State luôn được khai báo bất kể url là gì
  const [state, setState] = useState<MediaState>({ key: '', blobUrl: null, failed: false });

  // Effect luôn được khai báo; bên trong mới kiểm tra điều kiện để quyết định có fetch không
  useEffect(() => {
    // Nếu url rỗng hoặc không phải route proxy thì không làm gì cả
    if (!url || !isAuthedMediaUrl(url)) return;

    // Không truyền token riêng: dùng bộ nhớ chung (có thể đã được tải sẵn), Blob URL do bộ nhớ chung giữ và thu hồi.
    if (token === undefined) {
      const entry = sharedEntry(url);
      entry.refs++;
      let live = true;
      void entry.p.then((blob) => {
        if (live) setState(blob ? { key, blobUrl: blob, failed: false } : { key, blobUrl: null, failed: true });
      });
      return () => {
        live = false;
        entry.refs--;
        trimShared();
        setState({ key: '', blobUrl: null, failed: false });
      };
    }

    const c = new AbortController();
    let made: string | null = null;

    (async () => {
      try {
        // Caller truyền token riêng → dùng token đó (không dùng bộ nhớ chung)
        const tokenToUse = token;

        // Chuyển url thành URL tuyệt đối so với origin của API
        const absolute = new URL(url, new URL(API_BASE_URL).origin).toString();

        const res = await authService.authenticatedFetch(
          absolute,
          { signal: c.signal, cache: 'no-store' },
          tokenToUse,
        );

        if (!res.ok) {
          // Tải thất bại (HTTP lỗi)
          if (!c.signal.aborted) {
            setState({ key, blobUrl: null, failed: true });
          }
          return;
        }

        const blob = await res.blob();
        made = URL.createObjectURL(blob);

        if (c.signal.aborted) {
          // Effect đã bị huỷ trước khi kịp set state → thu hồi Blob URL ngay
          URL.revokeObjectURL(made);
          return;
        }

        setState({ key, blobUrl: made, failed: false });
      } catch {
        // Lỗi mạng hoặc lỗi khác (không phải abort)
        if (!c.signal.aborted) {
          setState({ key, blobUrl: null, failed: true });
        }
      }
    })();

    return () => {
      // Huỷ fetch đang chờ; thu hồi Blob URL nếu đã tạo
      c.abort();
      if (made) {
        URL.revokeObjectURL(made);
      }
      // Reset state để không trả về blob đã thu hồi khi điều hướng A→B→A nhanh.
      // key sẽ không khớp với bất kỳ key nào đang chờ, hook tự trả loading
      // cho đến khi effect mới tải xong.
      setState({ key: '', blobUrl: null, failed: false });
    };
  }, [key, url, token]);

  // --- Trường hợp url rỗng ---
  if (!url) {
    return { src: null, loading: false, failed: false };
  }

  // --- Trường hợp không phải route proxy: trả ngay url gốc ---
  if (!isAuthedMediaUrl(url)) {
    return { src: url, loading: false, failed: false };
  }

  // --- Trường hợp route proxy: dùng state ---

  // Nếu state chưa cập nhật khớp key hiện tại → đang tải
  if (state.key !== key) {
    return { src: null, loading: true, failed: false };
  }

  if (state.failed) {
    return { src: null, loading: false, failed: true };
  }

  if (state.blobUrl) {
    return { src: state.blobUrl, loading: false, failed: false };
  }

  // Trạng thái trung gian (key khớp nhưng chưa có blob) — coi như đang tải
  return { src: null, loading: true, failed: false };
}
