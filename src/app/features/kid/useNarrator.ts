"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WordTiming } from "@/app/types/reading";
import { charInSegment, parseWordTimings } from "./scenePictures";

/**
 * Đọc to một đoạn văn (Luồng 3 Bước 3.2.2).
 * - Có file âm thanh + mốc thời gian từng chữ → phát file và tô sáng theo mốc thời gian.
 * - Có file âm thanh, không có mốc → chỉ phát, không tô sáng.
 * - Có `followJson` (kể cả null) → luôn tô chữ đang đọc: theo mốc Backend trả, thiếu mốc thì ước theo nhịp đọc như màn đọc của bé.
 * - Có `clips` (nhiều file ngắn, vd câu hỏi rồi từng đáp án) → phát lần lượt; file nào lỗi thì đọc lại cả câu bằng giọng trình duyệt.
 * - Chưa có file âm thanh (backend chưa trả media) → dùng giọng tiếng Việt của trình duyệt;
 *   tô sáng theo sự kiện ranh giới chữ do trình duyệt báo, không tự giả lập.
 */
export function useNarrator() {
  const [speaking, setSpeaking] = useState(false);
  const [charIndex, setCharIndex] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  // Mỗi lần đọc/dừng tăng lượt; sự kiện của lượt cũ (kể cả lỗi "interrupted" khi huỷ) bị bỏ qua.
  const turnRef = useRef(0);
  const supported = typeof window !== "undefined" && ("speechSynthesis" in window || typeof Audio !== "undefined");

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pick = () => { voiceRef.current = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi")) ?? null; };
    pick();
    window.speechSynthesis.addEventListener?.("voiceschanged", pick);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", pick);
  }, []);

  const stop = useCallback(() => {
    turnRef.current += 1;
    if (timerRef.current) cancelAnimationFrame(timerRef.current);
    timerRef.current = null;
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
    setCharIndex(null);
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback((text: string, opts: { audioUrl?: string | null; /** Các file phát nối nhau, dùng thay audioUrl. */ clips?: string[] | null; timings?: WordTiming[] | null; followJson?: string | null; rate?: number; onEnd?: () => void; /** Giọng trình duyệt hoặc file audioUrl lỗi; không truyền thì coi như đọc xong. */ onError?: () => void } = {}) => {
    stop();
    const turn = turnRef.current;
    const done = () => { if (turn !== turnRef.current) return; setSpeaking(false); setCharIndex(null); opts.onEnd?.(); };

    const fail = () => { if (turn !== turnRef.current) return; if (!opts.onError) { done(); return; } stop(); opts.onError(); };

    const speakWithBrowser = () => {
      if (!("speechSynthesis" in window)) { done(); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "vi-VN";
      if (voiceRef.current) u.voice = voiceRef.current;
      u.rate = opts.rate ?? 0.9;
      u.onboundary = (e) => { if (turn === turnRef.current && (e.name === "word" || e.charLength)) setCharIndex(e.charIndex); };
      u.onend = done;
      u.onerror = fail;
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    };

    if (opts.clips?.length) {
      // Tạo sẵn mọi file để trình duyệt tải trước, các câu nối nhau không bị hụt.
      const queue = opts.clips.map((url) => { const a = new Audio(url); a.preload = "auto"; return a; });
      const play = (i: number) => {
        if (turn !== turnRef.current) return;
        if (i === queue.length) { done(); return; }
        const audio = queue[i];
        audioRef.current = audio;
        let failed = false;
        const fail = () => { if (failed || turn !== turnRef.current) return; failed = true; audio.pause(); audioRef.current = null; speakWithBrowser(); };
        audio.onended = () => play(i + 1);
        audio.onerror = fail;
        void audio.play().catch(fail);
      };
      setSpeaking(true);
      play(0);
      return;
    }

    if (opts.audioUrl) {
      const audio = new Audio(opts.audioUrl);
      audioRef.current = audio;
      // Đổi mốc thời gian từng chữ thành vị trí ký tự trong đoạn văn.
      const offsets: { start: number; end: number; at: number }[] = [];
      let cursor = 0;
      for (const t of opts.timings ?? []) {
        const at = text.indexOf(t.word, cursor);
        if (at < 0) continue;
        offsets.push({ start: t.startMs, end: t.endMs, at });
        cursor = at + t.word.length;
      }
      const follow = opts.followJson === undefined ? null : parseWordTimings(opts.followJson);
      const tick = () => {
        const ms = audio.currentTime * 1000;
        const hit = offsets.find((o) => ms >= o.start && ms < o.end);
        setCharIndex(follow ? charInSegment(text, follow, audio.currentTime, audio.duration) : hit ? hit.at : null);
        timerRef.current = requestAnimationFrame(tick);
      };
      audio.onended = () => { if (timerRef.current) cancelAnimationFrame(timerRef.current); done(); };
      audio.onerror = fail;
      setSpeaking(true);
      void audio.play().then(() => { if (turn === turnRef.current && (follow || offsets.length)) tick(); }).catch(fail);
      return;
    }

    speakWithBrowser();
  }, [stop]);

  return { speak, stop, speaking, charIndex, supported };
}
