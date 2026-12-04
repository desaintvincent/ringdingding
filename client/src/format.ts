export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) {
    return `${days}j ${hours}h ${minutes}min`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}min`;
  }
  return `${minutes}min`;
}

export function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDateTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

export function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function formatCameraName(camera: string): string {
  return camera.replace(/_/g, " ");
}

export function cameraKey(name: string): string {
  return name.normalize("NFC").replace(/[^\p{L}\p{N}_-]/gu, "_");
}

export function secondsOfDay(timestamp: string): number {
  const date = new Date(timestamp);
  return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
}

export function formatLocalDay(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseLocalDay(date: string): Date {
  return new Date(`${date}T00:00`);
}

export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count === 0) {
    return 0;
  }
  if (count <= 3) {
    return 1;
  }
  if (count <= 7) {
    return 2;
  }
  if (count <= 11) {
    return 3;
  }
  return 4;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDayTitle(date: string): string {
  return capitalize(
    parseLocalDay(date).toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );
}

export function formatMonthTitle(month: Date): string {
  return capitalize(month.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
}

const cameraColors = [
  "bg-sky-400",
  "bg-emerald-400",
  "bg-amber-400",
  "bg-fuchsia-400",
  "bg-rose-400",
  "bg-violet-400",
];

export function cameraColor(camera: string, cameras: string[]): string {
  const index = cameras.indexOf(camera);
  return cameraColors[Math.max(index, 0) % cameraColors.length];
}
