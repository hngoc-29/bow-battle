/**
 * useWebRTC — P2P audio call (như cuộc gọi điện thoại)
 *
 * Pipeline:
 *   getUserMedia → RTCPeerConnection → Remote AudioElement (ẩn)
 *
 * Signaling qua Socket.io (server chỉ forward, không xử lý).
 * Caller phải hook up socket events vào onRtcOffer/Answer/Ice.
 *
 * Stream được chia sẻ với useAudioMonitor (1 getUserMedia cho cả 2).
 */

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { CallStatus } from "@/types/game";

// ─────────────────────────────────────────────
// STUN servers (free, Google)
// ─────────────────────────────────────────────
const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
];

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────
export interface UseWebRTCReturn {
  /** Stream từ getUserMedia — chia sẻ với useAudioMonitor */
  localStream    : MediaStream | null;
  callStatus     : CallStatus;
  micEnabled     : boolean;
  speakerEnabled : boolean;
  /** Gọi khi vào game, truyền playerNumber để biết ai offer */
  startCall      : (playerNumber: 1 | 2) => Promise<void>;
  /** Gọi khi thoát game / rematch */
  endCall        : () => void;
  toggleMic      : () => void;
  toggleSpeaker  : () => void;
  /** Hook vào socket.on("rtc_offer") */
  onRtcOffer     : (d: { sdp: RTCSessionDescriptionInit }) => Promise<void>;
  /** Hook vào socket.on("rtc_answer") */
  onRtcAnswer    : (d: { sdp: RTCSessionDescriptionInit }) => Promise<void>;
  /** Hook vào socket.on("rtc_ice") */
  onRtcIce       : (d: { candidate: RTCIceCandidateInit }) => Promise<void>;
}

