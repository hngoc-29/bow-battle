"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence, Variants } from "framer-motion";
import type { GameMode } from "@/types/game";

// ─────────────────────────────────────────────
interface LobbyProps {
  onJoinQueue: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (roomId: string) => void;
  errorMessage: string | null;
  isConnected: boolean;
}

// ─────────────────────────────────────────────
// ANIMATIONS
// ─────────────────────────────────────────────
const listVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: .1, delayChildren: .05 } },
};
const itemVariants: Variants = {
  hidden:   { opacity: 0, y: 22, scale: .96 },
  visible:  { opacity: 1, y: 0,  scale: 1,
    transition: { type: "spring", stiffness: 220, damping: 20 } },
};

// ─────────────────────────────────────────────
// SUB: Mode card
// ─────────────────────────────────────────────
function ModeCard({
  icon, title, desc,
  accent, selected, onClick,
}: {
  icon: string; title: string; desc: string;
  accent: string; selected: boolean; onClick: () => void;
}) {
  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: .97 }}
      className={`relative w-full text-left p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer
        ${selected
          ? `border-[${accent}] bg-[${accent}]/10`
          : "border-white/10 bg-white/[.04] active:bg-white/[.08]"}`}
      style={selected ? {
        borderColor: accent,
        backgroundColor: `${accent}18`,
        boxShadow: `0 0 22px ${accent}30`,
      } : {}}
    >
      {selected && (
        <motion.div initial={{ scale:0 }} animate={{ scale:1 }}
          className="absolute top-3 right-3 w-5 h-5 bg-white rounded-full flex items-center justify-center text-gray-900 text-xs font-bold">
          ✓
        </motion.div>
      )}
      <div className="flex items-center gap-3 pr-6">
        <span className="text-3xl flex-shrink-0">{icon}</span>
        <div>
          <p className="font-meme text-white text-base leading-tight">{title}</p>
          <p className="text-white/50 text-xs font-body mt-0.5 leading-snug">{desc}</p>
        </div>
      </div>
    </motion.button>
  );
}

