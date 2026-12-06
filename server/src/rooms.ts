import { randomUUID } from "crypto";
import {
  type Track,
  type RoomMember,
  type PlaybackState,
  type RoomSnapshot,
  type ControlPayload,
  type ControlAction,
  type DeviceType,
  type AckResponse,
} from "./types.js";

const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const EMPTY_PLAYBACK: PlaybackState = {
  status: "idle",
  trackId: null,
  offsetSeconds: 0,
  targetServerTimestamp: null,
};

function generateRoomCode(): string {
  const prefix = "SAM";
  let result = prefix + "-";
  for (let i = 0; i < 3; i += 1) {
    result += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return result;
}

function sanitizeName(name: string): string {
  return name.trim().slice(0, 24) || "Listener";
}

interface InternalMember {
  id: string;
  name: string;
  device: DeviceType;
  readyTrackIds: string[];
  socketId: string;
}

interface Room {
  code: string;
  members: Map<string, InternalMember>;
  queue: Track[];
  playback: PlaybackState;
  createdAt: number;
  lastActive: number;
  emptySince: number | null;
  endTimer: NodeJS.Timeout | null;
}

const rooms = new Map<string, Room>();

function createRoom(): Room {
  const code = generateRoomCode();
  const now = Date.now();
  return {
    code,
    members: new Map(),
    queue: [],
    playback: { ...EMPTY_PLAYBACK },
    createdAt: now,
    lastActive: now,
    emptySince: null,
    endTimer: null,
  };
}

function getOrCreateRoom(code: string): Room {
  const existing = rooms.get(code.toUpperCase());
  if (existing) return existing;
  const room = createRoom();
  rooms.set(room.code, room);
  return room;
}

function clearEndTimer(room: Room): void {
  if (room.endTimer) {
    clearTimeout(room.endTimer);
    room.endTimer = null;
  }
}

function scheduleNextTrack(room: Room, io: any): void {
  clearEndTimer(room);
  const { playback, queue } = room;
  if (playback.status !== "playing" || !playback.trackId) return;
  const currentIndex = queue.findIndex((t) => t.id === playback.trackId);
  if (currentIndex === -1) return;
  const nextIndex = currentIndex + 1;
  if (nextIndex >= queue.length) return;
  const currentTrack = queue[currentIndex];
  if (currentTrack.duration <= 0) return;
  const elapsedSinceStart = (Date.now() + (playback.targetServerTimestamp ? (playback.targetServerTimestamp - Date.now()) : 0)) - (playback.targetServerTimestamp ?? Date.now());
  const remainingMs = Math.max(0, currentTrack.duration * 1000 - elapsedSinceStart - playback.offsetSeconds * 1000);
  const delay = remainingMs + 250;
  room.endTimer = setTimeout(() => {
    room.endTimer = null;
    if (room.playback.status !== "playing" || room.playback.trackId !== currentTrack.id) return;
    advanceToNext(room, io);
  }, delay);
}

function advanceToNext(room: Room, io: any): void {
  const { playback, queue } = room;
  const currentIndex = queue.findIndex((t) => t.id === playback.trackId);
  const nextIndex = currentIndex + 1;
  if (nextIndex >= queue.length) {
    room.playback = { ...EMPTY_PLAYBACK };
    io.to(room.code).emit("playback:update", room.playback);
    return;
  }
  const nextTrack = queue[nextIndex];
  const target = Date.now() + 1500;
  room.playback = {
    status: "playing",
    trackId: nextTrack.id,
    offsetSeconds: 0,
    targetServerTimestamp: target,
  };
  io.to(room.code).emit("playback:update", room.playback);
  scheduleNextTrack(room, io);
}

function computePausedOffset(room: Room): number {
  const { playback, queue } = room;
  if (playback.status !== "playing" || !playback.trackId || !playback.targetServerTimestamp) {
    return playback.offsetSeconds;
  }
  const currentTrack = queue.find((t) => t.id === playback.trackId);
  if (!currentTrack || currentTrack.duration <= 0) return playback.offsetSeconds;
  const elapsed = (Date.now() - playback.targetServerTimestamp) / 1000;
  const newOffset = Math.min(playback.offsetSeconds + Math.max(0, elapsed), currentTrack.duration);
  return Math.max(0, newOffset);
}

function broadcastRoomState(room: Room, io: any): void {
  const snapshot: RoomSnapshot = {
    code: room.code,
    members: Array.from(room.members.values()),
    queue: room.queue,
    playback: room.playback,
  };
  io.to(room.code).emit("room:state", snapshot);
}

function broadcastMembers(room: Room, io: any): void {
  io.to(room.code).emit("room:members", Array.from(room.members.values()));
}

function removeMember(room: Room, socketId: string, io: any): void {
  room.members.delete(socketId);
  room.lastActive = Date.now();
  if (room.members.size === 0) {
    room.emptySince = Date.now();
    clearEndTimer(room);
  }
  broadcastMembers(room, io);
}

function cleanupEmptyRooms(io: any): void {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.emptySince && now - room.emptySince > 900_000) {
      clearEndTimer(room);
      rooms.delete(code);
    }
  }
}

