# Deploy and Host OpenSEO on Sealos

OpenSEO is an open-source SEO workbench for keyword research, domain and backlink analysis, rank tracking, site audits, and AI visibility research. This Sealos template runs OpenSEO v0.1.35 in a single StatefulSet with Nginx, the celld runtime, a crawl gateway, bootstrap initialization, and a bundled RustFS object store on four 1Gi persistent volumes.

![OpenSEO website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-seo/website-screenshot.webp)

## About Hosting OpenSEO

OpenSEO gives an individual or team a private workspace for planning and monitoring organic search. Users create projects, research keywords and competitors, inspect backlinks, audit websites, track rankings, and review AI visibility data from one interface. The standalone edition uses email and password accounts: the first visitor creates the administrator account, and teammates join through invitation links.

This template deploys the official multi-component standalone bundle from OpenSEO v0.1.35. A single StatefulSet runs the browser entry and proxy (`web`), the celld application runtime, the outbound `crawl-gateway`, the one-time initialization container (`bootstrap`), and the `storage` sidecar running RustFS. A `prepare` init container generates runtime configuration and the Nginx site file. Four 1Gi ReadWriteOnce volumes keep application data, generated secrets, Nginx configuration, and RustFS objects inside the Pod's storage lifecycle.

The optional `dataforseo_api_key` input enables keyword, domain, backlink, rank, and site-audit data workflows. The optional `openrouter_api_key` input enables SAM assistant and AI visibility features. With both inputs left empty, OpenSEO still starts, authenticates users, creates projects, and exposes its workspace; provider-backed SEO and AI data remain unavailable until the corresponding credentials are supplied.

## Common Use Cases

- **Private SEO workspace**: keep projects, saved keywords, audits, reports, and account data in a self-hosted deployment.
- **Keyword and competitor research**: seed keyword ideas from DataForSEO and review domain visibility, backlinks, and search results inside one project.
- **Site health monitoring**: crawl a website for broken links, missing titles, canonical issues, indexability problems, and thin content.
- **AI visibility tracking**: use OpenRouter-backed workflows to research prompts, track mentions, and compare model answers.
- **Team collaboration**: invite teammates into the workspace and manage shared projects without external email delivery.
- **Self-hosted operational data**: retain runtime state, configuration secrets, and objects on Kubernetes persistent volumes under your control.

## Dependencies for OpenSEO Hosting

This template provisions one StatefulSet with a `prepare` init container and five service containers, one ClusterIP Service, a TLS Ingress on `/`, a Sealos App entry, a generated runtime ConfigMap, and four 1Gi ReadWriteOnce volume claims. The official standalone bundle uses digest-pinned OpenSEO, Nginx, and RustFS images. No external database, Redis, or object-storage bucket is required.

Public HTTPS is supplied by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. All internal connections use pod-local host aliases: Nginx forwards requests to `runtime:8080`, the runtime reaches `crawl-gateway:8090`, and celld stores state in `http://storage:9000`. The runtime requires a Linux kernel with 4 KiB memory pages. DataForSEO and OpenRouter access is optional and uses outbound HTTPS from the cluster.

### Deployment Dependencies

