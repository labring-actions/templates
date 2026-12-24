# Deploy and Host tapo-uploader on Sealos

`tapo-uploader` is a self-hosted multi-account web application that records TP-Link Tapo cameras on motion (via RTSP, ONVIF, and `ffmpeg -c copy`) and stores clips locally or on YouTube, OneDrive, WebDAV, or rclone remotes. This Sealos template deploys the digest-pinned `ghcr.io/luigiellebalotta/tapo-uploader:sha-4b45466` image in multi-user web mode with persistent SQLite and Fernet key initialization, auto-generated admin credentials, and HTTPS routing.

![tapo-uploader official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tapo-uploader/website-screenshot.webp)

## About Hosting tapo-uploader

The deployment creates one single-replica StatefulSet containing an `init-key` initContainer (generating and persisting `/data/.fernet_key` idempotently with `0600` permissions), a ConfigMap launcher script (`/opt/tapo/start.sh`) loading that Fernet key into `ENCRYPTION_KEY`, and the `python -u -m tapo_web run` Waitress WSGI server listening on TCP `8080`. One `1Gi` `openebs-backup` ReadWriteOnce volume mounted at `/data` stores `tapo.db`, `.fernet_key`, and `/data/videos` (`STORAGE=local`, `STORAGE_ALLOWED=local,webdav,youtube,onedrive`). A ClusterIP Service forwards port `80` to `8080`, an HTTPS Ingress exposes the UI, and a Sealos App entry opens the public URL.

Live Sealos validation tuned CPU/memory from `500m/256Mi` (cold start `59.9MiB`, `11/48 = 22.9%` CFS throttled periods) to `1` CPU / `128Mi`. At `1` CPU / `128Mi`, cold start used `48.3MiB` (`50,610,176` bytes) with `0/21` (`0.00%`) throttled periods, a 60-second stability window held `48.4MiB` (`50,786,304` bytes) with `0/47` (`0.00%`) throttled periods, `/` redirected to `/login` (`302`), unauthenticated `/admin` redirected (`302`), browser sign-in as `admin` opened the dashboard, **RECORDINGS** (`/storage`), **ADMIN** (`/admin`), and **Add a camera** (`/cameras/new`), and `.fernet_key` plus `tapo.db` persisted cleanly across Pod replacement.

## Common Use Cases

- **Motion-triggered camera archiving**: Connect a reachable Tapo camera (RTSP/ONVIF) to keep 30 seconds before and 5 minutes after motion without re-encoding.
- **Multi-user self-hosted portal**: Manage separate users, cameras, quotas, and storage destinations from one HTTPS web UI.
- **Flexible storage destinations**: Save recordings locally on `/data/videos`, or switch per user/instance to YouTube, OneDrive, Nextcloud/WebDAV, or rclone.
- **Zero-subscription replacement**: Keep camera footage inside your own storage without cloud plan fees or camera firmware modifications.

## Dependencies for tapo-uploader Hosting

- A Sealos workspace able to schedule one StatefulSet (`1` CPU / `128Mi` limit, `512Mi` ephemeral limit) with a `1Gi` `openebs-backup` ReadWriteOnce volume.
- Network reachability from the cluster to any cameras (via VPN/DDNS/forwarded RTSP+ONVIF ports) or chosen cloud storage APIs (YouTube, OneDrive, WebDAV, rclone).

### Deployment Dependencies

