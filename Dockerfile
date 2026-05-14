# ╔══════════════════════════════════════════════════════════╗
# ║  DOCKERFILE - BOW-WOW BATTLE                             ║
# ║  Multi-stage build: Build → Production                   ║
# ║  Next.js + Socket.io chạy trên một cổng duy nhất         ║
# ╚══════════════════════════════════════════════════════════╝

# ─────────────────────────────────────────────
# STAGE 1: deps — Cài đặt dependencies
# ─────────────────────────────────────────────
FROM node:20-alpine AS deps

# Cài đặt các gói hệ thống cần thiết
RUN apk add --no-cache libc6-compat python3 make g++

WORKDIR /app

# Sao chép file khai báo dependencies trước (tận dụng Docker cache)
COPY package.json package-lock.json* ./

# Cài đặt production + dev dependencies (cần devDeps để build)
RUN npm ci --frozen-lockfile


# ─────────────────────────────────────────────
# STAGE 2: builder — Build Next.js và compile server
# ─────────────────────────────────────────────
FROM node:20-alpine AS builder

RUN apk add --no-cache libc6-compat

WORKDIR /app

# Copy dependencies từ stage deps
COPY --from=deps /app/node_modules ./node_modules

# Copy toàn bộ source code
COPY . .

# Biến môi trường cho build (không phải runtime)
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build Next.js (tạo thư mục .next)
RUN npm run build

# Compile Custom Server TypeScript → JavaScript
# Output: dist/server.js
RUN npx tsc --project tsconfig.server.json


# ─────────────────────────────────────────────
# STAGE 3: runner — Image production tối giản
# ─────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

# Biến môi trường production
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Tạo user không phải root để tăng bảo mật
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy Next.js standalone output (bao gồm server.js của Next.js)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Copy thư mục public — tạo trước nếu không có assets tĩnh
RUN mkdir -p ./public
COPY --from=builder /app/public/. ./public/

# Copy compiled custom server (dist/server.js)
COPY --from=builder /app/dist ./dist

# Copy node_modules cần thiết cho runtime Socket.io
# (standalone đã bao gồm Next.js deps, cần thêm socket.io)
COPY --from=deps /app/node_modules/socket.io ./node_modules/socket.io
COPY --from=deps /app/node_modules/socket.io-adapter ./node_modules/socket.io-adapter
COPY --from=deps /app/node_modules/socket.io-parser ./node_modules/socket.io-parser
COPY --from=deps /app/node_modules/engine.io ./node_modules/engine.io
COPY --from=deps /app/node_modules/engine.io-parser ./node_modules/engine.io-parser
COPY --from=deps /app/node_modules/@socket.io ./node_modules/@socket.io
COPY --from=deps /app/node_modules/ws ./node_modules/ws
COPY --from=deps /app/node_modules/cors ./node_modules/cors

# Cấp quyền cho user nextjs
RUN chown -R nextjs:nodejs /app

# Chạy với user không phải root
USER nextjs

# Expose cổng ứng dụng
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health 2>/dev/null || exit 1

# Lệnh khởi động: chạy custom server đã compile
# server.js sẽ khởi động cả Next.js và Socket.io
CMD ["node", "dist/server.js"]
