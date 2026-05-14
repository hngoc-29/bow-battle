"use client";

import { motion, useAnimation, Variants } from "framer-motion";
import { useEffect, useMemo } from "react";
import type { DogType, DogState } from "@/types/game";

// ─────────────────────────────────────────────
// PROPS
// ─────────────────────────────────────────────
interface DogCharacterProps {
  dogType: DogType;
  dogState: DogState;
  volume: number;
  isMyCharacter: boolean;
  playerNumber: 1 | 2;
  /** "sm" = 90px (mobile), "md" = 130px (tablet+) */
  size?: "sm" | "md";
}

// ─────────────────────────────────────────────
// ANIMATION VARIANTS
// ─────────────────────────────────────────────
const dogVariants: Variants = {
  idle: {
    y: [0, -5, 0],
    transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
  },
  barking: {
    y: [0, -10, 2, -8, 0],
    transition: { duration: 0.35, repeat: Infinity },
  },
  max_bark: {
    rotate: [-4, 4, -3, 3, 0],
    y: [0, -14, 0],
    scale: [1, 1.07, 1],
    transition: { duration: 0.18, repeat: Infinity },
  },
  winning: {
    rotate: [-6, 6, -6, 6, 0],
    y: [0, -18, 0],
    transition: { duration: 0.45, repeat: Infinity },
  },
  losing: {
    y: [0, 4, 0],
    opacity: [1, 0.65, 1],
    transition: { duration: 1.4, repeat: Infinity },
  },
};

// ─────────────────────────────────────────────
// SVG — SHIBA INU
// ─────────────────────────────────────────────
function ShibaSVG({
  isBarking,
  volume,
  w,
  h,
}: {
  isBarking: boolean;
  volume: number;
  w: number;
  h: number;
}) {
  const open = Math.min(volume / 80, 1); // 0-1 mức há miệng

  return (
    <svg viewBox="0 0 200 220" width={w} height={h} xmlns="http://www.w3.org/2000/svg">
      {/* Đuôi xoắn */}
      <path d="M30 140 Q-18 112 -8 82 Q2 52 30 62 Q58 72 48 102 Q38 122 20 122"
        fill="#E8873A" stroke="#C4622A" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M26 130 Q-8 107 0 82 Q8 57 26 65 Q44 73 36 98 Q28 114 16 114"
        fill="#F5E6C8" opacity=".8"/>

      {/* Thân */}
      <ellipse cx="115" cy="155" rx="62" ry="52" fill="#E8873A"/>
      <ellipse cx="115" cy="165" rx="38" ry="32" fill="#F5E6C8"/>

      {/* Chân */}
      <rect x="82"  y="188" width="22" height="32" rx="11" fill="#E8873A"/>
      <ellipse cx="93"  cy="220" rx="13" ry="7" fill="#C4622A"/>
      <rect x="118" y="188" width="22" height="32" rx="11" fill="#E8873A"/>
      <ellipse cx="129" cy="220" rx="13" ry="7" fill="#C4622A"/>
      <rect x="65"  y="185" width="20" height="28" rx="10" fill="#D4762A"/>
      <rect x="140" y="185" width="20" height="28" rx="10" fill="#D4762A"/>

      {/* Đầu */}
      <circle cx="120" cy="95" r="58" fill="#E8873A"/>
      <ellipse cx="120" cy="108" rx="44" ry="36" fill="#F5E6C8"/>

      {/* Tai trái */}
      <polygon points="80,55 65,14 100,44" fill="#E8873A" stroke="#C4622A" strokeWidth="2"/>
      <polygon points="82,52 70,21 98,43" fill="#FFAEB4" opacity=".8"/>
      {/* Tai phải */}
      <polygon points="155,55 168,14 140,44" fill="#E8873A" stroke="#C4622A" strokeWidth="2"/>
      <polygon points="153,52 164,21 142,43" fill="#FFAEB4" opacity=".8"/>

      {/* Mắt trái */}
      <circle cx="100" cy="88" r="13" fill="#2D1810"/>
      <circle cx="100" cy="88" r="9"  fill="#1A0D08"/>
      <circle cx="104" cy="84" r="4"  fill="white"/>
      <circle cx="106" cy="85" r="2"  fill="white" opacity=".6"/>
      {/* Mắt phải */}
      <circle cx="140" cy="88" r="13" fill="#2D1810"/>
      <circle cx="140" cy="88" r="9"  fill="#1A0D08"/>
      <circle cx="144" cy="84" r="4"  fill="white"/>
      <circle cx="146" cy="85" r="2"  fill="white" opacity=".6"/>

      {/* Mũi */}
      <ellipse cx="120" cy="107" rx="12" ry="9" fill="#1A0D08"/>
      <ellipse cx="117" cy="104" rx="4"  ry="3" fill="#3D2020"/>

      {/* Miệng */}
      {isBarking ? (
        <g>
          <ellipse cx="120" cy={120 + open * 14} rx={20 + open * 8} ry={10 + open * 10} fill="#1A0D08"/>
          <ellipse cx="120" cy={126 + open * 12} rx={14 + open * 5} ry={9  + open * 7}  fill="#FF7BAC"/>
          <path d={`M${106-open*3} ${130+open*12} Q120 ${142+open*9} ${134+open*3} ${130+open*12}`} fill="#FF5599"/>
          <rect x="108" y="117" width="8" height="7" rx="3" fill="white"/>
          <rect x="118" y="117" width="8" height="7" rx="3" fill="white"/>
          <rect x="128" y="117" width="8" height="7" rx="3" fill="white"/>
        </g>
      ) : (
        <path d="M104 118 Q120 130 136 118" stroke="#1A0D08" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
      )}

      {/* Má hồng */}
      <circle cx="88"  cy="105" r="10" fill="#FFB4BC" opacity=".45"/>
      <circle cx="152" cy="105" r="10" fill="#FFB4BC" opacity=".45"/>
    </svg>
  );
}

