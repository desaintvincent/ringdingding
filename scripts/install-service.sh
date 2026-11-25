#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVICE_NAME="ringdingding"
UNIT_PATH="/etc/systemd/system/$SERVICE_NAME.service"

cd "$ROOT_DIR"

if [ ! -f .env ] || ! grep -Eq '^RING_REFRESH_TOKEN=.+' .env; then
  echo "Erreur: RING_REFRESH_TOKEN absent de .env. Lance make auth d'abord." >&2
  exit 1
fi

if [ ! -f client/dist/index.html ]; then
  echo "Erreur: client/dist/index.html absent. Lance make build-web d'abord." >&2
  exit 1
fi

YARN_BIN="$(command -v yarn || true)"
if [ -z "$YARN_BIN" ]; then
  echo "Erreur: yarn introuvable dans le PATH." >&2
  exit 1
fi

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Erreur: node introuvable dans le PATH." >&2
  exit 1
fi

if [ -f app.pid ] && kill -0 -"$(cat app.pid)" 2>/dev/null; then
  echo "Erreur: l'application tourne déjà via make start. Lance make stop avant." >&2
  exit 1
fi

RECORDINGS_DIR="$(grep -E '^RECORDINGS_DIR=' .env | tail -n1 | cut -d= -f2- || true)"
if [ -z "$RECORDINGS_DIR" ]; then
  RECORDINGS_DIR="$ROOT_DIR/output/recordings"
fi
case "$RECORDINGS_DIR" in
  /*) ;;
  *) RECORDINGS_DIR="$ROOT_DIR/$RECORDINGS_DIR" ;;
esac

EXISTING_DIR="$RECORDINGS_DIR"
while [ ! -e "$EXISTING_DIR" ]; do
  EXISTING_DIR="$(dirname "$EXISTING_DIR")"
done

MOUNT_POINT="$(findmnt -n -o TARGET -T "$EXISTING_DIR")"
if [ "$MOUNT_POINT" = "/" ]; then
  echo "Erreur: RECORDINGS_DIR ($RECORDINGS_DIR) est sur la carte SD. Lance make mount-disk puis make select-disk." >&2
  exit 1
fi

sudo tee "$UNIT_PATH" >/dev/null <<EOF
[Unit]
Description=RingDingDing
After=network-online.target
Wants=network-online.target
RequiresMountsFor=$MOUNT_POINT

[Service]
Type=simple
User=$(id -un)
WorkingDirectory=$ROOT_DIR
Environment=PATH=$(dirname "$NODE_BIN"):/usr/local/bin:/usr/bin:/bin
ExecStart=$YARN_BIN start
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable "$SERVICE_NAME"
if systemctl is-active -q "$SERVICE_NAME"; then
  sudo systemctl restart "$SERVICE_NAME"
else
  sudo systemctl start "$SERVICE_NAME"
fi

systemctl is-active "$SERVICE_NAME" || true
echo "Service installé: $UNIT_PATH"
echo "Logs: journalctl -fu $SERVICE_NAME"
echo "Statut: sudo systemctl status $SERVICE_NAME"
echo "Santé: curl localhost:3000/health"
