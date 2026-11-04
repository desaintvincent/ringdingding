export interface Recording {
  filename: string;
  camera: string;
  action: string;
  timestamp: string;
  sizeBytes: number;
  description: string | null;
}

export interface RecordingDay {
  date: string;
  count: number;
}

export interface SystemInfo {
  status: "ok" | "degraded";
  uptimeSeconds: number;
  ringConnected: boolean;
  lastEventAt: string | null;
  activeRecordingsCount: number;
  cameras: Array<{ id: number; name: string }>;
  storage: {
    path: string;
    freeGb: number;
    totalGb: number;
    percentFree: number;
  } | null;
}
