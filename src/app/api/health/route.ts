/**
 * Health Check API Route
 * Dùng để Docker HEALTHCHECK kiểm tra ứng dụng còn sống không
 * GET /api/health → { status: "ok", ... }
 */

import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "bow-wow-battle",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    },
    { status: 200 }
  );
}
