# Deploy and Host Hatchdoor on Sealos

Hatchdoor is a self-hosted Markdown vault server that gives you a browser workspace for folders of notes and exposes the same vaults to AI agents through an embedded MCP interface. This Sealos template runs the official pinned `v2.10.3` image as one StatefulSet with a preloaded Nomic embedding model, persistent storage for vaults, cache, state, and models, and a required `web_bearer_token` input.

![Hatchdoor official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hatchdoor/website-screenshot.webp)

## About Hosting Hatchdoor

The deployment creates one single-replica Hatchdoor StatefulSet, one `prepare-model` init container, one ConfigMap that holds the model-preload script, four `1Gi` ReadWriteOnce claims, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The distroless application listens on port `42824`, serves the web UI and HTTP API, and stores its durable Markdown vaults under `/data/vault`. The official Compose file is the runtime source for the port, paths, mounts, and graceful shutdown behavior.

The `prepare-model` init container is part of the hosting contract for this template. Hatchdoor images do not include model weights, and the official `hf-mirror.com` CDN returned a 308 redirect that the image's Hugging Face client could not use with its Range requests. The init container downloads the five Nomic Embed Text v1.5 files at the pinned revision from `hf-mirror.com`, verifies each SHA-256 digest, and writes the local model selection receipt before the application starts. On a cold volume this preload took about 76 seconds to 3 minutes; later Pods reused the cache and loaded the model in about 1.6 to 2.3 seconds. The Pod therefore needs outbound HTTPS access to `hf-mirror.com` for the first start.

Live validation on Sealos confirmed `/health`, `/ready`, and `/` returning HTTP `200`, protected APIs returning HTTP `401` without the bearer token and `200` with it, Vault creation, Markdown note creation and reading, keyword search, semantic search, and data persistence after a Pod restart. Browser checks covered the unlock dialog, Vault explorer, note body, search dialog, and Settings. The final `1 / 2048Mi` profile recorded a `0.2738`-core CPU peak, `859.82Mi` memory peak, zero restarts, and zero OOM kills across a 65-second sampling window.

## Common Use Cases

- **Personal Markdown knowledge base**: Browse, search, and edit a local Obsidian-style vault from a browser on desktop or mobile.
- **Shared team documentation vault**: Give a small trusted team one HTTPS workspace for Markdown notes, attachments, backlinks, and graphs.
- **AI-agent knowledge access**: Connect an MCP client to a vault-scoped server for search, reading, and controlled note writes.
- **Research and reading notes**: Combine keyword search with a local semantic index for a growing collection of technical notes.
- **Self-hosted Git-backed notes**: Keep Markdown as the source of truth, use optional Git sync per vault, and retain SQLite as a rebuildable read model.

## Dependencies for Hatchdoor Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `1` CPU and `2048Mi` memory limits for the application.
- Four `1Gi` ReadWriteOnce volumes on the `openebs-backup` StorageClass for `/data/vault`, `/data/cache`, `/data/state`, and `/models`.
- Outbound HTTPS from the Pod to `hf-mirror.com` during first-time model preload; the image and model hashes are pinned in the template.
- A required `web_bearer_token` input of at least 32 characters, treated as a secret and shared only with intended users.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination.
- A service account bound to UID/GID `65532` in the container, with write access to the four mounted claims.
- A modern browser for the web UI, or an MCP client for agent access if you enable MCP in Settings after deployment.
- Optional Git credentials or a Git remote if you enable per-vault versioning and two-way sync; those are runtime Vault settings, not template inputs.

### Deployment Dependencies