// ─────────────────────────────────────────────
// COMPONENT CHÍNH
// ─────────────────────────────────────────────
export default function Lobby({
  onJoinQueue, onCreateRoom, onJoinRoom,
  errorMessage, isConnected,
}: LobbyProps) {
  const [mode,      setMode]      = useState<GameMode | null>(null);
  const [roomInput, setRoomInput] = useState("");
  const [busy,      setBusy]      = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleMode = (m: GameMode) => {
    setMode(m);
    if (m === "private_join") setTimeout(() => inputRef.current?.focus(), 80);
  };

  const handleStart = () => {
    if (!mode || busy) return;
    setBusy(true);
    switch (mode) {
      case "random":          onJoinQueue();                break;
      case "private_create":  onCreateRoom();               break;
      case "private_join":
        if (!roomInput.trim()) { setBusy(false); return; }
        onJoinRoom(roomInput.trim());
        break;
    }
    setTimeout(() => setBusy(false), 3000);
  };

  const btnLabel = busy ? "⏳ Đang xử lý..."
    : mode === "random"          ? "🎲 Tìm đối thủ!"
    : mode === "private_create"  ? "🏠 Tạo phòng!"
    : mode === "private_join"    ? "🚪 Vào phòng!"
    : "Chọn chế độ chơi";

  const canStart = !!mode
    && !(mode === "private_join" && roomInput.trim().length < 4)
    && isConnected && !busy;

  return (
    <motion.div
      variants={listVariants} initial="hidden" animate="visible"
      className="flex flex-col gap-4 pb-6"
    >
      {/* ── HERO ── */}
      <motion.div variants={itemVariants} className="text-center pt-4">
        <motion.div
          animate={{ rotate:[-2,2,-2], y:[0,-8,0] }}
          transition={{ duration:3, repeat:Infinity, ease:"easeInOut" }}
          className="inline-block mb-3"
        >
          <span className="text-7xl drop-shadow-2xl">🐕</span>
        </motion.div>
        <h1 className="font-meme text-5xl text-white leading-none">BOW-WOW</h1>
        <h2 className="font-meme text-3xl text-game-yellow">BATTLE</h2>
        <p className="text-white/50 text-sm font-body mt-1.5">
          Sủa to hơn đối thủ để chiến thắng! 🎤
        </p>
      </motion.div>

      {/* ── KẾT NỐI ── */}
      <motion.div variants={itemVariants}>
        <div className={`flex items-center justify-center gap-2 py-2 px-4 rounded-full text-xs font-body mx-auto w-fit
          ${isConnected
            ? "bg-green-500/12 text-green-400 border border-green-500/25"
            : "bg-red-500/12  text-red-400  border border-red-500/25"}`}>
          <motion.div
            className={`w-1.5 h-1.5 rounded-full ${isConnected ? "bg-green-400" : "bg-red-400"}`}
            animate={{ opacity: isConnected ? [1,.3,1] : 1 }}
            transition={{ duration:1.5, repeat:Infinity }}/>
          {isConnected ? "✅ Server online" : "❌ Mất kết nối..."}
        </div>
      </motion.div>

      {/* ── CHỌN CHẾ ĐỘ ── */}
      <motion.div variants={itemVariants} className="flex flex-col gap-2.5">
        <p className="font-meme text-white/50 text-xs uppercase tracking-widest pl-1">
          Chọn chế độ chơi:
        </p>
        <ModeCard icon="🎲" title="Ghép ngẫu nhiên"
          desc="Tự động tìm người chơi đang chờ"
          accent="#FF6B9D" selected={mode === "random"}
          onClick={() => handleMode("random")}/>
        <ModeCard icon="🏠" title="Tạo phòng riêng"
          desc="Nhận mã phòng, chia sẻ cho bạn bè"
          accent="#FFD93D" selected={mode === "private_create"}
          onClick={() => handleMode("private_create")}/>
        <ModeCard icon="🔑" title="Vào phòng bạn bè"
          desc="Nhập mã 6 ký tự để tham gia"
          accent="#6BCB77" selected={mode === "private_join"}
          onClick={() => handleMode("private_join")}/>
      </motion.div>

      {/* ── INPUT MÃ PHÒNG ── */}
      <AnimatePresence>
        {mode === "private_join" && (
          <motion.div
            initial={{ opacity:0, height:0 }} animate={{ opacity:1, height:"auto" }}
            exit={{ opacity:0, height:0 }}
            transition={{ type:"spring", stiffness:280, damping:26 }}
          >
            <div className="relative">
              <input
                ref={inputRef}
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                value={roomInput}
                onChange={e => setRoomInput(e.target.value.toUpperCase().slice(0, 6))}
                onKeyDown={e => e.key === "Enter" && canStart && handleStart()}
                placeholder="MÃPHÒNG"
                className="w-full px-4 py-4 rounded-2xl bg-white/8 border-2 border-green-500/40
                  text-white font-meme text-2xl text-center tracking-[.3em] placeholder:text-white/20
                  focus:outline-none focus:border-green-500 transition-colors"
                maxLength={6} spellCheck={false} autoComplete="off"
              />
              {roomInput && (
                <button onClick={() => setRoomInput("")}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 text-xl active:text-white/70 p-1">
                  ×
                </button>
              )}
            </div>
            <p className="text-white/35 text-xs font-body text-center mt-1.5">
              {roomInput.length}/6 ký tự {roomInput.length === 6 && "✅"}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── LỖI ── */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
            className="px-4 py-3 bg-red-500/12 border border-red-500/35 rounded-xl
              text-red-400 text-sm font-body text-center"
          >
            {errorMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── NÚT BẮT ĐẦU ── */}
      <motion.div variants={itemVariants}>
        <motion.button
          onClick={handleStart}
          disabled={!canStart}
          whileTap={canStart ? { scale:.96 } : {}}
          className={`w-full py-5 rounded-2xl font-meme text-2xl transition-all duration-200
            ${canStart
              ? "bg-gradient-to-r from-game-accent via-pink-500 to-purple-600 text-white cursor-pointer"
              : "bg-white/8 text-white/25 cursor-not-allowed"}`}
          style={canStart ? { boxShadow: "0 0 24px rgba(255,107,157,.45), 0 6px 24px rgba(0,0,0,.35)" } : {}}
        >
          {busy
            ? <span className="flex items-center justify-center gap-2">
                <motion.span animate={{ rotate:360 }} transition={{ duration:1, repeat:Infinity, ease:"linear" }}>⏳</motion.span>
                {btnLabel}
              </span>
            : btnLabel}
        </motion.button>
      </motion.div>

      {/* ── HƯỚNG DẪN ── */}
      <motion.div variants={itemVariants}>
        <div className="glass p-4">
          <p className="font-meme text-white/70 text-sm text-center mb-3">📖 Cách chơi</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["🎤","Cấp quyền mic"],
              ["🐕","Sủa vào mic"],
              ["🏆","Đẩy hết sang đối thủ"],
              ["⚡","Sủa to = đẩy mạnh"],
            ].map(([icon, text], i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-base flex-shrink-0">{icon}</span>
                <span className="text-white/55 text-xs font-body leading-tight">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ── HTTPS TIP ── */}
      <motion.div variants={itemVariants}
        className="px-4 py-3 bg-yellow-500/8 border border-yellow-500/20 rounded-xl">
        <p className="text-yellow-400/80 text-xs font-body text-center leading-relaxed">
          📱 <strong>Test trên mobile?</strong>{" "}
          Chạy <code className="bg-white/10 px-1 rounded">npm run dev:https</code>{" "}
          rồi mở <code className="bg-white/10 px-1 rounded">https://[IP-máy-tính]:3000</code>
        </p>
      </motion.div>

      <motion.p variants={itemVariants}
        className="text-center text-white/15 text-xs font-body pb-2">
        🐕 Bow-wow Battle v2.0
      </motion.p>
    </motion.div>
  );
}
