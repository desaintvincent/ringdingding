import { readdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import postgres from "postgres";
import { databaseUrl } from "./config.js";
import { logEvent } from "./logger.js";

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

interface ParsedFilename {
  camera: string;
  action: string;
  timestamp: Date;
}

interface DiskRecording extends ParsedFilename {
  filename: string;
  sizeBytes: number;
}

interface RecordingRow {
  filename: string;
  camera: string;
  action: string;
  timestamp: Date;
  sizeBytes: string;
  description: string | null;
}

const filenamePattern = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})_(.+)_([^_]+)\.mp4$/;
const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

let sql: postgres.Sql | null = null;
let schemaReady = false;

export function parseRecordingFilename(filename: string): ParsedFilename | null {
  const match = filenamePattern.exec(filename);
  if (!match) {
    return null;
  }

  const [, year, month, day, hours, minutes, seconds, camera, action] = match;
  const timestamp = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours),
    Number(minutes),
    Number(seconds)
  );

  return { camera, action, timestamp };
}

export function parseDayRange(date: string): { start: Date; end: Date } | null {
  const match = dayPattern.exec(date);
  if (!match) {
    return null;
  }

  const [, year, month, day] = match.map(Number);
  return {
    start: new Date(year, month - 1, day),
    end: new Date(year, month - 1, day + 1),
  };
}

function formatLocalDay(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function getSql(): Promise<postgres.Sql | null> {
  if (!databaseUrl) {
    return null;
  }

  sql ??= postgres(databaseUrl, {
    max: 3,
    connect_timeout: 5,
    onnotice: () => undefined,
    transform: postgres.camel,
  });

  if (!schemaReady) {
    await sql`
      create table if not exists recordings (
        filename text primary key,
        camera text not null,
        action text not null,
        timestamp timestamptz not null,
        size_bytes bigint not null,
        description text,
        metadata jsonb not null default '{}',
        created_at timestamptz not null default now()
      )
    `;
    await sql`create index if not exists recordings_timestamp_idx on recordings (timestamp desc)`;
    schemaReady = true;
  }

  return sql;
}

async function readRecordingsFromDisk(dir: string): Promise<DiskRecording[]> {
  const names = await readdir(dir).catch(() => []);
  const recordings: DiskRecording[] = [];

  for (const filename of names) {
    const parsed = parseRecordingFilename(filename);
    if (!parsed) {
      continue;
    }

    const fileStat = await stat(resolve(dir, filename)).catch(() => null);
    if (!fileStat) {
      continue;
    }

    recordings.push({ ...parsed, filename, sizeBytes: fileStat.size });
  }

  return recordings;
}

function fromDisk(recording: DiskRecording): Recording {
  return {
    filename: recording.filename,
    camera: recording.camera,
    action: recording.action,
    timestamp: recording.timestamp.toISOString(),
    sizeBytes: recording.sizeBytes,
    description: null,
  };
}

function fromRow(row: RecordingRow): Recording {
  return {
    filename: row.filename,
    camera: row.camera,
    action: row.action,
    timestamp: row.timestamp.toISOString(),
    sizeBytes: Number(row.sizeBytes),
    description: row.description,
  };
}

async function queryRecordings(range: { start: Date; end: Date } | null): Promise<Recording[]> {
  const client = await getSql();
  if (!client) {
    throw new Error("DATABASE_URL not set");
  }

  const rows = range
    ? await client<RecordingRow[]>`
        select filename, camera, action, timestamp, size_bytes, description
        from recordings
        where timestamp >= ${range.start} and timestamp < ${range.end}
        order by timestamp desc
      `
    : await client<RecordingRow[]>`
        select filename, camera, action, timestamp, size_bytes, description
        from recordings
        order by timestamp desc
      `;

  return rows.map(fromRow);
}

export async function listRecordings(dir: string, date?: string): Promise<Recording[]> {
  const range = date ? parseDayRange(date) : null;

  try {
    return await queryRecordings(range);
  } catch (err) {
    if (databaseUrl) {
      const message = err instanceof Error ? err.message : String(err);
      await logEvent(`database unavailable, listing from disk: ${message}`);
    }
  }

  const recordings = (await readRecordingsFromDisk(dir))
    .filter((r) => !range || (r.timestamp >= range.start && r.timestamp < range.end))
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

  return recordings.map(fromDisk);
}

export async function listRecordingDays(dir: string): Promise<RecordingDay[]> {
  const recordings = await listRecordings(dir);
  const counts = new Map<string, number>();

  for (const recording of recordings) {
    const day = formatLocalDay(new Date(recording.timestamp));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function upsertRecording(dir: string, filename: string): Promise<void> {
  const parsed = parseRecordingFilename(filename);
  if (!parsed) {
    return;
  }

  try {
    const client = await getSql();
    if (!client) {
      return;
    }

    const { size } = await stat(resolve(dir, filename));
    await client`
      insert into recordings (filename, camera, action, timestamp, size_bytes)
      values (${filename}, ${parsed.camera}, ${parsed.action}, ${parsed.timestamp}, ${size})
      on conflict (filename) do update set size_bytes = excluded.size_bytes
    `;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logEvent(`error indexing recording ${filename}: ${message}`);
  }
}

export async function deleteRecording(filename: string): Promise<void> {
  try {
    const client = await getSql();
    if (!client) {
      return;
    }

    await client`delete from recordings where filename = ${filename}`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logEvent(`error removing recording ${filename} from index: ${message}`);
  }
}

export async function syncFilesystem(dir: string): Promise<void> {
  try {
    const client = await getSql();
    if (!client) {
      return;
    }

    const recordings = await readRecordingsFromDisk(dir);

    if (recordings.length === 0) {
      await client`delete from recordings`;
      return;
    }

    const rows = recordings.map((r) => ({
      filename: r.filename,
      camera: r.camera,
      action: r.action,
      timestamp: r.timestamp,
      sizeBytes: r.sizeBytes,
    }));

    await client`
      insert into recordings ${client(rows)}
      on conflict (filename) do update set size_bytes = excluded.size_bytes
    `;
    await client`delete from recordings where filename <> all(${recordings.map((r) => r.filename)})`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logEvent(`error syncing recordings index: ${message}`);
  }
}
