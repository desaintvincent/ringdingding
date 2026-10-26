import { appendFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const logsDir = resolve(process.cwd(), "logs");
const eventsLogPath = resolve(logsDir, "events.log");

export async function logEvent(message: string): Promise<void> {
  const line = `${new Date().toISOString()} ${message}`;
  console.log(line);
  await mkdir(logsDir, { recursive: true });
  await appendFile(eventsLogPath, `${line}\n`, "utf8");
}
