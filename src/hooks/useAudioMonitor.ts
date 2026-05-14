/**
 * useAudioMonitor — v5
 *
 * Thay đổi chính so với v4:
 * - Nhận `externalStream` (từ useWebRTC) thay vì tự gọi getUserMedia.
 *   → Chỉ 1 getUserMedia cho cả WebRTC + volume analysis.
 * - Khi stopMonitoring(), KHÔNG stop tracks của external stream
 *   (WebRTC hook quản lý vòng đời của stream đó).
 * - Nếu không có externalStream, tự gọi getUserMedia như cũ (fallback).
 */

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { VolumeData } from "@/types/game";

// ─── Constants ───────────────────────────────
const FFT_SIZE         = 2048;
const NOISE_FLOOR_NORMAL  = 8;
const NOISE_FLOOR_ON_CALL = 22;
const BARK_THRESHOLD   = 22;
const MAX_BARK         = 68;
const SEND_INTERVAL_MS = 80;
const ATTACK           = 0.55;
const RELEASE          = 0.82;
const HISTORY_LEN      = 32;
const COMP_THRESHOLD   = -28;
const COMP_KNEE        = 12;
const COMP_RATIO       = 5;
const COMP_ATTACK      = 0.002;
const COMP_RELEASE     = 0.18;

export const SENSITIVITY_MIN     = 1;
export const SENSITIVITY_MAX     = 5;
export const SENSITIVITY_DEFAULT = 2;

// ─── RMS → dB ────────────────────────────────
function getRmsDb(data: Uint8Array<ArrayBuffer>): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const n = (data[i] - 128) / 128;
    sum += n * n;
  }
  const rms = Math.sqrt(sum / data.length);
  if (rms < 0.00008) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(100, (db + 60) / 60 * 100));
}

function isMobile() {
  return typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
}

// ─── Return type ─────────────────────────────
export interface UseAudioMonitorReturn {
  volumeData     : VolumeData;
  micStatus      : "idle" | "requesting" | "active" | "error" | "denied";
  errorMessage   : string | null;
  volumeHistory  : number[];
  sensitivity    : number;
  setSensitivity : (v: number) => void;
  isOnCall       : boolean;
  startMonitoring: () => Promise<void>;
  stopMonitoring : () => void;
}