// ─────────────────────────────────────────────
// SVG — HUSKY
// ─────────────────────────────────────────────
function HuskySVG({
  isBarking,
  volume,
  w,
  h,
}: {
  isBarking: boolean;
  volume: number;
  w: number;
  h: number;
}) {
  const open = Math.min(volume / 80, 1);

  return (
    <svg viewBox="0 0 200 230" width={w} height={h} xmlns="http://www.w3.org/2000/svg">
      {/* Đuôi */}
      <g transform="translate(150,115) rotate(-30)">
        <ellipse cx="0" cy="0" rx="16" ry="44" fill="#8B9DC3"/>
        <ellipse cx="0" cy="0" rx="10" ry="38" fill="#E8EDF5"/>
        <ellipse cx="-8" cy="-28" rx="6" ry="14" fill="#8B9DC3" opacity=".6"/>
        <ellipse cx="8"  cy="-23" rx="6" ry="14" fill="#8B9DC3" opacity=".6"/>
      </g>

      {/* Thân */}
      <ellipse cx="100" cy="160" rx="65" ry="55" fill="#8B9DC3"/>
      <ellipse cx="100" cy="170" rx="42" ry="36" fill="#E8EDF5"/>
      <ellipse cx="100" cy="148" rx="40" ry="20" fill="#6B7FA3" opacity=".5"/>

      {/* Chân */}
      <rect x="66"  y="192" width="24" height="36" rx="12" fill="#8B9DC3"/>
      <ellipse cx="78"  cy="228" rx="14" ry="8" fill="#5A6E8C"/>
      <rect x="110" y="192" width="24" height="36" rx="12" fill="#8B9DC3"/>
      <ellipse cx="122" cy="228" rx="14" ry="8" fill="#5A6E8C"/>
      <rect x="48"  y="190" width="22" height="30" rx="11" fill="#7A8DB3"/>
      <rect x="130" y="190" width="22" height="30" rx="11" fill="#7A8DB3"/>

      {/* Đầu */}
      <ellipse cx="100" cy="95" rx="58" ry="55" fill="#8B9DC3"/>
      <ellipse cx="100" cy="105" rx="42" ry="38" fill="#E8EDF5"/>
      <path d="M60 70 Q100 55 140 70 L140 90 Q100 80 60 90Z" fill="#6B7FA3" opacity=".6"/>

      {/* Tai trái */}
      <polygon points="65,60 48,8 90,50"   fill="#8B9DC3" stroke="#5A6E8C" strokeWidth="2"/>
      <polygon points="67,57 55,16 86,50"   fill="#FFAEB4" opacity=".7"/>
      {/* Tai phải */}
      <polygon points="135,60 152,8 110,50" fill="#8B9DC3" stroke="#5A6E8C" strokeWidth="2"/>
      <polygon points="133,57 145,16 114,50" fill="#FFAEB4" opacity=".7"/>

      {/* Mắt xanh (đặc trưng Husky) */}
      <circle cx="82"  cy="88" r="14" fill="#1A1A2E"/>
      <circle cx="82"  cy="88" r="10" fill="#1E5FA8"/>
      <circle cx="82"  cy="88" r="6"  fill="#0D3B7A"/>
      <circle cx="86"  cy="84" r="4"  fill="white"/>
      <circle cx="88"  cy="85" r="2"  fill="white" opacity=".6"/>

      <circle cx="118" cy="88" r="14" fill="#1A1A2E"/>
      <circle cx="118" cy="88" r="10" fill="#1E5FA8"/>
      <circle cx="118" cy="88" r="6"  fill="#0D3B7A"/>
      <circle cx="122" cy="84" r="4"  fill="white"/>
      <circle cx="124" cy="85" r="2"  fill="white" opacity=".6"/>

      {/* Markings mặt */}
      <path d="M68 78 Q75 72 82 76"  stroke="#B0BBD0" strokeWidth="2" fill="none" opacity=".6"/>
      <path d="M132 78 Q125 72 118 76" stroke="#B0BBD0" strokeWidth="2" fill="none" opacity=".6"/>

      {/* Mũi */}
      <ellipse cx="100" cy="112" rx="14" ry="10" fill="#1A1A2E"/>
      <ellipse cx="96"  cy="109" rx="5"  ry="4"  fill="#2D2D4E"/>

      {/* Miệng */}
      {isBarking ? (
        <g>
          <ellipse cx="100" cy={122+open*15} rx={22+open*10} ry={11+open*11} fill="#1A1A2E"/>
          <ellipse cx="100" cy={128+open*13} rx={16+open*6}  ry={10+open*8}  fill="#FF7BAC"/>
          <path d={`M${84-open*3} ${132+open*13} Q100 ${145+open*9} ${116+open*3} ${132+open*13}`} fill="#FF5599"/>
          <rect x="88" y="119" width="8" height="8" rx="3" fill="white"/>
          <rect x="98" y="119" width="8" height="8" rx="3" fill="white"/>
          <rect x="108" y="119" width="8" height="8" rx="3" fill="white"/>
        </g>
      ) : (
        <path d="M85 122 Q100 134 115 122" stroke="#1A1A2E" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
      )}

      {/* Má */}
      <circle cx="70"  cy="106" r="10" fill="#B4C4E8" opacity=".45"/>
      <circle cx="130" cy="106" r="10" fill="#B4C4E8" opacity=".45"/>
    </svg>
  );
}

