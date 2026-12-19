# Deploy and Host Neko on Sealos

Neko is a self-hosted virtual Firefox browser that streams a full Linux desktop and browser session over low-latency WebRTC.

![Neko official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/neko/website-screenshot.webp)

## About Hosting Neko

This Sealos template deploys the pinned `ghcr.io/m1k1o/neko/firefox:3.2.0` image as one single-replica StatefulSet with a persistent Firefox profile and `/dev/shm` volume. The stack includes an application ConfigMap with a NAT address rewrite startup script and Firefox policies, a network ConfigMap and one-shot `network` Job that synchronize the cluster-assigned UDP NodePort, RBAC resources, a NodePort Service, a public HTTPS Ingress with WebSocket support, two `1Gi` ReadWriteOnce claims on `openebs-backup`, and a Sealos App entry.

Access is controlled by two required deployment inputs: `admin_password` and `user_password`. On the public login screen, enter a display name plus the administrator password to receive administrator privileges, or the regular-user password to join as a standard member. Live validation on 2026-12-20 confirmed `200` with body `true` on `/health`, HTTP `401` for anonymous `/api/whoami`, administrator login, regular-user login, control handoff, a `1920x1080@30` WebRTC stream, and remote Firefox navigation through the address bar to `iana.org` and `example.com`.

The template resolves the generated public host to all returned IPv4 addresses and exports them as literal `NEKO_WEBRTC_NAT1TO1` targets before Neko starts. The final resource profile uses requests of `200m` CPU / `102Mi` memory and limits of `2` CPU / `1024Mi` memory for the Neko container; a 169.4-second fresh-instance run recorded `26/1691` throttled CFS periods (`1.54%`, `0.17%` in the final 60-second window), `647.52MiB` current memory peak (`524.79MiB` anonymous memory), zero OOM kills, zero restarts, and zero readiness flaps. Replacing the Pod preserved `places.sqlite` metadata and marker files in both persistent volumes, reconnected the WebRTC stream after login, and restored the previous Firefox page.

## Common Use Cases

- **Collaborative browsing and troubleshooting**: Share a real Firefox session with teammates, support agents, or customers while one participant holds mouse and keyboard control.
- **Watch parties and interactive presentations**: Stream audio and video from a server-side browser to several participants and hand control to different presenters.
- **Privacy-isolated virtual browser**: Keep cookies, downloads, and browsing activity inside a persistent server-side profile instead of on the client device.
- **Jump host for internal web tools**: Publish an isolated Firefox environment for accessing internal dashboards from a browser without exposing client-side sessions.
- **Temporary browser workspace**: Use a disposable session or preserve a dedicated profile volume for a repeatable testing and demonstration browser.

## Dependencies for Neko Hosting

- A Sealos workspace able to run a single-replica StatefulSet with Neko requests of `200m` CPU / `102Mi` memory and limits of `2` CPU / `1024Mi` memory, plus two `1Gi` ReadWriteOnce claims on `openebs-backup`.
- Two distinct, non-empty deployment inputs: `admin_password` for the administrator role and `user_password` for regular members. The template provides no default credentials.
- A public HTTPS hostname with WebSocket upgrade support for signaling and screen streaming, plus an outbound UDP path from each client browser to the cluster-assigned `webrtc-udp` NodePort.
- A browser with WebRTC support and access to the generated public URL. HTTP works through the TLS-terminated Ingress; media uses WebRTC over UDP directly to the Service NodePort.
- The one-shot `network` Job needs permission to read and patch the application Service and StatefulSet and delete the application Pod once during installation. The template creates the required ServiceAccount, Role, and RoleBinding.
- No external database, Redis, message queue, object storage bucket, or LLM provider is required. The application stores its Firefox profile and shared memory on its two persistent claims.

### Deployment Dependencies

