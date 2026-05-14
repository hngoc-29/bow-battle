/**
 * BOW-WOW BATTLE — Custom Server v3
 *
 * Thay đổi so với v2:
 *  - Room có flag `isPrivate` (tạo bằng create_room) hay random
 *  - `matched` event gửi kèm `isPrivate` để client biết loại rematch
 *  - `rematch_random` : rời phòng cũ → vào queue → tìm trận mới
 *  - `rematch_private`: ở phòng cũ → chờ đủ 2 người xác nhận → countdown
 *  - Lưu cleanup timer trong Room để có thể hủy khi rematch kịp thời
 */

import { createServer as createHttp  } from "http";
import { createServer as createHttps } from "https";
import { parse }                        from "url";
import next                             from "next";
import { Server as IO, Socket }         from "socket.io";

// ─────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────
const dev      = process.env.NODE_ENV !== "production";
const useHttps = process.env.USE_HTTPS === "true";
const hostname = "0.0.0.0";
const port     = parseInt(process.env.PORT || "3000", 10);

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────
interface Player { socketId: string; playerNumber: 1|2; dogType: "shiba"|"husky" }

interface Room {
  id           : string;
  players      : Player[];
  progress     : number;
  gameStarted  : boolean;
  isPrivate    : boolean;        // true = create_room, false = matchmaking
  createdAt    : number;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  rematchReady : string[];       // socketIds đã bấm rematch (phòng riêng)
}

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const MAX_DELTA      = 2.5;
const NOISE_FLOOR    = 18;
const WIN_MAX        = 95;
const WIN_MIN        = 5;
const COUNTDOWN      = 3;
const CLEANUP_MS     = 12_000;

// ─────────────────────────────────────────────
// RAM STORAGE
// ─────────────────────────────────────────────
const rooms = new Map<string, Room>();
const queue : string[] = [];          // matchmaking queue

// ─────────────────────────────────────────────
// UTILS
// ─────────────────────────────────────────────
function uid(): string {
  let id: string;
  do { id = Math.random().toString(36).slice(2, 8).toUpperCase(); } while (rooms.has(id));
  return id;
}

function findRoom(socketId: string): [string, Room] | undefined {
  for (const e of rooms.entries())
    if (e[1].players.some(p => p.socketId === socketId)) return e;
}

function cleanQueue(io: IO) {
  for (let i = queue.length - 1; i >= 0; i--)
    if (!io.sockets.sockets.has(queue[i])) queue.splice(i, 1);
}

/** Xóa player khỏi phòng (không xóa phòng) */
function leaveRoom(io: IO, socketId: string) {
  const entry = findRoom(socketId);
  if (!entry) return;
  const [roomId, room] = entry;
  room.players = room.players.filter(p => p.socketId !== socketId);
  io.sockets.sockets.get(socketId)?.leave(roomId);
  if (room.players.length === 0) {
    clearTimeout(room.cleanupTimer);
    rooms.delete(roomId);
  }
}

// ─────────────────────────────────────────────
// HTTPS CERT (dev only)
// ─────────────────────────────────────────────
async function devCerts() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ss = require("selfsigned");
  const p  = ss.generate(
    [{ name: "commonName", value: "localhost" }],
    { algorithm: "sha256", days: 365, keySize: 2048,
      extensions: [{ name: "subjectAltName", altNames: [
        { type: 2, value: "localhost" },
        { type: 7, ip: "127.0.0.1"   },
        { type: 7, ip: "0.0.0.0"     },
      ]}],
    }
  );
  return { key: p.private as string, cert: p.cert as string };
}

