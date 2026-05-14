"use client";

import React, { useMemo, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useAnimation } from "framer-motion";
import DogCharacter from "./DogCharacter";
import ProgressBar  from "./ProgressBar";
import { SENSITIVITY_MIN, SENSITIVITY_MAX } from "@/hooks/useAudioMonitor";
import type { GameState, DogState, DogType, VolumeData, PlayerNumber, CallStatus } from "@/types/game";

// ─────────────────────────────────────────────
interface GameViewProps {
  gameState            : GameState;
  myVolumeData         : VolumeData;
  micStatus            : "idle"|"requesting"|"active"|"error"|"denied";
  volumeHistory        : number[];
  sensitivity          : number;
  onSensitivityChange  : (v: number) => void;
  onStartMic           : () => void;
  onReturnToLobby      : () => void;
  onRequestRematch     : () => void;
  roomId               : string | null;
  opponentRematchReady : boolean;
  // WebRTC call props
  callStatus           : CallStatus;
  micEnabled           : boolean;
  speakerEnabled       : boolean;
  onToggleMic          : () => void;
  onToggleSpeaker      : () => void;
  // Tap-to-bark test mode
  onStartSimBark       : () => void;
  onStopSimBark        : () => void;
}

// ─────────────────────────────────────────────
// SUB: Countdown
// ─────────────────────────────────────────────
function Countdown({ count }: { count: number }) {
  return (
    <motion.div key={count}
      initial={{ scale:2.5, opacity:0 }} animate={{ scale:1, opacity:1 }}
      exit={{ scale:.4, opacity:0 }} transition={{ type:"spring", stiffness:280, damping:22 }}
      className="absolute inset-0 flex flex-col items-center justify-center z-20 pointer-events-none">
      <div className="font-meme text-[5.5rem] leading-none text-game-yellow"
        style={{ textShadow:"0 0 40px #FFD93D,0 0 80px #FFD93D60" }}>{count}</div>
      <p className="font-meme text-white/80 text-lg mt-1">Sẵn sàng sủa! 🎤</p>
    </motion.div>
  );
}

// ─────────────────────────────────────────────
// SUB: Call status badge
// ─────────────────────────────────────────────
function CallBadge({ status }: { status: CallStatus }) {
  const cfg: Record<CallStatus, { label: string; color: string; dot: string }> = {
    idle        : { label:"Chưa kết nối", color:"text-white/30",  dot:"bg-white/20" },
    getting_mic : { label:"Đang lấy mic…", color:"text-yellow-400", dot:"bg-yellow-400" },
    connecting  : { label:"Đang kết nối…", color:"text-yellow-400", dot:"bg-yellow-400" },
    connected   : { label:"Đã kết nối 🎧", color:"text-green-400",  dot:"bg-green-400"  },
    failed      : { label:"Lỗi kết nối",  color:"text-red-400",    dot:"bg-red-400"    },
  };
  const c = cfg[status];
  return (
    <div className="flex items-center gap-1.5">
      <motion.div
        className={`w-1.5 h-1.5 rounded-full ${c.dot}`}
        animate={status === "connecting" || status === "getting_mic"
          ? { opacity:[1,.2,1] } : {}}
        transition={{ duration:.8, repeat:Infinity }}/>
      <span className={`text-[10px] font-body ${c.color}`}>{c.label}</span>
    </div>
  );
}

