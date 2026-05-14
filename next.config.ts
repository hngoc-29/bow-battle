import type { NextConfig } from "next";

/**
 * Cấu hình Next.js cho Bow-wow Battle
 * Tắt strict mode React để tránh double-render gây lỗi Socket.io
 */
const nextConfig: NextConfig = {
  reactStrictMode: false, // Quan trọng: tắt để Socket.io không bị kết nối 2 lần
  // Cho phép server-side rendering hoạt động đúng với custom server
  output: "standalone",
};

export default nextConfig;
