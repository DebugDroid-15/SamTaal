"use client";

import { AudioLines, LoaderCircle, Radio, ShieldCheck } from "lucide-react";
import { useState } from "react";

interface AudioGateProps {
  code: string;
  initialName: string;
  joining: boolean;
  error: string;
  onJoin: (name: string) => void;
}

export function AudioGate({ code, initialName, joining, error, onJoin }: AudioGateProps) {
  const [name, setName] = useState(initialName);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090d]/90 p-5 backdrop-blur-xl">
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-500/10 blur-[100px]" />
      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.055] p-7 shadow-2xl sm:p-9">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/20 bg-amber-400/10 text-amber-400 shadow-glow">
          <AudioLines size={27} />
        </div>
        <p className="mb-2 font-mono text-xs uppercase tracking-[0.25em] text-amber-400">Room {code}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-white">Tune in together.</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Enable audio to synchronize this device. Playback starts only after every track is decoded and ready.
        </p>
        <label className="mt-7 block text-xs font-medium uppercase tracking-wider text-slate-400" htmlFor="room-display-name">
          Display name
        </label>
        <input
          id="room-display-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && name.trim()) onJoin(name);
          }}
          maxLength={24}
          autoFocus={!initialName}
          placeholder="How listeners will see you"
          className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-amber-400/50 focus:ring-2 focus:ring-amber-400/10"
        />
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        <button
          type="button"
          disabled={joining || !name.trim()}
          onClick={() => onJoin(name)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {joining ? <LoaderCircle size={18} className="animate-spin" /> : <Radio size={18} />}
          {joining ? "Calibrating your session…" : "Join Session & Enable Audio"}
        </button>
        <div className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-500" />
          Audio stays on this device. Only playback timing and track metadata are shared.
        </div>
      </section>
    </div>
  );
}