setInterval(() => cleanupEmptyRooms(null as any), 60_000);

export const roomManager = {
  getOrCreateRoom,
  getRoom: (code: string) => rooms.get(code.toUpperCase()),
  addMember: (room: Room, socketId: string, name: string, device: DeviceType): InternalMember => {
    const member: InternalMember = {
      id: socketId,
      name: sanitizeName(name),
      device,
      readyTrackIds: [],
      socketId,
    };
    room.members.set(socketId, member);
    room.lastActive = Date.now();
    room.emptySince = null;
    return member;
  },
  removeMember,
  addTrack: (room: Room, track: Track): void => {
    room.queue.push(track);
    room.lastActive = Date.now();
  },
  applyControl: (
    room: Room,
    payload: ControlPayload,
    socketId: string,
    io: any,
  ): AckResponse<PlaybackState> => {
    if (!room.members.has(socketId)) {
      return { ok: true, data: { ...room.playback } };
    }
    const { queue, playback } = room;
    switch (payload.action) {
      case "play": {
        const trackId = payload.trackId ?? queue[0]?.id ?? null;
        if (!trackId) return { ok: true, data: { ...EMPTY_PLAYBACK } };
        const track = queue.find((t) => t.id === trackId);
        if (!track) return { ok: true, data: { ...EMPTY_PLAYBACK } };
        const offset = payload.offsetSeconds ?? (playback.trackId === trackId ? playback.offsetSeconds : 0);
        const target = Date.now() + 1500;
        room.playback = {
          status: "playing",
          trackId,
          offsetSeconds: Math.max(0, Math.min(offset, track.duration)),
          targetServerTimestamp: target,
        };
        io.to(room.code).emit("playback:update", room.playback);
        scheduleNextTrack(room, io);
        return { ok: true, data: { ...room.playback } };
      }
      case "pause": {
        if (playback.status !== "playing") {
          return { ok: true, data: { ...playback } };
        }
        const offset = computePausedOffset(room);
        const target = Date.now() + 1500;
        room.playback = {
          status: "paused",
          trackId: playback.trackId,
          offsetSeconds: offset,
          targetServerTimestamp: target,
        };
        io.to(room.code).emit("playback:update", room.playback);
        clearEndTimer(room);
        return { ok: true, data: { ...room.playback } };
      }
      case "seek": {
        if (!payload.trackId || payload.offsetSeconds === undefined) {
          return { ok: true, data: { ...playback } };
        }
        const track = queue.find((t) => t.id === payload.trackId);
        if (!track) return { ok: true, data: { ...playback } };
        const target = Date.now() + 1500;
        const offset = Math.max(0, Math.min(payload.offsetSeconds, track.duration));
        if (playback.status === "playing" && playback.trackId === payload.trackId) {
          room.playback = {
            status: "playing",
            trackId: payload.trackId,
            offsetSeconds: offset,
            targetServerTimestamp: target,
          };
          io.to(room.code).emit("playback:update", room.playback);
          scheduleNextTrack(room, io);
        } else if (playback.status === "paused" && playback.trackId === payload.trackId) {
          room.playback = {
            status: "paused",
            trackId: payload.trackId,
            offsetSeconds: offset,
            targetServerTimestamp: target,
          };
          io.to(room.code).emit("playback:update", room.playback);
        }
        return { ok: true, data: { ...room.playback } };
      }
      case "next": {
        const currentIndex = queue.findIndex((t) => t.id === playback.trackId);
        const nextIndex = currentIndex + 1;
        if (nextIndex >= queue.length) {
          room.playback = { ...EMPTY_PLAYBACK };
          io.to(room.code).emit("playback:update", room.playback);
          return { ok: true, data: { ...room.playback } };
        }
        const nextTrack = queue[nextIndex];
        const target = Date.now() + 1500;
        room.playback = {
          status: "playing",
          trackId: nextTrack.id,
          offsetSeconds: 0,
          targetServerTimestamp: target,
        };
        io.to(room.code).emit("playback:update", room.playback);
        scheduleNextTrack(room, io);
        return { ok: true, data: { ...room.playback } };
      }
    }
    return { ok: true, data: { ...playback } };
  },
  setTrackReady: (room: Room, socketId: string, trackId: string, ready: boolean): void => {
    const member = room.members.get(socketId);
    if (!member) return;
    if (ready) member.readyTrackIds.push(trackId);
    else member.readyTrackIds = member.readyTrackIds.filter((id) => id !== trackId);
    broadcastMembers(room, null as any);
  },
  handlePlaybackEnded: (room: Room, trackId: string, io: any): void => {
    if (room.playback.status !== "playing" || room.playback.trackId !== trackId) return;
    const track = room.queue.find((t) => t.id === trackId);
    if (track && track.duration > 0) {
      const expectedEnd = (room.playback.targetServerTimestamp ?? Date.now()) + track.duration * 1000 - room.playback.offsetSeconds * 1000;
      if (Date.now() < expectedEnd - 2000) return;
    }
    advanceToNext(room, io);
  },
  broadcastRoomState,
  broadcastMembers,
};