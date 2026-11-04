# ringdingding

POC Node/TS for Ring cameras.

## Setup

1. Install Node.js 20 or newer, Yarn 1.22.22, and ffmpeg:
   ```bash
   sudo apt update && sudo apt install -y ffmpeg
   ```
2. Verify ffmpeg is available at the default path:
   ```bash
   which ffmpeg
   ```
   Expected output: `/usr/bin/ffmpeg`.
3. `make install`
4. `make auth` — runs `ring-auth-cli` (bundled with `ring-client-api`), prompts for email/password/2FA, prints a refresh token
5. Copy the printed token into `.env` as `RING_REFRESH_TOKEN=...`
6. `make dev`

There is no hardcoded credential: the refresh token is obtained interactively via step 2 and stored only in your local `.env` (gitignored). Ring rotates this token on each use; the app persists the new one back into `.env` automatically (`onRefreshTokenUpdated`), so you only need to run `make auth` once.

## Commands

- `make install` - install dependencies (yarn)
- `make auth` - obtain a Ring refresh token interactively
- `make select-disk` - interactive tool to select storage partition (USB external hard drive) and set `RECORDINGS_DIR` in `.env`
- `make dev` - start daemon: checks storage writability & free space on startup, starts `/health` monitoring server (port 3000), listens to events, and auto-records live video clips to `RECORDINGS_DIR` with FIFO cleanup when disk is low
- `make typecheck` - run `tsc --noEmit`
- `make clean` - remove node_modules, dist, output, logs

## System Prerequisites

- **ffmpeg is required** to record live streams. On Raspberry Pi OS / Debian: `sudo apt update && sudo apt install -y ffmpeg`.
- The default executable path is `/usr/bin/ffmpeg`. Set `FFMPEG_PATH` in `.env` only when ffmpeg is installed elsewhere.

## Raspberry Pi & Storage Management

- **Storage Selection**: Run `make select-disk` to discover mounted USB hard drives and configure `RECORDINGS_DIR`.
- **Startup Protection**: On launch, `make dev` tests write permissions and checks disk capacity. If unwritable or full (<100MB), it aborts safely before connecting to Ring.
- **Automated Retention**: When free space drops below `MIN_FREE_DISK_GB` (default: 5 GB), oldest `.mp4` recordings are automatically pruned (FIFO). A background scan also runs every 10 minutes.
- **Monitoring (`/health`)**: Lightweight HTTP endpoint at `http://localhost:3000/health` (or `PORT=3000`) returning JSON status:
  - Ring API connectivity (`ringConnected`)
  - Storage stats (`freeGb`, `totalGb`, `percentFree`)
  - Active streams & registered cameras
  - Returns HTTP 200 (`status: "ok"`) or HTTP 503 (`status: "degraded"` if disconnected or <1GB free)
