export interface HealthState {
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

const state: {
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
} = {
  ringConnected: false,
  lastEventAt: null,
  activeRecordingsCount: 0,
  cameras: [],
  storage: null,
};

export function setRingConnected(connected: boolean): void {
  state.ringConnected = connected;
}

export function recordEventTriggered(): void {
  state.lastEventAt = new Date().toISOString();
}

export function setActiveRecordingsCount(count: number): void {
  state.activeRecordingsCount = count;
}

export function setCamerasList(cameras: Array<{ id: number; name: string }>): void {
  state.cameras = cameras;
}

export function setStorageInfo(storage: {
  path: string;
  freeGb: number;
  totalGb: number;
  percentFree: number;
}): void {
  state.storage = storage;
}

export function getHealthPayload(): HealthState {
  const isDegraded = !state.ringConnected || (state.storage !== null && state.storage.freeGb < 1);

  return {
    status: isDegraded ? "degraded" : "ok",
    uptimeSeconds: Math.floor(process.uptime()),
    ringConnected: state.ringConnected,
    lastEventAt: state.lastEventAt,
    activeRecordingsCount: state.activeRecordingsCount,
    cameras: state.cameras,
    storage: state.storage,
  };
}
