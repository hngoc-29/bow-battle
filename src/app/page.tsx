"use client";

import { useEffect, useReducer, useCallback, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { motion, AnimatePresence } from "framer-motion";

import Lobby    from "@/components/Lobby";
import GameView from "@/components/GameView";
import { useAudioMonitor } from "@/hooks/useAudioMonitor";
import { useWebRTC }       from "@/hooks/useWebRTC";
import type { GameState, ClientToServerEvents, ServerToClientEvents } from "@/types/game";

// ─────────────────────────────────────────────
// REDUCER
// ─────────────────────────────────────────────
const INIT: GameState = {
  screen:"lobby", roomId:null, playerNumber:null,
  myDog:null, opponentDog:null, progress:50,
  countdown:null, result:null, errorMessage:null, isPrivateRoom:null,
};

type Act =
  | { type:"WAITING";   roomId?:string }
  | { type:"MATCHED";   p:{ roomId:string; playerNumber:1|2; myDog:"shiba"|"husky"; opponentDog:"shiba"|"husky"; isPrivate:boolean } }
  | { type:"COUNTDOWN"; count:number }
  | { type:"PLAYING" }
  | { type:"PROGRESS";  progress:number }
  | { type:"RESULT";    payload:GameState["result"] }
  | { type:"ERROR";     msg:string }
  | { type:"CLR_ERR" }
  | { type:"RESET" };

function reducer(s: GameState, a: Act): GameState {
  switch (a.type) {
    case "WAITING":   return { ...s, screen:"waiting",   roomId:a.roomId ?? s.roomId, errorMessage:null };
    case "MATCHED":   return { ...s, screen:"countdown", ...a.p, progress:50, result:null, errorMessage:null,
                                myDog:a.p.myDog, opponentDog:a.p.opponentDog, isPrivateRoom:a.p.isPrivate };
    case "COUNTDOWN": return { ...s, screen:"countdown", countdown:a.count };
    case "PLAYING":   return { ...s, screen:"playing",   countdown:null };
    case "PROGRESS":  return { ...s, progress:a.progress };
    case "RESULT":    return { ...s, screen:"result",    result:a.payload };
    case "ERROR":     return { ...s, errorMessage:a.msg };
    case "CLR_ERR":   return { ...s, errorMessage:null };
    case "RESET":     return { ...INIT };
    default:          return s;
  }
}

// ─────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────
export default function HomePage() {
  const [state,    dispatch] = useReducer(reducer, INIT);
  const [connected, setConn] = useState(false);
  const [opponentRematchReady, setOppReady] = useState(false);

  const stateRef  = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

  // ── Stable callbacks cho hooks ────────────
  /** Gửi bark volume — socket được đọc qua ref */
  const onBarkVolume = useCallback((volume: number) => {
    socketRef.current?.emit("bark_volume", { volume });
  }, []);

  /** Gửi WebRTC signal — socket được đọc qua ref */
  const onWebRTCSignal = useCallback((
    type: "rtc_offer" | "rtc_answer" | "rtc_ice",
    data: unknown,
  ) => {
    socketRef.current?.emit(type as "rtc_offer", data as { sdp: RTCSessionDescriptionInit });
  }, []);

  // ── WebRTC hook ───────────────────────────
  const {
    localStream, callStatus,
    micEnabled, speakerEnabled,
    startCall, endCall,
    toggleMic, toggleSpeaker,
    onRtcOffer, onRtcAnswer, onRtcIce,
  } = useWebRTC(onWebRTCSignal);

  // Refs để socket useEffect gọi handlers luôn tươi
  const onRtcOfferRef  = useRef(onRtcOffer);
  const onRtcAnswerRef = useRef(onRtcAnswer);
  const onRtcIceRef    = useRef(onRtcIce);
  useEffect(() => { onRtcOfferRef.current  = onRtcOffer;  }, [onRtcOffer]);
  useEffect(() => { onRtcAnswerRef.current = onRtcAnswer; }, [onRtcAnswer]);
  useEffect(() => { onRtcIceRef.current    = onRtcIce;    }, [onRtcIce]);

  // ── Audio monitor hook ────────────────────
  const isGameActive = state.screen === "playing";
  const isOnCall     = callStatus === "connected";
  const {
    volumeData, micStatus, startMonitoring, stopMonitoring,
    volumeHistory, sensitivity, setSensitivity,
  } = useAudioMonitor(onBarkVolume, isGameActive, isOnCall, localStream);

  // ─────────────────────────────────────────
  // KHỞI TẠO SOCKET (1 lần)
  // ─────────────────────────────────────────
  useEffect(() => {
    const url = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const sk: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
      transports: ["websocket","polling"],
      reconnection: true, reconnectionAttempts: 6, reconnectionDelay: 1200,
    });
    socketRef.current = sk;

    sk.on("connect",       () => { setConn(true);  console.log("[+]", sk.id); });
    sk.on("disconnect",    () => { setConn(false); console.log("[-]"); });
    sk.on("connect_error", e  => { setConn(false); console.error("[!]", e.message); });

    sk.on("waiting",      ({ message }) => console.log("[wait]", message));

    sk.on("room_created", ({ roomId, message }) => {
      console.log("[room]", message);
      dispatch({ type:"WAITING", roomId });
    });

    sk.on("room_error", ({ message }) => {
      dispatch({ type:"RESET" });
      setTimeout(() => dispatch({ type:"ERROR", msg: message }), 60);
    });

    sk.on("matched", ({ roomId, playerNumber, dogType, opponentDogType, isPrivate }) => {
      console.log(`[match] ${roomId} P${playerNumber} private=${isPrivate}`);
      dispatch({ type:"MATCHED", p:{ roomId, playerNumber, myDog:dogType, opponentDog:opponentDogType, isPrivate } });
    });

    sk.on("countdown",       ({ count })    => dispatch({ type:"COUNTDOWN", count }));
    sk.on("game_start",      ({ progress }) => { dispatch({ type:"PLAYING" }); dispatch({ type:"PROGRESS", progress }); });
    sk.on("progress_update", ({ progress }) => dispatch({ type:"PROGRESS", progress }));

    sk.on("game_over", result => {
      dispatch({ type:"RESULT", payload:result });
      stopMonitoring();
    });

    sk.on("opponent_disconnected", ({ message }) => {
      const c = stateRef.current;
      dispatch({ type:"RESULT", payload:{
        winner: c.playerNumber ?? 1, isWinner: true,
        finalProgress: c.progress, winnerDog: c.myDog ?? "shiba",
      }});
      dispatch({ type:"ERROR", msg: message });
      stopMonitoring();
    });

    sk.on("opponent_rematch_ready", () => setOppReady(true));

    // ── WebRTC signaling (dùng wrapper → luôn gọi handler mới nhất) ──
    sk.on("rtc_offer",  d => onRtcOfferRef.current(d));
    sk.on("rtc_answer", d => onRtcAnswerRef.current(d));
    sk.on("rtc_ice",    d => onRtcIceRef.current(d));

    return () => { sk.disconnect(); socketRef.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─────────────────────────────────────────
  // Bắt đầu WebRTC call khi matched
  // ─────────────────────────────────────────
  useEffect(() => {
    if (
      state.screen === "countdown" &&
      state.playerNumber !== null &&
      callStatus === "idle"
    ) {
      startCall(state.playerNumber);
    }
  }, [state.screen, state.playerNumber, callStatus, startCall]);

  // ─────────────────────────────────────────
  // Auto-start audio monitor khi game bắt đầu
  // (chờ localStream sẵn nếu dùng WebRTC)
  // ─────────────────────────────────────────
  useEffect(() => {
    if (state.screen === "playing" && micStatus === "idle") {
      // Delay nhỏ để WebRTC kịp set localStream
      const t = setTimeout(startMonitoring, 400);
      return () => clearTimeout(t);
    }
  }, [state.screen, micStatus, localStream, startMonitoring]);

  // Reset khi vào countdown mới
  useEffect(() => {
    if (state.screen === "countdown") setOppReady(false);
  }, [state.screen]);

  // ─────────────────────────────────────────
  // ACTIONS
  // ─────────────────────────────────────────
  const guard = () => {
    if (!socketRef.current?.connected) {
      dispatch({ type:"ERROR", msg:"❌ Chưa kết nối server!" });
      return false;
    }
    return true;
  };

  const handleJoinQueue  = useCallback(() => { if(!guard()) return; dispatch({type:"CLR_ERR"}); dispatch({type:"WAITING"});           socketRef.current!.emit("join_queue");           }, []);
  const handleCreateRoom = useCallback(() => { if(!guard()) return; dispatch({type:"CLR_ERR"});                                       socketRef.current!.emit("create_room");          }, []);
  const handleJoinRoom   = useCallback((id:string) => { if(!guard()) return; dispatch({type:"CLR_ERR"}); dispatch({type:"WAITING",roomId:id}); socketRef.current!.emit("join_room",{roomId:id}); }, []);

  const handleLobby = useCallback(() => {
    socketRef.current?.emit("cancel_queue");
    stopMonitoring();
    endCall();
    dispatch({ type:"RESET" });
  }, [stopMonitoring, endCall]);

  const handleRematch = useCallback(() => {
    if (!socketRef.current?.connected) { handleLobby(); return; }
    setOppReady(false);
    endCall(); // kết thúc call cũ, sẽ startCall lại khi matched

    const isPrivate = stateRef.current.isPrivateRoom;
    if (isPrivate) {
      socketRef.current.emit("rematch_private");
    } else {
      dispatch({ type:"WAITING" });
      socketRef.current.emit("rematch_random");
    }
  }, [handleLobby, endCall]);

  // ─────────────────────────────────────────
  // SIM BARK — test không cần mic
  // ─────────────────────────────────────────
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startSimBark = useCallback(() => {
    if (!isGameActive) return;
    simIntervalRef.current = setInterval(() => {
      const v = 55 + Math.round(Math.random() * 35); // 55-90 dB
      socketRef.current?.emit("bark_volume", { volume: v });
    }, 80);
  }, [isGameActive]);
  const stopSimBark = useCallback(() => {
    if (simIntervalRef.current) { clearInterval(simIntervalRef.current); simIntervalRef.current = null; }
  }, []);

  // ─────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────
  const inGame = state.screen !== "lobby";

  return (
    <main className="min-h-screen flex flex-col">
      {/* Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden>
        <motion.div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full"
          style={{ background:"radial-gradient(circle,rgba(255,107,157,.07) 0%,transparent 70%)" }}
          animate={{ scale:[1,1.3,1], opacity:[.4,.9,.4] }} transition={{ duration:5, repeat:Infinity }}/>
        <motion.div className="absolute bottom-1/4 right-1/4 w-72 h-72 rounded-full"
          style={{ background:"radial-gradient(circle,rgba(139,157,195,.07) 0%,transparent 70%)" }}
          animate={{ scale:[1.3,1,1.3], opacity:[.9,.4,.9] }} transition={{ duration:6, repeat:Infinity }}/>
      </div>

      <div className="relative z-10 flex-1 flex flex-col items-center py-4 px-4">
        <AnimatePresence mode="wait">
          {!inGame && (
            <motion.div key="lobby"
              initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-16}}
              transition={{duration:.3}} className="w-full max-w-md">
              <Lobby
                onJoinQueue={handleJoinQueue} onCreateRoom={handleCreateRoom}
                onJoinRoom={handleJoinRoom}   errorMessage={state.errorMessage}
                isConnected={connected}/>
            </motion.div>
          )}
          {inGame && (
            <motion.div key="game"
              initial={{opacity:0,scale:.97}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.97}}
              transition={{duration:.3}} className="w-full max-w-lg">
              <GameView
                gameState={state}
                myVolumeData={volumeData}
                micStatus={micStatus}
                volumeHistory={volumeHistory}
                sensitivity={sensitivity}
                onSensitivityChange={setSensitivity}
                onStartMic={startMonitoring}
                onReturnToLobby={handleLobby}
                onRequestRematch={handleRematch}
                roomId={state.roomId}
                opponentRematchReady={opponentRematchReady}
                callStatus={callStatus}
                micEnabled={micEnabled}
                speakerEnabled={speakerEnabled}
                onToggleMic={toggleMic}
                onToggleSpeaker={toggleSpeaker}
                onStartSimBark={startSimBark}
                onStopSimBark={stopSimBark}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!inGame && (
        <footer className="relative z-10 pb-4 text-center text-white/15 text-xs font-body">
          🐕 Chrome / Firefox · HTTPS · Microphone
        </footer>
      )}
    </main>
  );
}
