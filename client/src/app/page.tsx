"use client";

import { ArrowRight, AudioLines, Check, Headphones, LoaderCircle, Radio, UsersRound, Waves } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { AppSocket } from "../lib/socket";
import { connectSocket } from "../lib/socket";
import { getDeviceType } from "../lib/utils";

function waitForConnection(socket: AppSocket): Promise<void> {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      socket.off("connect", onConnect);
      reject(new Error("The music server is unavailable. Make sure it is running on port 4000."));
    }, 8000);
    const onConnect = () => {
      window.clearTimeout(timer);
      resolve();
    };
    socket.once("connect", onConnect);
    socket.connect();
  });
}

export default function LandingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");

  const enterRoom = async (mode: "create" | "join") => {
    if (!name.trim()) {
      setError("Add a display name so your listening crew knows it’s you.");
      return;
    }
    setBusy(mode);
    setError("");
    const socket = connectSocket();
    try {
      await waitForConnection(socket);
      const response = mode === "create"
        ? await socket.timeout(7000).emitWithAck("room:create", { name: name.trim(), device: getDeviceType() })
        : await socket.timeout(7000).emitWithAck("room:join", { code: roomCode.trim().toUpperCase(), name: name.trim(), device: getDeviceType() });
      if (!response.ok) throw new Error(response.error);
      sessionStorage.setItem("samtaal:name", name.trim());
      router.push(`/room/${response.data.code}`);
    } catch (entryError) {
      setError(entryError instanceof Error ? entryError.message : "Could not enter the room.");
      setBusy(null);
    }
  };

  const submitJoin = (event: FormEvent) => {
    event.preventDefault();
    void enterRoom("join");
  };

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-[0.13]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)", backgroundSize: "72px 72px", maskImage: "linear-gradient(to bottom, black, transparent 80%)" }} />
      <div className="pointer-events-none absolute left-[8%] top-28 h-80 w-80 rounded-full bg-indigo-600/10 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-[6%] h-96 w-96 rounded-full bg-amber-500/[0.07] blur-[130px]" />

      <nav className="relative mx-auto flex max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-[0_8px_30px_rgba(251,191,36,.15)]">
            <AudioLines size={22} strokeWidth={2.5} />
          </span>
          <span className="text-xl font-semibold tracking-tight text-white">Samtaal</span>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-[11px] text-slate-400">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-400" />
          Sync engine online
        </div>
      </nav>

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.08fr_.92fr] lg:gap-20 lg:pb-24 lg:pt-20">
        <section>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-400/15 bg-amber-400/[0.06] px-3 py-1.5 text-[11px] font-medium tracking-wide text-amber-300">
            <Waves size={13} /> SAME MOMENT. EVERY DEVICE.
          </div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] text-white sm:text-6xl lg:text-7xl">
            Separate devices.<br />
            <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-indigo-400 bg-clip-text text-transparent">One heartbeat.</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">
            A shared listening room with sample-accurate playback. No streams, no lag, no one a beat behind — just your music, perfectly together.
          </p>
          <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 text-xs text-slate-400">
            <span className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> SNTP clock alignment</span>
            <span className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> Web Audio precision</span>
            <span className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> No account needed</span>
          </div>
          <div className="mt-12 hidden items-center gap-8 border-t border-white/[0.07] pt-6 lg:flex">
            <div><p className="font-mono text-lg text-slate-200">10×</p><p className="mt-1 text-[10px] uppercase tracking-widest text-slate-600">Clock samples</p></div>
            <div className="h-8 w-px bg-white/[0.07]" />
            <div><p className="font-mono text-lg text-slate-200">1.5s</p><p className="mt-1 text-[10px] uppercase tracking-widest text-slate-600">Lookahead buffer</p></div>
            <div className="h-8 w-px bg-white/[0.07]" />
            <div><p className="font-mono text-lg text-slate-200">±250ms</p><p className="mt-1 text-[10px] uppercase tracking-widest text-slate-600">Hardware calibration</p></div>
          </div>
        </section>

        <section className="relative rounded-3xl border border-white/[0.1] bg-white/[0.055] p-6 shadow-2xl backdrop-blur-xl sm:p-8">
          <div className="absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" />
          <div className="mb-7">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-indigo-300">Your listening room</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Bring your crew into sync.</h2>
          </div>

          <label htmlFor="display-name" className="text-xs font-medium text-slate-300">Display name</label>
          <input
            id="display-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            autoComplete="nickname"
            placeholder="e.g. Aarav"
            className="mt-2 w-full rounded-xl border border-white/10 bg-black/25 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-amber-400/50 focus:ring-2 focus:ring-amber-400/10"
          />

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void enterRoom("create")}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_8px_35px_rgba(251,191,36,.13)] transition hover:bg-amber-300 disabled:cursor-wait disabled:opacity-60"
          >
            {busy === "create" ? <LoaderCircle size={17} className="animate-spin" /> : <Radio size={17} />}
            {busy === "create" ? "Creating your room…" : "Create a new room"}
            {busy === null && <ArrowRight size={16} />}
          </button>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[10px] uppercase tracking-[0.2em] text-slate-600">or join the music</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <form onSubmit={submitJoin}>
            <label htmlFor="room-code" className="text-xs font-medium text-slate-300">Room code</label>
            <div className="mt-2 flex gap-2">
              <input
                id="room-code"
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
                placeholder="SAM-842"
                maxLength={7}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/25 px-4 py-3.5 font-mono text-sm uppercase tracking-[0.18em] text-white outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10"
              />
              <button
                type="submit"
                disabled={busy !== null || roomCode.trim().length < 7}
                className="flex items-center gap-2 rounded-xl border border-indigo-400/25 bg-indigo-400/10 px-4 text-sm font-medium text-indigo-200 transition hover:bg-indigo-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy === "join" ? <LoaderCircle size={16} className="animate-spin" /> : <UsersRound size={16} />}
                Join
              </button>
            </div>
          </form>
          <div className="min-h-5">
            {error && <p role="alert" className="mt-4 text-xs leading-5 text-rose-300">{error}</p>}
          </div>
          <div className="mt-4 flex items-center justify-center gap-2 border-t border-white/[0.07] pt-5 text-[11px] text-slate-500">
            <Headphones size={14} className="text-slate-600" /> Best experienced with headphones
          </div>
        </section>
      </div>
    </main>
  );
}
