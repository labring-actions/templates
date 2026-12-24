# Deploy and Host Islandr on Sealos

Islandr is a self-hosted WireGuard access management platform for peers, users, roles, resource ACLs, firewall policy, audit history, and a device self-service portal. This Sealos template runs the digest-pinned `1.7.0` native Quarkus image as one hardened StatefulSet with persistent SQLite storage, a generated public HTTPS endpoint, and a management console.

![Islandr official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/islandr/website-screenshot.webp)

## About Hosting Islandr

The template deploys `ghcr.io/chriscohnen/islandr:1.7.0@sha256:2edd8f390bd4e442a05262f8cfe8b132418346c8be016d5f859dcedd8f5093d6` as a single-replica StatefulSet. A `1Gi` ReadWriteOnce volume on `openebs-backup` is mounted at `/var/lib/islandr`, and its `tmp` subdirectory is mounted at `/tmp` so the read-only root filesystem still has writable temporary storage for Vert.x caches. SQLite data in `/var/lib/islandr/islandr.db` and the staged firewall ruleset in `/var/lib/islandr/ruleset.nft` persist across Pod replacements. A ClusterIP Service, root TLS Ingress, and Sealos App entry publish the generated HTTPS address.

Live validation on 2026-12-21 confirmed a clean first boot with 113 Flyway migrations, local administrator sign-in, the Dashboard, Peers, Networks, Users, and Settings pages, a site creation and read/delete cycle, and persistence of session and configuration data across Pod restarts. The final `2` CPU / `256Mi` profile passed 65 HTTP checks with zero OOM kills, zero restarts, and zero readiness flaps. The only recurring startup warnings were the expected Agroal SQLite capability notice and the socket-proxy enforcement notice described below.

The container stays unprivileged and the template does not mount a host socket or grant Linux capabilities. It sets `ISLANDR_WG_MODE=socket` and `ISLANDR_NFT_MODE=socket`, which is the documented degraded mode when the host-side `/run/islandr/proxy.sock` is absent: users, peers, sites, roles, ACLs, settings, audit history, exports, and backups work and persist, and the ruleset is staged at `/var/lib/islandr/ruleset.nft`, while changes are not applied to a host WireGuard interface or nftables table. The console shows an **Enforcement unavailable** banner and `/api/v1/enforcement/status` returns `unavailable`. Real kernel enforcement requires the upstream host-side `islandr-proxy`, available with the native systemd or Docker Compose deployment on a WireGuard hub host.

## Common Use Cases

- **WireGuard management and change planning**: Model peers, sites, resources, roles, ACLs, and firewall rules in one console before applying the configuration to a hub.
- **Multi-site access inventory**: Track client devices, site gateways, CIDRs, resources, ports, and grants across home, office, and lab networks.
- **Self-service device workflows**: Prepare user portals, device enrollment links, QR codes, and WireGuard `.conf` exports without emailing configuration files manually.
- **Identity and audit review**: Configure Microsoft 365 / Entra ID or Google OIDC, review the audit trail, test role membership, and validate access policies.
- **Configuration backup and migration**: Export JSON snapshots or configure encrypted S3-compatible backups from the Backup page and restore them onto a fresh installation.

## Dependencies for Islandr Hosting

- A Sealos namespace with capacity for one StatefulSet, one application container, one short-lived init container, and one `1Gi` ReadWriteOnce volume. The validated profile uses requests of `200m` CPU and `25Mi` memory with limits of `2` CPU and `256Mi` memory.
- A modern browser for the single-page console. The interface uses hash routes such as `/#/login` and `/#/dashboard`.
- Required deployment inputs `admin_username` and `admin_password` with no generated defaults. They are injected as `ISLANDR_ADMIN_USER` and `ISLANDR_ADMIN_PASSWORD` and enable the local recovery administrator on every start.
- The template-generated `encryption_key`, which defaults to 32 random bytes encoded as Base64. It enables AES-256-GCM for encrypted private-key retention and encrypted backup configuration; preserve the same value when recreating the deployment.
- No external PostgreSQL, MySQL, MongoDB, Redis, message queue, or object storage bucket is required for the management-plane deployment. SQLite is embedded in `/var/lib/islandr/islandr.db`.
- Optional outbound HTTPS access to Microsoft 365 identity endpoints, Google identity endpoints, or a self-hosted S3-compatible backup endpoint when OIDC or Backup is configured. Islandr sends no telemetry and performs update checks only on request.
- Optional access to a WireGuard hub host running the upstream `islandr-proxy` if you need kernel enforcement. This template provides the management plane and does not create that host service, mount its socket, or expose DNS port `53`.