// ─────────────────────────────────────────────
// HOOK
// ─────────────────────────────────────────────
export function useAudioMonitor(
  onBarkVolume   : (volume: number) => void,
  isGameActive   : boolean,
  isOnCall?      : boolean,
  /** Stream từ useWebRTC — nếu có sẽ dùng thay cho getUserMedia */
  externalStream?: MediaStream | null,
): UseAudioMonitorReturn {

  const [micStatus,     setMicStatus]     = useState<UseAudioMonitorReturn["micStatus"]>("idle");
  const [errorMessage,  setErrorMessage]  = useState<string | null>(null);
  const [volumeData,    setVolumeData]    = useState<VolumeData>({ volume:0, isBarking:false, isMaxBark:false });
  const [volumeHistory, setVolumeHistory] = useState(() => new Array(HISTORY_LEN).fill(0));
  const [sensitivity,   setSensState]     = useState(SENSITIVITY_DEFAULT);

  // Audio nodes
  const audioCtxRef  = useRef<AudioContext | null>(null);
  const analyserRef  = useRef<AnalyserNode | null>(null);
  const gainRef      = useRef<GainNode | null>(null);
  const dataRef      = useRef<Uint8Array<ArrayBuffer> | null>(null);
  // Chỉ lưu stream nếu tự getUserMedia (để stop khi done)
  const ownStreamRef = useRef<MediaStream | null>(null);

  // Loop control
  const rafRef       = useRef<number | null>(null);
  const runningRef   = useRef(false);
  const smoothedRef  = useRef(0);
  const lastSendRef  = useRef(0);

  // Prop refs
  const onBarkRef       = useRef(onBarkVolume);
  const isActiveRef     = useRef(isGameActive);
  const extStreamRef    = useRef(externalStream);
  const isOnCallRef     = useRef(isOnCall ?? false);
  useEffect(() => { onBarkRef.current    = onBarkVolume;  }, [onBarkVolume]);
  useEffect(() => { isActiveRef.current  = isGameActive;  }, [isGameActive]);
  useEffect(() => { extStreamRef.current = externalStream;}, [externalStream]);
  useEffect(() => { isOnCallRef.current  = isOnCall ?? false; }, [isOnCall]);

  // ── setSensitivity: cập nhật gain realtime ──
  const setSensitivity = useCallback((v: number) => {
    const c = Math.max(SENSITIVITY_MIN, Math.min(SENSITIVITY_MAX, v));
    setSensState(c);
    if (gainRef.current && audioCtxRef.current) {
      gainRef.current.gain.linearRampToValueAtTime(
        c, audioCtxRef.current.currentTime + 0.05
      );
    }
  }, []);

  // ── RAF Loop (empty deps — chỉ dùng refs) ───
  const loop = useCallback(() => {
    if (!runningRef.current || !analyserRef.current || !dataRef.current) return;
    analyserRef.current.getByteTimeDomainData(dataRef.current);
    const raw    = getRmsDb(dataRef.current);
    const factor = raw > smoothedRef.current ? ATTACK : RELEASE;
    smoothedRef.current = smoothedRef.current * (1 - factor) + raw * factor;
    const nf = isOnCallRef.current ? NOISE_FLOOR_ON_CALL : NOISE_FLOOR_NORMAL;
    const vol = smoothedRef.current < nf ? 0 : Math.round(smoothedRef.current);

    setVolumeData({ volume:vol, isBarking: vol>=BARK_THRESHOLD, isMaxBark: vol>=MAX_BARK });
    setVolumeHistory(prev => [...prev.slice(1), vol]);

    const now = Date.now();
    if (isActiveRef.current && now - lastSendRef.current >= SEND_INTERVAL_MS) {
      onBarkRef.current(vol);
      lastSendRef.current = now;
    }
    rafRef.current = requestAnimationFrame(loop);
  }, []); // ← EMPTY DEPS

  // ── stopMonitoring ───────────────────────────
  const stopMonitoring = useCallback(() => {
    runningRef.current = false;
    if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }

    // Chỉ stop stream nếu là của mình (không phải external)
    if (ownStreamRef.current) {
      ownStreamRef.current.getTracks().forEach(t => t.stop());
      ownStreamRef.current = null;
    }

    if (audioCtxRef.current?.state !== "closed") audioCtxRef.current?.close();
    audioCtxRef.current = null;
    analyserRef.current = null;
    gainRef.current     = null;
    dataRef.current     = null;
    smoothedRef.current = 0;
    lastSendRef.current = 0;

    setMicStatus("idle");
    setVolumeData({ volume:0, isBarking:false, isMaxBark:false });
    setVolumeHistory(new Array(HISTORY_LEN).fill(0));
  }, []);

  // ── startMonitoring ──────────────────────────
  const startMonitoring = useCallback(async () => {
    if (micStatus === "requesting" || micStatus === "active") return;
    if (runningRef.current) stopMonitoring();

    try {
      setMicStatus("requesting");
      setErrorMessage(null);

      let stream: MediaStream;
      const hasExternal = !!extStreamRef.current;

      if (hasExternal) {
        // Dùng stream đã có từ WebRTC (không hỏi lại quyền)
        stream = extStreamRef.current!;
      } else {
        // Fallback: tự lấy stream (khi không dùng WebRTC)
        const mobile = isMobile();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: mobile,
            autoGainControl : mobile,
            channelCount    : 1,
            ...(mobile ? { sampleRate: 44100 } : {}),
          },
          video: false,
        });
        ownStreamRef.current = stream; // ta quản lý stream này
      }

      // Tạo AudioContext
      const Ctx = window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      // GainNode
      const gain = ctx.createGain();
      gain.gain.value = sensitivity;
      gainRef.current = gain;

      // DynamicsCompressor (phone-call style)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(COMP_THRESHOLD, ctx.currentTime);
      comp.knee.setValueAtTime(COMP_KNEE,           ctx.currentTime);
      comp.ratio.setValueAtTime(COMP_RATIO,         ctx.currentTime);
      comp.attack.setValueAtTime(COMP_ATTACK,       ctx.currentTime);
      comp.release.setValueAtTime(COMP_RELEASE,     ctx.currentTime);

      // Analyser
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0;
      analyserRef.current = analyser;
      dataRef.current     = new Uint8Array(analyser.fftSize) as Uint8Array<ArrayBuffer>;

      // Chain: Mic → Gain → Compressor → Analyser (không nối destination)
      const src = ctx.createMediaStreamSource(stream);
      src.connect(gain);
      gain.connect(comp);
      comp.connect(analyser);

      runningRef.current = true;
      smoothedRef.current = 0;
      lastSendRef.current = 0;
      setMicStatus("active");
      rafRef.current = requestAnimationFrame(loop);

      console.log(`[🎤] Monitor ON | external=${hasExternal} | gain=${sensitivity}× | sr=${ctx.sampleRate}`);

    } catch (err) {
      const e = err as DOMException;
      if (e.name === "NotAllowedError" || e.name === "PermissionDeniedError") {
        setMicStatus("denied");
        setErrorMessage("⛔ Bị từ chối quyền mic. Cài đặt trình duyệt → cấp quyền → tải lại trang.");
      } else if (e.name === "NotFoundError") {
        setMicStatus("error");
        setErrorMessage("🔍 Không tìm thấy microphone!");
      } else {
        setMicStatus("error");
        setErrorMessage(`❌ Lỗi mic: ${(e as Error).message ?? String(err)}`);
      }
    }
  }, [micStatus, sensitivity, stopMonitoring, loop]);

  // Restart monitor khi externalStream xuất hiện và game đang playing
  useEffect(() => {
    if (externalStream && micStatus === "idle") {
      // Stream mới → audio monitor sẽ được start từ page.tsx useEffect
    }
  }, [externalStream, micStatus]);

  useEffect(() => () => stopMonitoring(), [stopMonitoring]);

  return {
    volumeData, micStatus, errorMessage, volumeHistory,
    sensitivity, setSensitivity,
    isOnCall: isOnCallRef.current,
    startMonitoring, stopMonitoring,
  };
}
