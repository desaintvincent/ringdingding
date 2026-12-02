# Installation sur Raspberry Pi 4B (Raspberry Pi OS Lite 64-bit)

Point de départ : Pi OS Lite 64-bit vierge, accessible en SSH, disque USB branché.
Résultat : l'app enregistre sur le disque USB et redémarre seule après un reboot ou un crash.

## 1. Paquets système

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y --no-install-recommends git ffmpeg curl ca-certificates
```

## 2. Node.js 22 et Yarn

Debian fournit Node 18, trop ancien : utiliser NodeSource.

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y --no-install-recommends nodejs
sudo npm install -g yarn@1.22.22
node -v && yarn -v
```

Attendu : Node ≥ 20, Yarn `1.22.22`.

## 3. Projet

```bash
git clone --depth 1 git@github.com:desaintvincent/ringdingding.git ~/ringdingding
cd ~/ringdingding
make install
```

## 4. Token Ring

```bash
cp .env.example .env
make auth
nano .env
```

`make auth` demande email, mot de passe et 2FA, puis affiche un token : le coller dans `RING_REFRESH_TOKEN`. Postgres est facultatif et non installé par ce guide : `DATABASE_URL` reste commenté dans `.env`, les clips sont listés depuis le disque.

Le token est réécrit automatiquement par l'app : `.env` doit rester inscriptible.

## 5. Disque USB

```bash
make mount-disk
make select-disk
```

- `make mount-disk` (ou `make mount-disk DEVICE=/dev/sda1`) ajoute une ligne `UUID=...` dans `/etc/fstab` avec `nofail`, `uid`/`gid` de ton utilisateur (FAT32/exFAT/NTFS), monte `/mnt/disque` et teste l'écriture. Relançable sans doublon (sauvegarde dans `/etc/fstab.bak`).
- Le point de montage vide est protégé par `chattr +i` : disque absent = écriture refusée, rien n'atterrit sur la carte SD.
- `make select-disk` écrit `RECORDINGS_DIR` dans `.env` : choisir `/mnt/disque`.

## 6. Interface web et service

```bash
make build-web
make install-service
```

Libérer de la place (utile sur une petite carte SD) :

```bash
rm -rf client/node_modules      # inutile après le build, `make install` le recrée
yarn cache clean
sudo apt autoremove -y && sudo apt clean
```

`make install-service` vérifie la config, refuse un `RECORDINGS_DIR` sur la carte SD, crée `ringdingding.service` (attend réseau et disque, redémarre après crash) et le démarre au boot.

## 7. Vérifier

```bash
systemctl is-active ringdingding
curl localhost:3000/health
sudo reboot
```

Après le reboot, relancer les deux premières commandes : `active` et `"status": "ok"` avec `storage.path` sous `/mnt/disque`.

## Exploitation

```bash
sudo systemctl restart|stop|status ringdingding
journalctl -fu ringdingding
tail -f logs/events.log
```

Mise à jour :

```bash
git pull && make install && make build-web && sudo systemctl restart ringdingding
```

`make start/stop/logs` sont réservés à un usage manuel : ne pas les lancer en même temps que le service (même port 3000, même session Ring).

## Dépannage

- **Disque absent au boot** : le service ne démarre pas, volontairement. Rebrancher, vérifier `findmnt /mnt/disque`, puis `sudo systemctl restart ringdingding`.
- **`install-service` refuse** : suivre le message (`make auth`, `make build-web`, ou `make mount-disk` puis `make select-disk`).
- **`.env` non inscriptible** : `sudo chown $USER:$USER .env`.
- **Conflit avec `make start`** : `make stop`, puis redémarrer le service.
- **Logs** : `journalctl -u ringdingding -n 100 --no-pager`.
