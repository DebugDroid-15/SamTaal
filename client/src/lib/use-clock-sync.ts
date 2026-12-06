import { useCallback, useEffect, useRef, useState } from "react";
import type { AppSocket } from "./socket";
import type { ClockPong } from "./types";

interface ClockTelemetry {
  rtt: number | null;
  offset: number | null;
  syncing: boolean;
}

interface Sample {
  rtt: number;
  offset: number;
}

const INITIAL_SAMPLES = 10;
const RESYNC_SAMPLES = 4;
const BEST_SAMPLE_COUNT = 5;

export function useClockSync(socket: AppSocket, enabled: boolean) {
  const [telemetry, setTelemetry] = useState<ClockTelemetry>({
    rtt: null,
    offset: null,
    syncing: false,
  });
  const offsetRef = useRef<number | null>(null);
  const rttRef = useRef<number | null>(null);
  const runningRef = useRef(false);

  const synchronize = useCallback(
    async (sampleCount: number) => {
      if (!socket.connected || runningRef.current) return;
      runningRef.current = true;
      setTelemetry((current) => ({ ...current, syncing: true }));
      const samples: Sample[] = [];

      try {
        for (let index = 0; index < sampleCount; index += 1) {
          if (!socket.connected) break;
          const clientSendTime = Date.now();
          const pong: ClockPong = await socket
            .timeout(2500)
            .emitWithAck("clock:ping", { clientSendTime });
          const clientReceiveTime = Date.now();
          const rtt = clientReceiveTime - clientSendTime;
          const offset =
            (pong.serverReceiveTime -
              clientSendTime +
              pong.serverSendTime -
              clientReceiveTime) /
            2;
          if (Number.isFinite(rtt) && Number.isFinite(offset)) {
            samples.push({ rtt, offset });
          }
        }

        if (samples.length > 0) {
          const best = samples
            .sort((a, b) => a.rtt - b.rtt)
            .slice(0, Math.min(BEST_SAMPLE_COUNT, samples.length));
          const meanRtt = best.reduce((sum, sample) => sum + sample.rtt, 0) / best.length;
          const measuredOffset =
            best.reduce((sum, sample) => sum + sample.offset, 0) / best.length;
          const isInitial = offsetRef.current === null;
          const previousOffset = offsetRef.current ?? measuredOffset;
          offsetRef.current = isInitial
            ? measuredOffset
            : previousOffset * 0.75 + measuredOffset * 0.25;
          rttRef.current = rttRef.current === null
            ? meanRtt
            : rttRef.current * 0.6 + meanRtt * 0.4;
          setTelemetry({
            rtt: Math.round(rttRef.current * 10) / 10,
            offset: Math.round(offsetRef.current * 10) / 10,
            syncing: false,
          });
        }
      } catch {
        setTelemetry((current) => ({ ...current, syncing: false }));
      } finally {
        runningRef.current = false;
        setTelemetry((current) => ({ ...current, syncing: false }));
      }
    },
    [socket],
  );

  useEffect(() => {
    if (!enabled) {
      offsetRef.current = null;
      rttRef.current = null;
      setTelemetry({ rtt: null, offset: null, syncing: false });
      return;
    }

    const begin = () => void synchronize(INITIAL_SAMPLES);
    socket.on("connect", begin);
    if (socket.connected) begin();
    const interval = window.setInterval(() => void synchronize(RESYNC_SAMPLES), 10_000);

    return () => {
      socket.off("connect", begin);
      window.clearInterval(interval);
    };
  }, [enabled, socket, synchronize]);

  return telemetry;
}
