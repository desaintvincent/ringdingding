import { mkdir, readdir, stat, statfs, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { deleteRecording } from "./db.js";
import { logEvent } from "./logger.js";

export interface DiskSpaceInfo {
  freeBytes: number;
  totalBytes: number;
  freeGb: number;
  totalGb: number;
  percentFree: number;
}

export async function getDiskSpace(targetPath: string): Promise<DiskSpaceInfo> {
  const stats = await statfs(targetPath);
  const freeBytes = Number(stats.bfree) * Number(stats.bsize);
  const totalBytes = Number(stats.blocks) * Number(stats.bsize);
  const freeGb = Number((freeBytes / (1024 * 1024 * 1024)).toFixed(2));
  const totalGb = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(2));
  const percentFree = totalBytes > 0 ? Number(((freeBytes / totalBytes) * 100).toFixed(1)) : 0;

  return { freeBytes, totalBytes, freeGb, totalGb, percentFree };
}

export async function assertStorageAvailable(dir: string, minFreeGb = 5): Promise<DiskSpaceInfo> {
  await mkdir(dir, { recursive: true });

  const probeFile = resolve(dir, `.probe_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  try {
    await writeFile(probeFile, "ok", "utf8");
    await unlink(probeFile);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Storage path ${dir} is not writable: ${msg}`);
  }

  const space = await getDiskSpace(dir);
  if (space.freeBytes < 100 * 1024 * 1024) {
    throw new Error(`Storage path ${dir} is full (${space.freeGb} GB free, minimum 100 MB required)`);
  }

  if (space.freeGb < minFreeGb) {
    await logEvent(`warning: storage free space (${space.freeGb} GB) is below safety margin of ${minFreeGb} GB`);
  }

  return space;
}

export async function cleanOldRecordings(dir: string, minFreeGb = 5): Promise<number> {
  const initialSpace = await getDiskSpace(dir).catch(() => null);
  if (!initialSpace || initialSpace.freeGb >= minFreeGb) {
    return 0;
  }

  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const mp4Files = entries.filter((e) => e.isFile() && e.name.endsWith(".mp4"));

  if (mp4Files.length === 0) {
    return 0;
  }

  const fileStats = await Promise.all(
    mp4Files.map(async (entry) => {
      const filePath = resolve(dir, entry.name);
      const fileStat = await stat(filePath);
      return { path: filePath, name: entry.name, mtimeMs: fileStat.mtimeMs, size: fileStat.size };
    })
  );

  fileStats.sort((a, b) => a.mtimeMs - b.mtimeMs);

  let deletedCount = 0;
  let freedBytes = 0;

  for (const file of fileStats) {
    try {
      await unlink(file.path);
      await deleteRecording(file.name);
      deletedCount++;
      freedBytes += file.size;

      const currentSpace = await getDiskSpace(dir);
      if (currentSpace.freeGb >= minFreeGb) {
        break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await logEvent(`error deleting old recording ${file.name}: ${msg}`);
    }
  }

  if (deletedCount > 0) {
    const freedMb = (freedBytes / (1024 * 1024)).toFixed(1);
    await logEvent(`disk cleanup: deleted ${deletedCount} oldest recording(s), freed ${freedMb} MB`);
  }

  return deletedCount;
}
