import http from "node:http";
import { logEvent } from "./logger.js";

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

export function startHealthServer(port: number): { stop: () => void } | null {
  if (port <= 0) {
    return null;
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      const payload = getHealthPayload();
      const statusCode = payload.status === "ok" ? 200 : 503;

      res.writeHead(statusCode, {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
      });
      res.end(JSON.stringify(payload, null, 2));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  server.listen(port, () => {
    void logEvent(`health server listening at http://localhost:${port}/health`);
  });

  return {
    stop: () => {
      server.close();
    },
  };
}
