export type DeviceType = "desktop" | "mobile";
export type PlaybackStatus = "idle" | "playing" | "paused";

export interface Track {
  id: string;
  title: string;
  url: string;
  uploaderId: string;
  uploaderName: string;
  duration: number;
  size: number;
  addedAt: number;
}

export interface RoomMember {
  id: string;
  name: string;
  device: DeviceType;
  readyTrackIds: string[];
}

export interface PlaybackState {
  status: PlaybackStatus;
  trackId: string | null;
  offsetSeconds: number;
  targetServerTimestamp: number | null;
}

export interface RoomSnapshot {
  code: string;
  members: RoomMember[];
  queue: Track[];
  playback: PlaybackState;
}

export type ControlAction = "play" | "pause" | "seek" | "next";

export interface ControlPayload {
  action: ControlAction;
  trackId?: string;
  offsetSeconds?: number;
}

export interface ClockPong {
  clientSendTime: number;
  serverReceiveTime: number;
  serverSendTime: number;
}

export type Ack<T = undefined> = (
  response: { ok: true; data: T } | { ok: false; error: string },
) => void;

export interface ServerToClientEvents {
  "room:state": (room: RoomSnapshot) => void;
  "room:members": (members: RoomMember[]) => void;
  "queue:added": (tracks: Track[]) => void;
  "playback:update": (playback: PlaybackState) => void;
}

export interface ClientToServerEvents {
  "clock:ping": (
    payload: { clientSendTime: number },
    callback: (pong: ClockPong) => void,
  ) => void;
  "room:create": (
    payload: { name: string; device: DeviceType },
    callback: Ack<RoomSnapshot>,
  ) => void;
  "room:join": (
    payload: { code: string; name: string; device: DeviceType },
    callback: Ack<RoomSnapshot>,
  ) => void;
  "room:control": (payload: ControlPayload, callback: Ack<PlaybackState>) => void;
  "track:ready": (payload: { trackId: string; ready: boolean }) => void;
  "playback:ended": (payload: { trackId: string }) => void;
}
