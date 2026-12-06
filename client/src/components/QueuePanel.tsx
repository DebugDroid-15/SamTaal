"use client";

import { FileAudio, LoaderCircle, Music2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import type { Track } from "../lib/types";
import { formatBytes, formatTime } from "../lib/utils";

interface QueuePanelProps {
  queue: Track[];
  currentTrackId: string | null;
  uploading: boolean;
  uploadProgress: number;
  onFiles: (files: File[]) => void;
}

export function QueuePanel({ queue, currentTrackId, uploading, uploadProgress, onFiles }: QueuePanelProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-5 backdrop-blur-md sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-500">Up next, together</p>
          <h2 className="mt-1 text-base font-semibold text-white">Shared queue <span className="ml-1 font-mono text-xs font-normal text-slate-500">{queue.length}</span></h2>
        </div>
        <Music2 size={19} className="text-slate-600" />
      </div>

      <div
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onFiles(Array.from(event.dataTransfer.files));
        }}
        className={`mt-5 rounded-xl border border-dashed p-5 text-center transition ${dragging ? "border-amber-400/70 bg-amber-400/[0.08]" : "border-white/10 bg-black/15 hover:border-white/20"}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
          multiple
          className="hidden"
          onChange={(event) => {
            onFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <button type="button" onClick={() => inputRef.current?.click()} className="mx-auto flex items-center gap-3 text-left">
          <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${dragging ? "bg-amber-400 text-slate-950" : "bg-white/[0.06] text-amber-400"}`}>
            <UploadCloud size={19} />
          </span>
          <span>
            <span className="block text-sm font-medium text-slate-200">Drop tracks or browse</span>
            <span className="mt-0.5 block text-[11px] text-slate-500">MP3, WAV, OGG, M4A · up to 10 files, 100 MB each</span>
          </span>
        </button>
        {uploading && (
          <div className="mx-auto mt-4 max-w-md text-left">
            <div className="mb-1.5 flex justify-between text-[10px] text-slate-400">
              <span className="flex items-center gap-1.5">{uploadProgress === 0 && <LoaderCircle size={11} className="animate-spin" />}{uploadProgress === 0 ? "Decoding & preparing…" : "Uploading to the room…"}</span>
              <span className="font-mono">{uploadProgress}%</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${Math.max(2, uploadProgress)}%` }} />
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 space-y-2">
        {queue.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center">
            <FileAudio size={26} className="text-slate-700" />
            <p className="mt-3 text-sm text-slate-400">The queue is wide open.</p>
            <p className="mt-1 text-xs text-slate-600">Add a track to start your listening session.</p>
          </div>
        ) : queue.map((track, index) => {
          const active = track.id === currentTrackId;
          return (
            <div key={track.id} className={`flex items-center gap-3 rounded-xl border px-3 py-3 transition ${active ? "border-amber-400/20 bg-amber-400/[0.055]" : "border-transparent bg-black/10 hover:bg-white/[0.035]"}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] ${active ? "bg-amber-400/15 text-amber-300" : "bg-white/[0.05] text-slate-500"}`}>
                {active ? <span className="flex h-3 items-end gap-0.5"><i className="w-0.5 animate-pulse bg-amber-400" /><i className="h-3 w-0.5 bg-amber-400" /><i className="h-2 w-0.5 animate-pulse bg-amber-400" /></span> : String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${active ? "text-amber-200" : "text-slate-300"}`}>{track.title}</p>
                <p className="mt-1 truncate text-[11px] text-slate-500">{track.uploaderName} · {formatBytes(track.size)}</p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">{formatTime(track.duration)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