// ─────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────
const app    = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(async () => {

  const handler = (req: Parameters<typeof handle>[0], res: Parameters<typeof handle>[1]) =>
    handle(req, res, parse(req!.url!, true));

  const srv = (dev && useHttps)
    ? createHttps({ ...(await devCerts()) }, handler)
    : createHttp(handler);

  const io = new IO(srv, {
    cors: { origin: "*", methods: ["GET","POST"] },
    transports: ["websocket","polling"],
  });

  // ══════════════════════════════════════════
  // SOCKET HANDLERS
  // ══════════════════════════════════════════
  io.on("connection", (socket: Socket) => {
    console.log(`[+] ${socket.id}`);

    // ── Matchmaking queue ─────────────────
    socket.on("join_queue", () => {
      cleanQueue(io);
      if (queue.includes(socket.id)) return;
      queue.push(socket.id);
      socket.emit("waiting", { message: "🔍 Đang tìm đối thủ...", queuePosition: queue.length });
      console.log(`[Q] ${socket.id} | len=${queue.length}`);
      if (queue.length >= 2) {
        const [p1, p2] = [queue.shift()!, queue.shift()!];
        spawnRoom(io, uid(), p1, p2, false);
      }
    });

    socket.on("cancel_queue", () => {
      const i = queue.indexOf(socket.id);
      if (i > -1) queue.splice(i, 1);
    });

    // ── Create private room ───────────────
    socket.on("create_room", () => {
      const id = uid();
      rooms.set(id, { id, players: [{ socketId: socket.id, playerNumber: 1, dogType: "shiba" }],
        progress: 50, gameStarted: false, isPrivate: true, createdAt: Date.now(), rematchReady: [] });
      socket.join(id);
      socket.emit("room_created", { roomId: id, message: `🏠 Phòng ${id} đã tạo!` });
    });

    // ── Join private room ─────────────────
    socket.on("join_room", ({ roomId }: { roomId: string }) => {
      const id   = roomId.trim().toUpperCase();
      const room = rooms.get(id);
      if (!room)               { socket.emit("room_error", { message: "❌ Phòng không tồn tại!" }); return; }
      if (room.gameStarted)    { socket.emit("room_error", { message: "⏳ Game đã bắt đầu!" });     return; }
      if (room.players.length >= 2) { socket.emit("room_error", { message: "🚫 Phòng đã đầy!" });  return; }
      room.players.push({ socketId: socket.id, playerNumber: 2, dogType: "husky" });
      socket.join(id);
      startCountdown(io, room);
    });

    // ── Bark volume ───────────────────────
    socket.on("bark_volume", ({ volume }: { volume: number }) => {
      const entry = findRoom(socket.id);
      if (!entry) return;
      const [roomId, room] = entry;
      if (!room.gameStarted || volume < NOISE_FLOOR) return;

      const norm  = Math.min((volume - NOISE_FLOOR) / (100 - NOISE_FLOOR), 1);
      const delta = Math.sqrt(norm) * MAX_DELTA;
      const p     = room.players.find(p => p.socketId === socket.id);
      if (!p) return;

      if (p.playerNumber === 1) room.progress = Math.min(100, room.progress + delta);
      else                      room.progress = Math.max(0,   room.progress - delta);

      io.to(roomId).emit("progress_update", { progress: room.progress, lastBarkerId: socket.id, volume });

      if (room.progress >= WIN_MAX) endGame(io, room, 1);
      else if (room.progress <= WIN_MIN) endGame(io, room, 2);
    });

    // ── REMATCH: phòng riêng ─────────────
    // Ở lại phòng cũ, chờ 2 người xác nhận → countdown
    socket.on("rematch_private", () => {
      const entry = findRoom(socket.id);
      if (!entry) { socket.emit("room_error", { message: "❌ Phòng không còn tồn tại. Hãy tạo phòng mới!" }); return; }
      const [roomId, room] = entry;

      // Hủy timer dọn phòng
      clearTimeout(room.cleanupTimer);

      // Đánh dấu ready
      if (!room.rematchReady.includes(socket.id)) room.rematchReady.push(socket.id);

      // Thông báo cho đối thủ
      socket.to(roomId).emit("opponent_rematch_ready");
      console.log(`[Rematch private] ${roomId} ready=${room.rematchReady.length}/2`);

      // Đủ 2 người → bắt đầu lại
      if (room.rematchReady.length >= 2) {
        room.rematchReady = [];
        room.progress     = 50;
        room.gameStarted  = false;
        startCountdown(io, room);
      }
    });

    // ── REMATCH: random ──────────────────
    // Rời phòng cũ hoàn toàn → vào queue → tìm trận mới
    socket.on("rematch_random", () => {
      // Rời phòng (nếu còn)
      leaveRoom(io, socket.id);

      // Vào queue
      cleanQueue(io);
      if (!queue.includes(socket.id)) queue.push(socket.id);
      socket.emit("waiting", { message: "🔍 Đang tìm đối thủ mới...", queuePosition: queue.length });
      console.log(`[Rematch random] ${socket.id} → queue len=${queue.length}`);

      if (queue.length >= 2) {
        const [p1, p2] = [queue.shift()!, queue.shift()!];
        spawnRoom(io, uid(), p1, p2, false);
      }
    });
    // ── WebRTC signaling (relay only) ──────
    const rtcRelay = (ev: string) => (d: unknown) => { const e = findRoom(socket.id); if (e) socket.to(e[0]).emit(ev, d); };
    socket.on("rtc_offer",  rtcRelay("rtc_offer"));
    socket.on("rtc_answer", rtcRelay("rtc_answer"));
    socket.on("rtc_ice",    rtcRelay("rtc_ice"));


    // ── Disconnect ────────────────────────
    socket.on("disconnect", () => {
      console.log(`[-] ${socket.id}`);
      const qi = queue.indexOf(socket.id);
      if (qi > -1) queue.splice(qi, 1);

      const entry = findRoom(socket.id);
      if (entry) {
        const [roomId, room] = entry;
        socket.to(roomId).emit("opponent_disconnected", { message: "😿 Đối thủ đã thoát!" });
        clearTimeout(room.cleanupTimer);
        rooms.delete(roomId);
      }
    });
  });

  // ══════════════════════════════════════════
  // GAME LOGIC
  // ══════════════════════════════════════════

  function spawnRoom(io: IO, id: string, p1Id: string, p2Id: string, isPrivate: boolean) {
    const room: Room = { id, progress: 50, gameStarted: false, isPrivate,
      createdAt: Date.now(), rematchReady: [],
      players: [
        { socketId: p1Id, playerNumber: 1, dogType: "shiba" },
        { socketId: p2Id, playerNumber: 2, dogType: "husky" },
      ],
    };
    rooms.set(id, room);
    io.sockets.sockets.get(p1Id)?.join(id);
    io.sockets.sockets.get(p2Id)?.join(id);
    startCountdown(io, room);
  }

  function startCountdown(io: IO, room: Room) {
    // Gửi thông tin ghép cặp cho từng player
    room.players.forEach(p => {
      io.sockets.sockets.get(p.socketId)?.emit("matched", {
        roomId         : room.id,
        playerNumber   : p.playerNumber,
        dogType        : p.dogType,
        opponentDogType: p.playerNumber === 1 ? "husky" : "shiba",
        isPrivate      : room.isPrivate,
      });
    });

    let count = COUNTDOWN;
    io.to(room.id).emit("countdown", { count });

    const iv = setInterval(() => {
      count--;
      if (count > 0) {
        io.to(room.id).emit("countdown", { count });
      } else {
        clearInterval(iv);
        room.gameStarted = true;
        io.to(room.id).emit("game_start", { roomId: room.id, progress: room.progress });
        console.log(`[START] ${room.id}`);
      }
    }, 1000);
  }

  function endGame(io: IO, room: Room, winner: 1|2) {
    if (!room.gameStarted) return;
    room.gameStarted = false;

    room.players.forEach(p => {
      io.sockets.sockets.get(p.socketId)?.emit("game_over", {
        winner, isWinner: p.playerNumber === winner,
        finalProgress: room.progress,
        winnerDog: winner === 1 ? "shiba" : "husky",
      });
    });

    console.log(`[END] ${room.id} winner=P${winner}`);

    // Lên lịch dọn, lưu ref để hủy khi rematch
    room.cleanupTimer = setTimeout(() => {
      rooms.delete(room.id);
      console.log(`[GC] ${room.id}`);
    }, CLEANUP_MS);
  }

  // ── Start server ──────────────────────────
  srv.listen(port, hostname, () => {
    const proto = dev && useHttps ? "https" : "http";
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nets  = require("os").networkInterfaces() as Record<string, {family:string;internal:boolean;address:string}[]>;
    let lan = "your-local-ip";
    for (const iface of Object.values(nets))
      for (const a of iface)
        if (a.family === "IPv4" && !a.internal) { lan = a.address; break; }

    console.log(`
╔══════════════════════════════════════════════════╗
║  🐕  BOW-WOW BATTLE  ready!                       ║
║  💻  ${proto}://localhost:${port}                        ║
║  📱  ${proto}://${lan}:${port}  ← dùng trên điện thoại  ║
${dev && useHttps ? "║  ⚠️  Self-signed cert → Advanced → Proceed        ║\n" : ""}╚══════════════════════════════════════════════════╝`);
  });
});
