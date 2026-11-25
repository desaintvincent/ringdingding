# RingDingDing - Project Knowledge & Instructions

## Core Objective
Autonomous Ring camera POC in Node.js (ESM) + TypeScript using `ring-client-api`.
Goal:
- Run single entrypoint `make dev` (`src/index.ts`) to listen to camera events (motion, ding) and automatically record live video clips to disk (`output/recordings/`).
- All other experimental features (web viewer, manual record CLI, continuous segmented stream) have been removed.

## Target Platform: Raspberry Pi 4B (8 GB RAM)
- Hardware: Raspberry Pi 4B, 8 GB RAM, BCM2711 quad-core Cortex-A72 (ARM64).
- OS: Raspberry Pi OS 64-bit (Debian-based).
- Runtime: native Node.js 20+ and Yarn 1.22.22, ffmpeg at `/usr/bin/ffmpeg`. No Docker.
- Resource budget: Node daemon ~100-150 MB RAM; one ffmpeg `libx264` transcode ~1-1.5 CPU cores. Concurrent recordings are serialized per camera, so the Pi stays well within 8 GB RAM and 4 cores.
- Storage: external USB drive only (see Storage rules). No network share (Samba/NFS) is part of the project; clips are accessed directly on the drive.
- Execution: production runs as systemd service `ringdingding.service` (installed by `make install-service`, starts at boot, `Restart=always`, waits for the recordings mount via `RequiresMountsFor`). Manual: `make dev` (foreground) or `make start` / `make logs` / `make stop` / `make restart` (background via `setsid`, PID in `app.pid`, output in `app.log`). Never run manual and service at the same time (port 3000, Ring session).

## Technical Choices & Rationale
- **Zero subscription**: captures rely only on push notifications (`PushNotificationAction.Motion` / `Ding`) triggering a live SIP stream. Cloud recording (`getRecordingUrl`) is intentionally absent, so no Ring Protect plan is required.
- **No continuous stream**: the camera is battery-powered. A 24/7 SIP stream drains the battery in ~3-4 h and hits Ring SIP timeouts. Consequence: no pre-roll; recording starts ~2-3 s after the event.
- **Software transcoding (`libx264`)**: `camera.recordToFile()` copies RTP packets (`-vcodec copy`) and starts mid-GOP, producing green/corrupted leading frames. Transcoding with `-preset veryfast -tune zerolatency` yields clean clips. Hardware encoders (`omx`, `h264_v4l2m2m`) are not used: deprecated on Pi OS and not needed given CPU headroom.
- **External USB storage**: MicroSD cards wear out quickly under continuous video writes. `RECORDINGS_DIR` must point to a USB drive; never the MicroSD card.
- **FIFO retention**: free space is kept above `MIN_FREE_DISK_GB` by deleting the oldest `.mp4` clips (`cleanOldRecordings`), run before each recording and every 10 minutes.
- **Refresh token persistence**: Ring rotates the refresh token on use. `ringClient.ts` listens to `onRefreshTokenUpdated` and `config.ts::persistRefreshToken` rewrites `.env`, so the daemon survives restarts without re-auth. `.env` must be writable by the daemon user.
- **Concurrency**: Ring allows one live SIP stream per camera. The `activeRecordings` Set in `events.ts` skips overlapping triggers.

## Subscription & Recording Strategy (PERMANENT INVARIANT)

### Exclusive Live Recording (`RECORDING_MODE=live`)
- **No subscription**: The system is designed to operate 100% free and permanently without any paid Ring Protect subscription.
- **No cloud dependency**: Cloud recording download (`getRecordingUrl`) is completely stripped.
- **Why no pre-roll (10s before event)?**:
  - The camera ("Jardin", `cocoa_camera`) is battery-powered (`operatingOnBattery: true`).
  - To buffer the 10s preceding an event without cloud, a continuous 24/7 SIP stream to local RAM buffer would be required.
  - A continuous stream drains the camera battery in ~3-4 hours and triggers Ring SIP server timeouts.
  - Therefore, recording triggers **immediately upon event push notification** (`PushNotificationAction.Motion` or `Ding`).
  - Expected latency: ~2-3 seconds between motion onset and video capture start.