- [Neko official website](https://neko.m1k1o.net/) — Product overview, supported browsers, use cases, and community links.
- [Neko Quick Start](https://neko.m1k1o.net/docs/v3/quick-start) — Recommended server specifications, Docker installation, and first connection guidance.
- [Neko Docker Images](https://neko.m1k1o.net/docs/v3/installation/docker-images) — Firefox image variants, shared memory notes, and image flavors.
- [Neko Configuration reference](https://neko.m1k1o.net/docs/v3/configuration) — Environment variables for desktop, capture, session, and member settings.
- [Neko Authentication](https://neko.m1k1o.net/docs/v3/configuration/authentication) — Member profiles, control permissions, and password or file-backed member providers.
- [Neko WebRTC Configuration](https://neko.m1k1o.net/docs/v3/configuration/webrtc) — ICE Lite, ICE trickle, ICE servers, and NAT address mapping settings.
- [Neko Reverse Proxy Setup](https://neko.m1k1o.net/docs/v3/reverse-proxy-setup) — WebSocket and HTTP proxy guidance for Neko deployments.
- [Neko GitHub repository](https://github.com/m1k1o/neko) — Source code, examples, issues, and release history.
- [Neko v3.2.0 release](https://github.com/m1k1o/neko/releases/tag/v3.2.0) — Release matching the pinned Firefox image in this template.
- [Firefox image on GHCR](https://github.com/m1k1o/neko/pkgs/container/neko%2Ffirefox) — Published container image package used by the StatefulSet.
- [Neko license](https://github.com/m1k1o/neko/blob/master/LICENSE) — Apache License 2.0.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/neko`)**: Declares the `Neko` title, official website `https://neko.m1k1o.net/`, GitHub repository, bilingual descriptions, logo, website screenshot, bilingual README links, the `tool` category, generated `app_name` and `app_host` defaults, and the required `admin_password` and `user_password` inputs.
- **RBAC resources (`${{ defaults.app_name }}`)**: Create a ServiceAccount, Role, and RoleBinding that allow the one-shot network Job to `get` and `patch` only the application Service and StatefulSet, plus delete only Pod `${{ defaults.app_name }}-0`.
- **Application ConfigMap (`${{ defaults.app_name }}`)**: Holds the `neko-start.sh` startup script and the Firefox `policies.json`. The startup script resolves `NEKO_PUBLIC_HOST` with `getent ahostsv4`, removes duplicates, exports the result as `NEKO_WEBRTC_NAT1TO1`, and executes `/usr/bin/supervisord -c /etc/neko/supervisord.conf`. The Firefox policy file disables telemetry, Firefox Accounts, Pocket, private browsing, safe mode, profile import/refresh, update checks, password saving, and shutdown sanitization while keeping session restoration and configuring uBlock Origin and SponsorBlock installation.
- **Network ConfigMap (`${{ defaults.app_name }}-network`)**: Contains `allocate-port.sh`, which waits for the Service and StatefulSet, reads the cluster-assigned UDP NodePort, validates it as a numeric port in `1-65535`, patches the Service UDP `port`, `targetPort`, and `nodePort` plus the StatefulSet `NEKO_WEBRTC_UDPMUX` value and container port, verifies all five fields match, and deletes Pod `${{ defaults.app_name }}-0` so it is recreated with the final port.
- **Network Job (`${{ defaults.app_name }}-network`)**: A one-shot `batch/v1` Job using `bitnamilegacy/kubectl:1.28.9` that runs `allocate-port.sh` with the application ServiceAccount. It uses `backoffLimit: 3`, `activeDeadlineSeconds: 600`, and `ttlSecondsAfterFinished: 600`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations fixed at `1`, `serviceName` matching the generated application name, `RuntimeDefault` seccomp, `fsGroup: 1000`, Pod identity `0:0` so supervisord can launch and drop child processes, and a 30-second termination grace period. ServiceAccount token automounting is disabled on the application Pod.
- **Neko Firefox container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/m1k1o/neko/firefox:3.2.0@sha256:415730ef9e3c35d850fdbbb95aa150cb9eda0b9c260c61d1974fb3af39cb71c3` with `allowPrivilegeEscalation: false`. It starts the virtual X display, openbox, PulseAudio, Firefox, and the Neko server through supervisord. It listens on TCP `8080` for HTTP and WebSocket signaling and on UDP `59000` initially for WebRTC media before the network Job patches both the Service and Pod to the allocated NodePort.
- **Persistent volume claims (`vn-devvn-shm`, `vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default`)**: Two `1Gi` ReadWriteOnce claims on `openebs-backup` mounted at `/dev/shm` and `/home/neko/.mozilla/firefox/profile.default`. The claims carry path annotations so the platform displays their mount purpose, and they persist shared-memory files, Firefox history, cookies, preferences, and session state across Pod replacement.
- **Application Service (`${{ defaults.app_name }}`)**: A NodePort Service exposing TCP port `8080` for HTTP and WebSocket traffic and the allocated UDP NodePort for WebRTC media. The `webrtc-udp` `port`, `targetPort`, and `nodePort` values are synchronized with the Pod environment before Neko is recreated.
- **Public Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the platform certificate Secret, TLS redirects, `32m` request bodies, 3600-second proxy read and send timeouts, and WebSocket backend protocol on the root path to Service port `8080`.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Neko` with `displayType: normal` and the generated HTTPS URL so the application opens from Launchpad, Desktop, or Canvas.
- **Runtime inventory**: One StatefulSet with one container, two ConfigMaps, two `1Gi` PVCs, one Service, one Ingress, one Job, one ServiceAccount, one Role, one RoleBinding, and one App entry. The template creates no Secret, database, cache, init container, CronJob, or object storage bucket.

**Configuration:**

- **Pinned image and entrypoint**: `ghcr.io/m1k1o/neko/firefox:3.2.0@sha256:415730ef9e3c35d850fdbbb95aa150cb9eda0b9c260c61d1974fb3af39cb71c3` with `imagePullPolicy: IfNotPresent`. The container command is `/bin/sh -c "exec /bin/sh /usr/local/bin/neko-start.sh"`; the script execs supervisord after resolving NAT addresses.
- **Generated names and URL**: Both `app_name` and `app_host` default to `neko-${{ random(8) }}`. `NEKO_PUBLIC_HOST`, the Ingress rule, the App URL, and the public endpoint use `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Required credential inputs**: `admin_password` maps to `NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD` and grants the administrator role; `user_password` maps to `NEKO_MEMBER_MULTIUSER_USER_PASSWORD` and grants the regular-user role. Both inputs are required strings with no defaults. They are stored directly in the StatefulSet environment variables and are never rendered into a separate Secret resource.
- **Desktops, capture, and ports**: `NEKO_DESKTOP_SCREEN=1920x1080@30` sets the virtual display size and frame rate. The HTTP listener is TCP `8080`; WebRTC media uses a single UDP port controlled by `NEKO_WEBRTC_UDPMUX`, initialized to `59000` and patched by the network Job to the allocated UDP NodePort. The validated deployment allocated `30245` and logged `udpmux=30245`, `tcpmux=0`, and `icelite=true`.
- **NAT mapping and ICE**: `NEKO_WEBRTC_ICELITE=1` enables ICE Lite. The startup script resolves `NEKO_PUBLIC_HOST` to every returned IPv4 address and exports a deduplicated comma-separated `NEKO_WEBRTC_NAT1TO1` value. Live logs showed the generated host resolving to five IPv4 addresses and Neko advertising all five for WebRTC. Neko does not expose a TCP mux port (`tcpmux=0`), so media requires UDP connectivity to the allocated NodePort.
- **Public routes**: The Ingress forwards `/` on HTTPS to the NodePort Service and repeats requests to TCP `8080` inside the Pod. WebSocket signaling uses the same HTTPS host. The network Job exposes the UDP NodePort directly on the cluster for WebRTC ICE traffic. Unauthenticated `GET /health` returns HTTP `200` with body `true`; anonymous `GET /api/whoami` returns HTTP `401` with `{"code":401,"message":"Unauthorized"}`.
- **Health probes**: Startup, readiness, and liveness all use `GET /health` on the `http` port. Startup runs every 5 seconds with a 3-second timeout and failure threshold `60`; readiness runs every 10 seconds with a 3-second timeout and threshold `3`; liveness runs every 20 seconds with a 3-second timeout and threshold `3`.
- **Persistent paths**: `vn-devvn-shm` mounts `1Gi` at `/dev/shm`; `vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default` mounts `1Gi` at `/home/neko/.mozilla/firefox/profile.default`. Both use `ReadWriteOnce` and `openebs-backup`. The Firefox profile stores `places.sqlite`, `cookies.sqlite`, `prefs.js`, sessions, and downloaded files; `/dev/shm` backs shared-memory segments used by the browser and desktop.
- **Firefox policy configuration**: `policies.json` is mounted read-only at `/usr/lib/firefox/distribution/policies.json`. It disables Firefox Accounts, telemetry, Pocket, private browsing, safe mode, profile import and refresh, built-in updater and add-on updates, password manager prompts, and default bookmarks; allows the `Pages` bookmark links for IPLeak, YouTube, and Google; restores the previous session; and force-installs uBlock Origin and SponsorBlock while blocking other extensions.
- **Runtime security**: The Pod uses `RuntimeDefault` seccomp, `fsGroup: 1000` with `OnRootMismatch`, `allowPrivilegeEscalation: false`, and no added Linux capabilities. The Pod runs as UID/GID `0:0` because supervisord starts as root to create the X display and PulseAudio services before dropping application processes to UID/GID `1000`. This produces an expected PodSecurity restricted-profile warning in dry-run validation.
- **RBAC and one-shot networking**: The network Job mounts `allocate-port.sh` and runs as the application ServiceAccount. It retries for up to 120 seconds waiting for the Service and StatefulSet, validates the UDP NodePort, patches the Service and StatefulSet, and deletes the Pod once. After the Job completes, its Pod and Job remain visible for 600 seconds because of `ttlSecondsAfterFinished`.
- **Timezone and logging**: The template sets no `TZ` variable, so container logs use the image default timezone. Neko logs a legacy-configuration notice and runs supervisord-managed Xorg, openbox, PulseAudio, Firefox, and Neko processes. PulseAudio D-Bus warnings, the missing `update-desktop-database` helper, Xorg user-namespace warnings, and mDNS discovery timeouts are environment warnings observed during validation; no 5xx responses, OOM events, or fatal errors appeared.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Neko Firefox container (`${{ defaults.app_name }}`) | 200m | 2 | 102Mi | 1024Mi | Two `1Gi` ReadWriteOnce claims on `openebs-backup` mounted at `/dev/shm` and `/home/neko/.mozilla/firefox/profile.default` |
| `${{ defaults.app_name }}-network` Job container (`network`) | 50m | 500m | 12Mi | 128Mi | None |

Resource tuning on 2026-12-20 rejected a `500m` CPU limit (`98.84%` throttled CFS periods, sampled CPU peak `0.7016` cores) and a `1` CPU limit (`21.28%` throttled periods, average `0.7995` cores, peak `1.4634` cores) while streaming and navigating Firefox. The final `2` CPU / `1024Mi` profile passed with `9/2400` throttled periods (`0.37%`, `0%` in the final 60-second window), `646.49MiB` current memory peak (`524.15MiB` anonymous), zero OOM kills, zero restarts, and zero readiness flaps across a 240-second sample. A fresh-instance 169.4-second confirmation run on the final template recorded `26/1691` throttled CFS periods (`1.54%`, `0.17%` in the final 60-second window), `647.52MiB` current memory peak (`524.79MiB` anonymous), `1.3906` cores in the final 60-second CPU peak sample, zero OOM kills, zero restarts, and zero readiness flaps. The requests and limits match the Sealos resource ladder pair for a `2` CPU / `1024Mi` limit profile.

## Why Deploy Neko on Sealos?

Sealos provides the compute, persistent storage, public networking, and operational surface needed to run a self-hosted virtual browser:

- **One-click deployment**: Create the StatefulSet, persistent volumes, ConfigMaps, network port-sync Job, RBAC, Service, TLS Ingress, and App entry from one template without manually wiring Kubernetes objects.
- **Managed Kubernetes foundation**: Inspect the Pod, PVCs, Job logs, Service ports, Ingress, probes, and resource usage in Canvas while the workload runs on Sealos Kubernetes.
- **Persistent browser profile**: Keep Firefox history, cookies, preferences, sessions, and downloads on a dedicated `1Gi` claim and keep `/dev/shm` on a second claim so Pod replacement preserves both.
- **Automatic HTTPS and WebSocket routing**: Receive a managed TLS hostname with WebSocket proxying and long-lived proxy timeouts, without maintaining a separate reverse proxy.
- **Dynamic WebRTC UDP exposure**: Automatically synchronize the cluster-assigned NodePort into the Service, `NEKO_WEBRTC_UDPMUX`, and container port before serving media traffic.
- **Pay-as-you-go resources**: Start from a verified `200m`/`102Mi` request and `2`/`1024Mi` limit profile, monitor throttling and memory in Canvas, and tune upward as real browsing workloads demand.
- **Canvas, AI dialog, and resource cards**: Operate the application visually, inspect logs and topology, and adjust resources or storage from the Sealos desktop workspace.
- **Self-hosted control**: Run Apache-2.0 licensed Neko on infrastructure you control, with your own passwords, network boundary, and persistent profile data.

## Deployment Guide

1. Open the [Neko template](https://sealos.io/products/app-store/neko) and click **Deploy Now**.
2. Enter distinct, strong values for the required `admin_password` and `user_password` inputs. Keep the generated `app_name` and `app_host`, or customize them, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the Firefox image is pulled, both PVCs bind, the network Job synchronizes the UDP NodePort, and the StatefulSet Pod becomes Ready. Open Canvas and inspect the StatefulSet, Pod, ConfigMaps, PVCs, Service, Ingress, `network` Job, and App entry.
4. Wait until `<app-name>-0` is `1/1 Running` with zero restarts, both application PVCs are `Bound`, and `<app-name>-network` is `Complete`. Confirm the dynamic port synchronization and public health endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap,job | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-network --tail=20
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/health
```

The network Job prints `Neko WebRTC UDP NodePort: <port>`, the Service lists the same UDP port for `webrtc-udp`, and `/health` returns HTTP `200` with body `true`.

5. Open `https://<app-host>.<Sealos domain>/` in a WebRTC-capable browser. Enter a display name and `admin_password`, click **CONNECT**, and wait for the `1920x1080` remote desktop video to appear.
6. Click **Request Controls** to obtain mouse and keyboard control, then use the remote Firefox address bar to open a site and verify that video, pointer, keyboard, and scrolling respond. Log out and reconnect with the regular-user password to confirm the non-admin role.

## Login and Access

Neko uses the password you enter to decide the role; the display name is a visible label and does not need to be unique or pre-registered. There is no username database, signup flow, or default account because both password inputs are required at deployment time.

1. **Open the public URL**: Browse to `https://<app-host>.<Sealos domain>/`. The initial form displays `PLEASE LOG IN`, fields `Enter your display name` and `Password`, and a `CONNECT` button.
2. **Administrator login**: Enter any display name (for example, `admin`) and the deployment value of `admin_password`, then click `CONNECT`. After connecting, the side panel shows `You are logged in as an admin`, and the controls bar offers room and control locking.
3. **Regular-member login**: Log out from Settings, then enter a display name and the deployment value of `user_password`. A regular member can connect, watch the stream, and click `Request Controls` to take mouse and keyboard control from another member.
4. **Obtain controls**: Click `Request Controls`. The button changes to `Release Controls` and the toast `You took the controls` confirms control ownership. Click `Release Controls` to return control to the room.
5. **Credential source and rotation**: Passwords come only from the `admin_password` and `user_password` deployment inputs mapped to `NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD` and `NEKO_MEMBER_MULTIUSER_USER_PASSWORD`. To rotate them, update the deployment inputs and roll the StatefulSet while keeping the same PVCs; there is no in-app password reset or email recovery flow.
6. **Session recovery after Pod replacement**: Neko stores active sessions in memory. When the Pod is replaced or restarted, existing clients receive a `Disconnected` dialog with `connection shutdown` or `session not found`; dismiss it, enter the display name and password again, and the persisted Firefox profile restores the previous tabs.

## Using Neko

### Remote Firefox and WebRTC streaming

After `CONNECT`, the Neko client displays the virtual desktop stream. Live validation measured `video.readyState=4` at `1920x1080` with playback active. The server captures the X display with `ximagesrc` and encodes VP8 video at `1920x1080@30` using the image's default capture pipeline. Clicking inside the video focuses the remote pointer; with controls held, mouse clicks, wheel scrolling, keyboard input, and the Firefox address bar (`Ctrl+L`) work through the WebRTC data channel.

### Controls, room locks, and roles

The administrator sees `Lock Controls` and `Lock Room` actions and can request or release control. A regular member sees `Controls Unlocked` and `Room Unlocked` status indicators and can request control when the room permits it. Only the member holding control sends pointer and keyboard input to Firefox; other connected members receive the stream and chat/sidebar UI. Use `Release Controls` when handing over to another participant and `LOG OUT` under Settings to end your session.

### NAT resolution and dynamic UDP NodePort

The `neko-start.sh` wrapper resolves `NEKO_PUBLIC_HOST` to IPv4 addresses at container start and exports them as `NEKO_WEBRTC_NAT1TO1`. This avoids the WebRTC engine rejecting hostnames in the address rewrite mapping and lets every cluster-facing public IPv4 be advertised. The `network` Job reads the cluster-assigned UDP NodePort from the Service, patches the Service and StatefulSet to that port, then deletes the initial Pod so it starts with `NEKO_WEBRTC_UDPMUX=<port>` and a matching container port. In live validation the allocated port changed across deployments (`49116`, `49775`, and `30245`), and the final Job log matched the Service and Pod configuration.

### Profile, shared memory, and Pod replacement

The Firefox profile lives on `vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default` at `/home/neko/.mozilla/firefox/profile.default`; shared memory lives on `vn-devvn-shm` at `/dev/shm`. During validation, a marker file in each volume and the `places.sqlite` inode, modification time, and size were recorded before deleting `<app-name>-0`; after the StatefulSet recreated the Pod, all values were unchanged, the WebRTC client reconnected after login, and Firefox reopened `https://www.iana.org/domains/root` from the previous session.

## Storage and Persistence

The template provisions two `1Gi` ReadWriteOnce claims on `openebs-backup`, for `2Gi` total per deployment. The Firefox profile claim stores browsing history, cookies, preferences, extension data, downloads, and the current session; the `/dev/shm` claim stores shared-memory files used by Xorg, Firefox, and media tooling. Pod replacement retains both claims and their contents.

Active Neko sessions, control ownership, and the live browser process state are held in memory and reset when the Pod restarts. Persistent profile data survives that restart, while deleting the application Instance, StatefulSet PVCs, or namespace removes the stored profile and shared-memory data. Back up both claims together for a consistent copy of the browser state. The template creates no database, Redis, or object storage bucket.

## Scaling

This template supports exactly one StatefulSet replica. `spec.replicas`, `deploy.cloud.sealos.io/minReplicas`, and `deploy.cloud.sealos.io/maxReplicas` are all fixed at `1` because Neko keeps room sessions and control ownership in memory, each Pod uses its own ReadWriteOnce Firefox profile and `/dev/shm` claims, and the post-deploy network Job synchronizes one Service port pair with one StatefulSet. Do not scale the StatefulSet above one replica; deploy another Neko application instance when you need a separate room, profile, or capacity boundary.

Scale vertically through the Canvas resource card or by updating the StatefulSet resources and rolling the Pod. The verified minimal profile is `200m` CPU / `102Mi` memory requests with `2` CPU / `1024Mi` memory limits for Neko, and `50m` / `12Mi` requests with `500m` / `128Mi` limits for the network Job. Keep requests and limits on matching Sealos resource-ladder pairs when tuning, raise one resource dimension at a time, and repeat login, WebRTC connection, page navigation, Pod replacement, and a 60-second stability sample. Heavier sites, longer sessions, or higher `NEKO_DESKTOP_SCREEN` frame rates need more CPU and memory; the upstream Quick Start recommends `4` cores and `3GB` RAM for `1280x720@30` and `6-8` cores with `4GB` RAM for higher performance.

Both PVCs start at `1Gi`. To grow storage, expand the two claims to a larger supported size according to the `openebs-backup` storage class or recreate the application with larger claim templates and migrate the profile data. Back up the profile claim before resizing or migrating, and avoid filling `/dev/shm` or the profile volume because exhausting either claim affects browser stability.

## Troubleshooting

### WebRTC video disconnects, stays black, or shows `connection shutdown`

The Media stream uses UDP to the cluster-assigned `webrtc-udp` NodePort and TCP/WebSocket over the HTTPS Ingress for signaling. Confirm the Job synchronized the Service and Pod, the Pod started with the same `NEKO_WEBRTC_UDPMUX`, and clients can send outbound UDP to that port.

```bash
kubectl -n <namespace> get svc <app-name> -o jsonpath='{.spec.ports}'
kubectl -n <namespace> logs job/<app-name>-network --tail=20
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300 | grep -E 'webrtc starting|nat1to1|udpmux|neko ready'
```

The logs should show `udpmux=<port>`, a literal-IP `nat1to1` list, and `neko ready`. Because the template sets `NEKO_WEBRTC_ICELITE=1` and exposes no TCP mux port (`tcpmux=0`), a client network that blocks high UDP ports prevents media establishment. Allow outbound UDP to the Service NodePort or deploy on a network that provides UDP reachability.

### Login fails, shows `session not found`, or controls cannot be requested

Passwords come from `admin_password` and `user_password`; both inputs are required and have no defaults. Check the Pod environment when login fails unexpectedly, and keep the two values distinct. Pod replacement clears in-memory sessions, so a connected client receives `connection shutdown` or `session not found`; click `OK`, re-enter the display name and password, and click `CONNECT`.

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD")].value}'
kubectl -n <namespace> describe pod <app-name>-0
```

If control buttons remain unavailable, verify the room and controls are unlocked in the header and click `Request Controls`. An administrator can lock controls or the room for all users; release or unlock them before a regular member requests control. To change a forgotten password, redeploy or update the input and roll the StatefulSet with the same `app_name` and PVCs.

### Pod is OOMKilled, restarts, or video stutters under load

The validated `2` CPU / `1024Mi` memory limit handled live WebRTC streaming and multi-site navigation, but complex pages, many open tabs, long sessions, or a higher capture resolution can increase CPU encoding and Firefox memory. Inspect events, resource usage, and logs for OOMKilled, readiness failures, or high CFS throttling.

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --previous --tail=300
```

Raise CPU and memory together on the next Sealos resource-ladder tier, then repeat login, WebRTC streaming, multi-page navigation, and a 60-second stability sample. To reduce encoding load, lower the frame rate or resolution configured by `NEKO_DESKTOP_SCREEN`. For multiple isolated rooms, deploy another template instance instead of increasing replicas.

### Pod crash-loops during startup or the network Job times out

At startup, `neko-start.sh` must resolve `NEKO_PUBLIC_HOST` to at least one IPv4 address; otherwise it exits with `Unable to resolve`. Neko v3.2.0 also requires literal IP addresses in `NEKO_WEBRTC_NAT1TO1`, so hostnames in that variable produce an `invalid address rewrite mapping` error. Check DNS resolution from inside the Pod and confirm `NEKO_PUBLIC_HOST` matches the Ingress host.

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> get job,pod | grep <app-name>-network
```

The `network` Job waits up to 120 seconds for the Service and StatefulSet, then validates the UDP NodePort in `1-65535`. If the Job logs an RBAC error or cannot patch the resources, confirm the ServiceAccount, Role, and RoleBinding `<app-name>` exist and that the Job uses `serviceAccountName: <app-name>`. After fixing the cause, rerun the Job or redeploy the template.

### Firefox profile or session changes disappear after a restart

Confirm both PVCs are `Bound` and the Pod mounts `/home/neko/.mozilla/firefox/profile.default` and `/dev/shm` from the expected claims. Deleting the StatefulSet PVCs or application Instance removes the persistent Firefox profile even though the template policies keep sanitization disabled.

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> get pod <app-name>-0 \
  -o jsonpath='{range .spec.volumes[*]}{.name}{"\n"}{end}'
```

If profile writes fail, verify the Pod is Ready, the claim is not full, and `fsGroup: 1000` remains in the Pod security context. Preserve both claims when rotating passwords, changing resources, or recreating the Pod; only remove them when you intentionally want to erase the browser profile and shared-memory data.

### Deployment reports PodSecurity or Ingress API warnings

Server-side dry-run reports a restricted PodSecurity warning because Neko's supervisord runs the Pod as UID `0:0` to start Xorg and PulseAudio before dropping services to UID/GID `1000`, and reports an Ingress deprecated-API warning for the platform's Ingress definition. Both are expected warnings; the template has no dry-run failures and live deployment on Sealos completed with the Pod Ready and the public endpoint healthy. Keep `allowPrivilegeEscalation: false`, `RuntimeDefault` seccomp, and the minimal RBAC rules intact when updating the template.

### Getting Help

- [Neko Troubleshooting](https://neko.m1k1o.net/docs/v3/troubleshooting)
- [Neko FAQ](https://neko.m1k1o.net/docs/v3/faq)
- [Neko WebRTC Configuration](https://neko.m1k1o.net/docs/v3/configuration/webrtc)
- [Neko Authentication](https://neko.m1k1o.net/docs/v3/configuration/authentication)
- [Neko GitHub issues](https://github.com/m1k1o/neko/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Neko is licensed under the [Apache License 2.0](https://github.com/m1k1o/neko/blob/master/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