- [Hatchdoor official website](https://hatchdoor.battercloud.cc) - Public read-only demo, product interface, and usage reference.
- [Hatchdoor official documentation](https://docs-hatchdoor.battercloud.cc) - User guides, configuration reference, MCP setup, Git sync, and troubleshooting.
- [Hatchdoor GitHub repository](https://github.com/BatterWorks/Hatchdoor) - Source code, release history, issues, and project documentation.
- [Hatchdoor v2.10.3 README](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/README.md) - Feature overview, Docker quick start, configuration, MCP access, security notes, and project scope.
- [Official Docker Compose file](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/docker-compose.yml) - Single-service topology, port `42824`, `/data/vault`, `/data/cache`, `/data/state`, and `/models` mounts, healthcheck, and graceful shutdown contract.
- [Official Dockerfile](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/Dockerfile) - Rootless distroless runtime, `nonroot` user, port `42824`, healthcheck binary, and pinned image build contract.
- [Hatchdoor v2.10.3 release](https://github.com/BatterWorks/Hatchdoor/releases/tag/v2.10.3) - Release notes and version history.
- [Hatchdoor GitHub issues](https://github.com/BatterWorks/Hatchdoor/issues) - Upstream bug reports and support requests.
- [AGPL-3.0 license](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/LICENSE) - Upstream license terms.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/hatchdoor`)**: Defines English and Chinese metadata, the official website, GitHub repository, icon, screenshot, `tool` and `ai` categories, generated `app_name` and `app_host`, and the required `web_bearer_token` input.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations fixed at `1`, a stable StatefulSet identity, and one main container named after the generated application name.
- **Model-preload ConfigMap (`${{ defaults.app_name }}`)**: Stores the `prepare-model` shell script that downloads the five Nomic Embed Text v1.5 files at revision `e9b6763023c676ca8431644204f50c2b100d9aab` from `https://hf-mirror.com`, verifies their SHA-256 digests, and writes `/models/selection.json` with `{"selected":"nomic"}`.
- **Init container (`prepare-model`)**: Runs the pinned Alpine image `public.ecr.aws/docker/library/alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659` as UID/GID `65532`, mounts the ConfigMap script and `/models` claim, and preloads the fixed Nomic model before the main container starts.
- **Application container (`${{ defaults.app_name }}`)**: Runs the pinned `docker.io/battermanz/hatchdoor:2.10.3@sha256:3d896064c64032ab79b0a64732b3894ab6705f67af8d6b2b08138c181647e110` image as UID/GID `65532`, listens on `42824/tcp`, and mounts all four persistent claims.
- **Persistent volume claims (`vn-datavn-vault`, `vn-datavn-cache`, `vn-datavn-state`, `vn-models`)**: Four `volumeClaimTemplates` entries request `1Gi` ReadWriteOnce from `openebs-backup` and mount at `/data/vault`, `/data/cache`, `/data/state`, and `/models`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `42824`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with managed TLS, HTTPS redirect, a `32m` request body limit, `64k` header/proxy buffering, 300-second read and send timeouts, and 30-day caching for scripts, styles, GIFs, JPEGs, and PNGs.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links the generated HTTPS address and GitHub-hosted `logo.svg` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet, one main container, one init container, one ConfigMap, four PVCs, one Service, one Ingress, and one App entry. The template creates no Secret, Job, KubeBlocks database, Redis, or ObjectStorageBucket.

**Configuration:**

- **Image and runtime environment**: Pins the Hatchdoor image by tag and digest with `imagePullPolicy: IfNotPresent`. Sets `HOST=0.0.0.0`, `PORT=42824`, `VAULT_PATH=/data/vault`, `HATCHDOOR_CACHE_DB=/data/cache/hatchdoor-cache.sqlite3`, `HF_ENDPOINT=https://hf-mirror.com`, `ORT_DISABLE_TELEMETRY=1`, and `TZ=UTC`.
- **Bearer-token access**: `web_bearer_token` is required and injected as `HATCHDOOR_WEB_BEARER_TOKEN`. Hatchdoor refuses a non-loopback bind without it; use a long random value of at least 32 characters. The browser stores the token after unlock and sends it as `Authorization: Bearer <token>` to protected HTTP APIs.
- **Model preload**: The init container downloads `config.json`, `special_tokens_map.json`, `tokenizer.json`, `tokenizer_config.json`, and `onnx/model.onnx` into the Hugging Face cache path under `/models`, validates every SHA-256 digest, and writes `/models/selection.json`. This makes semantic search available without a first-request download and keeps the pinned model in persistent storage.
- **Public routes and ports**: The Service maps port `80` to container port `42824`. `/` serves the web UI, `/health` is the liveness and startup probe, `/ready` is the readiness probe, `/api/settings` reports runtime settings, and `/api/v1/vaults` plus note and search routes are protected by the bearer token. A missing route returns `404`, and unauthorized API requests return `401`.
- **MCP boundary**: `HATCHDOOR_MCP_ENABLED=false` keeps the MCP endpoint disabled by default, and `HATCHDOOR_DEMO_MODE=false` keeps the instance in authenticated mode. MCP has its own bearer token and read/write switches in Settings; enable it only after deciding which agents should access the vaults.
- **Persistence layout**: `/data/vault` contains the Markdown vault source of truth; `/data/cache` contains the disposable SQLite cache, including `hatchdoor-cache.sqlite3`; `/data/state` stores Vault identities and source definitions; `/models` stores the preloaded embedding model and selection receipt.
- **Health probes**: Startup and liveness call `GET /health` on the named `http` port; readiness calls `GET /ready`. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod runs as non-root UID/GID `65532` with `allowPrivilegeEscalation: false`, all capabilities dropped, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, and `terminationGracePeriodSeconds: 180`.
- **Runtime dependencies**: The Pod needs outbound HTTPS to `hf-mirror.com` during first-time model preload. After the model is cached, semantic search works from local files; MCP and optional Git sync remain runtime settings that require their own credentials and network access.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| `prepare-model` init container | 100m | 1 | 51Mi | 512Mi | 1Gi ReadWriteOnce at `/models` |
| Hatchdoor main container | 100m | 1 | 204Mi | 2048Mi | 1Gi each at `/data/vault`, `/data/cache`, `/data/state`, and `/models` |

Live Sealos tuning on 2026-12-18 found that `1 / 512Mi` failed during cold model loading and entered `CrashLoopBackOff`, while `1 / 1024Mi` passed one run and another cold start was OOMKilled with exit `137`. The final `1 / 2048Mi` profile passed cold start, Vault creation, note create/read/update, keyword and semantic search, Settings, missing-route checks, Pod restart persistence, and a 65-second stability window with a `0.2738`-core CPU peak, `859.82Mi` memory peak, zero restarts, and zero OOM kills. The init container completed at its `100m / 51Mi` request and `1 / 512Mi` limit.

## Why Deploy Hatchdoor on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing the compute, storage, HTTPS, and operations layer for a self-hosted Markdown vault:

- **One-click deployment**: Create the StatefulSet, model preload init container, four persistent claims, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS access**: Receive a certificate-backed hostname for the browser UI and authenticated HTTP API.
- **Persistent storage**: Keep Markdown vaults, the rebuildable SQLite cache, Vault state, and the pinned embedding model on managed claims that survive Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `100m / 51Mi` init request and `100m / 204Mi` main request, then increase CPU, memory, or storage as the vault and search load grow.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same workspace and resource cards.

## Deployment Guide

1. Open the [Hatchdoor template](https://sealos.io/products/app-store/hatchdoor) and click **Deploy Now**.
2. Enter a long random `web_bearer_token` of at least 32 characters. Keep the generated application name and public host or choose your own.
3. Submit the deployment. A typical deployment completes in 2-3 minutes, and the first cold model preload can take about 1 to 3 additional minutes while the `prepare-model` init container downloads and verifies the pinned files.
4. Open Canvas after deployment to follow the StatefulSet, `prepare-model` init container, main Pod, four `1Gi` PVCs, Service, Ingress, and App resources while the image is pulled and the claims bind.
5. Wait for the Pod to report `1/1 Running` with zero restarts and all four claims to report `Bound`.
6. Open the App card or the generated `https://<app-host>.<Sealos domain>/` address. Enter the exact `web_bearer_token` in the **Access token required** dialog and click **UNLOCK**.
7. In **Set up Hatchdoor**, add `/data/vault` as a local Vault, create or open a Markdown note, run keyword and semantic search, and review Settings. Inspect the Pod log for repeated errors.
8. Establish a backup routine for `/data/vault` and `/data/state` before storing production notes.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. Hatchdoor has no username/password account system, signup form, default administrator password, or email password recovery in this deployment. Access uses the required deployment input `web_bearer_token`, injected as `HATCHDOOR_WEB_BEARER_TOKEN`.

1. Open `https://<app-host>.<Sealos domain>/` in a browser.
2. The page displays an **Access token required** dialog with a **Bearer token** field. Paste the exact `web_bearer_token` value supplied at deployment time.
3. Click **UNLOCK**. The browser then opens the Vault workspace; a missing or wrong token returns HTTP `401` from protected API routes and leaves the workspace locked.
4. After unlock, open **Settings** to review runtime settings and optionally configure MCP access. MCP is disabled by default in this template and has its own bearer token separate from the web token.
5. To rotate the web token, update `web_bearer_token` in the deployment inputs or redeploy with a new value, then unlock again with the new token. Because there is no account recovery flow, keep the deployment input in a password manager; losing the token requires a redeploy with a new value.

## Using Hatchdoor

### First-run workspace

After unlocking, **Set up Hatchdoor** guides you through adding a notes folder as a Vault, connecting an agent if desired, and trying search. The template mounts the writable Markdown vault root at `/data/vault`; create a Vault that points to that path. A fresh install starts with no Vaults, and nothing in `/data/vault` becomes a Vault until you add it.

### Notes and search

The web UI provides a Vault explorer, a live Markdown editor, backlinks, outbound links, recent notes, statistics, and graph views. Keyword search works against the SQLite read model, and semantic search uses the preloaded Nomic Embed Text v1.5 model. Live validation created a note named `Final QA` with the marker `cobalt lighthouse`; keyword search returned `score: 1.0` and semantic search returned `score: 0.5868509` for that note. The API accepts only `keyword` or `semantic` as search modes; unsupported hybrid mode is rejected.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -fsS https://<app-host>.<Sealos domain>/ready
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/settings
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

Healthy checks return HTTP `200` for `/health`, `/ready`, `/`, and authenticated API requests. Requests without the bearer token return HTTP `401`; unknown routes return HTTP `404`. A healthy init container log shows the five checksum-verified model files, and a healthy main log shows the model loaded from `/models` and the server listening on port `42824`.

### MCP access

The embedded MCP endpoint is disabled by default. If you need AI-agent access, open **Settings -> Agent access (MCP)**, enable it, generate its separate bearer token, and enable write access only after trusting the agent. MCP clients connect to `/mcp`; MCP is deliberately off in this template to keep the public deployment limited to the authenticated web UI and HTTP API.

## Data Persistence and Backups

The four `1Gi` ReadWriteOnce claims keep separate concerns:

- `/data/vault` contains the Markdown notes and attachments, which are the source of truth.
- `/data/cache/hatchdoor-cache.sqlite3` is the disposable SQLite read model for browsing, backlinks, metadata, keyword search, and graph data. If it is deleted, Hatchdoor rebuilds it from `/data/vault`.
- `/data/state` stores authoritative Vault identities and source definitions. Keep this volume across upgrades; losing it loses the Vault registry even if Markdown files remain.
- `/models` stores the pinned Nomic embedding model files and `/models/selection.json`; keeping it avoids downloading the model again on every Pod replacement.

For a cold backup, scale the StatefulSet to zero or pause writes, then archive `/data/vault` and `/data/state`; backing up `/models` is optional because the init container can restore it. If the Pod must stay online, use a consistent SQLite backup for the cache or let it rebuild after restoring the vault. Reusing the same `app_name` reconnects the StatefulSet to existing claims; deploying with a new `app_name` creates empty claims. Back up `/data/vault` and `/data/state` before deleting any claim.

## Scaling

This template intentionally fixes Hatchdoor to one replica through `spec.replicas: 1` and matching Launchpad min/max annotations. The application uses ReadWriteOnce claims and a single SQLite cache database; multiple Pods would contend for the same claims and cache. Scale vertically by changing CPU, memory, or claim sizes while keeping one replica.

Use the Sealos resource cards or `kubectl set resources statefulset/<app-name>` and move one Sealos ladder step at a time. The measured baseline is `requests: cpu 100m, memory 51Mi` for `prepare-model` and `requests: cpu 100m, memory 204Mi` for the main container, with limits `1 / 512Mi` and `1 / 2048Mi` respectively. Memory below `2048Mi` failed cold starts in live tuning, so raise memory to `3Gi` or `4Gi` first for larger models, more vaults, or larger semantic searches, then raise CPU to `2` or more if needed, and repeat a 60-second stability check with zero OOM kills, zero restarts, and acceptable latency. The Ingress has 300-second read and send timeouts for large requests.

## Troubleshooting

### The browser shows Access token required or APIs return HTTP 401

Confirm that the browser prompt uses the exact `web_bearer_token` from the deployment input and that API clients send `Authorization: Bearer <token>`. Live validation returned HTTP `401` with no token and with a wrong token, then HTTP `200` for `/api/settings` and `/api/v1/vaults` with the correct token. Check the Pod environment and logs:

```bash
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="HATCHDOOR_WEB_BEARER_TOKEN")].value}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

If the value is missing or incorrect, update the deployment input and redeploy. Hatchdoor refuses a non-loopback bind without `HATCHDOOR_WEB_BEARER_TOKEN`; this template always supplies it from the required input. Rotate by redeploying with a new long random token, then unlock again. There is no password-reset or account-recovery flow.

### The Pod is stuck in Init: model download or checksum failure

The `prepare-model` init container needs outbound HTTPS to `hf-mirror.com`. If it is stuck or exits, inspect its log and the Pod events:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=200
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pvc
```

A checksum mismatch means a partial or altered download was discarded; the init container deletes the `.part` file and fails instead of starting the app with bad weights. Confirm cluster egress, DNS resolution, and that the `/models` claim has free space. The preload worked in live validation for all five pinned files; after a successful first run, Pods reuse the cached files and start in seconds.

### `/ready` returns HTTP 503 or semantic search is unavailable

`/ready` remains unavailable while the main container is still loading the model or its `/models` selection is invalid. Check the main log, init log, and readiness probe:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> get pod <pod-name>
```

Confirm that `/models/selection.json` exists and that the five model files are present. If the claim is healthy but the cache is incomplete, restart the StatefulSet so `prepare-model` revalidates and fetches missing files. Confirm that the Pod has at least the tested `2048Mi` memory limit; a `512Mi` limit failed cold loading and `1024Mi` was OOMKilled on another cold start.

### Pod is OOMKilled, restarting, or `/data` is not writable

Inspect the Pod and last state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> get pvc,pv
```

The main container runs as UID/GID `65532` with `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch`. Preserve those settings if you customize the security context. If the Pod was OOMKilled during model loading or large semantic searches, restore the tested `1 / 2048Mi` profile and raise memory one ladder step at a time if needed. If `/data` writes fail, confirm all four claims are `Bound` and that the Pod security context still gives UID `65532` write access.

### PVCs stay Pending or Vault state disappears after redeployment

Check all four claims and the StorageClass:

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc
```

Confirm that `openebs-backup` exists, that each claim requests `1Gi` ReadWriteOnce, and that all four claims are `Bound`. StatefulSet claim names derive from `app_name`; reusing the same application name and namespace reconnects existing data. `/data/cache` is disposable and can be rebuilt from `/data/vault`, while `/data/state` holds the Vault identities and source definitions and must be preserved. Deleting a claim destroys its data.

### Getting Help

Review the [Hatchdoor official documentation](https://docs-hatchdoor.battercloud.cc), [v2.10.3 README](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/README.md), [official website](https://hatchdoor.battercloud.cc), and [GitHub issues](https://github.com/BatterWorks/Hatchdoor/issues). When reporting a deployment problem, include the template name, pinned image digest, Pod status, recent redacted logs from `prepare-model` and the main container, PVC state, the failing route or search mode, and the exact HTTP response.

## License

Hatchdoor is released under the [GNU Affero General Public License v3.0](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/LICENSE). Review the upstream license, the terms of any Git remote, MCP client, model provider, or backup service you connect, and the privacy requirements of your Markdown notes before redistributing or operating this template in production.
