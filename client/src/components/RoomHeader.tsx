"use client";

import { AudioLines, Check, Copy, SlidersHorizontal, Wifi, WifiOff } from "lucide-react";
import { useState } from "react";

interface RoomHeaderProps {
  code: string;
  connected: boolean;
  rtt: number | null;
  offset: number | null;
  syncing: boolean;
  manualOffset: number;
  onManualOffset: (offset: number) => void;
}

export function RoomHeader({
  code,
  connected,
  rtt,
  offset,
  syncing,
  manualOffset,
  onManualOffset,
}: RoomHeaderProps) {
  const [copied, setCopied] = useState(false);

  const copyInvite = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <header className="border-b border-white/[0.07] bg-[#0b0d12]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              <AudioLines size={20} strokeWidth={2.5} />
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">Samtaal</span>
          </div>
          <span className="hidden h-5 w-px bg-white/10 sm:block" />
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Listening room</p>
            <p className="font-mono text-sm font-semibold tracking-widest text-slate-200">{code}</p>
          </div>
          <button
            type="button"
            onClick={() => void copyInvite()}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            {copied ? "Invite copied" : "Copy invite link"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2 font-mono text-[11px]">
            <span className={`flex items-center gap-1.5 ${connected ? "text-emerald-400" : "text-rose-400"}`}>
              {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
              {connected ? "LIVE" : "OFFLINE"}
            </span>
            <span className="h-4 w-px bg-white/10" />
            <span className="text-slate-500">RTT <strong className="font-medium text-slate-300">{rtt === null ? "—" : `${rtt.toFixed(1)} ms`}</strong></span>
            <span className="text-slate-500">OFFSET <strong className={`font-medium ${syncing ? "text-amber-300" : "text-slate-300"}`}>{offset === null ? "—" : `${offset >= 0 ? "+" : ""}${offset.toFixed(1)} ms`}</strong></span>
          </div>
          <div className="flex min-w-[230px] flex-1 items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2 xl:flex-none">
            <SlidersHorizontal size={14} className="shrink-0 text-indigo-400" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between gap-3 text-[10px] uppercase tracking-wider text-slate-500">
                <span>Hardware sync</span>
                <output className="font-mono text-indigo-300">{manualOffset > 0 ? "+" : ""}{manualOffset} ms</output>
              </div>
              <input
                aria-label="Manual hardware sync offset"
                type="range"
                min={-250}
                max={250}
                step={5}
                value={manualOffset}
                onChange={(event) => onManualOffset(Number(event.target.value))}
                className="range-input block w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
