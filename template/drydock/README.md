# Deploy and Host Drydock on Sealos

Drydock is a self-hosted container update monitor and orchestration controller for Docker hosts. It watches container images across registries, classifies available updates as major, minor, patch, or digest changes, and gives operators approval, notification, backup, and rollback controls. This Sealos template deploys the digest-pinned official Drydock v1.8.1 image as a single-replica StatefulSet with persistent SQLite storage, generated Basic authentication credentials, and a public HTTPS entry.

![Drydock website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/drydock/website-screenshot.webp)

## About Hosting Drydock

Drydock provides one private control plane for tracking container image drift across Docker hosts. It supports registry update checks, `dd.*` update policies, vulnerability scanning through Trivy or Grype, cosign signature checks, SBOM generation, image backup records, manual and automatic rollback, approval queues, notification triggers, lifecycle hooks, audit history, and a REST API. The Vue dashboard exposes container inventory, host and watcher status, registries, approvals, system logs, resource usage, configuration, and API keys.

This Sealos template runs Drydock as a controller with `DD_LOCAL_WATCHER=false`. Sealos Pods do not mount the Docker socket of their Kubernetes node, so the controller starts with an empty container inventory and discovers remote Docker hosts through drydock agents or Portwing edge agents. A fresh deployment showed `0` containers and `15` built-in public registry configurations in the UI. Connect remote Docker hosts and configure registries, notifications, and action triggers before relying on update automation.

All controller state lives on the 1Gi `/store` volume, including the SQLite database `/store/dd.sqlite`, the argon2id administrator hash at `/store/.drydock-admin.hash`, settings, API keys, audit entries, approval records, and notification history. Your Docker hosts, registry credentials, notification destinations, and webhooks remain separate infrastructure. The controller needs outbound HTTPS access to registries and notification providers, and remote agents need HTTPS or WebSocket access to the public Drydock URL.

## Common Use Cases

- **Self-hosted update visibility**: track image versions and digest changes across one or more Docker hosts from a private dashboard.
- **Controlled homelab and small-team patching**: review major, minor, and patch updates, use approvals or maintenance windows, and apply changes on a chosen schedule.
- **Multi-host fleet aggregation**: connect remote Docker hosts through standard Drydock agents or NAT-friendly Portwing edge agents and manage them from one Sealos endpoint.
- **Security-gated updates**: combine Trivy or Grype vulnerability checks, cosign verification, SBOM generation, and pre-update image backup records before approving updates.
- **Central notifications and audit**: route update events to Slack, Discord, Telegram, Teams, SMTP, MQTT, ntfy, webhooks, or other supported triggers while retaining audit and notification history.

## Dependencies for Drydock Hosting

The template bundles every controller component: one StatefulSet with the `init-auth` init container and main Drydock container, one ConfigMap with the credential bootstrap scripts, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, and one 1Gi ReadWriteOnce volume mounted at `/store`. The controller uses embedded SQLite on that volume and needs no external database, Redis, message broker, or object storage bucket.

