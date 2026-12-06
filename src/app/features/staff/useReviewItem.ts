'use client';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { moderationService, type ReviewKind, type ReviewPackage } from '@/app/services/moderationService';
import type { ApiResponse } from '@/app/types/auth';

/** Link ký sẵn của backend sống 1 giờ; chỉ giữ link cũ tối đa 30 phút để không bao giờ dùng link đã hết hạn. */
const URL_REUSE_MS = 30 * 60_000;
type SeenUrls = Map<string, { url: string; at: number }>;

/**
 * Mỗi lần tải lại gói duyệt (sau khi chấm tiêu chí, đánh dấu đã xem…) backend ký lại ảnh/âm thanh với token mới,
 * nên link đổi và ảnh bị tải lại. Giữ link đã có cho cùng một tệp (cùng đường dẫn, khác token) để ảnh đứng yên.
 */
export function keepStableUrls<T>(value: T, seen: SeenUrls, now = Date.now()): T {
  if (typeof value === 'string') {
    if (!/^https?:\/\//.test(value) || !value.includes('?')) return value;
    const path = value.split('?')[0];
    const known = seen.get(path);
    if (known && now - known.at < URL_REUSE_MS) return known.url as T;
    seen.set(path, { url: value, at: now });
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => keepStableUrls(item, seen, now)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, keepStableUrls(v, seen, now)])) as T;
  }
  return value;
}

export function useReviewItem(
  kind: ReviewKind,
  id: number,
  onDecision: () => void,
  onAccessRevoked?: (message: string) => void,
) {
  const { user } = useAuth();
  const [item, setItem] = useState<ReviewPackage | null>(null);
  const [message, setMessage] = useState('');
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [claimBlocked, setClaimBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const scope = useRef(Symbol());
  const locked = useRef(false);
  const shownKey = useRef('');
  const seenUrls = useRef<SeenUrls>(new Map());
  const onAccessRevokedRef = useRef(onAccessRevoked);

  useEffect(() => {
    onAccessRevokedRef.current = onAccessRevoked;
  }, [onAccessRevoked]);

  useEffect(() => {
    const run = Symbol();
    scope.current = run;
    const controller = new AbortController();
    locked.current = false;
    setBusy(false);
    // Chỉ xoá gói khi đổi mục; tải lại sau khi chấm thì giữ nguyên gói cũ để trang không bị cuộn lên đầu.
    const key = `${kind}:${id}:${user?.id}`;
    if (shownKey.current !== key) {
      shownKey.current = key;
      seenUrls.current = new Map();
      setItem(null);
      setMessage('');
      setErrorStatus(null);
      setClaimBlocked(false);
    }
    void moderationService.package(kind, id, controller.signal).then(r => {
      if (scope.current !== run) return;
      if (r.success && r.data) {
        setItem(keepStableUrls(r.data, seenUrls.current));
        setErrorStatus(null);
        setClaimBlocked(false);
      } else {
        const text = r.message || 'Không mở được gói kiểm duyệt.';
        setMessage(text);
        setErrorStatus(r.status ?? null);
        if (r.status === 403 || r.status === 409) {
          setClaimBlocked(true);
          if (r.status === 403) {
            if (typeof window !== 'undefined') window.dispatchEvent(new Event('moderation-queue-changed'));
            onAccessRevokedRef.current?.(text);
          }
        }
      }
    });
    return () => {
      scope.current = Symbol();
      controller.abort();
    };
  }, [kind, id, user?.id, revision]);

  const act = async (fn: () => Promise<ApiResponse<unknown>>, terminal = false): Promise<boolean> => {
    if (locked.current || claimBlocked) return false;
    locked.current = true;
    setBusy(true);
    setMessage('');
    const run = scope.current;
    const r = await fn();
    if (scope.current !== run) return false;
    locked.current = false;
    setBusy(false);
    const text = r.message || (r.success ? 'Đã ghi nhận.' : 'Thao tác chưa hoàn tất.');
    setMessage(text);
    if (r.success) {
      setErrorStatus(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('moderation-queue-changed'));
      if (terminal) onDecision();
      else setRevision(v => v + 1);
    } else {
      setErrorStatus(r.status ?? null);
      if (r.status === 403 || r.status === 409) {
        setClaimBlocked(true);
        if (r.status === 403) {
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('moderation-queue-changed'));
          if (onAccessRevokedRef.current) onAccessRevokedRef.current(text);
          else setRevision(v => v + 1);
        } else {
          setRevision(v => v + 1);
        }
      }
    }
    return r.success;
  };

  /** Cập nhật gói ngay trên màn hình (lạc quan) trong lúc chờ gói mới từ backend; gói tải về sau đó sẽ thay thế. */
  const patch = (update: (current: ReviewPackage) => ReviewPackage) =>
    setItem(current => (current ? update(current) : current));

  return {
    item,
    message,
    errorStatus,
    claimBlocked,
    busy,
    act,
    patch,
    refresh: () => setRevision(v => v + 1),
  };
}
