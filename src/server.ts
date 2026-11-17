import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import { basename, extname, resolve, sep } from "node:path";
import { listRecordingDays, listRecordings, parseRecordingFilename } from "./db.js";
import { getHealthPayload } from "./health.js";
import { logEvent } from "./logger.js";

export interface ServerOptions {
  port: number;
  host?: string;
  recordingsDir: string;
  clientDir: string;
}

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function sendJson(res: http.ServerResponse, statusCode: number, body: unknown): void {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
  });
  res.end(JSON.stringify(body));
}

function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (match[1] === "" && match[2] === "")) {
    return null;
  }

  const start = match[1] === "" ? Math.max(size - Number(match[2]), 0) : Number(match[1]);
  const end = match[1] === "" || match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);

  if (start > end || start >= size) {
    return null;
  }

  return { start, end };
}

async function sendFile(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  filePath: string,
  headers: Record<string, string>
): Promise<void> {
  const fileStat = await stat(filePath).catch(() => null);
  if (!fileStat || !fileStat.isFile()) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const baseHeaders = {
    "Content-Type": contentTypes[extname(filePath)] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    ...headers,
  };
  const rangeHeader = req.headers.range;

  if (!rangeHeader) {
    res.writeHead(200, { ...baseHeaders, "Content-Length": fileStat.size });
    createReadStream(filePath).on("error", () => res.destroy()).pipe(res);
    return;
  }

  const range = parseRange(rangeHeader, fileStat.size);
  if (!range) {
    res.writeHead(416, { "Content-Range": `bytes */${fileStat.size}` });
    res.end();
    return;
  }

  res.writeHead(206, {
    ...baseHeaders,
    "Content-Range": `bytes ${range.start}-${range.end}/${fileStat.size}`,
    "Content-Length": range.end - range.start + 1,
  });
  createReadStream(filePath, range).on("error", () => res.destroy()).pipe(res);
}

async function sendStatic(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  clientDir: string,
  pathname: string
): Promise<void> {
  const requested = resolve(clientDir, `.${decodeURIComponent(pathname)}`);
  if (requested !== clientDir && !requested.startsWith(clientDir + sep)) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const isAsset = extname(requested) !== "";
  const filePath = isAsset ? requested : resolve(clientDir, "index.html");
  const cacheControl = pathname.startsWith("/assets/")
    ? "public, max-age=31536000, immutable"
    : "no-cache";

  await sendFile(req, res, filePath, { "Cache-Control": cacheControl });
}

async function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: ServerOptions
): Promise<void> {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const { pathname } = url;

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  if (pathname === "/health") {
    const payload = getHealthPayload();
    sendJson(res, payload.status === "ok" ? 200 : 503, payload);
    return;
  }

  if (pathname === "/api/system") {
    sendJson(res, 200, getHealthPayload());
    return;
  }

  if (pathname === "/api/days") {
    sendJson(res, 200, await listRecordingDays(options.recordingsDir));
    return;
  }

  if (pathname === "/api/recordings") {
    const date = url.searchParams.get("date") ?? undefined;
    sendJson(res, 200, await listRecordings(options.recordingsDir, date));
    return;
  }

  if (pathname.startsWith("/api/recordings/")) {
    const filename = decodeURIComponent(pathname.slice("/api/recordings/".length));
    if (basename(filename) !== filename || !parseRecordingFilename(filename)) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const headers: Record<string, string> = { "Cache-Control": "no-cache" };
    if (url.searchParams.has("download")) {
      headers["Content-Disposition"] = `attachment; filename="${filename}"`;
    }

    await sendFile(req, res, resolve(options.recordingsDir, filename), headers);
    return;
  }

  if (pathname.startsWith("/api/")) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  await sendStatic(req, res, options.clientDir, pathname);
}

export function startServer(options: ServerOptions): { stop: () => void } | null {
  if (options.port <= 0) {
    return null;
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res, options).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      void logEvent(`http error ${req.url}: ${message}`);
      if (!res.headersSent) {
        sendJson(res, 500, { error: "Internal error" });
      } else {
        res.destroy();
      }
    });
  });

  const onListening = (): void => {
    void logEvent(`server listening at http://${options.host ?? "localhost"}:${options.port}`);
  };

  if (options.host) {
    server.listen(options.port, options.host, onListening);
  } else {
    server.listen(options.port, onListening);
  }

  return {
    stop: () => {
      server.close();
    },
  };
}
