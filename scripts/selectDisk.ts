import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createInterface } from "node:readline/promises";
import { readFile, writeFile, mkdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { statfs } from "node:fs/promises";

const execFileAsync = promisify(execFile);
const envPath = resolve(process.cwd(), ".env");

interface MountInfo {
  filesystem: string;
  totalGb: number;
  freeGb: number;
  capacityPercent: string;
  mountPoint: string;
}

async function listDrives(): Promise<MountInfo[]> {
  try {
    const { stdout } = await execFileAsync("df", ["-Pk"]);
    const lines = stdout.trim().split("\n").slice(1);
    const mounts: MountInfo[] = [];

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 6) {
        continue;
      }

      const [filesystem, blocks1kStr, , available1kStr, capacityPercent, ...mountParts] = parts;
      const mountPoint = mountParts.join(" ");

      if (
        !filesystem.startsWith("/dev/") ||
        mountPoint.startsWith("/boot") ||
        mountPoint.startsWith("/efi")
      ) {
        continue;
      }

      const totalGb = Number(((Number(blocks1kStr) * 1024) / (1024 ** 3)).toFixed(1));
      const freeGb = Number(((Number(available1kStr) * 1024) / (1024 ** 3)).toFixed(1));

      mounts.push({
        filesystem,
        totalGb,
        freeGb,
        capacityPercent,
        mountPoint,
      });
    }

    return mounts;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Failed to list drives via df: ${msg}`);
    return [];
  }
}

async function persistRecordingsDir(targetDir: string): Promise<void> {
  const currentEnv = await readFile(envPath, "utf8").catch(() => "");
  const lineToInsert = `RECORDINGS_DIR=${targetDir}`;

  const nextEnv = currentEnv.includes("RECORDINGS_DIR=")
    ? currentEnv.replace(/RECORDINGS_DIR=.*/g, lineToInsert)
    : `${currentEnv.replace(/\s*$/, "\n")}${lineToInsert}\n`;

  await writeFile(envPath, nextEnv, "utf8");
}

async function testDirWritable(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  const probe = resolve(dir, `.probe_${Date.now()}`);
  await writeFile(probe, "ok", "utf8");
  await unlink(probe);
}

async function main(): Promise<void> {
  console.log("\n--- Available Storage Drives ---\n");

  const drives = await listDrives();
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  try {
    if (drives.length === 0) {
      console.log("No physical block devices detected.");
    } else {
      drives.forEach((drive, index) => {
        console.log(
          `  [${index + 1}] ${drive.mountPoint} (${drive.freeGb} GB free / ${drive.totalGb} GB total, ${drive.filesystem})`
        );
      });
    }

    console.log(`  [C] Custom directory path\n`);

    const answer = await rl.question(`Choose a drive (1-${drives.length}) or 'C': `);
    let chosenDir = "";

    const choiceNum = Number(answer.trim());
    if (!Number.isNaN(choiceNum) && choiceNum >= 1 && choiceNum <= drives.length) {
      const selected = drives[choiceNum - 1];
      chosenDir = resolve(selected.mountPoint, "recordings");
    } else {
      const customPath = await rl.question("Enter full directory path for recordings: ");
      if (!customPath.trim()) {
        console.log("Cancelled. No changes made.");
        return;
      }
      chosenDir = resolve(customPath.trim());
    }

    console.log(`\nVerifying write access to ${chosenDir}...`);
    await testDirWritable(chosenDir);

    const stats = await statfs(chosenDir);
    const freeGb = ((Number(stats.bfree) * Number(stats.bsize)) / (1024 ** 3)).toFixed(2);
    console.log(`Verified. Free space: ${freeGb} GB`);

    await persistRecordingsDir(chosenDir);
    console.log(`Saved to .env: RECORDINGS_DIR=${chosenDir}\n`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Error configuring storage: ${msg}`);
    process.exit(1);
  } finally {
    rl.close();
  }
}

void main();
