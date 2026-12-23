'use client';
import { useEffect, useState } from 'react';
import { showToast } from '@/app/lib/toast';
import { useSwap } from '@/app/lib/motion';
import { childReadingService, childReflectionService as api } from '@/app/services/childReadingService';
import type { ReadingFeeling, ReadingScene } from '@/app/types/childReading';
import KidSceneGrid from './KidSceneGrid';
import { scenePictures } from './scenePictures';

const FEELINGS: { id: ReadingFeeling; label: string; face: string }[] = [
  { id: 'VeryLike', label: 'Rất thích', face: '😍' },
  { id: 'Like', label: 'Thích', face: '🙂' },
  { id: 'Neutral', label: 'Bình thường', face: '😐' },
  { id: 'Dislike', label: 'Chưa thích', face: '🙁' },
];

/** Cảm nhận của bé sau khi đọc: chạm mức thích, rồi chạm tranh thích nhất. Chọn xong tự sang trang sau. */
export default function KidReflection({ token, sessionId, scenes, step, onNext }: { token: string; sessionId: number; scenes: ReadingScene[]; step: 'feeling' | 'favorite'; onNext: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const [feeling, setFeeling] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState<number | null>(null);
  const [pickKey, setPickKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const swap = useSwap<HTMLDivElement>(step);

  useEffect(() => {
    const controller = new AbortController();
    void api.get(token, sessionId, controller.signal).then(r => {
      if (controller.signal.aborted) return;
      setLoaded(true);
      if (!r.success || !r.data) { showToast(r.message, 'err'); return; }
      setSceneId(r.data.favoriteSceneId);
    });
    return () => controller.abort();
  }, [token, sessionId]);

  // Bé đọc theo tranh nên chọn tranh ("Tranh N" như lúc lật trang); Backend chỉ lưu cảnh của tranh (favorite-scene nhận SceneId).
  const tiles = scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex)
    .flatMap(s => scenePictures(s).map((p, i) => ({ key: `${s.sceneId}-${i}`, sceneId: s.sceneId, url: p.url })))
    .map((t, i) => ({ ...t, label: `Tranh ${i + 1}` }));
  // Tải lại trang thì chỉ biết cảnh: chọn sẵn tranh đầu của cảnh đó.
  const picked = tiles.find(t => t.key === pickKey) ?? tiles.find(t => t.sceneId === sceneId) ?? null;
  /** Mức thích lưu ở phiên đọc (PUT feeling); chọn xong tự sang trang sau. */
  const like = async (value: ReadingFeeling) => {
    if (busy) return;
    setBusy(true);
    const r = await childReadingService.feeling(token, sessionId, value);
    setBusy(false);
    if (r.success && r.data) { setFeeling(r.data.feeling); onNext(); } else showToast(r.message, 'err');
  };
  /** Chạm tranh là lưu tranh thích nhất và sang trang sau. */
  const pickScene = async (t: { key: string; sceneId: number }) => {
    if (busy) return;
    setSceneId(t.sceneId); setPickKey(t.key); setBusy(true);
    const r = await api.favoriteScene(token, sessionId, t.sceneId);
    setBusy(false);
    if (r.success) onNext(); else showToast(r.message, 'err');
  };

  return <section className="kid-reflection" aria-label="Cảm nhận của bé" aria-busy={!loaded}>
    <div className="kid-reflection-step" ref={swap}>
      {step === 'feeling' && <div className="kid-feelings" role="group" aria-label="Chọn mức bé thích truyện">
        {FEELINGS.map(f => <button key={f.id} type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label={f.label} title={f.label} aria-pressed={feeling === f.id} disabled={!loaded || busy} onClick={() => void like(f.id)}>
          <span aria-hidden="true">{f.face}</span>
        </button>)}
      </div>}
      {step === 'favorite' && <KidSceneGrid tiles={tiles} picked={picked?.key ?? null} disabled={busy} label="Chọn tranh bé thích nhất" onPick={t => void pickScene(t)} />}
    </div>
  </section>;
}