// ─────────────────────────────────────────────
// SUB: Call controls bar (mic + speaker toggles)
// ─────────────────────────────────────────────
function CallControls({ micEnabled, speakerEnabled, callStatus, onToggleMic, onToggleSpeaker }: {
  micEnabled: boolean; speakerEnabled: boolean; callStatus: CallStatus;
  onToggleMic: () => void; onToggleSpeaker: () => void;
}) {
  const active = callStatus === "connected" || callStatus === "connecting";
  return (
    <div className="flex items-center justify-between px-1">
      {/* Call status */}
      <CallBadge status={callStatus}/>

      {/* Buttons */}
      <div className="flex items-center gap-2">
        {/* Mic toggle */}
        <motion.button
          onClick={onToggleMic}
          whileTap={{ scale:.88 }}
          disabled={!active}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-meme
            transition-all duration-200
            ${!active ? "opacity-30 pointer-events-none" : ""}
            ${micEnabled
              ? "bg-green-500/20 border border-green-500/50 text-green-400"
              : "bg-red-500/20  border border-red-500/50  text-red-400"}`}
        >
          <span className="text-base leading-none">{micEnabled ? "🎤" : "🔇"}</span>
          <span>{micEnabled ? "Mic ON" : "Mic OFF"}</span>
        </motion.button>

        {/* Speaker toggle */}
        <motion.button
          onClick={onToggleSpeaker}
          whileTap={{ scale:.88 }}
          disabled={!active}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-meme
            transition-all duration-200
            ${!active ? "opacity-30 pointer-events-none" : ""}
            ${speakerEnabled
              ? "bg-blue-500/20 border border-blue-500/50 text-blue-400"
              : "bg-red-500/20  border border-red-500/50  text-red-400"}`}
        >
          <span className="text-base leading-none">{speakerEnabled ? "🔊" : "🔈"}</span>
          <span>{speakerEnabled ? "Loa ON" : "Loa OFF"}</span>
        </motion.button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// SUB: Waveform
// ─────────────────────────────────────────────
function Waveform({ history, color, active }: { history:number[]; color:string; active:boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d"); if (!ctx) return;
    const W = c.width, H = c.height;
    ctx.clearRect(0,0,W,H);
    if (!active) {
      ctx.strokeStyle="rgba(255,255,255,.06)"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.moveTo(0,H/2); ctx.lineTo(W,H/2); ctx.stroke(); return;
    }
    const bw = W / history.length;
    history.forEach((v,i) => {
      const bh=(v/100)*H*.88, al=.25+(v/100)*.75;
      ctx.fillStyle=`${color}${Math.round(al*255).toString(16).padStart(2,"0")}`;
      ctx.fillRect(i*bw, H/2-bh/2, Math.max(bw-1,1), bh);
    });
  }, [history,color,active]);
  return <canvas ref={ref} width={300} height={40} className="w-full h-10 rounded-lg bg-black/20"/>;
}

