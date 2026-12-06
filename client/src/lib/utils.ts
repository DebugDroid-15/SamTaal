export function formatTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDeviceType(): "desktop" | "mobile" {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    ? "mobile"
    : "desktop";
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "S";
}

export function playbackPosition(
  status: "idle" | "playing" | "paused",
  offsetSeconds: number,
  targetServerTimestamp: number | null,
  clockOffset: number,
  duration: number,
): number {
  if (status !== "playing" || targetServerTimestamp === null) {
    return Math.min(Math.max(0, offsetSeconds), duration || Number.MAX_SAFE_INTEGER);
  }
  const elapsed = (Date.now() + clockOffset - targetServerTimestamp) / 1000;
  const position = offsetSeconds + Math.max(0, elapsed);
  return duration > 0 ? Math.min(position, duration) : Math.max(0, position);
}

export function audioFileExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}
