"use client";

import { Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import type { PlaybackState, Track } from "../lib/types";
import { formatTime } from "../lib/utils";
import { Visualizer } from "./Visualizer";

interface NowPlayingProps {
  track: Track | null;
  playback: PlaybackState;
  position: number;
  analyser: AnalyserNode | null;
  volume: number;
  canSkip: boolean;
  onVolume: (volume: number) => void;
  onPlayPause: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
}

export function NowPlaying({
  track,
  playback,
  position,
  analyser,
  volume,
  canSkip,
  onVolume,
  onPlayPause,
  onNext,
  onSeek,
}: NowPlayingProps) {
  const [scrubPosition, setScrubPosition] = useState<number | null>(null);
  const duration = track?.duration ?? 0;
  const displayedPosition = scrubPosition ?? position;
  const progress = duration > 0 ? Math.min(100, (displayedPosition / duration) * 100) : 0;
  const isPlaying = playback.status === "playing";

  const commitSeek = () => {
    if (scrubPosition !== null && track) onSeek(scrubPosition);
    setScrubPosition(null);
  };

  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.065] to-white/[0.025] p-5 shadow-glow backdrop-blur-lg sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full bg-indigo-500/10 blur-[90px]" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-64 w-64 rounded-full bg-amber-500/[0.07] blur-[90px]" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.24em] text-amber-400">
            <span className={`h-1.5 w-1.5 rounded-full ${isPlaying ? "animate-pulse-soft bg-amber-400" : "bg-slate-600"}`} />
            {isPlaying ? "Now playing in sync" : track ? "Ready on every device" : "Your shared stage"}
          </p>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-600">48 kHz engine</span>
        </div>

        <div className="mt-7 grid gap-6 md:grid-cols-[150px_minmax(0,1fr)] md:items-center">
          <div className="relative mx-auto flex h-36 w-36 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-500/25 via-slate-900 to-amber-500/20 shadow-2xl md:mx-0 md:h-[150px] md:w-[150px]">
            <div className="absolute inset-4 rounded-full border border-white/[0.08]" />
            <div className="absolute inset-8 rounded-full border border-white/[0.08]" />
            <div className={`relative h-14 w-14 rounded-full border-[10px] border-slate-800 bg-amber-400 shadow-lg ${isPlaying ? "animate-[spin_8s_linear_infinite]" : ""}`}>
              <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950" />
            </div>
          </div>
          <div className="min-w-0 text-center md:text-left">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {track?.title ?? "Nothing in the queue yet"}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {track ? <>Added by <span className="text-slate-300">{track.uploaderName}</span></> : "Drop an audio file below and press play together."}
            </p>
            <div className="mt-5 opacity-90">
              <Visualizer analyser={analyser} />
            </div>
          </div>
        </div>

        <div className="mt-6">
          <input
            aria-label="Track position"
            type="range"
            min={0}
            max={Math.max(duration, 0.01)}
            step={0.01}
            disabled={!track}
            value={Math.min(displayedPosition, Math.max(duration, 0.01))}
            onChange={(event) => setScrubPosition(Number(event.target.value))}
            onPointerUp={commitSeek}
            onKeyUp={commitSeek}
            className="range-input block w-full"
            style={{ "--range-progress": `${progress}%` } as React.CSSProperties}
          />
          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-500">
            <span>{formatTime(displayedPosition)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!track}
              onClick={onPlayPause}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-[0_8px_30px_rgba(251,191,36,0.2)] transition hover:scale-105 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
            >
              {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} className="ml-0.5" fill="currentColor" />}
            </button>
            <button
              type="button"
              disabled={!canSkip}
              onClick={onNext}
              aria-label="Skip to next track"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              <SkipForward size={18} />
            </button>
            <span className="hidden text-xs text-slate-500 sm:inline">Controls are shared with the room</span>
          </div>
          <div className="flex min-w-[160px] items-center gap-3">
            <button
              type="button"
              aria-label={volume === 0 ? "Unmute" : "Mute"}
              onClick={() => onVolume(volume === 0 ? 0.8 : 0)}
              className="text-slate-400 transition hover:text-white"
            >
              {volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <input
              aria-label="Local volume"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(event) => onVolume(Number(event.target.value))}
              className="range-input w-28"
            />
            <span className="w-8 font-mono text-[10px] text-slate-500">{Math.round(volume * 100)}%</span>
          </div>
        </div>
      </div>
    </section>
  );
}