// ─────────────────────────────────────────────
// SUB: Volume meter
// ─────────────────────────────────────────────
function VolMeter({ volume, color }: { volume:number; color:string }) {
  return (
    <div className="flex items-end gap-0.5 h-5 flex-shrink-0">
      {[10,25,45,65,82].map((t,i) => (
        <motion.div key={i} className="w-2 rounded-sm"
          animate={{ height:volume>=t?7+i*4:3, backgroundColor:volume>=t?(i<3?color:i===3?"#FFD93D":"#FF4444"):"#ffffff14" }}
          transition={{ duration:.07 }}/>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// SUB: Sensitivity slider
// ─────────────────────────────────────────────
function SensSlider({ value, onChange }: { value:number; onChange:(v:number)=>void }) {
  const hints: Record<number,string> = { 1:"Thường",2:"Bình thường",3:"Xa / yếu",4:"Rất xa",5:"Max boost" };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-white/45 text-[10px] font-body">🎚️ Độ nhạy mic</span>
        <span className={`font-meme text-[10px] px-2 py-0.5 rounded-full
          ${value>=4?"text-orange-400 bg-orange-400/10":value>=3?"text-yellow-400 bg-yellow-400/10":"text-white/55 bg-white/8"}`}>
          {value}× — {hints[value]}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={()=>onChange(Math.max(SENSITIVITY_MIN,value-1))}
          className="w-7 h-7 rounded-full bg-white/10 text-white text-sm flex items-center justify-center active:bg-white/20 flex-shrink-0">
          −
        </button>
        <input type="range" min={SENSITIVITY_MIN} max={SENSITIVITY_MAX} step={1} value={value}
          onChange={e=>onChange(Number(e.target.value))}
          className="flex-1 h-2 rounded-full appearance-none cursor-pointer"
          style={{ background:`linear-gradient(to right,#FF6B9D ${((value-SENSITIVITY_MIN)/(SENSITIVITY_MAX-SENSITIVITY_MIN))*100}%,rgba(255,255,255,.1) ${((value-SENSITIVITY_MIN)/(SENSITIVITY_MAX-SENSITIVITY_MIN))*100}%)` }}
        />
        <button onClick={()=>onChange(Math.min(SENSITIVITY_MAX,value+1))}
          className="w-7 h-7 rounded-full bg-white/10 text-white text-sm flex items-center justify-center active:bg-white/20 flex-shrink-0">
          +
        </button>
      </div>
      {value>=3 && <p className="text-yellow-400/65 text-[10px] font-body text-center">💡 Tốt cho mic điện thoại ở xa</p>}
    </div>
  );
}

// ─────────────────────────────────────────────
// SUB: Result screen
// ─────────────────────────────────────────────
function ResultScreen({ isWinner, winnerDog, isPrivate, opponentReady, onRematch, onLobby }: {
  isWinner:boolean; winnerDog:DogType; isPrivate:boolean|null;
  opponentReady:boolean; onRematch:()=>void; onLobby:()=>void;
}) {
  return (
    <motion.div initial={{opacity:0,scale:.85}} animate={{opacity:1,scale:1}}
      transition={{type:"spring",stiffness:200,damping:20}}
      className="flex flex-col items-center gap-4 text-center px-4 py-8 relative">

      {isWinner && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {["🎊","⭐","🎉","✨","🌟","💫"].map((e,i)=>(
            <motion.span key={i} className="absolute text-xl"
              style={{left:`${8+i*15}%`,top:"-5%"}}
              animate={{y:["0%","115%"],x:[0,i%2===0?25:-25],rotate:[0,360],opacity:[1,.6,0]}}
              transition={{duration:1.8+i*.25,repeat:Infinity,delay:i*.18,ease:"easeIn"}}>
              {e}
            </motion.span>
          ))}
        </div>
      )}

      <motion.div
        animate={isWinner?{rotate:[-10,10,-10],y:[0,-14,0]}:{y:[0,5,0]}}
        transition={{duration:.8,repeat:Infinity}} className="text-6xl">
        {isWinner?"🏆":"😢"}
      </motion.div>

      <div>
        <h2 className={`font-meme text-4xl ${isWinner?"text-game-yellow":"text-white/55"}`}
          style={isWinner?{textShadow:"0 0 25px #FFD93D,0 0 50px #FFD93D60"}:{}}>
          {isWinner?"CHIẾN THẮNG!":"THẤT BẠI!"}
        </h2>
        <p className="text-white/50 font-body text-sm mt-1">
          {isWinner?`🎉 ${winnerDog==="shiba"?"Shiba":"Husky"} sủa to nhất!`
                   :`💪 ${winnerDog==="shiba"?"Shiba":"Husky"} đã thắng!`}
        </p>
      </div>

      <div className="flex flex-col gap-2.5 w-full max-w-xs">
        <motion.button onClick={onRematch} whileTap={{scale:.95}}
          className="py-4 rounded-2xl text-white font-meme text-lg shadow-xl
            bg-gradient-to-r from-game-accent to-purple-600"
          style={{boxShadow:"0 0 20px rgba(255,107,157,.4)"}}>
          {isPrivate
            ? opponentReady
              ? "🔄 Chơi lại!"
              : <span className="flex items-center justify-center gap-2">
                  <motion.span animate={{rotate:360}} transition={{duration:1,repeat:Infinity,ease:"linear"}}>⏳</motion.span>
                  Chờ đối thủ...
                </span>
            : "🔍 Tìm trận mới!"}
        </motion.button>
        <motion.button onClick={onLobby} whileTap={{scale:.97}}
          className="py-3 bg-white/8 border border-white/15 rounded-2xl text-white/60 font-body text-sm">
          🏠 Về sảnh
        </motion.button>
      </div>
      <p className="text-white/25 text-xs font-body">
        {isPrivate?"↩ Ở lại phòng riêng":"↺ Tìm đối thủ ngẫu nhiên mới"}
      </p>
    </motion.div>
  );
}

// ─────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────
export default function GameView({
  gameState, myVolumeData, micStatus, volumeHistory,
  sensitivity, onSensitivityChange,
  onStartMic, onReturnToLobby, onRequestRematch,
  roomId, opponentRematchReady,
  callStatus, micEnabled, speakerEnabled, onToggleMic, onToggleSpeaker,
  onStartSimBark, onStopSimBark,
}: GameViewProps) {
  const shakeCtrl = useAnimation();
  const [testMode, setTestMode] = useState(false);
  const { screen, playerNumber, myDog, opponentDog, progress, countdown, result, isPrivateRoom } = gameState;

  const leftDog      = playerNumber===1 ? myDog       : opponentDog;
  const rightDog     = playerNumber===1 ? opponentDog : myDog;
  const leftIsMe     = playerNumber===1;
  const leftPN : PlayerNumber = playerNumber===1 ? 1 : 2;
  const rightPN: PlayerNumber = playerNumber===1 ? 2 : 1;

  const myDogState = useMemo((): DogState => {
    if (screen!=="playing") return "idle";
    if (result) return result.isWinner?"winning":"losing";
    if (myVolumeData.isMaxBark) return "max_bark";
    if (myVolumeData.volume>=22) return "barking";
    return "idle";
  }, [screen, myVolumeData, result]);

  useEffect(() => {
    if (myVolumeData.isMaxBark && screen==="playing")
      shakeCtrl.start({x:[-5,5,-4,4,-2,2,0],transition:{duration:.3}});
  }, [myVolumeData.isMaxBark, screen, shakeCtrl]);

  const vol     = myVolumeData.volume;
  const myColor = myDog==="shiba"?"#E8873A":"#8B9DC3";
  const micOK   = micStatus==="active";

  return (
    <motion.div animate={shakeCtrl} className="w-full flex flex-col min-h-dvh">

      {/* Header */}
      <div className="flex items-center justify-between pt-2 pb-1 px-3">
        <button onClick={onReturnToLobby}
          className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/10 text-white/50 text-xs font-body active:bg-white/15">
          ← Thoát
        </button>
        <div className="flex items-center gap-1.5">
          {roomId && <span className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/10 text-white/50 text-xs font-body">🏠 {roomId}</span>}
          <span className="px-2.5 py-1 rounded-lg bg-white/8 border border-white/10 text-white/50 text-xs font-body">
            {myDog==="shiba"?"🦊":"🐺"} P{playerNumber}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-between px-3 pb-4 gap-3">
        <AnimatePresence mode="wait">

          {/* WAITING */}
          {screen==="waiting" && (
            <motion.div key="w" initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}} exit={{opacity:0}}
              className="flex-1 flex flex-col items-center justify-center gap-5 text-center py-10">
              <motion.div animate={{rotate:360}} transition={{duration:2.5,repeat:Infinity,ease:"linear"}} className="text-6xl">🔍</motion.div>
              <div>
                <h2 className="font-meme text-2xl text-white">Đang tìm đối thủ...</h2>
                <p className="text-white/50 text-sm font-body mt-1">Vui lòng đợi 🐕</p>
              </div>
              <div className="flex gap-2">
                {[0,1,2].map(i=>(
                  <motion.div key={i} className="w-2.5 h-2.5 rounded-full bg-game-accent"
                    animate={{y:[0,-10,0],opacity:[.3,1,.3]}} transition={{duration:.7,repeat:Infinity,delay:i*.2}}/>
                ))}
              </div>
              {roomId && (
                <div className="glass p-4 w-full max-w-xs">
                  <p className="text-white/50 text-xs font-body mb-1">Mã phòng:</p>
                  <p className="font-meme text-2xl text-game-yellow tracking-[.25em]">{roomId}</p>
                  <p className="text-white/30 text-xs font-body mt-1">Chia sẻ cho bạn bè!</p>
                </div>
              )}
              <button onClick={onReturnToLobby} className="text-white/30 text-xs font-body underline">Hủy</button>
            </motion.div>
          )}

          {/* ARENA */}
          {(screen==="countdown"||screen==="playing") && myDog && opponentDog && (
            <motion.div key="arena" initial={{opacity:0}} animate={{opacity:1}} className="flex-1 flex flex-col gap-3">

              {/* Call controls */}
              <div className="glass px-3 py-2">
                <CallControls
                  micEnabled={micEnabled} speakerEnabled={speakerEnabled}
                  callStatus={callStatus} onToggleMic={onToggleMic} onToggleSpeaker={onToggleSpeaker}/>
              </div>

              {/* Dogs */}
              <div className="relative">
                {screen==="countdown" && countdown!==null && (
                  <AnimatePresence><Countdown key={countdown} count={countdown}/></AnimatePresence>
                )}
                <div className={`flex items-end justify-between gap-2 px-1 transition-opacity
                  ${screen==="countdown"?"opacity-35":"opacity-100"}`}>
                  <motion.div animate={leftIsMe&&myVolumeData.isMaxBark?{x:[0,8,0]}:{}} transition={{duration:.12,repeat:3}}>
                    {leftDog&&<DogCharacter dogType={leftDog} dogState={leftIsMe?myDogState:"idle"}
                      volume={leftIsMe?vol:0} isMyCharacter={leftIsMe} playerNumber={leftPN} size="sm"/>}
                  </motion.div>
                  <span className="font-meme text-white/15 text-[10px] uppercase tracking-widest pb-6">vs</span>
                  <motion.div animate={!leftIsMe&&myVolumeData.isMaxBark?{x:[0,-8,0]}:{}} transition={{duration:.12,repeat:3}}>
                    {rightDog&&<DogCharacter dogType={rightDog as DogType} dogState={!leftIsMe?myDogState:"idle"}
                      volume={!leftIsMe?vol:0} isMyCharacter={!leftIsMe} playerNumber={rightPN} size="sm"/>}
                  </motion.div>
                </div>
              </div>

              {/* Progress bar */}
              <div className={`transition-opacity ${screen==="countdown"?"opacity-40":"opacity-100"}`}>
                <ProgressBar progress={progress} myVolume={vol} playerNumber={playerNumber!}/>
              </div>

              {/* Mic + sensitivity panel */}
              {screen==="playing" && (
                <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} className="glass p-3 flex flex-col gap-3">
                  {micOK ? (
                    <>
                      <div className="flex items-center gap-2">
                        <motion.span className="text-xl flex-shrink-0"
                          animate={myVolumeData.isBarking?{scale:[1,1.35,1]}:{}}
                          transition={{duration:.25,repeat:myVolumeData.isBarking?Infinity:0}}>🎤</motion.span>
                        <div className="flex-1 min-w-0">
                          <span className={`font-meme text-sm ${myVolumeData.isMaxBark?"text-red-400":myVolumeData.isBarking?"text-game-yellow":"text-white/40"}`}>
                            {myVolumeData.isMaxBark?"🔥 MAX!":myVolumeData.isBarking?"🐕 Woof!":"Đang lắng nghe..."}
                          </span>
                        </div>
                        <span className={`font-meme text-xs tabular-nums px-1.5 py-0.5 rounded ${vol>0?"text-white/65 bg-white/8":"text-white/20"}`}>
                          {vol}<span className="text-[9px]">dB</span>
                        </span>
                        <VolMeter volume={vol} color={myColor}/>
                      </div>
                      <Waveform history={volumeHistory} color={myColor} active/>
                      <div className="pt-1 border-t border-white/8">
                        <SensSlider value={sensitivity} onChange={onSensitivityChange}/>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-2xl flex-shrink-0">🎤</span>
                      <div className="flex-1">
                        <p className="font-meme text-white text-sm">Chưa bật Microphone</p>
                        <p className="text-white/40 text-xs font-body">Cần mic để tham gia!</p>
                      </div>
                      <motion.button onClick={onStartMic} whileTap={{scale:.93}}
                        className="px-3 py-2 bg-game-accent/80 rounded-xl text-white font-meme text-xs flex-shrink-0">
                        Bật ngay
                      </motion.button>
                    </div>
                  )}

                  {/* ── Tap-to-Bark test mode ── */}
                  <div className="border-t border-white/8 pt-2 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-white/35 text-[10px] font-body">🧪 Chế độ Test (không cần mic)</span>
                      <button onClick={() => setTestMode(m => !m)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-meme transition-all
                          ${testMode?"bg-game-accent/20 border border-game-accent/50 text-game-accent":"bg-white/8 border border-white/15 text-white/35"}`}>
                        {testMode ? "ON ✓" : "OFF"}
                      </button>
                    </div>
                    {callStatus==="connected" && !testMode && (
                      <p className="text-yellow-400/65 text-[9px] font-body leading-snug">
                        ⚠️ Cùng phòng? Tiếng loa có thể bị nhầm là sủa. Dùng tai nghe hoặc bật Test mode.
                      </p>
                    )}
                    {testMode && (
                      <motion.div initial={{opacity:0}} animate={{opacity:1}}>
                        <motion.button
                          onPointerDown={onStartSimBark} onPointerUp={onStopSimBark} onPointerLeave={onStopSimBark}
                          className="w-full py-5 rounded-2xl font-meme text-xl text-white select-none
                            bg-gradient-to-b from-game-accent/80 to-purple-700/80 border-2 border-game-accent/60"
                          style={{ touchAction:"none", WebkitUserSelect:"none" as React.CSSProperties["WebkitUserSelect"] }}
                          whileTap={{ scale:.95, boxShadow:"0 0 30px rgba(255,107,157,.6)" }}>
                          🐕 Giữ để Sủa!
                        </motion.button>
                        <p className="text-white/25 text-[9px] font-body text-center mt-1">Giữ ngón tay = sủa liên tục</p>
                      </motion.div>
                    )}
                  </div>

                </motion.div>
              )}
            </motion.div>
          )}

          {/* RESULT */}
          {screen==="result" && result && (
            <motion.div key="result" initial={{opacity:0}} animate={{opacity:1}} className="flex-1 relative">
              <ResultScreen
                isWinner={result.isWinner} winnerDog={result.winnerDog}
                isPrivate={isPrivateRoom}  opponentReady={opponentRematchReady}
                onRematch={onRequestRematch} onLobby={onReturnToLobby}/>
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* Landscape warning */}
      <div className="landscape-warning fixed inset-0 z-50 bg-[#0F0520]/95
        items-center justify-center flex-col gap-3 text-center p-6">
        <span className="text-5xl">📱</span>
        <p className="font-meme text-white text-xl">Xoay màn hình dọc để chơi!</p>
      </div>
    </motion.div>
  );
}
