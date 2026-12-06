import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import multer from "multer";
import { join, dirname } from "path";
import { existsSync, mkdirSync, unlinkSync } from "fs";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";
import {
  type Track,
  type DeviceType,
  type ControlPayload,
  type ClockPong,
  type AckResponse,
  type AckError,
  type AckCallback,
} from "./types.js";
import { roomManager } from "./rooms.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const UPLOAD_DIR = join(__dirname, "..", "uploads");
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const MAX_FILES = 10;
const ACCEPTED_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a"]);

if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const httpServer = createServer(app);

const clientOrigin = process.env.CLIENT_ORIGIN?.split(",").map((s) => s.trim()) ?? true;

app.use(
  cors({
    origin: clientOrigin === true ? true : clientOrigin,
    credentials: false,
  }),
);

app.use("/uploads", express.static(UPLOAD_DIR, {
  setHeaders: (res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
  },
}));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: Date.now() });
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.split(".").pop()?.toLowerCase() ?? "";
    const safe = randomUUID();
    cb(null, `${safe}.${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.split(".").pop()?.toLowerCase() ?? "";
    if (!ACCEPTED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Unsupported file type: .${ext}`));
    }
    cb(null, true);
  },
});

app.post("/api/rooms/:code/tracks", upload.array("files", MAX_FILES), async (req, res) => {
  try {
    const socketId = req.headers["x-socket-id"] as string | undefined;
    const codeParam = req.params.code;
    const code = Array.isArray(codeParam) ? codeParam[0] : codeParam;
    const roomCode = code.toUpperCase();
    const room = roomManager.getRoom(roomCode);
    if (!room || !socketId || !room.members.has(socketId)) {
      if (req.files) {
        for (const file of req.files as Express.Multer.File[]) {
          try { unlinkSync(file.path); } catch { }
        }
      }
      return res.status(403).json({ error: "Not a member of this room or room does not exist." });
    }

    const files = req.files as Express.Multer.File[];
    const durations = JSON.parse(req.body.durations ?? "[]") as number[];

    const tracks: Track[] = files.map((file, index) => {
      const title = file.originalname.replace(/\.[^.]+$/, "");
      return {
        id: randomUUID(),
        title: title.slice(0, 120),
        url: `/uploads/${file.filename}`,
        uploaderId: socketId,
        uploaderName: room.members.get(socketId)?.name ?? "Unknown",
        duration: durations[index] ?? 0,
        size: file.size,
        addedAt: Date.now(),
      };
    });

    for (const track of tracks) roomManager.addTrack(room, track);
    const io = req.app.get("io") as Server;
    io.to(room.code).emit("queue:added", tracks);

    res.json({ tracks });
  } catch (error) {
    if (req.files) {
      for (const file of req.files as Express.Multer.File[]) {
        try { unlinkSync(file.path); } catch { }
      }
    }
    console.error("Upload error:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Upload failed." });
  }
});

const io = new Server(httpServer, {
  cors: { origin: clientOrigin === true ? true : clientOrigin, credentials: false },
  pingInterval: 20_000,
  pingTimeout: 10_000,
});

app.set("io", io);

io.on("connection", (socket) => {
  socket.on("clock:ping", (payload: { clientSendTime: number }, callback: (pong: ClockPong) => void) => {
    const serverReceiveTime = Date.now();
    const serverSendTime = Date.now();
    callback({ clientSendTime: payload.clientSendTime, serverReceiveTime, serverSendTime });
  });

  socket.on("room:create", async (payload: { name: string; device: DeviceType }, callback: AckCallback<{ code: string; members: any[]; queue: Track[]; playback: any }>) => {
    try {
      const room = roomManager.getOrCreateRoom("");
      const member = roomManager.addMember(room, socket.id, payload.name, payload.device);
      socket.join(room.code);
      roomManager.broadcastRoomState(room, io);
      callback({ ok: true, data: { code: room.code, members: Array.from(room.members.values()), queue: room.queue, playback: room.playback } });
    } catch (error) {
      callback({ ok: false, error: error instanceof Error ? error.message : "Could not create room." });
    }
  });

  socket.on("room:join", async (payload: { code: string; name: string; device: DeviceType }, callback: AckCallback<{ code: string; members: any[]; queue: Track[]; playback: any }>) => {
    try {
      const code = payload.code.toUpperCase();
      const room = roomManager.getOrCreateRoom(code);
      const existing = room.members.get(socket.id);
      if (existing) {
        socket.join(room.code);
        roomManager.broadcastRoomState(room, io);
        return callback({ ok: true, data: { code: room.code, members: Array.from(room.members.values()), queue: room.queue, playback: room.playback } });
      }
      const member = roomManager.addMember(room, socket.id, payload.name, payload.device);
      socket.join(room.code);
      roomManager.broadcastRoomState(room, io);
      callback({ ok: true, data: { code: room.code, members: Array.from(room.members.values()), queue: room.queue, playback: room.playback } });
    } catch (error) {
      callback({ ok: false, error: error instanceof Error ? error.message : "Could not join room." });
    }
  });

  socket.on("room:control", (payload: ControlPayload, callback: AckCallback<any>) => {
    const code = Array.from(socket.rooms).find((r) => r !== socket.id);
    if (!code) return callback({ ok: false, error: "Not in a room." });
    const room = roomManager.getRoom(code);
    if (!room) return callback({ ok: false, error: "Room not found." });
    const response = roomManager.applyControl(room, payload, socket.id, io);
    callback(response);
  });

  socket.on("track:ready", (payload: { trackId: string; ready: boolean }) => {
    const code = Array.from(socket.rooms).find((r) => r !== socket.id);
    if (!code) return;
    const room = roomManager.getRoom(code);
    if (!room) return;
    roomManager.setTrackReady(room, socket.id, payload.trackId, payload.ready);
    io.to(code).emit("room:members", Array.from(room.members.values()));
  });

  socket.on("playback:ended", (payload: { trackId: string }) => {
    const code = Array.from(socket.rooms).find((r) => r !== socket.id);
    if (!code) return;
    const room = roomManager.getRoom(code);
    if (!room) return;
    roomManager.handlePlaybackEnded(room, payload.trackId, io);
  });

  socket.on("disconnect", () => {
    const code = Array.from(socket.rooms).find((r) => r !== socket.id);
    if (!code) return;
    const room = roomManager.getRoom(code);
    if (!room) return;
    roomManager.removeMember(room, socket.id, io);
  });
});

const PORT = Number(process.env.PORT) || 4000;
httpServer.listen(PORT, () => {
  console.log(`Samtaal server listening on http://localhost:${PORT}`);
  console.log(`Uploads served from ${UPLOAD_DIR}`);
});