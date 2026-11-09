import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { distinctUntilChanged, firstValueFrom, skip, take } from "rxjs";
import { PushNotificationAction } from "ring-client-api";
import type { Location, RingCamera } from "ring-client-api";
import { upsertRecording } from "./db.js";
import { logEvent } from "./logger.js";
import { cleanOldRecordings, getDiskSpace } from "./storage.js";
import {
  recordEventTriggered,
  setActiveRecordingsCount,
  setRingConnected,
  setStorageInfo,
} from "./health.js";

const recordingsDir = resolve(
  process.env.RECORDINGS_DIR ?? resolve(process.cwd(), "output", "recordings")
);
const recordDuration = Number(process.env.RECORD_DURATION ?? 20);
const minFreeDiskGb = Number(process.env.MIN_FREE_DISK_GB ?? 5);
const keyFrameRequestIntervalMs = 1000;
const keyFrameRequestMaxAttempts = 8;
const activeRecordings = new Set<number>();

type LiveCall = Awaited<ReturnType<RingCamera["streamVideo"]>>;

function requestKeyFramesAtStart(call: LiveCall): void {
  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    call.requestKeyFrame();
    if (attempts >= keyFrameRequestMaxAttempts) {
      clearInterval(timer);
    }
  }, keyFrameRequestIntervalMs);

  call.onCallEnded.pipe(take(1)).subscribe(() => {
    clearInterval(timer);
  });
}

function getPushAgeMs(triggeredAt: number): number {
  const triggeredAtMs = triggeredAt < 1e12 ? triggeredAt * 1000 : triggeredAt;
  return Date.now() - triggeredAtMs;
}

function sanitizeName(name: string): string {
  return name.normalize("NFC").replace(/[^\p{L}\p{N}_-]/gu, "_");
}

function formatTimestamp(date = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
}

async function recordLive(camera: RingCamera, actionName: string): Promise<void> {
  if (activeRecordings.has(camera.id)) {
    await logEvent(`skip recording ${camera.name}: already recording`);
    return;
  }

  activeRecordings.add(camera.id);
  setActiveRecordingsCount(activeRecordings.size);

  try {
    const startedAt = Date.now();
    const cleanupPromise = cleanOldRecordings(recordingsDir, minFreeDiskGb).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      return logEvent(`error cleaning old recordings: ${message}`);
    });
    await mkdir(recordingsDir, { recursive: true });

    const filename = `${formatTimestamp()}_${sanitizeName(camera.name)}_${actionName}.mp4`;
    const outputPath = resolve(recordingsDir, filename);

    void logEvent(`recording live ${camera.name} (${actionName}) for ${recordDuration}s to ${outputPath}`);

    const call = await camera.streamVideo({
      video: [
        "-vcodec",
        "libx264",
        "-preset",
        "veryfast",
        "-tune",
        "zerolatency",
      ],
      output: [
        "-t",
        recordDuration.toString(),
        "-y",
        outputPath,
      ],
    });

    void logEvent(`live call ready for ${camera.name} after ${Date.now() - startedAt}ms`);
    call.onVideoRtp.pipe(take(1)).subscribe(() => {
      void logEvent(`first video packet for ${camera.name} after ${Date.now() - startedAt}ms`);
    });
    requestKeyFramesAtStart(call);

    await firstValueFrom(call.onCallEnded);
    await cleanupPromise;

    const { size } = await stat(outputPath);
    await logEvent(`recording saved: ${outputPath} (${size} bytes)`);
    await upsertRecording(recordingsDir, filename);

    const space = await getDiskSpace(recordingsDir).catch(() => null);
    if (space) {
      setStorageInfo({
        path: recordingsDir,
        freeGb: space.freeGb,
        totalGb: space.totalGb,
        percentFree: space.percentFree,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logEvent(`error recording live for ${camera.name}: ${message}`);
  } finally {
    activeRecordings.delete(camera.id);
    setActiveRecordingsCount(activeRecordings.size);
  }
}

export function subscribeToEvents(locations: Location[], cameras: RingCamera[]): void {
  for (const location of locations) {
    location.onConnected.pipe(skip(1), distinctUntilChanged()).subscribe((connected: boolean) => {
      setRingConnected(connected);
      void logEvent(`${location.name} connection ${connected ? "connected" : "disconnected"}`);
    });

    location.onLocationMode.pipe(distinctUntilChanged()).subscribe((mode: string) => {
      void logEvent(`${location.name} mode ${mode}`);
    });
  }

  for (const camera of cameras) {
    camera.onNewNotification.subscribe((notification) => {
      recordEventTriggered();

      const action = notification.android_config.category;
      const dingId = notification.data?.event?.ding?.id;
      const triggeredAt = notification.analytics?.triggered_at;
      if (typeof triggeredAt === "number") {
        void logEvent(`${camera.name} push age ${getPushAgeMs(triggeredAt)}ms`);
      }

      if (action === PushNotificationAction.Motion) {
        void logEvent(`${camera.name} motion detected${dingId ? ` (${dingId})` : ""}`);
        void recordLive(camera, "motion");
        return;
      }

      if (action === PushNotificationAction.Ding) {
        void logEvent(`${camera.name} ding${dingId ? ` (${dingId})` : ""}`);
        void recordLive(camera, "ding");
        return;
      }

      if (
        action === PushNotificationAction.AlarmModeNone ||
        action === PushNotificationAction.AlarmModeSome ||
        action === PushNotificationAction.AlarmSoundSiren ||
        action === PushNotificationAction.AlarmSilenceSiren
      ) {
        void logEvent(`${camera.name} alarm event ${action}${dingId ? ` (${dingId})` : ""}`);
        return;
      }

      void logEvent(`${camera.name} video event ${action}${dingId ? ` (${dingId})` : ""}`);
      void recordLive(camera, "event");
    });
  }
}
