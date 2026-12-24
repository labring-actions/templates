# Deploy and Host Haven on Sealos

Haven is an open-source, self-hosted private chat server with channels, direct messages, roles, moderation, file uploads, and voice chat. This Sealos template runs Haven 4.32.0 in a single-replica StatefulSet with SQLite on persistent storage and an optional private Sealos object storage bucket for uploaded media.

![Haven website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/haven/website-screenshot.webp)

## About Hosting Haven

Haven gives a small community, friend group, or team a private communication server under its own control. Members register accounts without an email provider, create or join channels with eight-character codes, send messages and files, use direct messages, and manage roles and moderation from one browser interface.

This template deploys the official digest-pinned Haven container as one StatefulSet, one ClusterIP Service, two TLS Ingresses, a Sealos App entry, and one 1Gi ReadWriteOnce volume at `/data`. The application runs behind Sealos Ingress with `FORCE_HTTP=true` and `TRUST_PROXY=1`, so Haven listens on HTTP port 3000 while Sealos terminates public HTTPS. A dedicated `/socket.io` Ingress keeps real-time WebSocket traffic on an upgrade-capable route with long timeouts.

The optional `enable_s3_storage` input selects the media storage backend. When it is `false`, the default, Haven stores attachments, avatars, emoji, stickers, badges, role icons, sounds, and server artwork under `/data/uploads`. When it is `true`, the template creates a private Sealos `ObjectStorageBucket` and Haven stores those media objects in the bucket while still serving downloads through its own `/uploads/...` routes. SQLite, `.env`, certificates, and the installed S3 addon always remain on `/data`.

## Common Use Cases

- **Private community chat**: host channels, threads, direct messages, reactions, search, and file sharing for friends or a small team.
- **Self-hosted Discord-style server**: create public or private channels, assign roles, configure moderation, and invite members by channel code.
- **Private media sharing**: store attachments and server artwork locally on the persistent volume or in a private Sealos object storage bucket.
- **Role-based collaboration**: use server roles, channel permissions, announcements, forums, calendars, pins, and slow-mode channels for organized discussions.
- **Internal team communication**: run an isolated chat workspace inside Kubernetes with public HTTPS, persistent data, and controllable resources.

## Dependencies for Haven Hosting

This template provisions one StatefulSet, one ClusterIP Service, one root HTTP Ingress, one WebSocket Ingress for `/socket.io`, one Sealos App link, one 1Gi ReadWriteOnce volume claim at `/data`, and the conditional storage resource selected by `enable_s3_storage`. No external database, Redis, or message broker is required because Haven uses SQLite in `/data/haven.db`.

Public HTTPS is supplied by Sealos Ingress at `https://<app-host>.<Sealos domain>`. The root Ingress accepts request bodies up to `32m`, applies 300-second proxy timeouts, disables proxy buffering, and caches static image and script assets. The `/socket.io` Ingress uses `backend-protocol: WS` with 3600-second read and send timeouts so live messages and real-time features remain connected.

When `enable_s3_storage=true`, the first Haven start installs the upstream S3 addon into `/data/addons/s3`. This one-time installation downloads about 16 MB from `registry.npmjs.org`, so the Pod needs outbound HTTPS access to `registry.npmjs.org` during its first S3-enabled boot. Later starts reuse the addon saved on the persistent volume.

### Deployment Dependencies