### Live Transcoding Standard
- Do NOT use `camera.recordToFile()` directly because it uses `-vcodec copy` from RTP packets, which starts mid-GOP and causes macroblock corruption/green glitch on leading frames.
- Always transcode through `camera.streamVideo({ video: ["-vcodec", "libx264", "-preset", "veryfast", "-tune", "zerolatency"], output: ["-t", duration, "-y", outputPath] })`.
- Delayed video start (video `start_time` > 0 while audio starts at 0) comes from ffmpeg waiting for the first keyframe. `recordLive` calls `call.requestKeyFrame()` every 1 s for the first 8 s to shorten that wait.
- `recordLive` does not block the stream start on disk cleanup (runs in parallel) and logs latency phases in `logs/events.log`: `push age`, `live call ready`, `first video packet`.
- File naming format: `output/recordings/YYYY-MM-DD_HH-mm-ss_<camera>_<action>.mp4`.
- Concurrency: Ring hardware supports only ONE active SIP live stream per camera at any time. The `activeRecordings` Set prevents session collisions.

### Configuration (`.env`)
- `RECORDINGS_DIR`: Target path for video files (default: `./output/recordings`). Configure via `make select-disk`.
- `MIN_FREE_DISK_GB`: Minimum free disk space in GB before automated FIFO retention deletes oldest clips (default: `5`).
- `HEALTH_PORT`: HTTP port for `/health` endpoint (default: `3000`, `0` to disable).
- `RECORD_DURATION`: Clip duration in seconds for live stream recordings (default: `20`).
- `DEBUG`: Must include `ring*` (`DEBUG=ring*`) so `ring-client-api` and ffmpeg errors are visible in console.

## Storage & Raspberry Pi Operations
- **Interactive Drive Selection**: `make select-disk` discovers mounted USB/block storage, verifies write access, and writes `RECORDINGS_DIR` to `.env`.
- **Fstab mount**: `make mount-disk` (`scripts/mount-disk.sh`) adds an idempotent `/etc/fstab` line (`nofail`, uid/gid for vfat/exfat/ntfs, backup `/etc/fstab.bak`), mounts `/mnt/disque` and tests writes. Guard: `chattr +i` is set on the empty mount point before mounting, so a missing drive cannot write clips to the SD card.
- **Boot service**: `make install-service` (`scripts/install-service.sh`) writes `/etc/systemd/system/ringdingding.service`. Refuses if `RECORDINGS_DIR` resolves to the root filesystem, or if `.env` token, `client/dist` or `yarn`/`node` are missing.
- **Startup Storage Probe**: `src/storage.ts::assertStorageAvailable` verifies path write access and tests capacity before initializing RingApi. Fails immediately if unwritable or <100MB free.
- **Automated FIFO Retention**: `src/storage.ts::cleanOldRecordings` scans for `.mp4` clips, sorts ascending by modification time, and prunes oldest clips until free space exceeds `MIN_FREE_DISK_GB`. Invoked before each live recording and every 10 minutes.
- **Health Check (`/health`)**: `src/health.ts` exposes real-time JSON metrics (`ringConnected`, `uptimeSeconds`, `storage` free/total, `cameras`, `activeRecordingsCount`). Returns 200 (`status: "ok"`) or 503 (`status: "degraded"` if disconnected or <1GB free).

## Architecture & Key Files
- `src/index.ts`: Application entry point. Validates storage on startup, launches health server, initializes RingApi, starts event listener and 10-minute cleanup timer.
- `src/events.ts`: Central event listener & recorder. Triggers disk retention, handles push notifications, and records live video to `RECORDINGS_DIR`.
- `src/storage.ts`: Disk space metrics via native `statfs`, startup write probe, and FIFO old clip retention.
- `src/health.ts`: Zero-dependency HTTP server reporting daemon and Ring API health.
- `scripts/selectDisk.ts`: Interactive CLI to list mounted storage drives and configure `RECORDINGS_DIR`.
- `scripts/mount-disk.sh`: fstab mount of the USB partition (`make mount-disk`).
- `scripts/install-service.sh`: installs and starts the systemd service `ringdingding.service` (`make install-service`).
- `docs/raspberry-pi.md`: full setup guide from Raspberry Pi OS Lite.
- `src/ringClient.ts`: RingApi instance factory wiring auto-refresh token persistence.
- `src/config.ts`: Handles `.env` loading and rewrites rotated refresh tokens via `persistRefreshToken`.
- `src/logger.ts`: Timestamped logging to console and `logs/events.log`.
