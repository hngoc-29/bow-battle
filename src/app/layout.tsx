import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "🐕 Bow-wow Battle - Game Sủa Chó Đối Kháng",
  description:
    "Game real-time: Sủa vào mic để đẩy thanh tiến độ về phía đối thủ! 2 người chơi, 2 chú chó, 1 cuộc chiến âm thanh.",
  keywords: ["game", "microphone", "realtime", "multiplayer", "dog", "bark"],
  authors: [{ name: "Bow-wow Battle Team" }],
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🐕</text></svg>",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1, // Tắt zoom trên mobile để tránh nhảy khi sử dụng mic
  themeColor: "#1A0A2E",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <head>
        {/* Preload Google Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="no-select min-h-screen">
        {children}
      </body>
    </html>
  );
}
