# Accès distant sécurisé (Tailscale)

Objectif : ouvrir RingDingDing depuis le téléphone hors du Wi-Fi maison, en HTTPS, sans ouvrir aucun port sur la box.

Durée : ~20 min. Coût : 0 € (plan Tailscale Personal gratuit).

Remplace `3333` par ta valeur de `HEALTH_PORT` et `raspberrypi4` par le hostname du Pi.

## 0. Prérequis

1. Sur le Pi, l'app tourne : `make build-web` puis `make start`.
2. Vérifier : `curl http://127.0.0.1:3333/health` répond du JSON.
3. Avoir un compte Google, Apple, GitHub ou Microsoft pour se connecter à Tailscale, **avec la 2FA activée** (ce compte devient la clé d'accès aux vidéos).

## Partie A : Raspberry Pi

1. Installer Tailscale :
   `curl -fsSL https://tailscale.com/install.sh | sh`
2. Connecter le Pi :
   `sudo tailscale up`
   Ouvrir l'URL affichée (sur PC ou téléphone), se connecter, approuver la machine.
3. Vérifier :
   - `tailscale status` affiche une ligne `raspberrypi4`.
   - `systemctl is-enabled tailscaled` affiche `enabled` (redémarre au boot).
4. Dans la console https://login.tailscale.com/admin :
   1. Onglet **DNS** : MagicDNS activé, puis section **HTTPS Certificates** : **Enable HTTPS**. Noter le nom du tailnet (`tailXXXX.ts.net`).
   2. Onglet **Machines** : sur `raspberrypi4`, menu `…`, puis **Disable key expiry**.
5. Publier l'app en HTTPS dans le tailnet uniquement :
   `sudo tailscale serve --bg 3333`
   La commande affiche l'URL : `https://raspberrypi4.tailXXXX.ts.net/`
6. Vérifier : `tailscale serve status` affiche le proxy vers `http://127.0.0.1:3333`.
7. (Recommandé) Rendre Node joignable uniquement via Tailscale :
   1. Dans `.env` : `HTTP_HOST=127.0.0.1`
   2. `make restart`
   3. Vérifier : `ss -ltnp | grep 3333` affiche `127.0.0.1:3333`.
   Conséquence : plus d'accès via `http://raspberrypi4.local:3333` ni `make dev-web-pi`. À la maison aussi, passer par l'URL `ts.net`.

## Partie B : Téléphone

### iPhone

1. App Store : installer **Tailscale**.
2. Ouvrir l'app, **Log in** avec le même compte que le Pi, autoriser l'ajout de la configuration VPN.
3. Vérifier que le bouton est sur **Connected** et que `raspberrypi4` apparaît dans la liste.
4. Ouvrir **Safari** à l'adresse `https://raspberrypi4.tailXXXX.ts.net`. Le premier chargement peut prendre ~30 s (génération du certificat).
5. Bouton **Partager**, puis **Sur l'écran d'accueil**, puis **Ajouter**.

### Android

1. Play Store : installer **Tailscale**.
2. Ouvrir l'app, **Log in** avec le même compte, accepter la demande de connexion VPN.
3. Vérifier que `raspberrypi4` apparaît dans la liste.
4. Ouvrir **Chrome** à l'adresse `https://raspberrypi4.tailXXXX.ts.net`.
5. Menu `⋮`, puis **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
6. (Optionnel) VPN toujours actif : Paramètres Android, **Réseau**, **VPN**, ⚙ à côté de Tailscale, **VPN permanent**.

Sinon : activer Tailscale dans l'app avant d'ouvrir RingDingDing.

## Partie C : Test

1. Couper le Wi-Fi du téléphone (4G uniquement).
2. Tailscale activé : ouvrir l'icône RingDingDing. La liste des clips s'affiche, une vidéo se lit, l'avance rapide fonctionne.
3. Tailscale désactivé : ouvrir l'URL en navigation privée. La page ne charge pas. C'est attendu : preuve que l'app n'est pas publique.
   (L'icône installée peut afficher l'interface depuis le cache, mais sans aucune donnée.)

## Interdits

- `tailscale funnel` : expose l'app sur Internet public, sans mot de passe.
- Redirection de port sur la box vers le Pi.
- Partager la machine Pi avec d'autres comptes Tailscale sans raison.

## Dépannage

| Symptôme | Cause | Fix |
|---|---|---|
| Page ne charge pas en 4G | Tailscale désactivé sur le téléphone, ou Pi hors ligne | Activer Tailscale ; sur le Pi : `tailscale status` |
| Erreur certificat ou timeout au premier accès | Certificat en cours de génération, ou HTTPS non activé | Attendre 30 s et recharger ; vérifier la Partie A, étape 4.1 |
| `502 Bad Gateway` | App Node arrêtée | `make start`, puis `make logs` |
| Marchait, puis plus rien après des mois | Clé du Pi expirée | Sur le Pi : `sudo tailscale up`, puis Partie A, étape 4.2 |
| Retirer la publication | - | `sudo tailscale serve reset` |
