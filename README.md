# ringdingding

Local, subscription-free recorder for Ring cameras. Runs as a Node.js daemon on a Raspberry Pi 4B (8 GB RAM). On each motion or ding push notification, it records a short live clip to an external USB drive.

## Overview

- Listens to Ring push notifications (motion, ding).
- Opens a live SIP stream on the triggering camera and transcodes it to `.mp4` (`RECORD_DURATION` seconds).
- Stores clips on an external USB drive (`RECORDINGS_DIR`).
- Deletes the oldest clips when free space drops below `MIN_FREE_DISK_GB`.
- Exposes a local `/health` JSON endpoint.

No Ring Protect subscription is needed. Cloud recordings are not used.

## Technical Choices & Architecture

- **No subscription**: capture uses only push notifications and live streams. Cloud download (`getRecordingUrl`) is not implemented.
- **Event-triggered, not continuous**: cameras are battery-powered. A 24/7 stream drains the battery in ~3-4 h and hits Ring SIP timeouts. Trade-off: no pre-roll; recording starts ~2-3 s after the event.
- **Software transcoding**: `libx264 -preset veryfast -tune zerolatency`. `recordToFile()` copies RTP packets and starts mid-GOP, causing green/corrupted first frames. Hardware encoders are not used.
- **External USB storage**: MicroSD cards wear out under continuous video writes. Never point `RECORDINGS_DIR` at the SD card.
- **FIFO retention**: `cleanOldRecordings` runs before each recording and every 10 minutes.
- **Token rotation**: Ring rotates the refresh token on use. The new token is written back to `.env` automatically.
- **Single stream per camera**: Ring allows one live SIP stream per camera. Overlapping triggers are skipped.

Module overview:

| File | Role |
| --- | --- |
| `src/index.ts` | Entry point: storage probe, health server, Ring init, cleanup timer |
| `src/events.ts` | Push notification listener and live recorder |
| `src/storage.ts` | `statfs` metrics, write probe, FIFO cleanup |
| `src/health.ts` | HTTP `/health` server |
| `src/ringClient.ts` | RingApi factory with token persistence |
| `src/config.ts` | `.env` loading and refresh token rewrite |
| `src/logger.ts` | Logs to console and `logs/events.log` |
| `scripts/selectDisk.ts` | Interactive USB drive selection |

## Hardware & Prerequisites

- Raspberry Pi 4B, 8 GB RAM
- Raspberry Pi OS 64-bit
- External USB drive (formatted, mounted, writable)
- Node.js 20 or newer
- Yarn 1.22.22
- ffmpeg at `/usr/bin/ffmpeg`
- A Ring account with cameras (no subscription required)

Install system packages:

```bash
sudo apt update && sudo apt install -y ffmpeg
which ffmpeg   # expected: /usr/bin/ffmpeg
```

Set `FFMPEG_PATH` in `.env` only if ffmpeg is installed elsewhere.

## Installation & Setup

1. Install dependencies:
   ```bash
   make install
   ```
2. Obtain a refresh token (interactive: email, password, 2FA):
   ```bash
   make auth
   ```
3. Copy the printed token into `.env`:
   ```
   RING_REFRESH_TOKEN=...
   ```
4. Select the USB drive. This writes `RECORDINGS_DIR` to `.env`:
   ```bash
   make select-disk
   ```
5. Start the daemon:
   ```bash
   make dev
   ```

`.env` is gitignored. Only run `make auth` once: the token is renewed automatically afterwards. The daemon must be able to write `.env`.

## Configuration (`.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `RING_REFRESH_TOKEN` | required | Ring refresh token (set by `make auth`) |
| `RECORDINGS_DIR` | `./output/recordings` | Clip directory (set by `make select-disk`, use the USB drive) |
| `MIN_FREE_DISK_GB` | `5` | Free space threshold for FIFO cleanup |
| `RECORD_DURATION` | `20` | Clip length in seconds |
| `HEALTH_PORT` | `3000` | `/health` port, `0` disables it |
| `HTTP_HOST` | empty (all interfaces) | Bind address; `127.0.0.1` = reachable only from localhost / `tailscale serve` |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` | ffmpeg binary |
| `DEBUG` | `ring*` | Shows ring-client-api and ffmpeg errors (set in the `dev`/`start` scripts) |

Clip filenames: `YYYY-MM-DD_HH-mm-ss_<camera>_<motion|ding|event>.mp4`.

## Storage Configuration

- `make select-disk` lists mounted `/dev/*` drives, checks write access, and saves `RECORDINGS_DIR=<mount>/recordings`. Custom paths are also accepted.
- On startup, `make dev` fails if the path is not writable or has less than 100 MB free.
- Retention: when free space is below `MIN_FREE_DISK_GB`, the oldest `.mp4` clips are deleted. Cleanup runs before each recording and every 10 minutes.
- Access recordings directly on the USB drive. No network share is provided.

## Daemon Management

Foreground (logs in the terminal):

```bash
make dev
```

Background:

```bash
make start     # starts in background, PID in app.pid, output in app.log
make logs      # follow app.log
make stop      # stops the process group
make restart   # stop then start
```

Other commands: `make typecheck` (runs `tsc --noEmit`), `make clean` (removes `node_modules`, `dist`, `output`, `logs`).

## Health Monitoring

`GET http://localhost:<HEALTH_PORT>/health` returns JSON:

- `status`: `ok` (200) or `degraded` (503) when Ring is disconnected or free space is below 1 GB
- `ringConnected`, `uptimeSeconds`, `lastEventAt`, `activeRecordingsCount`
- `cameras`: registered camera ids and names
- `storage`: `path`, `freeGb`, `totalGb`, `percentFree`

Startup storage probe: `make dev` aborts before connecting to Ring if the drive is unwritable or full.

## Remote Access

The web app has no authentication and serves plain HTTP: never expose it to the Internet. Access it remotely only through Tailscale (`tailscale serve`, HTTPS, tailnet-only). Never use `tailscale funnel` or router port forwarding.

Step-by-step guide (Raspberry Pi + phone): [docs/remote-access.md](docs/remote-access.md).
