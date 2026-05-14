# 🐕 Bow-wow Battle

> **Game đối kháng real-time**: Sủa vào mic để đẩy thanh tiến độ về phía đối thủ!

```
   🦊 ══════════════🦴══════════════🐺
 Shiba Inu   [████████▓░░░░░░░░]   Husky
             Sủa to hơn để thắng!
```

---

## 🎮 Gameplay

| Cơ chế | Mô tả |
|--------|-------|
| 🎤 Microphone | Nói/sủa vào mic để tạo âm lượng |
| 📊 Thanh tiến độ | Âm lượng đẩy thanh về phía đối thủ |
| 🏆 Chiến thắng | Đẩy hết 95% về bên kia là thắng |
| ⚡ Giới hạn | Tối đa 2.5% mỗi tick (anti-cheat) |
| 🔇 Lọc ồn | Âm lượng < 18dB không được tính |

---

## 🛠️ Tech Stack

| Thành phần | Công nghệ |
|-----------|----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Real-time | Socket.io 4 (Custom Server) |
| Animation | Framer Motion 11 |
| Styling | TailwindCSS 3 |
| Audio | Web Audio API (native) |
| Deploy | Docker + docker-compose |

---

## 📁 Cấu Trúc Dự Án

```
bow-wow-battle/
├── server.ts                    # Custom Next.js server + Socket.io
├── next.config.ts               # Cấu hình Next.js
├── tailwind.config.ts           # Cấu hình TailwindCSS
├── tsconfig.json                # TypeScript cho Next.js
├── tsconfig.server.json         # TypeScript riêng cho server
├── Dockerfile                   # Multi-stage Docker build
├── docker-compose.yml           # Chạy dễ dàng với compose
│
└── src/
    ├── app/
    │   ├── layout.tsx           # Root layout (fonts, metadata)
    │   ├── page.tsx             # Trang chủ (Socket + State manager)
    │   ├── globals.css          # CSS toàn cục
    │   └── api/health/
    │       └── route.ts         # Health check endpoint
    │
    ├── types/
    │   └── game.ts              # TypeScript types dùng chung
    │
    ├── hooks/
    │   └── useAudioMonitor.ts   # Web Audio API hook
    │
    └── components/
        ├── Lobby.tsx            # Sảnh chờ + chọn chế độ
        ├── GameView.tsx         # Màn hình game chính
        ├── DogCharacter.tsx     # Nhân vật chó SVG + animation
        └── ProgressBar.tsx      # Thanh tiến độ lò xo
```

---

## 🚀 Hướng Dẫn Chạy

### Phương án 1: Development (npm)

```bash
# 1. Cài dependencies
npm install

# 2. Chạy dev server (Next.js + Socket.io cùng cổng 3000)
npm run dev
```

Mở trình duyệt: `http://localhost:3000`

> ⚠️ **Lưu ý**: Web Audio API cần HTTPS trên production.  
> Trong dev, `localhost` được trình duyệt coi là secure context.

---

### Phương án 2: Production (Docker)

```bash
# Build và chạy
docker-compose up --build

# Chạy nền (detached)
docker-compose up --build -d

# Xem logs
docker-compose logs -f

# Dừng
docker-compose down
```

Truy cập: `http://localhost:3000`

---

### Phương án 3: Build thủ công

```bash
# Build Next.js
npm run build

# Compile custom server
npx tsc --project tsconfig.server.json

# Chạy production server
npm start
```

---

## 🌐 Chơi Đa Người (Multiplayer)

### Cùng mạng LAN
1. Tìm IP local của máy host: `ifconfig` hoặc `ipconfig`
2. Máy khác truy cập: `http://<IP-của-host>:3000`
3. Dùng chế độ **Ghép ngẫu nhiên** hoặc **Phòng riêng**

### Deploy lên Internet (VD: Railway, Render, VPS)
```bash
# Set biến môi trường
NEXT_PUBLIC_SERVER_URL=https://your-domain.com
PORT=3000

# Build và start
npm run build && npm start
```

> ⚠️ **HTTPS bắt buộc** trên production để dùng microphone!

---

## 🎮 Luật Chơi Chi Tiết

### Cơ chế âm thanh:
```
Volume thô (dB) → Lọc ồn (< 18dB bỏ) → Chuẩn hóa [0,1] 
  → Căn bậc hai (smoothing) → × 2.5% max → Cộng vào progress
```

### Thanh tiến độ:
- **Bắt đầu**: 50 (giữa)
- **Player 1 (Shiba)** thắng khi progress ≥ 95
- **Player 2 (Husky)** thắng khi progress ≤ 5

### Trạng thái chó:
| Volume | Trạng thái | Animation |
|--------|-----------|-----------|
| < 18dB | Idle | Nảy nhẹ |
| 18-50dB | Barking | Nảy nhanh + há miệng |
| > 75dB | Max Bark | Rung + scale + particles |

---

## 🔧 Cấu Hình

Các hằng số có thể chỉnh trong `server.ts`:
```typescript
const MAX_DELTA_PER_TICK = 2.5;    // % tối đa mỗi lần cập nhật
const NOISE_FLOOR_DB = 18;          // Ngưỡng lọc tiếng ồn
const WIN_MAX = 95;                 // Ngưỡng thắng P1
const WIN_MIN = 5;                  // Ngưỡng thắng P2
const COUNTDOWN_SECONDS = 3;        // Đếm ngược trước khi bắt đầu
```

Cấu hình Audio trong `useAudioMonitor.ts`:
```typescript
const DEFAULT_CONFIG = {
  fftSize: 1024,        // Độ phân giải FFT
  noiseFloor: 18,       // Ngưỡng tiếng ồn (dB)
  sendIntervalMs: 80,   // Tần suất gửi socket (ms)
};
```

---

## 🐛 Troubleshooting

| Vấn đề | Giải pháp |
|--------|----------|
| Mic không hoạt động | Cần HTTPS hoặc localhost · Kiểm tra cài đặt trình duyệt |
| Socket không kết nối | Kiểm tra server đang chạy · Firewall port 3000 |
| Âm thanh không nhận | Tắt noise cancellation của OS · Kiểm tra device mặc định |
| Game lag | Giảm `fftSize` xuống 512 · Tăng `sendIntervalMs` lên 150 |

---

## 📝 License

MIT License — Thoải mái sử dụng và chỉnh sửa! 🐕

---

*Được xây dựng với ❤️ và rất nhiều tiếng sủa 🐕*
