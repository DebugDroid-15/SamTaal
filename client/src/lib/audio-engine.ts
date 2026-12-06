import type { PlaybackState, Track } from "./types";

type TrackSource = Pick<Track, "id" | "url">;

const MAX_DECODED_TRACKS = 6;

export class AudioEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private decoded = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer>>();
  private lastPlayback: PlaybackState | null = null;
  private revision = 0;
  private volume = 0.8;
  private manualOffsetMs = 0;
  private endedHandler: (trackId: string) => void = () => undefined;

  get unlocked(): boolean {
    return this.context !== null;
  }

  get isRunning(): boolean {
    return this.context?.state === "running";
  }

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.volume;
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.context.destination);
    }
    if (this.context.state !== "running") await this.context.resume();
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  setEndedHandler(handler: (trackId: string) => void): void {
    this.endedHandler = handler;
  }

  setVolume(value: number): void {
    this.volume = Math.min(1, Math.max(0, value));
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.015);
    }
  }

  setManualOffset(milliseconds: number): void {
    this.manualOffsetMs = Math.min(250, Math.max(-250, milliseconds));
  }

  async decodeFileDuration(file: File): Promise<number> {
    await this.unlock();
    if (!this.context) throw new Error("Audio is not available in this browser.");
    const bytes = await file.arrayBuffer();
    const decoded = await this.context.decodeAudioData(bytes);
    return decoded.duration;
  }

  async prepareTrack(track: TrackSource): Promise<AudioBuffer> {
    await this.unlock();
    const context = this.context;
    if (!context) throw new Error("Audio is not available in this browser.");

    const cached = this.decoded.get(track.id);
    if (cached) {
      this.decoded.delete(track.id);
      this.decoded.set(track.id, cached);
      return cached;
    }

    const existing = this.pending.get(track.id);
    if (existing) return existing;

    const request = (async () => {
      const response = await fetch(track.url, {
        credentials: "omit",
        cache: "force-cache",
      });
      if (!response.ok) throw new Error(`Audio download failed (${response.status}).`);
      const bytes = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(bytes);
      this.decoded.set(track.id, buffer);
      while (this.decoded.size > MAX_DECODED_TRACKS) {
        const oldest = this.decoded.keys().next().value as string | undefined;
        if (!oldest) break;
        this.decoded.delete(oldest);
      }
      return buffer;
    })();

    this.pending.set(track.id, request);
    try {
      return await request;
    } finally {
      this.pending.delete(track.id);
    }
  }

  async applyPlayback(playback: PlaybackState, clockOffset: number): Promise<void> {
    this.lastPlayback = playback;
    const currentRevision = ++this.revision;
    if (!this.context || playback.status === "idle" || !playback.trackId) {
      this.stopActiveSource();
      return;
    }

    if (playback.status === "paused") {
      if (playback.targetServerTimestamp === null) {
        this.stopActiveSource();
      } else if (this.activeSource) {
        const stopAt = this.contextTimeForServerTimestamp(
          playback.targetServerTimestamp,
          clockOffset,
        );
        this.stopActiveSource(stopAt);
      }
      return;
    }

    try {
      const buffer = await this.prepareTrack({
        id: playback.trackId,
        url: this.trackUrl(playback.trackId),
      });
      if (currentRevision !== this.revision || !this.context || !this.masterGain) return;
      if (this.context.state !== "running") await this.context.resume();
      if (currentRevision !== this.revision) return;

      const now = this.context.currentTime;
      const compensatedStart = this.contextTimeForServerTimestamp(
        playback.targetServerTimestamp ?? Date.now() + clockOffset,
        clockOffset,
      );
      const startAt = Math.max(now + 0.005, compensatedStart);
      const offset = Math.max(
        0,
        playback.offsetSeconds + Math.max(0, startAt - compensatedStart),
      );

      if (offset >= buffer.duration - 0.01) {
        this.endedHandler(playback.trackId);
        return;
      }

      if (this.activeSource) this.stopActiveSource(Math.max(now, compensatedStart));
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.masterGain);
      source.onended = () => {
      if (
        this.activeSource === source &&
        this.lastPlayback?.status === "playing" &&
        this.lastPlayback.trackId &&
        this.lastPlayback.trackId === playback.trackId
      ) {
          this.activeSource = null;
          this.endedHandler(playback.trackId);
        }
      };
      this.activeSource = source;
      source.start(startAt, offset);
    } catch {
      // The room's buffering indicator reports preparation failures to the listener.
    }
  }

  private sources = new Map<string, string>();

  registerTrack(track: TrackSource): void {
    this.sources.set(track.id, track.url);
  }

  private trackUrl(trackId: string): string {
    const url = this.sources.get(trackId);
    if (!url) throw new Error("Track audio is not available yet.");
    return url;
  }

  private contextTimeForServerTimestamp(
    targetServerTimestamp: number,
    clockOffset: number,
  ): number {
    if (!this.context) return 0;
    const wallClockDelay =
      (targetServerTimestamp - clockOffset - Date.now()) / 1000;
    const hardwareLatency =
      (this.context.baseLatency || 0) +
      (this.context.outputLatency || 0) +
      this.manualOffsetMs / 1000;
    return this.context.currentTime + wallClockDelay - hardwareLatency;
  }

  private stopActiveSource(when?: number): void {
    if (!this.activeSource) return;
    try {
      this.activeSource.stop(when === undefined ? undefined : Math.max(0, when));
    } catch {
      // A source that has already ended needs no further cleanup.
    }
    if (when === undefined) this.activeSource = null;
  }
}

let engine: AudioEngine | null = null;

export function getAudioEngine(): AudioEngine {
  if (!engine) engine = new AudioEngine();
  return engine;
}