You supply at least one Docker host to monitor. The recommended path on Sealos is a [Portwing](https://github.com/CodesWhat/portwing) edge agent running beside the Docker socket on the remote host and dialing out to `wss://<app-host>.<Sealos domain>/api/v1/portwing/ws`. Standard Drydock agents and remote Docker API watchers are also supported by upstream when the controller can reach the agent or Docker endpoint. Register Portwing public keys through the authenticated API, then configure registries, notification channels, and Docker or Compose action triggers for the updates you want to manage.

Remote hosts and integrations need network reachability. The Drydock Pod needs outbound HTTPS access to public or private container registries, vulnerability scanners, and any notification endpoints you enable. Portwing and standard Drydock agents need outbound connectivity to the public Drydock controller, and request authentication must match the key or shared secret configured on both sides.

### Deployment Dependencies

- [Drydock official website](https://getdrydock.com/) - Product overview, features, and live demo
- [Drydock documentation](https://getdrydock.com/docs) - Quick start, configuration, agents, authentication, storage, and operational guides
- [Drydock GitHub repository](https://github.com/CodesWhat/drydock) - Source code, releases, issues, security policy, and project documentation
- [Drydock v1.8.1 README](https://github.com/CodesWhat/drydock/blob/v1.8.1/README.md) - Supported registries, triggers, agent modes, and configuration reference
- [Official quick start guide](https://getdrydock.com/docs/quickstart) - Docker socket proxy, direct socket mount, reverse proxy, and release channel guidance
- [Basic authentication guide](https://getdrydock.com/docs/configuration/authentications/basic) - Argon2id password hash format, constraints, and examples
- [Agent mode guide](https://getdrydock.com/docs/configuration/agents) - Standard agent, Portwing edge dial-out, heartbeat, and security configuration
- [Storage guide](https://getdrydock.com/docs/configuration/storage) - `/store` persistence, SQLite database, backups, migrations, and downgrade notes
- [Backup and rollback guide](https://getdrydock.com/docs/configuration/rollback) - Image backup retention, health gates, and manual rollback
- [Server configuration reference](https://getdrydock.com/docs/configuration/server) - Port, trust proxy, session secret, rate limits, and health checks
- [GHCR container package](https://github.com/orgs/CodesWhat/packages/container/package/drydock) - Digest-pinned `ghcr.io/codeswhat/drydock` images
- [Portwing agent repository](https://github.com/CodesWhat/portwing) - Edge agent for dial-out WebSocket connectivity from remote Docker hosts
- [Drydock GitHub Issues](https://github.com/CodesWhat/drydock/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **Drydock StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, runs as non-root UID/GID `1000:1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`, enables `RuntimeDefault` seccomp, drops all Linux capabilities, and mounts the persistent store volume.
- **Main Drydock container (`${{ defaults.app_name }}`)**: runs the digest-pinned official v1.8.1 image on port `3000`, serves the Vue dashboard, REST API, `/health`, `/metrics`, and live event streams, and runs as the controller for remote Docker hosts. It reads the administrator hash from `/store/.drydock-admin.hash` through `DD_AUTH_BASIC_ADMIN_HASH__FILE`.
- **`init-auth` init container**: uses the same Drydock image to run the ConfigMap shell wrapper and Node.js script from `/opt/init-auth.sh` and `/opt/init-auth.mjs`. It validates the required deployment inputs, creates a random 32-byte salt, computes an argon2id hash with 65,536 KiB memory, three passes, parallelism four, and a 64-byte tag, and atomically writes `/store/.drydock-admin.hash` with mode `0600`.
- **Configuration ConfigMap (`${{ defaults.app_name }}`)**: stores the `init-auth.sh` wrapper and `init-auth.mjs` bootstrap script. The Pod mounts the two keys read-only through the `${{ defaults.app_name }}-cm` volume at `/opt/init-auth.sh` and `/opt/init-auth.mjs`.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` and forwarding to the main container's `http` port (`3000/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the Service, allows request bodies up to `32m`, sets 64k client and proxy buffers with enlarged header buffers, uses HTTP backend proxying, configures 300-second read and send timeouts for long-lived streams, and caches common script, style, and image assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent store volume (`vn-store`)**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/store`. It persists the SQLite database `dd.sqlite`, the generated administrator hash, SBOM files, settings, API keys, audit records, approval queues, notification history, and image backup metadata.

**Configuration:**

- **Image**: `ghcr.io/codeswhat/drydock:1.8.1@sha256:a4f85f4aebc8c5bca92e03b2bad9317c8e5e88bead944b11d9c6920e8b97d552`, pinned to the official Drydock v1.8.1 release. Upstream promoted the release-candidate image unchanged, so the UI reports version `1.8.1` and build `1.8.1-rc.1`.
- **Generated defaults**: `app_name` and `app_host` follow the `drydock-<random>` pattern; `session_secret` uses `${{ random(64) }}` and is passed to `DD_SESSION_SECRET` to sign session cookies consistently.
- **Required template inputs**: `admin_username` must be non-empty without colons, leading or trailing spaces, or line breaks. `admin_password` must be non-empty and contain no colon characters because Drydock's HTTP Basic parser reads only the first two colon-separated fields. Both inputs have no default value.
- **Administrator bootstrap**: the `init-auth` container runs on every Pod start and rewrites `/store/.drydock-admin.hash` from the deployment inputs using mode `0600`. Drydock stores the argon2id hash and reads it through `DD_AUTH_BASIC_ADMIN_HASH__FILE`. There is no first-user signup flow and no preset default password.
- **Runtime environment**: `DD_AUTH_BASIC_ADMIN_USER` supplies the administrator username, `DD_AUTH_BASIC_ADMIN_HASH__FILE=/store/.drydock-admin.hash` supplies the hash, `DD_SESSION_SECRET` signs sessions, `DD_LOCAL_WATCHER=false` disables the implicit local Docker watcher, and `DD_SERVER_TRUSTPROXY=1` trusts one Sealos Ingress hop for forwarded protocols, client IPs, CSRF origin checks, and streaming upgrades.
- **Public and internal URLs**: the public entry is `https://<app_host>.<Sealos domain>`, generated from `app_host` and the Sealos domain and written to the App entry. The container listens on `3000/tcp`, the Service exposes port `80` internally, and the root Ingress terminates TLS and forwards HTTP traffic.
- **Persistence and restart behavior**: `/store` stores `dd.sqlite`, `/store/.drydock-admin.hash`, and SBOM documents under `/store/sbom`. On a fresh volume, Drydock creates and migrates the SQLite schema on startup. Live validation replaced the Pod, observed startup reopening the existing store without re-running schema migrations, and confirmed that signing in again with the deployment credentials succeeded.
- **Health probes**: startup, readiness, and liveness probes call `GET /health` on port `3000`. Startup checks every 5 seconds with 60 failures allowed, readiness every 10 seconds with 6 failures allowed, and liveness every 30 seconds with 3 failures allowed. Live validation confirmed `/health` returns HTTP `200`.
- **Security context**: the Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, disabled privilege escalation, and all Linux capabilities dropped. Both the init container and main container use the restricted security context.
- **Authentication and API protection**: protected UI and API routes require a signed-in Basic administrator session or a scoped API key. Live validation confirmed the Auth page lists `admin` as `BASIC` and `ACTIVE`, authenticated `/api/v1/containers`, `/api/v1/watchers`, and `/api/v1/config` return HTTP `200`, and anonymous `/api/v1/containers` returns HTTP `401`.
- **Reverse proxy and streaming**: `DD_SERVER_TRUSTPROXY=1` keeps POST/PUT/DELETE CSRF origin checks aligned with the public HTTPS URL and preserves real client IP handling. The Ingress provides 300-second read and send timeouts, and Drydock's SSE implementation sends `X-Accel-Buffering: no` and flushes headers for live updates. Preserve `Host` and `X-Forwarded-Proto` if another proxy is placed before Sealos Ingress.
- **Remote host integration**: `DD_LOCAL_WATCHER=false` leaves the controller ready for remote Docker hosts. Portwing edge agents dial out to `wss://<app-host>.<Sealos domain>/api/v1/portwing/ws` with the compatibility alias `/api/portwing/ws`; register their Ed25519 public keys through `POST /api/v1/portwing/keys` or preload them through `DD_PORTWING_AUTHORIZED_KEYS`. Standard Drydock agents and remote Docker watchers can also be added through upstream `DD_AGENT_*` and `DD_WATCHER_*` settings.
- **Store maintenance and upgrades**: Drydock v1.8 writes consistent `dd.sqlite.pre-migration-v<version>-<timestamp>` snapshots before applying schema migrations to an existing database and refuses to open a database migrated by a newer build. Back up `/store` while the workload is stopped, or use `sqlite3 /store/dd.sqlite ".backup /path/out.sqlite"` for a consistent live database copy.
- **Startup permission message**: on Sealos block storage, the main container logs one non-fatal warning that it cannot tighten permissions on `/store` because it runs as UID `1000`. Drydock continues without enforced directory permissions, the `init-auth` container writes the hash successfully, and SQLite reads and writes work normally.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drydock main container | 100m | 1 | 25Mi | 256Mi | 1Gi at `/store` |
| `init-auth` init container | 50m | 500m | 12Mi | 128Mi | Shared `/store` volume |

Live Sealos validation on 2026-12-16 exercised cold startup, browser sign-in, Dashboard, Containers, Hosts, Watchers, General, Auth, Agents, sign-out, re-login, Pod replacement, and API checks. The `500m / 256Mi` profile completed cold startup and authenticated pages but recorded `42/348` (`12.1%`) throttled CFS periods over 60 seconds, above the 10% acceptance limit. The final `1` CPU and `256Mi` memory limits with `100m / 25Mi` requests reached Ready in about 3 seconds, recorded `1/12` (`8.3%`) throttled periods during cold start and `7/453` (`1.55%`) across cold startup, three login and API rounds, and a 60-second stability window, with `0` throttled periods during the final stability window. CPU peaked at `0.405` cores, cgroup memory reached `140.9Mi` during argon2id login verification, and restarts and OOM kills remained at `0`. A `128Mi` memory limit was OOMKilled during Basic authentication and returned HTTP `503`, confirming `256Mi` as the tested minimum memory tier. The `init-auth` init container completed cold runs successfully in about one second at its lowest ladder tier of `50m / 12Mi` requests and `500m / 128Mi` limits.

## Why Deploy Drydock on Sealos?

- **One-click complete controller stack**: create the StatefulSet, credential bootstrap init container, ConfigMap, Service, TLS Ingress, App entry, and persistent volume from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate for the dashboard, API, Portwing WebSocket endpoint, and remote agents.
- **Persistent self-hosted state**: keep the SQLite database, administrator hash, API keys, settings, audit history, approvals, and notification history on Kubernetes persistent storage.
- **Kubernetes foundation**: inspect the StatefulSet, Pod, PVC, Service, Ingress, and ConfigMap in Sealos Canvas and manage the workload with Kubernetes primitives.
- **Pay-as-you-go resources**: start with the validated `100m / 25Mi` requests and `1 / 256Mi` limits, then adjust CPU, memory, and storage through resource cards as fleet size grows.
- **Canvas and AI dialog**: review workload health, logs, resource consumption, and storage usage from the Sealos workspace and use the AI dialog for operations guidance.
- **Security-focused defaults**: run as non-root with dropped capabilities, seccomp, disabled ServiceAccount tokens, required Argon2id administrator credentials, TLS termination, and proxy trust limited to one hop.
- **Remote Docker operations**: use Portwing edge agents for dial-out connectivity from NATed or firewalled Docker hosts, and aggregate their inventory, failures, and update workflows in one place.

## Deployment Guide

1. Open the [Drydock template](https://sealos.io/products/app-store/drydock) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or supply valid alternatives. Enter a non-empty `admin_username` without colons, leading or trailing spaces, or line breaks, and enter an `admin_password` without colons. Submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Service, Ingress, and container logs.
4. Wait for the Pod to report `1/1 Running`, the `vn-store` PVC to report `Bound`, the `init-auth` init container to complete, and restarts to remain at zero.
5. Open `https://<app-host>.<Sealos domain>` and sign in with the `admin_username` and `admin_password` supplied during deployment.
6. Confirm the Dashboard loads with `0` containers and the built-in public registries, then open **General** and verify version `1.8.1`, build `1.8.1-rc.1`, port `3000`, `TRUST PROXY` enabled, and the `/store/dd.sqlite` store path.
7. Open **Auth** and confirm the administrator appears as `BASIC` and `ACTIVE`. Open **Settings → API Keys** to create scoped tokens for automation if needed.
8. Because the Sealos template runs controller mode, connect at least one remote Docker host before expecting updates: deploy a Portwing edge agent that points at `wss://<app-host>.<Sealos domain>/api/v1/portwing/ws`, register its Ed25519 public key, and confirm it appears under **Agents** and **Hosts**. Alternatively, configure upstream `DD_AGENT_*` or `DD_WATCHER_*` settings for standard agents or remote Docker APIs.
9. Configure registries under **Registries**, notification channels under **Notifications**, and Docker or Compose update actions under **Triggers**. Use the upstream **Try the live demo** or a non-production Docker host for exploratory testing.
10. Sign out and sign back in to confirm the saved credentials, then review **System Logs**, **Audit**, container logs, resource cards, and PVC usage in Canvas before relying on the deployment for production updates.

## Login and First Access

The public entry is `https://<app-host>.<Sealos domain>`. Authentication is required on fresh deployments. The administrator username and password come from the required `admin_username` and `admin_password` deployment inputs, and the template sets them before the main container starts. No default administrator password is preseeded, and Drydock has no first-user registration flow.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>`. Unauthenticated requests redirect to `/login`.
2. Enter the exact `admin_username` and `admin_password` from the Sealos deployment form. Both values must be non-empty; neither may contain a colon, and the username may not have leading or trailing spaces or line breaks.
3. Click **Sign in** and wait for argon2id verification to complete. The browser lands on the **Dashboard**.
4. Open **General** to confirm version `1.8.1`, build `1.8.1-rc.1`, port `3000`, `TRUST PROXY` enabled, and the store path `/store/dd.sqlite`.
5. Open **Auth** to confirm the `admin` principal is listed as `BASIC` and `ACTIVE`. Optionally leave **Remember me** enabled at sign-in for a 30-day browser session.
6. Configure remote Docker hosts, registries, notification channels, update triggers, and API keys. The default unauthenticated container count is `0`, which reflects the empty controller inventory before hosts are connected.
7. Use the user menu to **Sign out**, then sign back in. Live validation confirmed logout returns to `/login` and the saved credentials sign in successfully again.

Drydock applies login lockout controls by default: five failed attempts for an account or twenty-five for an IP address within a fifteen-minute window trigger a fifteen-minute lockout. Use scoped API keys for integrations so stale passwords do not lock out the interactive administrator account. To change or recover credentials, update the deployment with a new `admin_username` and `admin_password`; the `init-auth` init container regenerates `/store/.drydock-admin.hash` on the next Pod start while preserving the existing `/store` data. For a complete recovery on a locked instance, recreate the Drydock deployment with the chosen inputs and restore the existing `/store` volume if the previous state is needed.

## Using Drydock

- **Dashboard**: review container totals, available updates, security issues, registry count, resource usage, host status, update breakdown, approvals, and recent operational state.
- **Containers and Security**: inspect discovered containers, update kinds, tags, update policy labels, vulnerability findings, SBOMs, backups, and available actions. With controller mode and no connected host, the list stays empty until an agent reports inventory.
- **Hosts and Agents**: view local watchers, connected agents, agent status, container counts, operating system, version, and last-seen time. Portwing edge agents connect over authenticated WebSocket and require a registered Ed25519 public key.
- **Watchers and Registries**: inspect watcher schedule and status and configure public, private, cloud, or self-hosted registries. Supported registry integrations include Docker Hub, GHCR, ECR, ACR, GCR, GAR, GitLab, Quay, Harbor, Artifactory, Nexus, Gitea, Forgejo, Codeberg, and additional cloud providers.
- **Notifications and Triggers**: configure notification providers such as Slack, Discord, Telegram, Teams, SMTP, MQTT, ntfy, Apprise, HTTP, Gotify, Matrix, Mattermost, Pushover, Rocket.Chat, Google Chat, IFTTT, and Kafka, and define Docker, Docker Compose, Portainer, or Command actions with update policies and approval gates.
- **General and API keys**: inspect application build details, update mode, store status, webhook API settings, network behavior, and create scoped API keys for CI/CD or automation.
- **Auth and system logs**: verify the Basic administrator lifecycle and inspect application events, audit records, and notification outbox entries from the UI.
- **Portwing edge connectivity**: on a remote Docker host, run Portwing with `DRYDOCK_URL=https://<app-host>.<Sealos domain>`, a persistent Ed25519 private key, and an agent name. Register the matching public key with `POST /api/v1/portwing/keys` after signing in to Drydock, or preload authorized keys through `DD_PORTWING_AUTHORIZED_KEYS`.
- **API and health diagnostics**: `GET /health` returns HTTP `200`; anonymous `GET /api/v1/containers` returns HTTP `401`; a nonexistent static asset returns HTTP `404`; authenticated calls to `/api/v1/containers`, `/api/v1/watchers`, `/api/v1/config`, and `/api/v1/auth/status` return HTTP `200`. Use scoped API keys for external automation.
- **Backups and rollback**: Drydock records pre-update image metadata and supports manual rollback from the container detail page or `/api/v1/containers/:id/rollback`, with optional automatic rollback after health-check failure. For controller-state backup, stop the workload and copy `/store`, or use SQLite's `.backup` command for a consistent live database copy.

## Scaling

Keep the Drydock StatefulSet at one replica. The template fixes the Launchpad minimum and maximum replica annotations to `1`, mounts one ReadWriteOnce `/store` volume, and stores controller state in one SQLite database. Multiple replicas would contend for the same volume and create inconsistent controller state. Scale horizontally by connecting additional remote Docker hosts through agents while keeping one Drydock controller.

Scale vertically through the StatefulSet resource card. The validated starting profile is `100m / 25Mi` requests and `1 / 256Mi` limits. A `500m` CPU limit recorded `12.1%` throttled CFS periods, and a `128Mi` memory limit OOMKilled the container during login, so keep at least `1` CPU and `256Mi` memory for this baseline. Raise CPU and memory when you add large container fleets, frequent registry scans, or heavier API traffic, keeping requests aligned with the next Sealos resource ladder tier. After each change, perform a fresh rollout and verify cold start, login, representative API calls, logs, OOM events, and CFS throttling over at least 60 seconds.

Expand the 1Gi `vn-store` claim as SQLite history, API keys, audit entries, approval records, SBOM documents, and icon cache usage grow. Use a storage class that supports volume expansion, or scale the StatefulSet down, provision a larger replacement claim, restore `/store`, and scale back to one replica. Keep backups before size or schema changes.

## Troubleshooting

### Sign-in returns `401`, credentials are rejected, or the account is locked

Confirm that the browser form or API request uses the exact `admin_username` and `admin_password` entered at deployment. Drydock Basic authentication rejects usernames or passwords containing colons, and the template's `init-auth` container rejects those values before writing the hash. Check the init container and main container logs:

```bash
kubectl logs -n <namespace> <app-pod> -c init-auth
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl get pod -n <namespace> <app-pod> -o jsonpath='{.status.initContainerStatuses[0].state}'
```

If the credentials are valid and sign-in still fails, check whether repeated attempts triggered the default lockout (`5` per account or `25` per IP in a `15`-minute window, with a `15`-minute duration). Wait for the lockout window or change the deployment inputs and restart the Pod so `init-auth` writes a new hash. Verify the main container reads `DD_AUTH_BASIC_ADMIN_HASH__FILE=/store/.drydock-admin.hash` and that `/store` is mounted and writable.

### Pages return `403 CSRF validation failed` or live updates and logs disconnect

Drydock runs behind Sealos Ingress over HTTPS, and the template sets `DD_SERVER_TRUSTPROXY=1` so forwarded protocol and host headers match the browser origin. Confirm the StatefulSet still contains `DD_SERVER_TRUSTPROXY=1`, the Ingress routes to the correct Service, and any additional proxy preserves `Host` and `X-Forwarded-Proto`:

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl get statefulset <app-name> -n <namespace> -o jsonpath='{.spec.template.spec.containers[0].env}'
curl -i 'https://<app-host>.<Sealos domain>/health'
```

The Ingress uses 300-second read and send timeouts, and Drydock's SSE responses include `X-Accel-Buffering: no`. After upgrading Drydock, hard-refresh the browser or clear stale site data if the dashboard loads as a blank page. Avoid caching HTML responses in front of Drydock.

### Dashboard shows `0` containers or the Pod is Running while routes return `502` or `503`

This template runs in pure controller mode with `DD_LOCAL_WATCHER=false` because the Pod has no Docker socket. An empty Containers page is expected until a Portwing edge agent or standard agent reports inventory. Verify `/health`, Pod readiness, Service endpoints, and logs:

```bash
kubectl get pod,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -s -o /dev/null -w '%{http_code}\n' 'https://<app-host>.<Sealos domain>/health'
```

`/health` returning `200` confirms the controller is alive. A `502` or `503` usually indicates the Pod is still starting, a probe failed, or the Service selector does not match. If the UI loads with zero hosts, connect or troubleshoot an agent; local Docker discovery stays disabled in this controller configuration. A missing static asset returns `404` by design.

### OOMKilled, CPU throttling, or slow cold starts

Live validation found that `128Mi` memory was OOMKilled during argon2id login verification and that `500m` CPU exceeded the 10% CFS throttling threshold. Keep the validated `100m / 25Mi` requests and `1 / 256Mi` limits as the starting profile. Inspect current consumption, termination reasons, and CFS counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

After raising CPU or memory, run a fresh rollout and repeat login, representative API actions, and a 60-second stability check. The main container logs one startup warning about tightening `/store` permissions because it runs as non-root UID `1000`; writes to `/store` and SQLite operation remain functional. Investigate repeated permission errors or disk-full errors against the PVC instead.

### Persistent data, SQLite backups, or upgrades fail

Confirm the `vn-store` PVC is `Bound` and that `/store/dd.sqlite` exists:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /store
```

Stop the StatefulSet before copying the complete `/store` directory for a backup that includes SBOM documents. For a consistent live SQLite backup, run `sqlite3 /store/dd.sqlite ".backup /store/backup.sqlite"` inside the container or copy while the Pod is stopped; avoid a plain copy during active writes. Before migrations on an existing database, Drydock writes a `dd.sqlite.pre-migration-v<version>-<timestamp>` snapshot and keeps the newest three. A downgrade requires restoring the pre-upgrade snapshot or the complete `/store` backup; the older build refuses to open a database migrated by a newer schema.

### Remote agents or Portwing connections do not appear in Hosts or Agents

Verify that the remote agent has outbound network access to `https://<app-host>.<Sealos domain>` and that the WebSocket path `wss://<app-host>.<Sealos domain>/api/v1/portwing/ws` reaches the Ingress. For Portwing, confirm the agent uses the private key matching the Ed25519 public key registered at `POST /api/v1/portwing/keys`, and that both sides use the same agent name and URL scheme. For standard Drydock agents, verify `DD_AGENT_<NAME>_HOST` and `DD_AGENT_<NAME>_SECRET` match the agent's `DD_AGENT_SECRET`; plain HTTP agent secrets require `DD_AGENT_ALLOW_INSECURE_SECRET=true` and should be limited to trusted private networks.

Inspect controller and agent logs for handshake errors:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'agent|portwing|handshake|websocket|error'
```

Use HTTPS or TLS for agent traffic, register Portwing keys through an authenticated session or scoped API key, and confirm the Agents page shows a recent last-seen timestamp after connection.

### Getting Help

- [Drydock quick start](https://getdrydock.com/docs/quickstart)
- [Drydock agents guide](https://getdrydock.com/docs/configuration/agents)
- [Drydock authentication configuration](https://getdrydock.com/docs/configuration/authentications/basic)
- [Drydock storage guide](https://getdrydock.com/docs/configuration/storage)
- [Drydock GitHub Issues](https://github.com/CodesWhat/drydock/issues)
- [Portwing repository](https://github.com/CodesWhat/portwing)
- [Sealos documentation](https://sealos.io/docs)

## License

Drydock is released under the [MIT License](https://github.com/CodesWhat/drydock/blob/v1.8.1/LICENSE). Review the upstream license and third-party notices before copying, modifying, or redistributing the application.