- [Haven website](https://haven-app.com/) - Official product website, feature overview, downloads, and tutorials
- [Haven GitHub repository](https://github.com/ancsemi/Haven) - Source code, releases, issue tracker, and documentation
- [Haven setup guide v4.32.0](https://github.com/ancsemi/Haven/blob/v4.32.0/GUIDE.md) - Reverse proxy, channels, admin account, backups, S3 media storage, voice, and troubleshooting
- [Official Docker Compose file](https://github.com/ancsemi/Haven/blob/v4.32.0/docker-compose.yml) - Container environment contract and persistent data directory
- [Official Dockerfile](https://github.com/ancsemi/Haven/blob/v4.32.0/Dockerfile) - Runtime image build, Node.js version, UID, and exposed port
- [Haven tutorials](https://haven-app.com/tutorials.html) - First-login, installation, and desktop-client walkthroughs
- [Haven GitHub issues](https://github.com/ancsemi/Haven/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, Canvas, and Kubernetes guides

## Implementation Details

**Architecture Components:**

- **Haven StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, uses `fsGroup: 1000`, enables `RuntimeDefault` seccomp, and mounts the `vn-data` PVC at `/data`.
- **Application container (`${{ defaults.app_name }}`)**: runs `node server.js` from the digest-pinned Haven image on `0.0.0.0:3000`. It initializes `/data/.env`, JWT and VAPID keys, SQLite schema, uploads, and the optional S3 addon. The container uses `GET /api/health` for startup, readiness, and liveness checks.
- **Local storage branch (`enable_s3_storage=false`)**: creates the ConfigMap `${{ defaults.app_name }}-local-storage` and injects `HAVEN_EXTERNAL_STORAGE=false`. Haven serves media from `/data/uploads`, including seeded starter stickers and user-uploaded attachments.
- **Private object storage branch (`enable_s3_storage=true`)**: creates an `objectstorage.sealos.io/v1` `ObjectStorageBucket` named `${{ defaults.app_name }}` with `policy: private`. Haven receives the bucket name, S3-compatible endpoint, access key, and secret key from Sealos object-storage Secrets and enables `HAVEN_EXTERNAL_STORAGE=true`, `HAVEN_S3_FORCE_PATH_STYLE=true`, and region `us-east-1`.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` and forwarding to the container's `http` port (`3000/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the application Service, permits request bodies up to `32m`, sets 64k header and proxy buffers, disables proxy buffering, uses HTTP/1.1 upstream proxying, configures 300-second read and send timeouts, and caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets for 30 days.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: publishes the same TLS hostname, routes `/socket.io` to the application Service with `nginx.ingress.kubernetes.io/backend-protocol: WS`, disables buffering, and sets proxy read and send timeouts to 3600 seconds.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent volume (`vn-data`)**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/data`. It stores `haven.db`, `.env`, `certs/`, `uploads/` in local mode, `addons/s3` when object storage is enabled, backups, and other Haven runtime state.

**Configuration:**

- **Image**: `ghcr.io/ancsemi/haven:4.32.0@sha256:8426dd411cd5cac1757fc9c1308ca4ee4ff1915edc67a459ab16f86505c3c084`, pinned to Haven v4.32.0.
- **Generated defaults**: `app_name` and `app_host` use the `haven-<random>` pattern and can be changed during deployment.
- **Template input**:

  | Input | Required | Default | Purpose |
  | --- | --- | --- | --- |
  | `enable_s3_storage` | No | `false` | Create a private Sealos `ObjectStorageBucket` for uploaded media; false stores media in `/data/uploads` |

- **Public and internal URLs**: `PUBLIC_URL` is set to `https://<app_host>.<Sealos domain>` so links, callbacks, and OAuth redirects use the public HTTPS address. The container listens on `0.0.0.0:3000`; the Service exposes port `80` internally, and both public hostnames terminate TLS at Sealos Ingress.
- **Runtime settings**: `TZ=Asia/Shanghai`, `NODE_ENV=production`, `PORT=3000`, `HOST=0.0.0.0`, `HAVEN_IN_CONTAINER=1`, `HAVEN_DATA_DIR=/data`, `FORCE_HTTP=true`, `TRUST_PROXY=1`, `ADMIN_USERNAME=admin`, and `SERVER_NAME=Haven`.
- **Local storage wiring**: the false branch mounts no bucket and reads `HAVEN_EXTERNAL_STORAGE=false` from the `${{ defaults.app_name }}-local-storage` ConfigMap. Media is written to `/data/uploads`, which is backed by the persistent volume.
- **S3 storage wiring**: the true branch sets `HAVEN_EXTERNAL_STORAGE=true`, `HAVEN_S3_ENDPOINT=https://<external object-storage endpoint>`, `HAVEN_S3_BUCKET=<bucket>`, `HAVEN_S3_REGION=us-east-1`, `HAVEN_S3_ACCESS_KEY`, `HAVEN_S3_SECRET_KEY`, and `HAVEN_S3_FORCE_PATH_STYLE=true`. The endpoint, access key, and secret key come from `object-storage-key`; the bucket name comes from `object-storage-key-<namespace>-<app_name>`.
- **First-boot behavior**: Haven creates `/data/.env` on the first start if absent, generates a strong `JWT_SECRET` and VAPID keys, initializes the SQLite database, seeds eight starter stickers, and prepares certificates and upload directories. With S3 enabled, the first start also installs `@aws-sdk` into `/data/addons/s3`; the installed addon persists across Pod restarts.
- **Account bootstrap**: the template fixes `ADMIN_USERNAME=admin`. The first account registered with username `admin` becomes the server administrator with the `Admin` role and wildcard permissions. Additional users register normally and receive member access.
- **Persistence layout**: `/data` is the single persistent mount. It contains `haven.db`, `.env`, `certs/`, `uploads/` in local mode, `addons/s3` in S3 mode, `media-cache/`, and backup state. In S3 mode the media objects live in the private bucket, while the database, secrets, and addon remain on `/data`.
- **Health probes**: startup, readiness, and liveness probes call `GET /api/health`, which returns `{"status":"online",...}`. Startup runs every 5 seconds with 60 failures allowed, readiness every 10 seconds with 6 failures allowed, and liveness every 30 seconds with 3 failures allowed.
- **Security context**: the Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, and `automountServiceAccountToken: false`. The application container disables privilege escalation and drops all Linux capabilities.
- **Proxy and WebSocket behavior**: Haven runs plain HTTP behind Sealos TLS termination. The root Ingress handles the web application and API routes, while the `/socket.io` Ingress uses a WebSocket backend and 3600-second timeouts. Both paths are served from the same public hostname and Service.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Haven application container | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce at `/data` |

Live Sealos validation on 2026-12-16 covered fresh `500m / 256Mi` and `500m / 128Mi` rollouts, each with administrator registration or login, channel creation, message delivery, file upload, and at least 60 seconds of stability. At the final `500m / 128Mi` profile, peak memory was about `60Mi`, the highest sampled CPU interval averaged about `0.134` cores (`26.8%` of the 500m limit), CFS throttling was `12/194` periods (`6.19%`), and OOM kills and restarts were zero. The earlier `256Mi` window stayed below the 70% CPU headroom threshold as well (`0.342` cores peak and `9/171` throttled periods, `5.26%`). `128Mi` is the lowest Sealos memory tier and `500m` is the application CPU floor, so this profile retains the lowest passing steps. The S3 branch passed registration, channel messaging, upload/download with matching SHA-256, HTTP `403` for anonymous raw bucket access, and file persistence across Pod replacement using the same resource limits.

## Why Deploy Haven on Sealos?

- **One-click complete chat server**: deploy the StatefulSet, Service, root Ingress, WebSocket Ingress, App entry, persistent volume, and optional private bucket from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate with WebSocket support, 32m request bodies, long real-time timeouts, and static asset caching prepared for Haven.
- **Persistent self-hosted state**: keep the SQLite database, generated secrets, addon installation, and local uploads on a Kubernetes persistent volume across Pod replacement.
- **Optional private object storage**: enable a private Sealos bucket for media while keeping the bucket inaccessible to anonymous direct requests and serving files through Haven.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, Service, Ingresses, PVC, ConfigMap, Secret, and optional `ObjectStorageBucket` in Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent storage through resource cards as community activity and media volume grow.
- **Security-focused defaults**: use a digest-pinned image, non-root runtime, dropped capabilities, disabled privilege escalation, masked ServiceAccount tokens, and a private bucket policy.
- **Canvas and AI dialog**: review resource usage, container health, logs, and storage consumption from the Sealos workspace.

## Deployment Guide

1. Open the [Haven template](https://sealos.io/products/app-store/haven) and click **Deploy Now**.
2. Choose `enable_s3_storage`. Leave it `false` to keep media in `/data/uploads` on the persistent volume, or set it `true` to create a private Sealos bucket. Keep the generated `app_name` and `app_host` values or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First-time image pulls and the S3 addon download can take a few extra minutes; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Ingresses, Service, and optional `ObjectStorageBucket`.
4. Wait for the Pod to report `1/1 Running`, the PVC to report `Bound`, and container restarts to remain at zero. Confirm `GET https://<app-host>.<Sealos domain>/api/health` returns HTTP `200` with `"status":"online"`.
5. Open `https://<app-host>.<Sealos domain>`, switch to **Register**, and create the administrator using username `admin` and a strong password. Accept the age and terms confirmations before submitting.
6. In the application, create a channel, send a message, and upload a small file. Confirm the message appears immediately, the attachment downloads with matching content, and the uploaded media is stored in the selected backend.
7. Copy the channel's eight-character code and share it with another member. They register a normal account and enter the code to join the channel.
8. Review container logs, resource cards, and PVC usage in Canvas before opening the deployment to production traffic.

## Registration and First Login

The public entry is `https://<app-host>.<Sealos domain>`. This template does not seed a default password. It fixes `ADMIN_USERNAME=admin`, so the first account registered with username `admin` becomes the server administrator. Registration requires a 3-20 character username, a password of at least 8 characters, a matching confirmation, and confirmation of the 18+ and Terms of Service checkboxes.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>` and click **Register**.
2. Enter `admin` as the username and choose a strong password of at least 8 characters. Confirm the password.
3. Check the age and Terms of Service confirmations and click **Create account**.
4. Haven signs the account in, redirects to `/app`, and shows the `ADMIN` badge in the account and member panels.
5. Dismiss the optional desktop, Android, setup, and recovery-code prompts. The administrator can now create channels from the sidebar.
6. Later logins use the same username and password on the public login page. To verify the credentials, sign out and sign in again.

Additional members register normally without `admin` as their username and join channels by entering an eight-character channel code. No email delivery or verification provider is configured, so account recovery does not depend on email.

To prepare password recovery while logged in, open **Settings → Recovery** and generate one-time recovery codes. Store them securely. If the password is forgotten, use **Forgot password?** on the login page with the username, one recovery code, and a new password. Using a recovery code also clears end-to-end encryption keys on other devices. The **Locked out? Admin recovery** link requires the administrator account's current password, plus a TOTP code when two-factor authentication is enabled; it restores the administrator role rather than resetting a forgotten password. If neither the password nor recovery codes are available, restore a tested database backup or redeploy with a fresh volume.

## Using Haven

- **Create a channel**: use **Create Channel** in the sidebar, choose a template such as chat, announcement, or forum where needed, enter a name, and click the add button. Haven creates the channel and displays its eight-character invite code.
- **Join with a code**: enter the channel code in **Join Channel** and click **Join**. The channel appears in the sidebar for the member.
- **Send messages and upload files**: select a channel, type in the message box, and click send. Use the upload button to attach files; the file appears in the message with a download link. Live validation confirmed text messages, file upload, and download delivery.
- **Verify storage mode**: with `enable_s3_storage=false`, uploaded files appear under `/data/uploads` inside the Pod. With `enable_s3_storage=true`, `/data/uploads` remains free of uploaded attachments and Haven serves them from the private bucket through `/uploads/...`.
- **Verify the S3 media path**: live validation uploaded a known text file through the authenticated application, downloaded it through `/uploads/...`, and matched its SHA-256 digest (`372bd84c6555e00884541591ffbd076c0faaa373c722f37e35e8c7c0e7c7102b`). Anonymous direct access to the raw bucket object returned HTTP `403`, and the file remained downloadable after a Pod replacement.
- **Manage profiles and roles**: use the account, member, and settings panels to update display names, avatars, status, roles, channel permissions, auto-moderation, and voice connectivity. These settings are stored in `haven.db` inside `/data`.
- **Use real-time features**: Haven connects to `/socket.io` for live events. Live validation confirmed the Socket.IO handshake returns HTTP `200` and reports WebSocket upgrade support.
- **Check health and logs**: `GET /api/health` returns HTTP `200` with `{"status":"online","name":"Haven",...}`. Startup logs report `.env` creation, JWT and VAPID key generation, SQLite tokenizer state, upload indexing, and the chosen local or S3 storage backend. A missing static asset returns HTTP `404` without recurring server errors.
- **Backups**: Haven includes backup controls under **Settings → Admin**. Because `/data` contains `haven.db`, `.env`, certificates, and local uploads or the installed S3 addon, include `/data` in any cluster-level backup; when S3 is enabled, also back up the private bucket.

## Scaling

Keep the Haven StatefulSet at one replica. The deployment uses a single SQLite database (`haven.db`) and a ReadWriteOnce volume at `/data`, so multiple application replicas cannot safely share the same persistent state. Launchpad's minimum and maximum replica annotations are fixed to `1` to match this topology.

Use the container resource card for vertical scaling. The verified low-load profile is requests `50m / 12Mi` and limits `500m / 128Mi`. Both `500m / 256Mi` and `500m / 128Mi` passed live registration or login, messaging, upload, and 60-second stability checks. `128Mi` is the lowest memory tier in the Sealos ladder and `500m` is the application CPU floor. After changing resources, verify with `kubectl top`, CFS throttling counters, Pod restart count, and OOM events while repeating channel and upload actions.

Expand the 1Gi `vn-data` claim when the SQLite database, backups, certificates, or local uploads grow. The storage class must support volume expansion, or you can provision a larger replacement claim. When `enable_s3_storage=true`, media growth is handled by Sealos object storage while the small PVC retains the database, `.env`, and `/data/addons/s3`. A single small community is served comfortably by the verified profile; plan an external database and shared storage architecture before considering horizontal application scaling.

## Troubleshooting

### Live messages or WebSocket updates do not arrive

Haven uses `/socket.io` for real-time traffic. If messages only appear after a manual refresh, confirm both Ingress resources exist and that the `/socket.io` Ingress uses `backend-protocol: WS` with 3600-second read and send timeouts.

```bash
kubectl get ingress -n <namespace> | grep <app-name>
kubectl describe ingress <app-name>-ws -n <namespace>
curl -sS 'https://<app-host>.<Sealos domain>/socket.io/?EIO=4&transport=polling'
```

The polling request should return HTTP `200` with a Socket.IO handshake containing `"upgrades":["websocket"]`. If the root Ingress is healthy but Socket.IO fails, inspect the WebSocket Ingress annotations and confirm the Pod is Ready. Avoid removing the dedicated `/socket.io` route.

### First S3-enabled start fails during addon installation

On the first start with `enable_s3_storage=true`, Haven installs `@aws-sdk` into `/data/addons/s3`, which needs outbound HTTPS access to `registry.npmjs.org`. Check the startup log and the private bucket resources:

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep -E 'object-storage-key(<app-name>|-.+-<app-name>)'
```

Successful startup logs include `External storage is on`, `S3 add-on installed`, and `Media is kept in the S3 bucket`. If the bucket cannot be reached or credentials are rejected, Haven stops at startup and names the endpoint, bucket, and reason; it does not silently fall back to disk. Confirm cluster egress to `registry.npmjs.org` for the first boot and verify that the bucket and object-storage Secrets exist. Anonymous direct requests to the private bucket are expected to return HTTP `403`; users download files through Haven's `/uploads/...` route.

### Pod is OOMKilled, restarting, or being CPU throttled

Inspect resource usage, restart state, memory events, and logs:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
```

Restore or raise the template's verified limits (`500m` CPU and at least `128Mi` memory). A `128Mi` memory limit and `500m` CPU limit passed the measured low-load profile with about `60Mi` peak memory and `6.19%` cumulative CFS throttling. If a larger community increases usage, raise memory or CPU through the resource card and repeat the 60-second stability check. Keep `/data` intact so the database and uploads survive Pod replacement.

### Administrator account or password cannot be recovered

The administrator bootstrap username is `admin`; confirm the login uses that exact username. Regular users cannot claim administrator status by registering a different name after the first admin exists. If the administrator is locked out of the admin role but still knows the password, use **Locked out? Admin recovery** on the login page and provide the current password and TOTP code if enabled.

If the password is forgotten, use **Forgot password?** with a one-time recovery code generated earlier from **Settings → Recovery**. No email reset service is configured. If neither the password nor recovery codes are available, restore a tested backup of `/data` (containing `haven.db` and `.env`) or redeploy with a fresh volume. Keep `/data/.env` with the database when restoring backups because it contains the generated JWT secret.

### Pod remains Pending or the health endpoint returns an error

Check the PVC, StatefulSet, Pod events, and application logs:

```bash
kubectl get pod,pvc,statefulset -n <namespace> | grep <app-name>
kubectl describe pvc vn-data-<app-name>-0 -n <namespace>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

The PVC must be `Bound` and the Pod must reach `1/1 Running`. A Pending Pod can indicate a storage quota or provisioning delay. A failing health probe can indicate a missing or unwritable `/data` mount, an invalid S3 endpoint, or a failed S3 dependency check. Startup logs identify the failing path or storage endpoint.

### Getting Help

- [Haven setup guide](https://github.com/ancsemi/Haven/blob/v4.32.0/GUIDE.md)
- [Haven GitHub repository](https://github.com/ancsemi/Haven)
- [Haven GitHub issues](https://github.com/ancsemi/Haven/issues)
- [Haven tutorials](https://haven-app.com/tutorials.html)
- [Sealos documentation](https://sealos.io/docs)

## License

Haven is licensed under the [GNU Affero General Public License v3.0](https://github.com/ancsemi/Haven/blob/v4.32.0/LICENSE). Review the upstream license and network-use obligations before modifying or redistributing the application.