- [tapo-uploader official website](https://luigiellebalotta.github.io/tapo-uploader/) - Product overview, architecture, and setup guide.
- [tapo-uploader GitHub repository](https://github.com/LuigiElleBalotta/tapo-uploader) - Source code, releases, and container build files.
- [tapo-uploader Dockerfile](https://github.com/LuigiElleBalotta/tapo-uploader/blob/main/Dockerfile) - Python `3.12-slim` image with `ffmpeg`, `tzdata`, and `rclone`.

## Implementation Details

### Architecture Components

- **ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/tapo/start.sh` (`vn-optvn-tapovn-startvn-sh`) to ensure `/data/videos` exists, export `ENCRYPTION_KEY` from `/data/.fernet_key`, and exec `python -u -m tapo_web run`.
- **Init Container (`init-key`)**: Runs the same digest-pinned image to create `/data/.fernet_key` (`Vault.generate_key()`, mode `0600`) only when missing, preserving encrypted database secrets across restarts.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica container running Waitress WSGI on port `8080` with `MULTIUSER=1`, `LOCAL_LOGIN=true`, and `TRUSTED_PROXY_HOPS=1`.
- **Persistent volume (`openebs-backup`, `ReadWriteOnce`)**: One `1Gi` claim (`vn-data`) mounted at `/data` holding `.fernet_key`, `tapo.db`, and `/data/videos`.
- **Service (`${{ defaults.app_name }}`)**: ClusterIP forwarding port `80` to container port `8080` (`http`).
- **Ingress (`${{ defaults.app_name }}`)**: Managed TLS HTTPS route on `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `32m` body limit and `300s` timeouts.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Image**: `ghcr.io/luigiellebalotta/tapo-uploader:sha-4b45466@sha256:a5488aed6ab579b632e1cfdac7ed9331358c68554c772ae39fe97475f1e1a730`.
- **Generated credentials**: `defaults` generate random `secret_key` (`SECRET_KEY`, 64 chars) and `admin_password` (`ADMIN_PASSWORD`, 24 chars) paired with `ADMIN_USERNAME=admin`.
- **Runtime environment**: `DATA_DIR=/data`, `HOST=0.0.0.0`, `PORT=8080`, `MULTIUSER=1`, `LOCAL_LOGIN=true`, `TRUSTED_PROXY_HOPS=1`, `PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `TZ=Asia/Shanghai`, `PYTHONUNBUFFERED=1`.
- **Storage defaults**: `STORAGE=local`, `STORAGE_LOCAL_ROOT=/data/videos`, and `STORAGE_ALLOWED=local,webdav,youtube,onedrive`.
- **Encryption key lifecycle**: `init-key` creates `/data/.fernet_key` once on first boot; losing or rotating that file makes previously stored camera passwords and tokens unreadable.
- **Health probes**: Startup (`5s/5s/24`), readiness (`10s/5s/3`), and liveness (`30s/5s/3`) probe HTTP GET `/` on port `http` (returns `302` redirect to `/login`).

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| tapo-uploader (`${{ defaults.app_name }}`) | `100m` | `1` | `12Mi` | `128Mi` | `1Gi` `/data` (`openebs-backup`), `128Mi/512Mi` ephemeral |
| Init (`init-key`) | `50m` | `500m` | `25Mi` | `256Mi` | Shares `1Gi` `/data` |

Live Sealos validation measured `48.3MiB` memory and `0/21` (`0.00%`) CFS throttled periods on cold start and `48.4MiB` / `0/47` (`0.00%`) after a 60-second stability window at `1` CPU / `128Mi` (compared with `22.9%` cold-start throttling at `500m/256Mi`), with zero OOM kills and zero restarts.

## Why Deploy tapo-uploader on Sealos?

- **One-click deployment**: Launch `tapo-uploader` with persistent Fernet key generation, SQLite storage, auto-generated admin credentials, and HTTPS from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Isolates key bootstrap in `init-key` and keeps Waitress cleanly configured behind `TRUSTED_PROXY_HOPS=1`.
- **Pay-as-you-go resources**: Requests only `100m` CPU and `12Mi` memory while providing `1` CPU / `128Mi` headroom for smooth startup.
- **Persistent storage**: Preserves `.fernet_key`, `tapo.db`, and local recordings inside `/data` across Pod restarts.

## Deployment Guide

1. Open the [tapo-uploader template](https://sealos.io/products/app-store/tapo-uploader) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. All secrets (`SECRET_KEY` and `ADMIN_PASSWORD`) are auto-generated.
3. A typical deployment completes in 2-3 minutes once the image pulls. Wait for the StatefulSet to show `1/1 Running` (`0` restarts) and `vn-data` to be `Bound`.
4. Read the auto-generated `ADMIN_PASSWORD` from the app's environment variables in Sealos Canvas.
5. Open the generated HTTPS App URL (redirects to `/login`), sign in with username `admin` and that `ADMIN_PASSWORD`.
6. Review **RECORDINGS** (`/storage`), **ADMIN** (`/admin`), or click **Add a camera** (`/cameras/new`) to connect a camera and optional cloud storage.

## Login and Access

`tapo-uploader` enables local multi-user login (`LOCAL_LOGIN=true`, `MULTIUSER=1`) and seeds the administrator account on first boot from `ADMIN_USERNAME` (`admin`) and the auto-generated `ADMIN_PASSWORD`. Unauthenticated requests to `/` and `/admin` return HTTP `302` redirects to `/login`.

1. Open `https://<app_host>.<Sealos domain>/`.
2. Enter username `admin` and the generated `ADMIN_PASSWORD` value from Sealos app environment variables, then click **Sign in**.
3. Create additional user accounts or adjust quotas under **ADMIN** (`/admin`).
4. To recover admin access, reset passwords through the database or create a fresh admin with `python -m tapo_web create-admin` inside the container terminal.

## Using tapo-uploader

### Cameras, Recordings, and Storage

After login, the home dashboard displays camera status, stored clips, and quick navigation to **RECORDINGS** (`/storage`) and **ADMIN** (`/admin`). On the default `1Gi` volume, the UI displays an advisory low-disk alert (`0.93 GB free`) because local retention triggers near `1 GB`; expand `/data` or configure YouTube, OneDrive, or WebDAV storage when recording active cameras.

## Storage and Persistence

All persistent state lives under `/data` on the `1Gi` `openebs-backup` ReadWriteOnce volume: `.fernet_key` (`0600`, 44 bytes), `tapo.db` (SQLite database), and `/data/videos`. Live Pod replacement confirmed both `.fernet_key` and `tapo.db` kept their original creation timestamps and `/login` returned HTTP `200`.

## Scaling

`tapo-uploader` uses embedded SQLite (`/data/tapo.db`) and a local video directory on one `ReadWriteOnce` volume, so this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`). Do not scale horizontally across multiple Pods.

To handle multiple cameras or local video retention:

- Expand `/data` beyond `1Gi` (for example `10Gi` or larger) in Sealos Canvas to clear the `0.93 GB free` low-disk warning and keep local recordings.
- Raise CPU and memory limits along the Sealos resource ladder if running multiple concurrent `ffmpeg` camera workers.

## Troubleshooting

### Low-disk banner (`The server's disk is almost full (0.93 GB free)`)

On the default `1Gi` PVC, `tapo-uploader` surfaces a proactive disk warning when free space falls under its local threshold. Expand `/data` in Sealos or attach WebDAV, YouTube, or OneDrive storage to offload video files.

### `VaultError: cannot decrypt` after restoring or editing `/data`

Verify `/data/.fernet_key` still matches the key originally generated by `init-key`. Deleting `/data/.fernet_key` forces a new key to be generated on boot, rendering encrypted camera passwords and tokens in `tapo.db` unreadable.

### Getting Help

- [tapo-uploader Documentation](https://luigiellebalotta.github.io/tapo-uploader/)
- [tapo-uploader GitHub Issues](https://github.com/LuigiElleBalotta/tapo-uploader/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

`tapo-uploader` is released under the [MIT License](https://github.com/LuigiElleBalotta/tapo-uploader/blob/main/LICENSE).
