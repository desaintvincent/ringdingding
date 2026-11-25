#!/usr/bin/env bash
set -euo pipefail

MOUNT_POINT="${MOUNT_POINT:-/mnt/disque}"
DEVICE="${1:-}"

list_candidates() {
  local name fstype mountpoint
  while read -r name; do
    fstype="$(lsblk -no FSTYPE "$name" | head -n1)"
    mountpoint="$(lsblk -no MOUNTPOINT "$name" | head -n1)"
    if [ -z "$fstype" ]; then
      continue;
    fi
    case "$mountpoint" in
      /|/boot*) continue ;;
    esac
    echo "$name"
  done < <(lsblk -pnlo NAME,TYPE | awk '$2 == "part" {print $1}')
}

select_device() {
  mapfile -t candidates < <(list_candidates)

  if [ "${#candidates[@]}" -eq 0 ]; then
    echo "Erreur: aucune partition USB formatée détectée. Branche le disque puis relance." >&2
    exit 1
  fi

  if [ "${#candidates[@]}" -eq 1 ]; then
    DEVICE="${candidates[0]}"
    echo "Partition détectée: $DEVICE"
    read -rp "Utiliser $DEVICE ? [O/n] " answer
    case "$answer" in
      n|N) echo "Annulé."; exit 1 ;;
    esac
    return
  fi

  echo "Partitions disponibles:"
  lsblk -pno NAME,SIZE,FSTYPE,LABEL "${candidates[@]}"
  local index=1
  for candidate in "${candidates[@]}"; do
    echo "  $index) $candidate"
    index=$((index + 1))
  done
  read -rp "Choisir (1-${#candidates[@]}): " answer
  if ! [[ "$answer" =~ ^[0-9]+$ ]] || [ "$answer" -lt 1 ] || [ "$answer" -gt "${#candidates[@]}" ]; then
    echo "Erreur: choix invalide." >&2
    exit 1
  fi
  DEVICE="${candidates[$((answer - 1))]}"
}

if [ -z "$DEVICE" ]; then
  select_device
fi

if [ ! -b "$DEVICE" ]; then
  echo "Erreur: $DEVICE n'est pas un périphérique bloc." >&2
  exit 1
fi

UUID="$(lsblk -no UUID "$DEVICE" | head -n1)"
FSTYPE="$(lsblk -no FSTYPE "$DEVICE" | head -n1)"

if [ -z "$UUID" ]; then
  echo "Erreur: pas d'UUID pour $DEVICE. Formate la partition avant de continuer." >&2
  exit 1
fi

USER_ID="$(id -u)"
GROUP_ID="$(id -g)"
USER_NAME="$(id -un)"

case "$FSTYPE" in
  vfat|exfat)
    FS_OPTIONS="defaults,nofail,uid=$USER_ID,gid=$GROUP_ID,umask=022"
    ;;
  ntfs)
    FSTYPE="ntfs-3g"
    FS_OPTIONS="defaults,nofail,uid=$USER_ID,gid=$GROUP_ID,umask=022"
    ;;
  *)
    FS_OPTIONS="defaults,nofail"
    ;;
esac

FSTAB_LINE="UUID=$UUID  $MOUNT_POINT  $FSTYPE  $FS_OPTIONS  0  0"

echo "Périphérique: $DEVICE (UUID=$UUID, $FSTYPE)"
echo "Point de montage: $MOUNT_POINT"

sudo mkdir -p "$MOUNT_POINT"

if ! findmnt -rn "$MOUNT_POINT" >/dev/null 2>&1; then
  sudo chattr +i "$MOUNT_POINT" 2>/dev/null || true
fi

sudo cp /etc/fstab /etc/fstab.bak

FSTAB_TMP="$(mktemp)"
awk -v uuid="UUID=$UUID" -v mount_point="$MOUNT_POINT" \
  '$1 != uuid && $2 != mount_point' /etc/fstab > "$FSTAB_TMP"
echo "$FSTAB_LINE" >> "$FSTAB_TMP"
sudo install -m 644 "$FSTAB_TMP" /etc/fstab
rm -f "$FSTAB_TMP"

sudo systemctl daemon-reload

if findmnt -rn "$MOUNT_POINT" >/dev/null 2>&1; then
  sudo umount "$MOUNT_POINT"
fi
sudo mount "$MOUNT_POINT"

if [ "$FSTYPE" != "vfat" ] && [ "$FSTYPE" != "exfat" ] && [ "$FSTYPE" != "ntfs-3g" ]; then
  sudo chown "$USER_NAME:$(id -gn)" "$MOUNT_POINT"
fi

findmnt "$MOUNT_POINT"

TEST_FILE="$MOUNT_POINT/.write-test-$$"
if ! touch "$TEST_FILE" 2>/dev/null; then
  echo "Erreur: écriture impossible sans sudo dans $MOUNT_POINT." >&2
  exit 1
fi
rm -f "$TEST_FILE"

echo "Disque monté et accessible en écriture: $MOUNT_POINT"
echo "Étape suivante : make select-disk"
