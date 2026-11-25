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
| `scripts/mount-disk.sh` | Fstab mount of the USB partition (`make mount-disk`) |
| `scripts/install-service.sh` | systemd `ringdingding.service` install (`make install-service`) |

## Installation

Prerequisites: Raspberry Pi 4B, Raspberry Pi OS 64-bit, Node.js 20+, Yarn 1.22.22, ffmpeg, a USB drive.

Full step-by-step guide from a blank Raspberry Pi OS Lite: [docs/raspberry-pi.md](docs/raspberry-pi.md).

```bash
make install          # dependencies (daemon + web client)
make auth             # Ring token, paste it in .env
make mount-disk       # USB drive in /etc/fstab
make select-disk      # sets RECORDINGS_DIR
make build-web
make install-service  # systemd service, starts at boot
```

## Configuration (`.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `RING_REFRESH_TOKEN` | required | Ring refresh token (set by `make auth`) |
| `RECORDINGS_DIR` | `./output/recordings` | Clip directory (set by `make select-disk`, use the USB drive) |
| `MIN_FREE_DISK_GB` | `5` | Free space threshold for FIFO cleanup |
| `RECORD_DURATION` | `20` | Clip length in seconds |
| `HEALTH_PORT` | `3000` | `/health` port, `0` disables it |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` | ffmpeg binary |
| `DEBUG` | `ring*` | Shows ring-client-api and ffmpeg errors (set in the `dev`/`start` scripts) |

Clip filenames: `YYYY-MM-DD_HH-mm-ss_<camera>_<motion|ding|event>.mp4`.

## Storage & Daemon

- On startup, the daemon fails if `RECORDINGS_DIR` is not writable or has less than 100 MB free.
- Retention: below `MIN_FREE_DISK_GB`, the oldest `.mp4` clips are deleted (before each recording and every 10 minutes).
- Production: systemd service `ringdingding` (`make install-service`). Logs: `journalctl -fu ringdingding`.
- Manual, without service: `make start` / `logs` / `stop` / `restart`. Never run it alongside the service.
- Other: `make typecheck`, `make clean`.

## Health Monitoring

`GET http://localhost:<HEALTH_PORT>/health` returns JSON:

- `status`: `ok` (200) or `degraded` (503) when Ring is disconnected or free space is below 1 GB
- `ringConnected`, `uptimeSeconds`, `lastEventAt`, `activeRecordingsCount`
- `cameras`: registered camera ids and names
- `storage`: `path`, `freeGb`, `totalGb`, `percentFree`
