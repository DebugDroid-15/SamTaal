"use client";

import { useEffect, useRef } from "react";

export function Visualizer({ analyser }: { analyser: AnalyserNode | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let animationFrame = 0;
    const frequencies = new Uint8Array(analyser?.frequencyBinCount ?? 64);

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      context.clearRect(0, 0, width, height);
      if (analyser) analyser.getByteFrequencyData(frequencies);
      const bars = 48;
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);
      const gradient = context.createLinearGradient(0, height, 0, 0);
      gradient.addColorStop(0, "#6366f1");
      gradient.addColorStop(0.65, "#f59e0b");
      gradient.addColorStop(1, "#fde68a");

      for (let index = 0; index < bars; index += 1) {
        const frequencyIndex = Math.floor((index / bars) * frequencies.length * 0.72);
        const level = analyser ? frequencies[frequencyIndex] / 255 : 0.025;
        const barHeight = Math.max(2, level * height * 0.88);
        const x = index * (barWidth + gap);
        context.fillStyle = gradient;
        context.globalAlpha = analyser ? 0.45 + level * 0.55 : 0.22;
        context.beginPath();
        context.roundRect(x, height - barHeight, barWidth, barHeight, 2);
        context.fill();
      }
      context.globalAlpha = 1;
      animationFrame = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
    };
  }, [analyser]);

  return <canvas ref={canvasRef} className="h-24 w-full" aria-label="Live audio frequency visualizer" />;
}
