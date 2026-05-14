"use client";

import { motion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";
import type { PlayerNumber } from "@/types/game";

interface ProgressBarProps {
  progress: number;    // 0–100
  myVolume: number;
  playerNumber: PlayerNumber;
}

export default function ProgressBar({ progress, myVolume, playerNumber }: ProgressBarProps) {
  // ── Spring (lò xo) cho cảm giác vật lý ──────
  const spring = useSpring(progress, { stiffness: 130, damping: 22, mass: 0.7 });
  useEffect(() => { spring.set(progress); }, [progress, spring]);

  const shibaW  = useTransform(spring, (v) => `${v}%`);
  const huskyW  = useTransform(spring, (v) => `${100 - v}%`);
  const markerL = useTransform(spring, (v) => `${v}%`);

  const shibaWinning = progress > 68;
  const huskyWinning = progress < 32;
  const danger       = progress > 82 || progress < 18;

  // Cường độ rung của marker theo volume mình
  const myShaking = myVolume > 55;

  return (
    <div className="w-full flex flex-col gap-2 px-1">
      {/* ── Nhãn 2 bên ── */}
      <div className="flex justify-between items-center px-0.5">
        <span className={`font-meme text-xs flex items-center gap-1 transition-colors
          ${shibaWinning ? "text-orange-400" : "text-white/50"}`}>
          🦊 {shibaWinning ? "ĐANG THẮNG!" : "Shiba"}
        </span>
        <span className={`font-meme text-xs flex items-center gap-1 transition-colors
          ${huskyWinning ? "text-blue-400" : "text-white/50"}`}>
          {huskyWinning ? "ĐANG THẮNG!" : "Husky"} 🐺
        </span>
      </div>

      {/* ── Thanh chính ── */}
      <div className="progress-track">
        {/* Cảnh báo nguy hiểm */}
        {danger && (
          <motion.div
            className="absolute inset-0 rounded-full border-[3px] border-red-500 z-20 pointer-events-none"
            animate={{ opacity: [.5, 1, .5] }}
            transition={{ duration: .5, repeat: Infinity }}
          />
        )}

        {/* Thanh Shiba (trái → phải) */}
        <motion.div
          className="absolute left-0 top-0 h-full rounded-l-full bg-gradient-to-r from-orange-500 to-amber-400"
          style={{ width: shibaW }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent"/>
        </motion.div>

        {/* Thanh Husky (phải → trái) */}
        <motion.div
          className="absolute right-0 top-0 h-full rounded-r-full bg-gradient-to-l from-indigo-500 to-blue-400"
          style={{ width: huskyW }}
        >
          <div className="absolute inset-0 bg-gradient-to-l from-transparent via-white/15 to-transparent"/>
        </motion.div>

        {/* ── Marker giữa (xương) ── */}
        <motion.div
          className="absolute top-0 h-full z-10 flex items-center justify-center"
          style={{ left: markerL, x: "-50%" }}
          animate={myShaking ? { x: ["-50%", "calc(-50% + 5px)", "-50%", "calc(-50% - 5px)", "-50%"] } : { x: "-50%" }}
          transition={myShaking ? { duration: .12, repeat: Infinity } : { duration: .25 }}
        >
          <div className="w-1.5 h-full bg-white/80 shadow-[0_0_8px_rgba(255,255,255,.7)]"/>
          <div className="absolute bg-white rounded-full w-9 h-9 flex items-center justify-center shadow-xl border-2 border-gray-100">
            <span className="text-base leading-none">🦴</span>
          </div>
        </motion.div>
      </div>

      {/* ── Percentages ── */}
      <div className="flex items-center gap-2">
        <span className={`font-meme text-xs tabular-nums min-w-[2.5rem] text-right
          ${shibaWinning ? "text-orange-400" : "text-white/40"}`}>
          {Math.round(progress)}%
        </span>
        {/* Mini bar */}
        <div className="flex-1 h-1.5 bg-black/40 rounded-full overflow-hidden">
          <motion.div className="h-full bg-gradient-to-r from-orange-500 to-blue-500 rounded-full"
            style={{ width: shibaW }}/>
        </div>
        <span className={`font-meme text-xs tabular-nums min-w-[2.5rem]
          ${huskyWinning ? "text-blue-400" : "text-white/40"}`}>
          {Math.round(100 - progress)}%
        </span>
      </div>
    </div>
  );
}
