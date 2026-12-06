"use client";

import { ListMusic, Monitor, Smartphone } from "lucide-react";
import { getInitials } from "../lib/utils";
import type { RoomMember } from "../lib/types";

interface MembersPanelProps {
  members: RoomMember[];
  currentTrackId: string | null;
  selfId: string;
}

const avatarColors = [
  "bg-amber-400/15 text-amber-300 ring-amber-400/20",
  "bg-indigo-400/15 text-indigo-300 ring-indigo-400/20",
  "bg-cyan-400/15 text-cyan-300 ring-cyan-400/20",
  "bg-rose-400/15 text-rose-300 ring-rose-400/20",
];

export function MembersPanel({ members, currentTrackId, selfId }: MembersPanelProps) {
  return (
    <aside className="h-fit rounded-2xl border border-white/[0.08] bg-white/[0.035] p-5 backdrop-blur-md lg:sticky lg:top-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-slate-500">In this session</p>
          <h2 className="mt-1 text-sm font-semibold text-white">Connected devices</h2>
        </div>
        <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-xs text-slate-300">{members.length}</span>
      </div>
      <div className="mt-5 space-y-3">
        {members.map((member, index) => {
          const ready = !currentTrackId || member.readyTrackIds.includes(currentTrackId);
          return (
            <div key={member.id} className="rounded-xl border border-white/[0.06] bg-black/15 p-3.5">
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 ${avatarColors[index % avatarColors.length]}`}>
                  {getInitials(member.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-200">
                    {member.name} {member.id === selfId && <span className="text-xs font-normal text-slate-500">(you)</span>}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] capitalize text-slate-500">
                    {member.device === "mobile" ? <Smartphone size={11} /> : <Monitor size={11} />}
                    {member.device}
                  </p>
                </div>
              </div>
              <div className={`mt-3 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] font-medium ${ready ? "bg-emerald-400/[0.07] text-emerald-400" : "bg-amber-400/[0.07] text-amber-300"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${ready ? "bg-emerald-400" : "animate-pulse bg-amber-400"}`} />
                {ready ? "Synced & Ready" : "Downloading…"}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex gap-2 border-t border-white/[0.06] pt-4 text-[11px] leading-5 text-slate-500">
        <ListMusic size={14} className="mt-0.5 shrink-0 text-indigo-400" />
        Keep this tab open. Samtaal requests a screen wake lock during playback.
      </div>
    </aside>
  );
}
