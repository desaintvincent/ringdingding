import type { Recording, RecordingDay, SystemInfo } from "./types";

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} responded ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export function fetchSystem(): Promise<SystemInfo> {
  return getJson<SystemInfo>("/api/system");
}

export function fetchDays(): Promise<RecordingDay[]> {
  return getJson<RecordingDay[]>("/api/days");
}

export function fetchRecordings(date: string): Promise<Recording[]> {
  return getJson<Recording[]>(`/api/recordings?date=${encodeURIComponent(date)}`);
}

export function recordingUrl(filename: string, download = false): string {
  const base = `/api/recordings/${encodeURIComponent(filename)}`;
  return download ? `${base}?download=1` : base;
}
