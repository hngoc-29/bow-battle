import type { Config } from "tailwindcss";

/**
 * Cấu hình TailwindCSS cho Bow-wow Battle
 * Bảng màu theo phong cách "Meme vui nhộn"
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Màu sắc tùy chỉnh theo theme game
      colors: {
        "shiba-orange": "#E8873A",
        "shiba-dark": "#C4622A",
        "husky-gray": "#8B9DC3",
        "husky-dark": "#5A6E8C",
        "game-bg": "#0F0520",
        "game-accent": "#FF6B9D",
        "game-yellow": "#FFD93D",
        "game-green": "#6BCB77",
      },
      // Font chữ vui nhộn
      fontFamily: {
        meme: ["'Fredoka One'", "cursive"],
        body: ["'Nunito'", "sans-serif"],
      },
      // Animation tùy chỉnh
      keyframes: {
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%": { transform: "translateX(-8px) rotate(-2deg)" },
          "40%": { transform: "translateX(8px) rotate(2deg)" },
          "60%": { transform: "translateX(-5px) rotate(-1deg)" },
          "80%": { transform: "translateX(5px) rotate(1deg)" },
        },
        bounce_custom: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        pulse_glow: {
          "0%, 100%": { boxShadow: "0 0 5px #FF6B9D, 0 0 10px #FF6B9D" },
          "50%": { boxShadow: "0 0 20px #FF6B9D, 0 0 40px #FF6B9D, 0 0 60px #FF6B9D" },
        },
      },
      animation: {
        shake: "shake 0.5s ease-in-out",
        bounce_custom: "bounce_custom 0.8s ease-in-out infinite",
        pulse_glow: "pulse_glow 1.5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
