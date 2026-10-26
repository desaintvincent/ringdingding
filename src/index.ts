import { resolve } from "node:path";
import { createRingApi } from "./ringClient.js";
import { subscribeToEvents } from "./events.js";
import { logEvent } from "./logger.js";
import { assertStorageAvailable, cleanOldRecordings, getDiskSpace } from "./storage.js";
import {
  setCamerasList,
  setRingConnected,
  setStorageInfo,
  startHealthServer,
} from "./health.js";

const recordingsDir = resolve(
  process.env.RECORDINGS_DIR ?? resolve(process.cwd(), "output", "recordings")
);
const minFreeDiskGb = Number(process.env.MIN_FREE_DISK_GB ?? 5);
const healthPort = Number(process.env.HEALTH_PORT ?? 3000);

async function main(): Promise<void> {
  await logEvent(`checking storage path: ${recordingsDir}...`);
  const diskSpace = await assertStorageAvailable(recordingsDir, minFreeDiskGb);
  await logEvent(
    `storage verified: ${diskSpace.freeGb} GB free / ${diskSpace.totalGb} GB total (${diskSpace.percentFree}% free)`
  );

  setStorageInfo({
    path: recordingsDir,
    freeGb: diskSpace.freeGb,
    totalGb: diskSpace.totalGb,
    percentFree: diskSpace.percentFree,
  });

  startHealthServer(healthPort);

  setInterval(() => {
    void (async () => {
      await cleanOldRecordings(recordingsDir, minFreeDiskGb);
      const updatedSpace = await getDiskSpace(recordingsDir).catch(() => null);
      if (updatedSpace) {
        setStorageInfo({
          path: recordingsDir,
          freeGb: updatedSpace.freeGb,
          totalGb: updatedSpace.totalGb,
          percentFree: updatedSpace.percentFree,
        });
      }
    })();
  }, 10 * 60 * 1000);

  const ringApi = createRingApi();
  const locations = await ringApi.getLocations();
  const cameras = await ringApi.getCameras();

  setRingConnected(true);
  setCamerasList(cameras.map((c) => ({ id: c.id, name: c.name })));

  await logEvent(`locations: ${locations.length}`);
  await logEvent(`cameras: ${cameras.length}`);

  for (const location of locations) {
    await logEvent(`location: ${location.name}`);
  }

  for (const camera of cameras) {
    await logEvent(`camera: ${camera.name}`);
  }

  subscribeToEvents(locations, cameras);
}

void main();
