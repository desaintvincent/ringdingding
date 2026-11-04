import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import dotenv from "dotenv";

dotenv.config();

const envPath = resolve(process.cwd(), ".env");

export const ringRefreshToken = process.env.RING_REFRESH_TOKEN;
export const databaseUrl = process.env.DATABASE_URL;

export async function persistRefreshToken(oldToken: string | undefined, newToken: string): Promise<void> {
  const current = await readFile(envPath, "utf8").catch(() => "");
  const next = oldToken && current.includes(oldToken)
    ? current.replace(oldToken, newToken)
    : `${current.replace(/\s*$/, "\n")}RING_REFRESH_TOKEN=${newToken}\n`;

  await writeFile(envPath, next, "utf8");
}