// ─────────────────────────────────────────────
// COMPONENT CHÍNH
// ─────────────────────────────────────────────
export default function DogCharacter({
  dogType,
  dogState,
  volume,
  isMyCharacter,
  playerNumber,
  size = "md",
}: DogCharacterProps) {
  const controls = useAnimation();

  // Kích thước SVG theo prop size
  const { w, h } = useMemo(() => {
    if (size === "sm") return { w: 90,  h: dogType === "shiba" ? 99  : 104 };
    return               { w: 130, h: dogType === "shiba" ? 143 : 150 };
  }, [size, dogType]);

  // Scale theo volume (hiệu ứng "phình to khi sủa")
  const scale = useMemo(() => {
    if (dogState === "max_bark") return 1 + (volume / 100) * 0.12;
    if (dogState === "barking")  return 1 + (volume / 100) * 0.06;
    return 1;
  }, [dogState, volume]);

  const glowColor  = dogType === "shiba" ? "#E8873A" : "#8B9DC3";
  const glowAmount = dogState === "max_bark" ? (volume / 100) * 24 : 0;

  useEffect(() => { controls.start(dogState); }, [dogState, controls]);

  const isBarking = dogState === "barking" || dogState === "max_bark";

  return (
    <div className="flex flex-col items-center gap-1.5">
      {/* Badge tên */}
      <div
        className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-body whitespace-nowrap
          ${isMyCharacter ? "bg-game-yellow text-gray-900" : "bg-white/10 text-white/70"}`}
      >
        {isMyCharacter ? "⭐ Bạn" : "👾 Đối thủ"}
      </div>

      {/* Nhân vật + glow */}
      <motion.div
        animate={controls}
        variants={dogVariants}
        initial="idle"
        style={{ filter: glowAmount > 0 ? `drop-shadow(0 0 ${glowAmount}px ${glowColor})` : "drop-shadow(0 3px 6px rgba(0,0,0,.4))" }}
      >
        <motion.div
          animate={{ scale }}
          transition={{ type: "spring", stiffness: 280, damping: 18 }}
          /* Lật ngang để 2 chó đối mặt nhau */
          style={{ transform: isMyCharacter ? "scaleX(1)" : "scaleX(-1)" }}
        >
          {dogType === "shiba"
            ? <ShibaSVG isBarking={isBarking} volume={volume} w={w} h={h}/>
            : <HuskySVG isBarking={isBarking} volume={volume} w={w} h={h}/>
          }
        </motion.div>

        {/* Particles khi max bark */}
        {dogState === "max_bark" && (
          <div className="absolute inset-0 pointer-events-none">
            {["💥","⚡","🔥"].map((e, i) => (
              <motion.span key={i} className="absolute text-lg"
                style={{ left: `${15 + i * 30}%`, top: `${5 + (i%2)*15}%` }}
                animate={{ y: [-8,-24,-8], opacity: [1,.4,1], scale: [1,1.4,1] }}
                transition={{ duration: .4, repeat: Infinity, delay: i * .12 }}
              >{e}</motion.span>
            ))}
          </div>
        )}
      </motion.div>

      {/* Tên nhân vật */}
      <p className={`font-meme text-white leading-none ${size === "sm" ? "text-sm" : "text-base"}`}>
        {dogType === "shiba" ? "🦊 Shiba" : "🐺 Husky"}
      </p>
    </div>
  );
}