// ─────────────────────────────────────────────
// HOOK
// ─────────────────────────────────────────────
export function useWebRTC(
  /** Callback để gửi SDP/ICE ra socket — dùng empty-deps useCallback ở caller */
  onSignal: (type: "rtc_offer" | "rtc_answer" | "rtc_ice", data: unknown) => void,
): UseWebRTCReturn {

  const [localStream,    setLocalStream]    = useState<MediaStream | null>(null);
  const [callStatus,     setCallStatus]     = useState<CallStatus>("idle");
  const [micEnabled,     setMicEnabled]     = useState(true);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);

  // ── Refs (không trigger re-render) ────────
  const pcRef          = useRef<RTCPeerConnection | null>(null);
  const remoteAudRef   = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const onSignalRef    = useRef(onSignal);
  useEffect(() => { onSignalRef.current = onSignal; }, [onSignal]);

  // ── Tạo hidden <audio> để phát tiếng đối thủ ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = document.createElement("audio");
    audio.autoplay   = true;
    // playsInline cần cho iOS nhưng không có trong TS types — dùng setAttribute
    audio.setAttribute("playsinline", "");
    audio.style.cssText = "position:absolute;width:0;height:0;opacity:0;pointer-events:none";
    document.body.appendChild(audio);
    remoteAudRef.current = audio;
    return () => { audio.pause(); audio.remove(); };
  }, []);

  // ─────────────────────────────────────────
  // createPC — tạo RTCPeerConnection mới
  // ─────────────────────────────────────────
  const createPC = useCallback((): RTCPeerConnection => {
    // Đóng PC cũ nếu còn
    pcRef.current?.close();

    const pc = new RTCPeerConnection({
      iceServers    : ICE_SERVERS,
      bundlePolicy  : "max-bundle",  // iOS Safari cần
      rtcpMuxPolicy : "require",
    });

    // Thêm local audio tracks vào PC
    localStreamRef.current?.getAudioTracks().forEach(track => {
      pc.addTrack(track, localStreamRef.current!);
    });

    // Nhận audio từ đối thủ → gắn vào hidden <audio>
    pc.ontrack = (e) => {
      console.log("[RTC] Nhận remote track");
      if (remoteAudRef.current && e.streams[0]) {
        remoteAudRef.current.srcObject = e.streams[0];
        // iOS: phải gọi play() sau khi gán srcObject
        remoteAudRef.current.play().catch(() => {});
        setCallStatus("connected");
      }
    };

    // Gửi ICE candidates đến đối thủ qua socket
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        onSignalRef.current("rtc_ice", { candidate: e.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("[RTC] State:", pc.connectionState);
      if (pc.connectionState === "connected") setCallStatus("connected");
      if (pc.connectionState === "failed")    setCallStatus("failed");
      if (pc.connectionState === "disconnected") setCallStatus("connecting");
    };

    pc.oniceconnectionstatechange = () => {
      console.log("[RTC] ICE:", pc.iceConnectionState);
    };

    pcRef.current = pc;
    return pc;
  }, []);

  // ─────────────────────────────────────────
  // endCall
  // ─────────────────────────────────────────
  const endCall = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setCallStatus("idle");
    setMicEnabled(true);
    setSpeakerEnabled(true);

    if (remoteAudRef.current) {
      remoteAudRef.current.srcObject = null;
    }
  }, []);

  // ─────────────────────────────────────────
  // startCall — lấy mic, tạo PC, (P1) gửi offer
  // ─────────────────────────────────────────
  const startCall = useCallback(async (playerNumber: 1 | 2) => {
    // Tránh gọi 2 lần
    if (callStatus === "getting_mic" || callStatus === "connecting" || callStatus === "connected") return;

    try {
      setCallStatus("getting_mic");

      const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          // Mobile: bật AGC+NS để tín hiệu tốt hơn trên mic yếu
          noiseSuppression: mobile,
          autoGainControl : mobile,
          channelCount    : 1,
          ...(mobile ? { sampleRate: 44100 } : {}),
        },
        video: false,
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      setCallStatus("connecting");

      // Tạo PC sau khi có stream (tracks sẽ được add trong createPC)
      const pc = createPC();

      // Player 1 là người gửi offer trước
      if (playerNumber === 1) {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        onSignalRef.current("rtc_offer", { sdp: pc.localDescription });
        console.log("[RTC] P1 sent offer");
      }
      // Player 2 chờ offer → xử lý trong onRtcOffer

    } catch (err) {
      console.error("[RTC] startCall lỗi:", err);
      setCallStatus("failed");
    }
  }, [callStatus, createPC]);

  // ─────────────────────────────────────────
  // Signaling handlers (gọi từ socket events)
  // ─────────────────────────────────────────

  /** P2 nhận offer từ P1 → tạo answer */
  const onRtcOffer = useCallback(async ({ sdp }: { sdp: RTCSessionDescriptionInit }) => {
    try {
      // Nếu P2 chưa tạo PC (stream chưa sẵn), tạo PC không có tracks trước
      const pc = pcRef.current ?? createPC();
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      onSignalRef.current("rtc_answer", { sdp: pc.localDescription });
      console.log("[RTC] P2 sent answer");
    } catch (e) { console.error("[RTC] onRtcOffer lỗi:", e); }
  }, [createPC]);

  /** P1 nhận answer từ P2 */
  const onRtcAnswer = useCallback(async ({ sdp }: { sdp: RTCSessionDescriptionInit }) => {
    try {
      await pcRef.current?.setRemoteDescription(new RTCSessionDescription(sdp));
      console.log("[RTC] P1 got answer");
    } catch (e) { console.error("[RTC] onRtcAnswer lỗi:", e); }
  }, []);

  /** Cả 2 nhận ICE candidates của nhau */
  const onRtcIce = useCallback(async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
    try {
      if (pcRef.current?.remoteDescription) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (e) { console.warn("[RTC] ICE error:", e); }
  }, []);

  // ─────────────────────────────────────────
  // toggleMic / toggleSpeaker
  // ─────────────────────────────────────────
  const toggleMic = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
    console.log("[RTC] Mic:", track.enabled ? "ON" : "OFF");
  }, []);

  const toggleSpeaker = useCallback(() => {
    const a = remoteAudRef.current;
    if (!a) return;
    a.muted = !a.muted;
    setSpeakerEnabled(!a.muted);
    console.log("[RTC] Speaker:", !a.muted ? "ON" : "OFF");
  }, []);

  // Cleanup khi unmount
  useEffect(() => () => { endCall(); }, [endCall]);

  return {
    localStream, callStatus,
    micEnabled, speakerEnabled,
    startCall, endCall,
    toggleMic, toggleSpeaker,
    onRtcOffer, onRtcAnswer, onRtcIce,
  };
}
