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

export interface AckResponse<T = undefined> {
  ok: true;
  data: T;
}

export interface AckError {
  ok: false;
  error: string;
}

export type AckCallback<T = undefined> = (response: AckResponse<T> | AckError) => void;