- [OpenSEO website](https://openseo.so/) - Official product website and feature overview
- [OpenSEO GitHub repository](https://github.com/every-app/open-seo) - Source code, releases, and issue tracker
- [OpenSEO Docker self-hosting guide](https://github.com/every-app/open-seo/blob/v0.1.35/docs/SELF_HOSTING_DOCKER.md) - Accounts, providers, storage, backups, HTTPS, and troubleshooting for the standalone edition
- [Official standalone Docker Compose file](https://github.com/every-app/open-seo/blob/v0.1.35/deploy/standalone/compose.yaml) - Runtime bundle topology, images, volumes, and environment contract used by this template
- [DataForSEO API key guide](https://github.com/every-app/open-seo/blob/v0.1.35/docs/DATAFORSEO_API_KEY.md) - How to prepare the base64 `login:password` credential
- [OpenSEO GitHub issues](https://github.com/every-app/open-seo/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, persistent storage, Canvas, and Kubernetes guides

## Implementation Details

**Architecture Components:**

- **OpenSEO StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad replica bounds fixed to `1`. The Pod disables ServiceAccount token mounting, uses `fsGroup: 1000`, enables `RuntimeDefault` seccomp, and maps `runtime`, `crawl-gateway`, and `storage` to `127.0.0.1` through `hostAliases` so all bundled services communicate locally.
- **`prepare` init container**: runs `node /opt/standalone/configure.mjs` and installs the generated Nginx configuration at `/web-config/default.conf`. On first start it creates `/config/secrets.json` with random authentication, operator, and crawl-gateway secrets, copies the application bundle to `/config/app`, writes the provider settings into `wrangler.json`, and prepares the public `BETTER_AUTH_URL`.
- **`web` container**: runs Nginx on port `80`, serves the browser entry through the Service, and forwards requests to `runtime:8080` and `crawl-gateway:8090` using the generated Nginx configuration. It mounts the generated Nginx configuration volume read-only and uses `GET /api/health` for startup, readiness, and liveness checks.
- **OpenSEO runtime container (`${{ defaults.app_name }}`)**: runs the digest-pinned OpenSEO image with `celld` on `0.0.0.0:8080` and its internal listener on `127.0.0.1:8081`. Its startup script checks for a 4 KiB page kernel, creates the configured `openseo` bucket in RustFS, and executes celld. It mounts `/data` read-write and `/config` read-only.
- **`crawl-gateway` container**: runs `node /opt/standalone/crawl-gateway.mjs` on port `8090` to route outbound site crawls away from private network addresses. It mounts `/config` read-only and uses TCP probes on port `8090`.
- **`bootstrap` container**: runs `/opt/standalone/bootstrap-start.sh`, which clears `/config/initialized`, executes `/opt/standalone/init.sh`, creates `/config/initialized`, and keeps the container running. The init script waits for RustFS, deploys `/config/app` through celld, reloads the runtime, and applies database migrations. Startup, readiness, and liveness probes check for `/config/initialized`.
- **`storage` RustFS container**: runs the digest-pinned RustFS image on port `9000`, stores celld state on `/storage`, and exposes `GET /health` for probes. RustFS provides conditional object writes required by celld and uses generated S3-compatible credentials.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` and forwarding to the `web` container's `http` port.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, forwards `/` to the application Service, accepts request bodies up to `32m`, sets 64k client and proxy buffers, disables proxy buffering, configures 300-second read and send timeouts, and caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent volumes**: `vn-data` (1Gi at `/data`), `vn-config` (1Gi at `/config`), `vn-webvn-config` (1Gi at `/web-config`), and `vn-storage` (1Gi at `/storage`), all ReadWriteOnce. `vn-config` retains generated secrets and application configuration, `vn-webvn-config` retains the generated Nginx config, `vn-data` provides the runtime data mount, and `vn-storage` holds RustFS objects and celld database state.

**Configuration:**

- **Images**: OpenSEO standalone `ghcr.io/every-app/open-seo-standalone:v0.1.35@sha256:eba428cc96229b00108b6350076e9a4758052d67571d6dd103dff143e12278af`; Nginx `nginx:1.30-alpine@sha256:caf4e1e032a20f9c3c5e28fc7f25ffd768ad8677b4975c54193075997b3a97e3`; RustFS `rustfs/rustfs:1.0.3@sha256:9ca9559533b537d10482fe923288b676ad08f92a7069d9a17327fbae3cab688b`.
- **Generated defaults**: `app_name` and `app_host` use the `open-seo-<random>` pattern. `openseo_storage_access_key` defaults to `openseo`, and `openseo_storage_secret_key` generates a random 64-character value shared by the celld runtime and RustFS.
- **Template inputs**:

  | Input | Required | Default | Purpose |
  | --- | --- | --- | --- |
  | `dataforseo_api_key` | No | Empty | Base64-encoded `login:password` credential for keyword, rank, backlink, domain, and site-audit data |
  | `openrouter_api_key` | No | Empty | OpenRouter API key for SAM assistant and AI visibility features |

- **Public and internal URLs**: `BETTER_AUTH_URL` receives `https://<app_host>.<Sealos domain>`. Inside the Pod, Nginx forwards to `http://runtime:8080`, celld reaches `http://crawl-gateway:8090`, and the object store endpoint is `http://storage:9000` with bucket `openseo` and region `us-east-1`.
- **Runtime settings**: `AUTH_MODE=password`, `OPENSEO_TELEMETRY_DISABLED=true`, `DO_NOT_TRACK=1`, `CELLD_MAX_RSS_MB=1536`, `CELLD_MAX_RESIDENT_CELLS=64`, `CELLD_V8_HEAP_LIMIT_MB=256`, `CELLD_MAX_REQUEST_BODY_BYTES=33554432`, and `RUST_LOG=warn,cell_console=info`. The template inherits the image's default timezone and does not set a separate `TZ` value.
- **Upload limits**: the Ingress permits request bodies up to `32m`, the runtime allows `33554432` bytes, and the bundled Nginx site configuration sets `client_max_body_size 20m`, so browser uploads through the public entry use the 20 MB application limit.
- **Persistence and first-boot behavior**: `vn-config` stores `/config/secrets.json`, the deployed `/config/app`, and `/config/initialized`; `vn-webvn-config` stores `/web-config/default.conf`; `vn-data` backs `/data`; and `vn-storage` backs the RustFS store at `/storage`. Each claim is 1Gi ReadWriteOnce. On every start, `prepare` refreshes configuration, `bootstrap` reloads the app and applies migrations, and the runtime waits for RustFS before starting celld.
- **Health probes**: `web` and the OpenSEO runtime use `GET /api/health`; `storage` uses `GET /health`; `crawl-gateway` uses TCP port `8090`; `bootstrap` checks `/config/initialized`. Startup probes run every 5 seconds with 40 to 120 failures allowed, readiness probes run every 10 seconds with 6 failures allowed, and liveness probes run every 30 seconds with 3 failures allowed.
- **Security context**: the Pod uses `fsGroup: 1000` and `RuntimeDefault` seccomp. `prepare`, the OpenSEO runtime, `crawl-gateway`, and `bootstrap` run as UID/GID `1000:1000`; RustFS runs as UID/GID `10001:1000`. These containers disable privilege escalation and drop all Linux capabilities. The Nginx container disables privilege escalation.
- **Account and provider behavior**: the first account created at `/sign-up` becomes the administrator, and later accounts join through invitation links. Invitations and password recovery use links and container commands because the standalone edition has no email delivery provider built in. DataForSEO and OpenRouter values are injected during `prepare` and `bootstrap`, then copied into the runtime configuration under `/config`.
- **Kernel requirement**: `init.sh` and the runtime startup script read `getconf PAGESIZE` and exit with an explicit message when the kernel page size exceeds 4096 bytes. Use nodes running a 4 KiB page kernel.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| `prepare` init container | 50m | 500m | 12Mi | 128Mi | None |
| `web` container | 100m | 1 | 12Mi | 128Mi | None |
| OpenSEO runtime container | 200m | 2 | 204Mi | 2048Mi | 1Gi ReadWriteOnce at `/data` |
| `crawl-gateway` container | 100m | 1 | 12Mi | 128Mi | None |
| `bootstrap` container | 100m | 1 | 12Mi | 128Mi | None |
| `storage` RustFS container | 200m | 2 | 51Mi | 512Mi | 1Gi ReadWriteOnce at `/storage` |

Two additional 1Gi ReadWriteOnce volumes support shared configuration: `vn-config` at `/config` and `vn-webvn-config` at `/web-config`. Live Sealos validation used the final resource profile for a 74-second stability window with zero OOM kills and zero restarts. The OpenSEO runtime peaked at about 478.5Mi memory with `6/544` (`1.1%`) throttled CFS periods, RustFS peaked at about 395.5Mi with `0/410` throttled periods, and the remaining containers stayed below 10% throttling. During tuning, RustFS at 128Mi and 256Mi was OOMKilled, so the final memory limit is 512Mi. A cold start at the final 2 CPU profile recorded `14/166` (`8.4%`) throttling for the runtime and `7/179` (`3.9%`) for RustFS.

## Why Deploy OpenSEO on Sealos?

- **One-click complete stack**: deploy the web proxy, celld runtime, crawl gateway, bootstrap container, RustFS store, Services, TLS Ingress, and volume claims from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate with 32m ingress limits, long upstream timeouts, disabled buffering, and static-asset caching prepared for OpenSEO.
- **Persistent self-hosted state**: retain generated secrets, configuration, runtime data, and RustFS objects across Pod replacement on Kubernetes volumes.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVCs, Service, Ingress, and logs from Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent storage through resource cards as projects and crawl workloads grow.
- **Security-focused defaults**: use digest-pinned images, generated secrets, non-root application containers, dropped capabilities, disabled privilege escalation, and masked ServiceAccount tokens.
- **Canvas and AI dialog**: review resource usage, container health, logs, and storage consumption from the Sealos workspace.
- **Rapid repeatable deployment**: recreate a complete private OpenSEO workspace with the same topology and verified resource profile.

## Deployment Guide

1. Open the [OpenSEO template](https://sealos.io/products/app-store/open-seo) and click **Deploy Now**.
2. Optionally provide `dataforseo_api_key` as the base64 encoding of `DataForSEO login:password`, and optionally provide `openrouter_api_key`. Keep the generated `app_name` and `app_host` values or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First-time image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, four PVCs, Service, Ingress, and container logs.
4. Wait for the Pod to report `5/5 Running` with the `prepare` init container completed, all four PVCs to report `Bound`, and every container to show zero restarts. Confirm `GET https://<app-host>.<Sealos domain>/api/health` returns HTTP `200` with `"status":"ok"`.
5. Open `https://<app-host>.<Sealos domain>/sign-up` and create the first account. That account becomes the administrator and opens a default project.
6. Rename the project in **Project settings**, then verify **Keyword Research**, **Domain Overview**, **Backlinks**, **Site Audit**, and **Settings**.
7. Invite teammates from **Team settings** by copying the invitation link. Use the administrator reset command if an existing account needs a new password.
8. Review container logs, resource cards, and PVC usage in Canvas before exposing the deployment to production traffic.

## Registration and First Login

The public entry is `https://<app-host>.<Sealos domain>`. This template creates no default username or password. The first account registered at `/sign-up` becomes the administrator, and registration closes after that account exists.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>/sign-up`. A fresh installation displays **Create the admin account** and explains that the first account becomes the administrator.
2. Enter an email address, a password of 8 to 128 characters, and the matching confirmation password, then click **Create account**.
3. OpenSEO signs the new administrator in and opens a default project at `/p/<project-id>`.
4. Use **Project settings** to rename the project, set its website, or choose its country and language.
5. Sign out from the account menu to verify the credentials. The sign-in page uses `/sign-in`, and successful sign-in returns to the requested project page.

To add teammates, open **Team settings**, create an invitation, and send the copied link to the teammate. The invitation recipient creates an account from that link and joins the workspace. No email delivery service is built into the standalone deployment, so the administrator shares invitation links directly.

To reset an existing account password, run the bundled admin command in the OpenSEO runtime container. The command reads the new password from standard input, signs the user out everywhere, and applies the new password:

```bash
read -r -s -p 'New password: ' NEW_PASSWORD; echo
printf '%s\n' "$NEW_PASSWORD" | kubectl exec -i -n <namespace> <app-pod> -c <app-name> -- \
  node /opt/standalone/admin.mjs reset-password you@example.com
unset NEW_PASSWORD
```

Use `node /opt/standalone/admin.mjs create-user you@example.com 'Your name'` with the same standard-input password pattern to create accounts outside the invitation flow. Password recovery for registration or invitation links uses these administrator actions.

## Using OpenSEO

- **Create and organize projects**: use the project switcher to move between websites. **Project settings** stores the project name, website, country, and language; live validation renamed a project and confirmed the change persisted after signing out and back in.
- **Run SEO research**: open **Keyword Research**, **Domain Overview**, or **Backlinks** and submit a keyword or domain. These workflows require a valid `dataforseo_api_key`; without it, the interface displays setup guidance.
- **Audit a website**: open **Site Audit**, enter the domain, choose the page limit, and start an audit. The crawl gateway keeps requests on public HTTP and HTTPS ports and blocks private addresses.
- **AI visibility and SAM**: open **AI Visibility**, **Prompt Research**, **Prompt Explorer**, or **Agent setup** to explore AI visibility workflows. Configure `openrouter_api_key` before using SAM or OpenRouter-backed features.
- **Manage projects and team access**: use **Project settings** and **Team settings** to configure workspace details, create invitation links, and administer members.
- **Monitor health and logs**: `GET /api/health` reports authentication mode, DataForSEO status, OpenRouter status, rendering status, and database status. With the optional keys empty, the overall response is still `status: ok` while DataForSEO appears as `warn` and AI status reports that OpenRouter is unset.
- **Verify routing and errors**: live validation confirmed the sign-up page, administrator login, project rename, Keyword Research, Domain Overview, Backlinks, Site Audit, Settings, logout and sign-in, and an expected HTTP `404` for a missing static asset. Startup logs include a brief database-health error while bootstrap applies migrations; after `OpenSEO initialized and ready.`, `/api/health` remained HTTP `200` and no recurring errors appeared.

## Scaling

Keep the OpenSEO StatefulSet at one replica. The deployment uses four ReadWriteOnce local volumes, one bundled RustFS instance, and celld state stored inside that Pod, so multiple application replicas cannot safely share the same persistent state. The Launchpad min/max replica annotations are fixed at `1` to match this topology.

Scale vertically through the container resource cards. The verified resource profile is: `prepare` `50m/12Mi` to `500m/128Mi`; `web` `100m/12Mi` to `1/128Mi`; the OpenSEO runtime `200m/204Mi` to `2/2048Mi`; `crawl-gateway` and `bootstrap` `100m/12Mi` to `1/128Mi`; and RustFS `200m/51Mi` to `2/512Mi`. Keep CPU and memory requests aligned with the Sealos resource ladder, and watch `kubectl top`, CFS throttling, OOM events, and restart counts after changing a tier.

As projects, saved keywords, audits, reports, and AI conversations grow, increase the `vn-storage` claim backing RustFS. Increase `vn-data` if runtime data grows, and expand `vn-config` or `vn-webvn-config` only when their stored files require more space. The storage class must support volume expansion, or you can create a larger replacement claim. Back up `/storage` and `/config` together before rescaling, upgrading, moving, or deleting the deployment.

## Troubleshooting

### Pod exits with a page-size error

OpenSEO's celld runtime requires 4 KiB memory pages. When the node uses larger pages, `init` and the runtime exit with a message referencing `getconf PAGESIZE` and the 4 KiB requirement.

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=100
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=100
kubectl exec -n <namespace> <app-pod> -c <app-name> -- getconf PAGESIZE
```

`getconf PAGESIZE` must return `4096`. Schedule the Pod on a node with a 4 KiB page kernel. On a Raspberry Pi 5, upstream documents switching to `kernel=kernel8.img` in `/boot/firmware/config.txt` and rebooting.

### Runtime or RustFS is OOMKilled or heavily throttled

RustFS was OOMKilled at both `128Mi` and `256Mi` during validation, and the OpenSEO runtime uses substantial memory during cold start and application work. Check container usage, termination reasons, and memory events:

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c storage --tail=200
```

Restore the verified limits: `2` CPU and `2048Mi` for the OpenSEO runtime, and `2` CPU and `512Mi` for RustFS. Also keep `CELLD_MAX_RSS_MB=1536`, `CELLD_V8_HEAP_LIMIT_MB=256`, and `CELLD_MAX_REQUEST_BODY_BYTES=33554432` when tuning memory.

### Bootstrap stays unready or `/api/health` fails

The `bootstrap` container waits for RustFS, deploys the application bundle, reloads the runtime, and applies migrations before writing `/config/initialized`. Check all container states, the four PVCs, and bootstrap logs:

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c prepare --tail=100
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=200
kubectl logs -n <namespace> <app-pod> -c storage --tail=100
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

The bootstrap log should reach `OpenSEO initialized and ready.` and `/config/initialized` should exist. A transient database-health error can appear in runtime logs while migrations are still running; confirm that `/api/health` returns HTTP `200` with `"status":"ok"` after bootstrap finishes. Verify that all four PVCs are `Bound` and that RustFS reports ready.

### SEO data features remain unavailable

The health response reports `dataforseo` as `warn` when `dataforseo_api_key` is empty, and the UI displays setup guidance on data pages. Configure the value as base64-encoded `DataForSEO login:password` from the deployment inputs, then redeploy or restart the StatefulSet so `prepare` and `bootstrap` refresh `/config/app`. The dashboard API key is distinct from the required `login:password` value.

If SAM or AI visibility features are unavailable, configure `openrouter_api_key` and redeploy or restart the StatefulSet. Check the health response and runtime logs:

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/health
kubectl logs -n <namespace> <app-pod> -c prepare --tail=100
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'dataforseo|openrouter|ai|error'
```

### Sign-up is closed or a user password needs resetting

Registration closes after the first administrator account exists. Create invitations in **Team settings** and share the copied link directly because the standalone edition has no email provider. For an existing account, run `node /opt/standalone/admin.mjs reset-password you@example.com` in the OpenSEO runtime container and provide the new password on standard input. The reset signs that account out of all sessions.

### State disappears after a redeploy

Confirm that the four application PVCs remain `Bound` and are mounted into the Pod:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data /config
kubectl exec -n <namespace> <app-pod> -c storage -- ls -la /storage
```

`vn-storage` holds RustFS state, `vn-config` holds generated secrets and configuration, `vn-data` backs `/data`, and `vn-webvn-config` holds the generated Nginx site configuration. Deleting the Instance removes all four claims. Back up the volumes before upgrades, redeployments, or namespace changes, and restore the storage and configuration volumes together to keep credentials and data aligned.

### Getting help

- [OpenSEO Docker self-hosting guide](https://github.com/every-app/open-seo/blob/v0.1.35/docs/SELF_HOSTING_DOCKER.md)
- [OpenSEO GitHub repository](https://github.com/every-app/open-seo)
- [OpenSEO GitHub issues](https://github.com/every-app/open-seo/issues)
- [DataForSEO API key guide](https://github.com/every-app/open-seo/blob/v0.1.35/docs/DATAFORSEO_API_KEY.md)
- [Sealos documentation](https://sealos.io/docs)

## License

OpenSEO is licensed under the [MIT License](https://github.com/every-app/open-seo/blob/v0.1.35/LICENSE). Review the upstream license and notices before modifying or redistributing the application.