### Deployment Dependencies

- [Islandr website](https://islandr-gateway.net/) — Product overview, architecture overview, screenshots, and feature summary.
- [Islandr installation guide](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install.md) — Native systemd, Docker Compose, socket-proxy enforcement, and host requirements.
- [Docker Compose reference](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/docker-compose.yml) — Upstream evaluation and socket-proxy deployment examples.
- [Official Dockerfile](https://github.com/chriscohnen/islandr/blob/v1.7.0/Dockerfile) — Native Quarkus image definition and SQLite volume layout.
- [GitHub repository](https://github.com/chriscohnen/islandr) — Source code, releases, container package, and issue tracker.
- [Islandr v1.7.0 source tree](https://github.com/chriscohnen/islandr/tree/v1.7.0) — Pinned upstream release corresponding to commit `c988b5d96fbcee94ee0b3ddcf647cea257d11801`.
- [Upstream README](https://github.com/chriscohnen/islandr/blob/v1.7.0/README.md) — Product scope, architecture decisions, and support boundaries.
- [Feature inventory](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/features.md) — Peers, ACLs, identity, firewall, backups, DNS, and external API capabilities.
- [S3 backup guide](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/backup-s3.md) — Bucket permissions, backup keys, retention, and restore workflow.
- [Socket proxy architecture](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/adr/0012-docker-socket-proxy.md) — Why the container stays unprivileged and how host enforcement is separated.
- [Login throttling and fail2ban guide](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install/fail2ban.md) — Brute-force delay behavior and log matching.
- [Container image](https://github.com/chriscohnen/islandr/pkgs/container/islandr) — Published GHCR tags and digests for `amd64` and `arm64`.
- [GitHub releases](https://github.com/chriscohnen/islandr/releases) — Version history, binaries, and release notes.
- [GitHub issues](https://github.com/chriscohnen/islandr/issues) — Bug reports and upstream support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/islandr`)**: Declares the `Islandr` title, official website, GitHub repository, author `Christian Cohnen`, bilingual descriptions and README links, icon, screenshot, `tool` and `dev-ops` categories, generated `app_name` and `app_host` defaults, the required `admin_username` and `admin_password` inputs, and the generated `encryption_key` default.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It disables ServiceAccount token mounting, sets `terminationGracePeriodSeconds: 30`, runs every container as UID/GID `1001:1001`, uses `fsGroup: 1001` with `OnRootMismatch`, and enables the `RuntimeDefault` seccomp profile.
- **Init container `prepare-data-layout`**: Uses the same digest-pinned Islandr image to create `/var/lib/islandr/tmp` on the persistent volume before the application starts. It runs with a read-only root filesystem, no privilege escalation, and all Linux capabilities dropped.
- **Application container (`${{ defaults.app_name }}`)**: Runs the native Quarkus binary from the pinned image on `0.0.0.0:8080`, serves the Vue console and API, and mounts the shared volume at `/var/lib/islandr` plus the `tmp` subdirectory at `/tmp`. It uses a read-only root filesystem, no privilege escalation, and all capabilities dropped.
- **Persistent volume claim (`vn-varvn-libvn-islandr-${{ defaults.app_name }}-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /var/lib/islandr`. It stores `/var/lib/islandr/islandr.db`, `/var/lib/islandr/ruleset.nft`, and `/var/lib/islandr/tmp`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` and forwards it to the named container port `http` (`8080`).
- **TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to Service port `80`, uses `${{ SEALOS_CERT_SECRET_NAME }}`, redirects HTTP to HTTPS, allows `32m` request bodies, sets 64k client and proxy buffers, a 64k header buffer with four 128k large header buffers, and 300-second proxy read and send timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Islandr` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One StatefulSet, one application container, one init container, one `1Gi` ReadWriteOnce volume claim, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no external database, cache, ObjectStorageBucket, ConfigMap, Secret, Job, CronJob, sidecar, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: Both containers use `ghcr.io/chriscohnen/islandr:1.7.0@sha256:2edd8f390bd4e442a05262f8cfe8b132418346c8be016d5f859dcedd8f5093d6` with `imagePullPolicy: IfNotPresent`, built from tag `v1.7.0` at commit `c988b5d96fbcee94ee0b3ddcf647cea257d11801`.
- **Generated names and public origin**: `app_name` and `app_host` default to `islandr-${{ random(8) }}`. The App entry and Ingress publish `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`; root `/` redirects an unauthenticated browser to `/#/login`.
- **Administrator inputs**: `admin_username` and `admin_password` are required string inputs with no defaults, rendered directly as `ISLANDR_ADMIN_USER` and `ISLANDR_ADMIN_PASSWORD`. On startup they enable the in-memory local recovery administrator and seed the database user `admin@local` with the Admin role if it does not exist. There is no public sign-up flow.
- **Encryption key**: `encryption_key` defaults to `${{ base64(random(32)) }}` and is passed as `ISLANDR_ENCRYPTION_KEY`. The key must be valid Base64 for 32 bytes; it enables encrypted private-key retention and AES-256-GCM protection of stored S3 credentials and backup keys. Rotating it without re-encrypting data makes previously encrypted values unreadable.
- **Runtime environment**: `ISLANDR_WG_MODE=socket`, `ISLANDR_NFT_MODE=socket`, `QUARKUS_HTTP_HOST=0.0.0.0`, `QUARKUS_HTTP_PORT=8080`, and `TZ=Asia/Shanghai`. The upstream image also sets `QUARKUS_DATASOURCE_JDBC_URL=jdbc:sqlite:/var/lib/islandr/islandr.db`; the template relies on that image default. The image's optional HTTPS listener on `8443` is not published through the Service or Ingress.
- **Persistence layout**: The `1Gi` volume is mounted at `/var/lib/islandr`, and its `tmp` subdirectory is mounted at `/tmp`. `/var/lib/islandr/islandr.db` stores users, peers, sites, resources, roles, grants, settings, backups, API keys, webhooks, and audit events. `/var/lib/islandr/ruleset.nft` stores the staged nftables ruleset.
- **Health probes**: Startup, readiness, and liveness all call HTTP `GET /api/v1/auth/providers` on named port `http`, a public endpoint that returns a JSON list. Startup checks run every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 3; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Public routes verified**: `/` returns the single-page console, `/api/v1/auth/providers` returns HTTP `200`, `/api/v1/auth/me` returns HTTP `401` without a session, `/api/v1/auth/login` accepts `{"username":"...","password":"..."}` and sets a session cookie, and `/api/v1/dashboard`, `/api/v1/settings`, `/api/v1/enforcement/status`, `/api/v1/peers`, `/api/v1/sites`, and `/api/v1/roles` require that session.
- **First-boot behavior**: An empty volume receives 113 Flyway migrations, the `admin@local` user is seeded, the `Everyone` role is created, the encryption key is loaded from the environment, and the native server starts on port `8080`. A fresh Pod reached Ready 2.93 seconds after the container entered Running on a node with the image cached; the application log reported Quarkus startup in 0.668 seconds.
- **Enforcement state**: With socket modes enabled and no `/run/islandr/proxy.sock` mounted, startup logs `enforcement unavailable during validate — config persisted, not enforced: Proxy socket I/O failed: /run/islandr/proxy.sock`. Configuration writes still persist, and the console exposes the degraded state through its banner and `/api/v1/enforcement/status`.
- **Ingress behavior**: The template sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`, 64k client and proxy buffers, a 64k header buffer with four 128k large header buffers, and 300-second proxy read and send timeouts, plus the repository-standard static cache annotations for JS, CSS, GIF, JPEG, and PNG. Live responses from the application retained `Cache-Control: no-cache`.
- **Optional S3 backups**: S3-compatible backup settings are configured at runtime under **Backup** in the console, including endpoint, region, bucket, prefix, access key, and the one-time backup key. The template does not create an ObjectStorageBucket. Backups are encrypted with the backup key; the bucket access key should allow read, write, and list without delete.
- **Runtime security**: Every container runs as UID/GID `1001`, sets `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, drops all Linux capabilities, and uses `RuntimeDefault` seccomp. The Pod disables ServiceAccount token mounting. Administrator credentials are rendered as environment variables in the Pod spec rather than a Kubernetes Secret, so restrict namespace read access and protect the template values.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Islandr container (`${{ defaults.app_name }}`) | 200m | 2 | 25Mi | 256Mi | Shared `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/var/lib/islandr` and `/tmp` (`tmp` subPath) |
| `prepare-data-layout` init container | 50m | 500m | 12Mi | 128Mi | Shared `1Gi` claim at `/var/lib/islandr`; creates the `tmp` directory |

Live tuning on 2026-12-21 used fresh StatefulSet rollouts and container cgroup sampling. At `500m` CPU, 20 of the first 21 CFS periods were throttled during cold start. At `1` CPU, the first startup sample averaged `0.727` cores (`72.7%` of the limit), above the 70% acceptance line. The final `2` CPU / `256Mi` profile averaged `1.0005` cores (`50.0%`) in the first startup sample, peaked at `0.1223` cores (`6.1%`) during steady state, used `198.17Mi` memory, recorded `0/340` throttled CFS periods, and completed 110.34 seconds after Ready with zero OOM kills, zero restarts, and zero readiness flaps. Upstream documents `256Mi` as a floor and `512Mi` as comfortable, with a discovery scan reaching `252.8Mi` peak; increase memory to `512Mi` if you use discovery scans, many peers, or heavier concurrent administration.

## Why Deploy Islandr on Sealos?

- **One-click hardened deployment**: Create the StatefulSet, init container, persistent volume, Service, TLS Ingress, and App entry from one reviewable template.
- **Persistent configuration**: SQLite data, staged rules, and local temporary files survive Pod replacements on the `1Gi` volume.
- **No external infrastructure**: The management plane runs without PostgreSQL, MySQL, MongoDB, Redis, or a message broker.
- **Public HTTPS access**: Receive a generated TLS hostname and App Store entry with HTTP-to-HTTPS redirects and a `32m` request body limit.
- **Measured resource baseline**: Start from the validated `200m / 25Mi` requests and `2` CPU / `256Mi` limits that keep cold-start CPU below 70% with zero CFS throttling and zero OOM kills.
- **Kubernetes foundation and Canvas**: Inspect the StatefulSet, Pod, Service, Ingress, and PVC through Canvas and standard Kubernetes controls, and adjust resource cards as usage grows.
- **Sealos AI dialog**: Review topology, logs, events, and resource health in one workspace and act on issues directly.
- **Pay-as-you-go resources**: Adjust CPU, memory, and persistent storage through Canvas as peer inventories, audit history, or backup activity grow.
- **Optional host enforcement**: Use the Sealos deployment as a configuration and staging console, then apply the same data to a WireGuard hub running the upstream socket proxy.
- **Open-source control**: Run the EUPL-1.2-licensed platform on infrastructure you control.

## Deployment Guide

1. Open the [Islandr template](https://sealos.io/products/app-store/islandr) and click **Deploy Now**.
2. Enter a strong `admin_username` and `admin_password`; neither has a generated default. Keep or customize `app_name` and `app_host`, and keep the auto-generated `encryption_key` for this deployment. Pulling the pinned image and passing all probes typically takes 2-3 minutes.
3. Open Canvas after deployment and confirm the StatefulSet is `1/1 Ready`, the Islandr Pod is `Running` with zero restarts, the `vn-varvn-libvn-islandr-<app-name>-0` PVC is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect the startup log and confirm the Flyway migrations, local administrator message, and server listener line:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
```

5. Confirm the public endpoint and authentication gate return the expected statuses:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -fsS "$BASE/api/v1/auth/providers"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/v1/auth/me"
```

The expected results are `200`, a JSON provider array, and `401` respectively.

6. Open the App card or `https://<app-host>.<Sealos domain>/`. The browser redirects to `/#/login`; sign in with the `admin_username` and `admin_password` entered during deployment.
7. Open **Peers**, **Networks**, **Users**, **Roles**, and **Settings**, and create a test site or user. Delete the Pod to verify the configuration remains after the replacement Pod becomes Ready.
8. Optionally configure **Identity** for Microsoft 365 / Entra ID or Google OIDC, and **Backup** for an S3-compatible destination. Save the generated backup key outside the cluster and preserve `encryption_key` with the database before recreating the deployment.
9. When finished, delete the Instance and verify that the derived PVC is removed. StatefulSet volume claims can remain after deleting the workload, so delete the PVC separately if it is still present.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. Unauthenticated visitors are redirected to the hash route `/#/login`; after sign-in the console opens at `/#/dashboard`.

1. Open the App card or the root URL in a browser.
2. Enter the `admin_username` and `admin_password` supplied in the deployment inputs. The template has no default credentials, no public registration, and no emailed password-reset flow.
3. On first startup Islandr seeds `admin@local` with the Admin role and binds the environment-supplied recovery administrator to that identity. The seeded row is idempotent across restarts.
4. After signing in, create additional users under **Users** and assign roles under **Roles**. Administrators can set or reset a local user's password from the **Password** action in the Users list.
5. Microsoft 365 / Entra ID and Google can be configured under **Identity**; upstream permits one active OIDC provider at a time.

For recovery, update `admin_password` (and `admin_username` if needed) in the deployment inputs or the StatefulSet environment and restart the Pod, then sign in with the new values. To clear registered WebAuthn security keys for the recovery administrator, upstream documents setting `ISLANDR_WEBAUTHN_RESET=true` for one restart and then unsetting it. Because credentials are stored in the Pod environment, anyone who can read the StatefulSet or Pod spec can see them; limit namespace read access and use a strong password.

The unauthenticated `/api/v1/auth/me` endpoint returned `401` in live testing, while `/api/v1/auth/providers` returned `200`. Browser validation signed in with the required inputs, opened Dashboard, Peers, Networks, Users, and Settings, created a site, and confirmed the site and active session survived several StatefulSet rollouts.

## Using Islandr

### Dashboard, Peers, and Networks

The Dashboard summarizes peers, users, roles, sites, resources, firewall state, host load, and recent activity, and shows setup warnings when the server public key still contains the placeholder or enforcement is unavailable. **Peers** manages device and site peers, WireGuard keypairs, IP assignment, key rotation, schedules, `.conf` downloads, QR codes, and import/export with `wg0`. **Networks** creates sites with a CIDR, optional gateway peer, description, and DNS label; **Resources** adds devices and ports inside those sites.

### Users, Roles, and ACLs

Create local users under **Users**, assign Admin status, set or reset passwords, disable access, and revoke sessions. **Roles** and **Roles & ACL** define resource, port-range, type-based, and whole-network grants, including the automatic `Everyone` role. The **Atlas** view visualizes who can reach which resources and supports diagnostics in environments where the relevant host tools are available.

### Identity, Backup, and External Access

Configure Microsoft 365 / Entra ID or Google under **Identity**. Under **Backup**, enter an S3-compatible endpoint, region, bucket, optional prefix, and access key, then generate the backup key and run a backup or restore. The Backup page also lists available backup files and supports restoring onto a fresh installation. The upstream external API and webhooks can be enabled and issued API keys from the console; check `/api/openapi.yml` for the API description in a deployment where that surface is enabled.

### Persistence and Backup Boundaries

The `1Gi` volume stores the SQLite database and the ruleset staging file. Download important configuration from **Settings** or use **Backup** before deleting an Instance. Islandr never stores the hub's own WireGuard private key; keep `/etc/wireguard/wg0.key` (or your interface's key) separately. The S3 backup key is shown once and encrypts each backup; losing it makes the backup unrecoverable.

### Enforcement Boundary in Sealos

The Sealos Pod has no host `wg` interface, no host `nftables` access, no mounted `/run/islandr/proxy.sock`, and no Linux capabilities. As a result, the console runs in its documented degraded state: configuration is saved and rules are staged, while WireGuard handshakes and nftables rules are not applied. Use **Peers > Export to wg0.conf** or the configuration export for a hub deployment, or run the same database/configuration on an upstream host with `islandr-proxy` when kernel enforcement is required.

## Scaling

The template pins the StatefulSet to one replica through `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. SQLite and the ReadWriteOnce `/var/lib/islandr` volume bind the configuration to one Pod; adding replicas does not create a safe shared SQLite cluster. No HorizontalPodAutoscaler is included.

Use Canvas resource cards or edit the StatefulSet resources vertically, changing one dimension at a time and waiting for the replacement Pod to become Ready. The validated starting profile is requests `200m` CPU and `25Mi` memory, with limits `2` CPU and `256Mi` memory. Keep at least `2` CPU for cold start: `500m` throttled 20 of the first 21 CFS periods, and `1` CPU averaged `72.7%` in the first startup sample. `256Mi` is the upstream floor and passed this low-load validation at a `198.17Mi` peak, while upstream recommends `512Mi` for comfort and reports `252.8Mi` during discovery scans; raise memory to `512Mi` or higher for heavier use. After every resource change, verify the Pod reaches Ready, login and core pages work, the console reports zero restarts, and at least 60 seconds pass with CPU below 70% of the limit and CFS throttling below 10%.

The initial `1Gi` claim stores the SQLite database, staged ruleset, and temporary files. Grow it through the StorageClass or by backing up the database, creating a larger claim, restoring, and updating the StatefulSet. Increasing replicas is not supported for this SQLite design; run separate Islandr instances for independent isolated environments. The built-in resource DNS resolver is optional and uses port `53`; this template does not expose UDP/TCP `53` or grant CAP_NET_BIND_SERVICE, so add a separate Service and the required privilege/configuration on a compatible deployment if you enable it.

## Troubleshooting

### Pod stays Pending, CrashLoopBackOff, or reports `/tmp/vertx-cache` errors

**Symptoms:** The Pod does not become Ready, restarts, or logs a Vert.x cache/permission error under `/tmp`.

**Cause and fix:** The image writes temporary files, and the hardened Pod uses a read-only root filesystem. The template creates `/var/lib/islandr/tmp` in `prepare-data-layout` and mounts that subdirectory at `/tmp`. Confirm the init container completed, the PVC is `Bound`, and UID/GID `1001` can write the volume:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c prepare-data-layout
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c 'ls -ld /tmp /var/lib/islandr; touch /tmp/.islandr-write-test'
```

If the volume has wrong ownership, remove the Pod so `fsGroup: 1001` is applied again, or recreate the PVC.

### The console shows "Enforcement unavailable" or status is unavailable

**Symptoms:** A persistent banner says the socket proxy is unreachable, and `/api/v1/enforcement/status` returns `status: unavailable` with `Proxy socket I/O failed: /run/islandr/proxy.sock`.

**Cause and fix:** This is expected in the Sealos template because `/run/islandr` is not mounted from a WireGuard host. Configuration and the staged `/var/lib/islandr/ruleset.nft` are saved, but kernel peers and nftables rules are not changed. To apply rules, deploy the upstream `islandr-proxy` on a hub host and mount its socket in a compatible environment. Do not grant `privileged`, `NET_ADMIN`, or host network permissions just to silence the banner.

### Administrator login is rejected or unavailable

**Symptoms:** `POST /api/v1/auth/login` returns `401`, the console stays on `/#/login`, or a startup log says local admin login is disabled.

**Cause and fix:** The template requires both `admin_username` and `admin_password`; there is no default user or public signup. Confirm the StatefulSet environment contains `ISLANDR_ADMIN_USER` and `ISLANDR_ADMIN_PASSWORD` and that the Pod was restarted after changing them. Enter the exact username and password at `/#/login`. A missing or blank password disables local admin login. If a password is lost, update the deployment input/environment and restart; for a non-admin local user, an administrator can reset the password from the Users page. If a security key blocks recovery, follow the upstream WebAuthn reset procedure with `ISLANDR_WEBAUTHN_RESET=true` for one restart.

### Pod is OOMKilled or startup/repeated actions are slow

**Symptoms:** Restart count rises, events show `OOMKilled` with exit code `137`, or operations slow down while CPU metrics show throttling.

**Cause and fix:** Upstream recommends at least `256MB` RAM and calls `512MB` comfortable; the container has no host swap. The tested `256Mi` limit peaked at `198.17Mi` in a low-load run, so keep `2` CPU and raise memory to `512Mi` if you run discovery scans, keep large audit history, or add many peers. Check events and cgroup counters:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

### Flyway or SQLite fails at startup (`SQLITE_CANTOPEN`)

**Symptoms:** The log reports `SQLITE_CANTOPEN`, Flyway cannot open `/var/lib/islandr/islandr.db`, or the Pod exits before the HTTP server starts.

**Cause and fix:** The writable volume is missing, full, or not writable by UID/GID `1001`. Verify the PVC is `Bound` at `/var/lib/islandr`, the init container succeeded, and the volume has free space. Do not point the JDBC URL at a subdirectory that does not exist; the image default is `/var/lib/islandr/islandr.db`.

### Expected warnings appear in logs

**Symptoms:** The startup log contains `Agroal does not support detecting if a connection is still usable after an exception for database kind: other` or the proxy-socket warning.

**Cause and fix:** The Agroal line is a known SQLite driver capability notice, and the proxy-socket warning is the documented degraded enforcement state. These two warnings do not indicate a failed configuration plane. Treat Flyway errors, `SQLITE_CANTOPEN`, `OOMKilled`, repeated uncaught exceptions, or HTTP `5xx` responses as real failures and inspect `kubectl logs` and `kubectl describe pod`.

### S3 backup or OIDC integration fails

**Symptoms:** Backup test/save fails, OIDC login returns to an error, or restore says the backup cannot be opened.

**Cause and fix:** Confirm the S3 endpoint, region, bucket, access key, and secret key are reachable from the Pod, and keep the same backup key used when the backup was created. A wrong key is rejected before changes are applied. OIDC redirect URIs must match the generated public HTTPS hostname. Check outbound HTTPS/DNS from the namespace and inspect the container log. The bucket access key should allow read, write, and list only; use an object lifecycle rule for retention because Islandr never deletes backups.

### Deleting an Instance leaves a PVC behind

**Symptoms:** The StatefulSet, Pod, Service, Ingress, and App are gone, but the `vn-varvn-libvn-islandr-...` PVC still appears in the namespace.

**Cause and fix:** StatefulSet volume claim templates are not automatically deleted with the workload. Export important configuration, verify the PVC name, and delete the retained claim explicitly if you no longer need it.

For further help, see the [Islandr installation guide](https://github.com/chriscohnen/islandr/blob/v1.7.0/docs/install.md), [upstream documentation](https://github.com/chriscohnen/islandr/tree/v1.7.0/docs), [GitHub issues](https://github.com/chriscohnen/islandr/issues), and [Sealos documentation](https://sealos.io/docs).

## License

Islandr is licensed under the [European Union Public Licence v1.2 (EUPL-1.2)](https://github.com/chriscohnen/islandr/blob/v1.7.0/LICENSE). Copyright (c) 2026 Christian Cohnen. This Sealos template follows the license of the `labring-actions/templates` repository; third-party libraries and container base images retain their own licenses.
