"use client";

import { AlertCircle, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioGate } from "./AudioGate";
import { MembersPanel } from "./MembersPanel";
import { NowPlaying } from "./NowPlaying";
import { QueuePanel } from "./QueuePanel";
import { RoomHeader } from "./RoomHeader";
import { getAudioEngine } from "../lib/audio-engine";
import { connectSocket, getSocket, serverUrl } from "../lib/socket";
import type { ControlPayload, PlaybackState, RoomMember, Track } from "../lib/types";
import { useClockSync } from "../lib/use-clock-sync";
import { useWakeLock } from "../lib/use-wake-lock";
import { audioFileExtension, getDeviceType, playbackPosition } from "../lib/utils";

const EMPTY_PLAYBACK: PlaybackState = {
  status: "idle",
  trackId: null,
  offsetSeconds: 0,
  targetServerTimestamp: null,
};
const ACCEPTED_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a"]);

export function RoomExperience({ code }: { code: string }) {
  const socket = useMemo(() => getSocket(), []);
  const engine = useMemo(() => getAudioEngine(), []);
  const [joined, setJoined] = useState(false);
  const [roomReady, setRoomReady] = useState(false);
  const [joining, setJoining] = useState(false);
  const [initialName, setInitialName] = useState("");
  const [connected, setConnected] = useState(socket.connected);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [queue, setQueue] = useState<Track[]>([]);
  const [playback, setPlayback] = useState<PlaybackState>(EMPTY_PLAYBACK);
  const [selfId, setSelfId] = useState("");
  const [position, setPosition] = useState(0);
  const [error, setError] = useState("");
  const [manualOffset, setManualOffset] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const uploadInProgress = useRef(false);
  const clock = useClockSync(socket, joined);
  const syncInitialized = clock.offset !== null;

  useEffect(() => {
    setInitialName(sessionStorage.getItem("samtaal:name") ?? "");
    const storedOffset = Number(localStorage.getItem("samtaal:hardware-offset"));
    const storedVolume = Number(localStorage.getItem("samtaal:volume"));
    if (Number.isFinite(storedOffset) && storedOffset >= -250 && storedOffset <= 250) {
      setManualOffset(storedOffset);
      engine.setManualOffset(storedOffset);
    }
    if (Number.isFinite(storedVolume) && storedVolume >= 0 && storedVolume <= 1) {
      setVolume(storedVolume);
      engine.setVolume(storedVolume);
    }
  }, [engine]);

  useEffect(() => {
    engine.setEndedHandler((trackId) => {
      if (socket.connected) socket.emit("playback:ended", { trackId });
    });
  }, [engine, socket]);

  useEffect(() => {
    if (!joined) return;
    let disposed = false;

    const joinRoom = async () => {
      if (disposed) return;
      setError("");
      try {
        const name = sessionStorage.getItem("samtaal:name")?.trim() || "Listener";
        const response = await socket.timeout(8000).emitWithAck("room:join", {
          code,
          name,
          device: getDeviceType(),
        });
        if (disposed) return;
        if (!response.ok) throw new Error(response.error);
        setMembers(response.data.members);
        setQueue(response.data.queue);
        setPlayback(response.data.playback);
        setSelfId(socket.id ?? "");
        setRoomReady(true);
        setJoining(false);
      } catch (joinError) {
        if (disposed) return;
        setRoomReady(false);
        setJoined(false);
        setJoining(false);
        setError(joinError instanceof Error ? joinError.message : "Could not join this room.");
      }
    };
    const onConnect = () => {
      setConnected(true);
      setRoomReady(false);
      void joinRoom();
    };
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", (room) => {
      setMembers(room.members);
      setQueue(room.queue);
      setPlayback(room.playback);
      setRoomReady(true);
    });
    socket.on("room:members", setMembers);
    socket.on("queue:added", (tracks) => {
      setQueue((current) => {
        const existing = new Set(current.map((track) => track.id));
        return [...current, ...tracks.filter((track) => !existing.has(track.id))];
      });
    });
    socket.on("playback:update", setPlayback);
    connectSocket();
    if (socket.connected) void joinRoom();

    return () => {
      disposed = true;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state");
      socket.off("room:members");
      socket.off("queue:added");
      socket.off("playback:update");
    };
  }, [code, joined, socket]);

  useEffect(() => {
    for (const track of queue) {
      engine.registerTrack({ id: track.id, url: `${serverUrl()}${track.url}` });
    }
  }, [engine, queue]);

  useEffect(() => {
    if (!joined || !roomReady || queue.length === 0) return;
    let cancelled = false;
    const prioritized = [...queue].sort((a, b) => {
      if (a.id === playback.trackId) return -1;
      if (b.id === playback.trackId) return 1;
      return 0;
    });

    const prepare = async () => {
      for (const track of prioritized) {
        if (cancelled) return;
        try {
          await engine.prepareTrack({ id: track.id, url: `${serverUrl()}${track.url}` });
          if (!cancelled && socket.connected) socket.emit("track:ready", { trackId: track.id, ready: true });
        } catch {
          if (!cancelled) {
            socket.emit("track:ready", { trackId: track.id, ready: false });
            setError(`Couldn’t decode “${track.title}”. Try another audio file.`);
          }
        }
      }
    };
    void prepare();
    return () => { cancelled = true; };
  }, [engine, joined, playback.trackId, queue, roomReady, socket]);

  useEffect(() => {
    if (!roomReady || !syncInitialized || clock.offset === null) return;
    const timer = window.setTimeout(() => {
      engine.setManualOffset(manualOffset);
      void engine.applyPlayback(playback, clock.offset as number);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [engine, manualOffset, playback, roomReady, syncInitialized]);

  const currentTrack = queue.find((track) => track.id === playback.trackId) ?? queue[0] ?? null;
  const currentTrackId = currentTrack?.id ?? null;

  useEffect(() => {
    const update = () => {
      setPosition(playbackPosition(
        playback.status,
        playback.offsetSeconds,
        playback.targetServerTimestamp,
        clock.offset ?? 0,
        currentTrack?.duration ?? 0,
      ));
    };
    update();
    const interval = window.setInterval(update, 50);
    return () => window.clearInterval(interval);
  }, [clock.offset, currentTrack?.duration, playback]);

  useWakeLock(joined && connected && playback.status === "playing");

  const joinSession = async (name: string) => {
    if (!name.trim()) return;
    setJoining(true);
    setError("");
    try {
      await engine.unlock();
      sessionStorage.setItem("samtaal:name", name.trim());
      setAnalyser(engine.getAnalyser());
      setJoined(true);
    } catch {
      setJoining(false);
      setError("Your browser blocked audio. Check site audio permissions and try again.");
    }
  };

  const control = useCallback(async (payload: ControlPayload) => {
    setError("");
    try {
      const response = await socket.timeout(5000).emitWithAck("room:control", payload);
      if (!response.ok) setError(response.error);
    } catch {
      setError("The timing server did not respond. Reconnect and try again.");
    }
  }, [socket]);

  const playPause = () => {
    if (!currentTrack) return;
    if (playback.status === "playing") {
      void control({ action: "pause" });
    } else {
      void control({
        action: "play",
        trackId: currentTrack.id,
        offsetSeconds: playback.trackId === currentTrack.id ? playback.offsetSeconds : 0,
      });
    }
  };

  const uploadTracks = async (files: File[]) => {
    if (uploadInProgress.current || files.length === 0) return;
    setError("");
    if (files.length > 10) {
      setError("You can upload up to 10 tracks at a time.");
      return;
    }
    const invalid = files.find((file) =>
      !ACCEPTED_EXTENSIONS.has(audioFileExtension(file.name)) || file.size > 100 * 1024 * 1024,
    );
    if (invalid) {
      setError(`“${invalid.name}” is unsupported or larger than 100 MB.`);
      return;
    }
    if (!socket.connected || !socket.id) {
      setError("Wait for the room to reconnect before uploading.");
      return;
    }

    uploadInProgress.current = true;
    setUploading(true);
    setUploadProgress(0);
    try {
      const durations = await Promise.all(files.map(async (file) => {
        try {
          return await engine.decodeFileDuration(file);
        } catch {
          return 0;
        }
      }));
      await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        const form = new FormData();
        files.forEach((file) => form.append("files", file));
        form.append("durations", JSON.stringify(durations));
        request.open("POST", `${serverUrl()}/api/rooms/${code}/tracks`);
        request.setRequestHeader("x-socket-id", socket.id as string);
        request.timeout = 300_000;
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) setUploadProgress(Math.round((event.loaded / event.total) * 100));
        };
        request.onload = () => {
          let body: { error?: string } = {};
          try { body = JSON.parse(request.responseText) as { error?: string }; } catch { /* Non-JSON error response. */ }
          if (request.status >= 200 && request.status < 300) resolve();
          else reject(new Error(body.error || `Upload failed (${request.status}).`));
        };
        request.onerror = () => reject(new Error("Upload failed. Check your connection to the music server."));
        request.ontimeout = () => reject(new Error("Upload timed out. Try fewer or smaller files."));
        request.send(form);
      });
      setUploadProgress(100);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      uploadInProgress.current = false;
      setUploading(false);
    }
  };

  const updateManualOffset = (offset: number) => {
    setManualOffset(offset);
    localStorage.setItem("samtaal:hardware-offset", String(offset));
  };
  const updateVolume = (value: number) => {
    setVolume(value);
    engine.setVolume(value);
    localStorage.setItem("samtaal:volume", String(value));
  };

  return (
    <div className="min-h-screen">
      {!joined && (
        <AudioGate code={code} initialName={initialName} joining={joining} error={error} onJoin={(name) => void joinSession(name)} />
      )}
      <RoomHeader
        code={code}
        connected={connected}
        rtt={clock.rtt}
        offset={clock.offset}
        syncing={clock.syncing}
        manualOffset={manualOffset}
        onManualOffset={updateManualOffset}
      />
      <main className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7">
        {error && joined && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-rose-400/15 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200">
            <AlertCircle size={17} className="shrink-0" />{error}
            <button type="button" onClick={() => setError("")} className="ml-auto text-xs text-rose-300/70 hover:text-white">Dismiss</button>
          </div>
        )}
        {joined && !roomReady ? (
          <div className="flex min-h-[55vh] items-center justify-center gap-3 text-sm text-slate-400">
            <LoaderCircle size={20} className="animate-spin text-amber-400" /> Synchronizing with room {code}…
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
            <div className="min-w-0 space-y-5">
              <NowPlaying
                track={currentTrack}
                playback={playback.trackId ? playback : EMPTY_PLAYBACK}
                position={position}
                analyser={analyser}
                volume={volume}
                canSkip={queue.length > 1}
                onVolume={updateVolume}
                onPlayPause={playPause}
                onNext={() => void control({ action: "next" })}
                onSeek={(offsetSeconds) => currentTrack && void control({ action: "seek", trackId: currentTrack.id, offsetSeconds })}
              />
              <QueuePanel
                queue={queue}
                currentTrackId={currentTrackId}
                uploading={uploading}
                uploadProgress={uploadProgress}
                onFiles={(files) => void uploadTracks(files)}
              />
            </div>
            <MembersPanel members={members} currentTrackId={currentTrackId} selfId={selfId} />
          </div>
        )}
        <footer className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-5 font-mono text-[10px] uppercase tracking-wider text-slate-700">
          <span>SNTP clock calibration · Web Audio scheduling</span>
          <span>Listen as one.</span>
        </footer>
      </main>
    </div>
  );
}
