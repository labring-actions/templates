# Deploy and Host Blunderbase on Sealos

Blunderbase is a self-hosted personal chess database and analysis platform with a React web application, FastAPI backend, SQLite library, bundled Stockfish engine, PGN and account imports, background analysis queue, shared live board, notes, collections, statistics, opening explorer, optional correspondence and repertoire modes, and a built-in MCP server for AI assistants.

![Blunderbase official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/blunderbase/website-screenshot.webp)

## About Hosting Blunderbase

This Sealos template deploys the pinned `ghcr.io/philphilphil/blunderbase:1.16.0@sha256:dc8236a4da81d38ba919d23af7f91f1d374b4cffaf06f21b29b758f5286941cb` image as one hardened single-replica StatefulSet. One Uvicorn process on port `8765` serves the React web app, JSON API under `/api`, the `/events` WebSocket, the built-in MCP server at `/mcp`, the remote runner gateway at `/runner`, the bundled offline manual at `/manual/`, and the `/health` endpoint. A `1Gi` ReadWriteOnce volume mounted at `/data` stores the SQLite database `blunderbase.db` in WAL mode, uploaded PGN files, downloaded engines and weights, temporary files, sessions, settings, and MCP key hashes.

The image includes Debian Stockfish `15.1`, which Blunderbase registers automatically as its default analysis engine on first start. Browser-based Stockfish WebAssembly assets are also baked into the image, and the application serves `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers so the browser engine can use `SharedArrayBuffer` without external downloads. The template pins `BLUNDERBASE_ANALYSIS_CONCURRENCY=1` so a single analysis worker runs predictably inside the container; synchronous position evaluations still start a short-lived second Stockfish process on demand.

One ClusterIP Service forwards port `80` to container port `8765`. The root TLS Ingress exposes the browser application, API, static assets, and `/manual/`; the second streaming TLS Ingress forwards `/mcp`, `/events`, and `/runner` with buffering disabled and long proxy timeouts. The first visitor to a fresh deployment chooses the single owner password, which must be at least 8 characters, and there is no preset account or public registration. Live validation on 2026-12-21 covered password setup, login, PGN import, Stockfish `15.1` auto-registration, a 500,000-node analysis run, the `/analysis`, `/board`, and `/stats` pages, the `/events` WebSocket, enabling the AI assistant, minting an MCP Bearer key, a successful `/mcp` SSE initialize, invalid-key and missing-asset responses, persistence across Pod replacement, and resource tuning from `500m / 256Mi` up to the final `3` CPU / `512Mi` profile.

## Common Use Cases

- **Personal chess database**: Import and organize your Lichess, Chess.com, FICS, and PGN games in a private library.
- **Post-game Stockfish analysis**: Queue engine analysis over imported games, review evaluations move by move, and track analysis coverage in `/analysis`.
- **Opening and position study**: Explore your own games and reference positions, save notes, build collections, and practice opening repertoires.
- **AI-assisted review**: Connect an MCP-capable assistant to search the library, queue analysis, and present positions on the shared `/board`.
- **Progress tracking**: Review ratings, volume, openings, and results in `/stats` while keeping all game data on your own infrastructure.
- **Remote engine offloading**: Register separate engine runners through `/runner` when you want to move analysis work off the Sealos Pod.

## Dependencies for Blunderbase Hosting

- A Sealos namespace with capacity for one StatefulSet, one application container, and one `1Gi` ReadWriteOnce volume.
- One generated public HTTPS hostname with a wildcard TLS certificate. The root Ingress serves the app and API, while the streaming Ingress carries `/mcp`, `/events`, and `/runner`.
- A modern browser with WebSocket support. No external database, Redis cache, message broker, object storage bucket, SMTP server, or init container is required.
- Outbound HTTPS access when importing games from Lichess, Chess.com, or FICS, or when querying the online Lichess reference explorer. Local PGN import and bundled Stockfish analysis work without external services.
- An MCP-capable client when using the AI assistant. The client connects to `https://<app-host>.<Sealos domain>/mcp` with a dedicated Bearer key minted in the web UI.
- Operator backups of the `/data` persistent volume. The SQLite database, imported games, notes, analysis results, settings, and hashed credentials all live there.

### Deployment Dependencies

- [Blunderbase official website](https://blunderbase.org) — Product overview, hosted demo, and documentation entry point.
- [Blunderbase manual](https://blunderbase.org/manual/) — User, operator, engine, runner, and backup documentation.
- [Blunderbase GitHub repository](https://github.com/philphilphil/blunderbase) — Source code, releases, and issue tracker.
- [Blunderbase v1.16.0 release tree](https://github.com/philphilphil/blunderbase/tree/v1.16.0) — Pinned upstream source corresponding to commit `8e5aa2d96f8f0d659155b9327e2af11215832b08`.
- [Official Dockerfile](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docker/Dockerfile) — Multi-stage build for the React UI, offline manual, Python backend, and Debian Stockfish runtime.
- [Official Compose file](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docker/docker-compose.yml) — Single-service reference deployment with the `/data` volume and port `8765`.
- [Reverse proxy deployment guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/deploy.md) — Caddy and nginx rules for streaming `/mcp` and `/events` traffic.
- [Configuration reference](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/configuration.md) — Environment variables for paths, access, network, analysis, streams, and runners.
- [Engines guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/engines.md) — Stockfish discovery, UCI options, Maia, and browser engines.
- [Remote runners guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/runners.md) — Capacity model and runner registration workflow.
- [AI assistant and MCP guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/guide/coach.md) — Feature switch, Bearer keys, client snippets, and available MCP tools.
- [CLI reference](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/cli.md) — `serve`, `import`, `accounts`, `engines`, `runners`, `set-password`, and `db` commands.
- [Backup and restore guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/backup.md) — Online SQLite backups, restores, and PGN exports.
- [Architecture documentation](https://github.com/philphilphil/blunderbase/blob/v1.16.0/docs/ARCHITECTURE.md) — Backend, storage, authentication, MCP, and worker design.
- [Blunderbase container images](https://github.com/philphilphil/blunderbase/pkgs/container/blunderbase) — Published GHCR images and release tags.
- [Blunderbase GitHub Releases](https://github.com/philphilphil/blunderbase/releases) — Versioned release notes and desktop installers.
- [Blunderbase GitHub Issues](https://github.com/philphilphil/blunderbase/issues) — Upstream support and bug reports.
- [Blunderbase AGPL-3.0 license](https://github.com/philphilphil/blunderbase/blob/v1.16.0/LICENSE) — Full upstream license text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/blunderbase`)**: Declares the `Blunderbase` title, official website `https://blunderbase.org`, GitHub repository, author `Phil Baum`, bilingual descriptions, logo, website screenshot, bilingual README links, the `game` category, and generated `app_name` and `app_host` defaults using `blunderbase-${{ random(8) }}`. The template declares no `spec.inputs`; runtime behavior is configured inside the application and persisted in SQLite.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It mounts the `vn-data` claim at `/data`, runs without init containers, and uses UID/GID `10001:10001` with `fsGroup: 10001`.
- **Application container (`${{ defaults.app_name }}`)**: Executes `/app/docker/entrypoint.sh`, which runs `blunderbase db upgrade` and then `blunderbase serve` on port `8765`. The same process serves the React frontend, `/api` JSON endpoints, `/events` WebSocket, `/mcp` Streamable HTTP transport, `/runner` runner gateway, `/manual/` offline manual, and `/health`. It includes Debian Stockfish `15.1`, registers it once on first start, and runs one analysis worker because `BLUNDERBASE_ANALYSIS_CONCURRENCY` is pinned to `1`.
- **Persistent volume claim (`vn-data-${{ defaults.app_name }}-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/data`. It stores the SQLite database `/data/blunderbase.db`, uploaded PGN files, downloaded engines and weights, temporary files through `TMPDIR=/data`, owner credentials, sessions, settings, engine rows, and MCP key hashes.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes port `80` and forwards it to the named `http` container port (`8765`) for both Ingresses.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to Service port `80`, uses `${{ SEALOS_CERT_SECRET_NAME }}`, redirects HTTP to HTTPS, accepts `32m` request bodies, sets `64k` header and proxy buffers, disables response and request buffering, uses 300-second proxy read and send timeouts, and caches JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Streaming TLS Ingress (`${{ defaults.app_name }}-streaming`)**: Routes Exact `/mcp` and Prefix `/events` and `/runner` on the same host to Service port `80`. It uses `nginx.ingress.kubernetes.io/backend-protocol: WS`, HTTP/1.1 upstream connections, disabled buffering, 3600-second proxy read and send timeouts, `32m` request bodies, HTTP-to-HTTPS redirects, and `${{ SEALOS_CERT_SECRET_NAME }}`. Keeping these routes on a dedicated Ingress preserves long-lived SSE, WebSocket, and runner connections without buffering or redirects.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Blunderbase` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One StatefulSet, one application container, one `1Gi` ReadWriteOnce volume, one ClusterIP Service, two TLS Ingresses sharing one host, one App entry, and one public HTTPS URL. The template includes SQLite locally and has no separate database, cache, queue service, object-storage bucket, init container, Job, CronJob, HPA, or SMTP server.

**Configuration:**

- **Pinned image**: The container uses `ghcr.io/philphilphil/blunderbase:1.16.0@sha256:dc8236a4da81d38ba919d23af7f91f1d374b4cffaf06f21b29b758f5286941cb`, built from upstream tag `v1.16.0` at commit `8e5aa2d96f8f0d659155b9327e2af11215832b08`. It packages Python 3.15, FastAPI, SQLAlchemy, Alembic, the built React 19 frontend, the bundled manual, Debian Stockfish `15.1`, and the browser Stockfish WebAssembly assets.
- **Generated names and public origin**: `app_name` and `app_host` default to `blunderbase-${{ random(8) }}`. `BLUNDERBASE_PUBLIC_URL`, the Ingress host, TLS host, and App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`. The public URL is also written into generated runner configuration.
- **HTTP port and public routes**: The container listens on `8765`; the Service maps `80` to `8765`. Browser routes include `/` (Dashboard), `/games`, `/games/:id`, `/collections`, `/explorer`, `/notes`, `/stats`, `/library/import`, `/library/manage`, `/analysis`, `/board`, `/correspondence` when enabled, `/repertoire` when enabled, `/settings/general`, `/settings/analysis`, `/settings/engines`, `/settings/ai` when the assistant is enabled, `/settings/correspondence` when correspondence is enabled, and `/manual/`. Legacy paths such as `/import`, `/engines`, `/compute`, `/live`, and `/assistant` redirect to their current routes.
- **API, health, and streaming endpoints**: `/api/*` serves JSON endpoints, `/health` returns `{"status":"ok"}`, `/events` is the authenticated WebSocket for live updates, `/mcp` is the Bearer-protected Streamable HTTP MCP endpoint, and `/runner` serves remote runner connections. `/health`, `/auth/*`, `/mcp`, and the built web shell are exempt from the browser session cookie guard; `/mcp` enforces its own Bearer key check.
- **Streaming proxy requirements**: The root Ingress handles ordinary browser requests with 300-second timeouts. The dedicated streaming Ingress handles `/mcp`, `/events`, and `/runner` with buffering disabled, HTTP/1.1 upstream connections, and 3600-second read and send timeouts. Additional proxies must preserve `Authorization` on `/mcp`, avoid redirecting `/mcp` to `/mcp/`, and disable buffering for SSE and WebSocket traffic.
- **Persisted paths and writable storage**: `BLUNDERBASE_DATA_DIR=/data`, `BLUNDERBASE_DB_PATH=/data/blunderbase.db`, and `TMPDIR=/data` place all persistent and temporary writes on the `1Gi` claim because the root filesystem is read-only. The database runs in SQLite WAL mode and stores games, notes, analysis results, collections, owner credentials, sessions, application settings, engine definitions, and MCP keys.
- **Analysis engine and concurrency**: Stockfish `15.1` is discovered at `/usr/games/stockfish` and registered once as the default analysis engine during first startup. `BLUNDERBASE_ANALYSIS_CONCURRENCY=1` pins one analysis worker, preventing the container from sizing workers from the 32 host cores visible inside the Pod. Synchronous `/api/analysis/position` requests start an additional short-lived Stockfish process. Maia/lc0 is not bundled; adding Maia or extra engines follows the upstream Engines guide, and remote runners can be registered through `/runner`.
- **Browser engine and isolation headers**: The image ships Stockfish WebAssembly and its neural-network file, pinned at build time, so the in-browser engine works without fetching assets from the internet. Blunderbase serves `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on the app shell, enabling `SharedArrayBuffer` for multi-threaded browser analysis.
- **Authentication configuration**: The owner password is stored as a salted `scrypt` hash in SQLite; session tokens are stored as SHA-256 hashes and delivered in an HTTP-only, `SameSite` session cookie with a 30-day sliding lifetime. `BLUNDERBASE_COOKIE_SECURE=true` forces the `Secure` cookie flag behind the HTTPS Ingress. Five consecutive wrong passwords trigger a per-client-IP lockout starting at 5 seconds and doubling up to 5 minutes.
- **AI assistant and MCP authentication**: The AI assistant feature switch is off on a new installation. MCP keys are created only under Settings > AI / MCP after enabling the assistant, are shown once, stored as SHA-256 hashes, revocable individually, and remain valid across password changes. Bearer keys are separate from the browser password; `/mcp` accepts only minted keys and returns HTTP `401` for an invalid or missing key and HTTP `403` (`assistant_disabled`) when the feature is off.
- **Health probes**: Startup probes call `GET /health` on named port `http` every 5 seconds with timeout 3 and failure threshold 60, providing a 300-second startup window. Readiness probes run every 10 seconds with timeout 3 and threshold 6; liveness probes run every 30 seconds with timeout 3 and threshold 3.
- **Runtime security**: The pod runs as non-root UID/GID `10001:10001` with `fsGroup: 10001`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, `readOnlyRootFilesystem: true`, `automountServiceAccountToken: false`, and `terminationGracePeriodSeconds: 30`.
- **First-boot behavior**: `blunderbase db upgrade` brings `/data/blunderbase.db` to the current Alembic head, then the server starts one analysis worker, the Streamable HTTP session manager, and Uvicorn on `0.0.0.0:8765`. No games, collections, notes, passwords, or MCP keys are pre-seeded, and engine discovery runs only once per installation.
- **Timezone**: The template sets no custom timezone variable; the container follows UTC and logs with UTC timestamps.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blunderbase container (`${{ defaults.app_name }}`) | 300m | 3 | 51Mi | 512Mi | One `1Gi` ReadWriteOnce claim on `openebs-backup`, mounted at `/data` |

Live tuning on 2026-12-21 used container cgroup metrics from `/sys/fs/cgroup/cpu.stat`, `memory.current`, and `memory.events`. The initial `500m / 256Mi` profile failed with one real `OOMKilled` termination (exit code `137`, restart count `1`) when the resident Stockfish analysis process and a synchronous Stockfish position evaluation coexisted, and `cpu.stat` recorded `582/1290` throttled CFS periods. The `1` CPU / `512Mi` candidate then peaked at `1.0715` cores (`107.1%`) with `165/638` throttled periods (`25.86%`) and `314.41Mi` memory across 47 samples over 101.56 seconds. The `2` CPU / `512Mi` candidate peaked at `1.552` cores (`77.6%`) with `16/698` throttled periods (`2.29%`) and `298.44Mi` memory across 66 samples over 106.26 seconds. The final `3` CPU / `512Mi` profile recorded 64 samples over 105.57 seconds after a fresh rollout: cold start became Ready 8.91 seconds after the container process started, cold-start CPU peaked at `1.0378` cores (`34.6%`), representative-action CPU peaked at `1.5121` cores (`50.4%`), memory peaked at `300.13Mi`, CFS throttling was `0/705` periods (`0.0%`), the Pod recorded zero OOM kills, zero restarts, and 59 post-ready samples with uninterrupted readiness. All 50 representative actions succeeded, including login, page and API reads, a 400,000-node multipv-2 analysis, nine concurrent position-evaluation and practice-move rounds, queue polling, and MCP initialize.

## Why Deploy Blunderbase on Sealos?

- **One-click deployment**: Provision the StatefulSet, persistent volume, Service, two TLS Ingresses, and App entry from one Sealos template.
- **Complete personal chess library**: Import games from Lichess, Chess.com, FICS, and PGN files, annotate positions, build collections, and analyze with Stockfish.
- **Built-in MCP integration**: Enable the AI assistant, mint per-client Bearer keys, and connect MCP-capable tools to the same game library and shared board.
- **Persistent private data**: Keep the SQLite database, imported games, notes, analysis, settings, and hashed credentials on a persistent volume that survives Pod replacement.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirects, `32m` upload bodies, and dedicated non-buffered streaming routes for `/mcp`, `/events`, and `/runner`.
- **Kubernetes-native operations**: Inspect the StatefulSet, Pod, Service, Ingresses, and PVC in Canvas with native Kubernetes visibility.
- **Measured resource baseline**: Start from a tested `300m / 51Mi` request profile with a `3` CPU / `512Mi` limit that handled concurrent Stockfish workloads with zero OOM kills, zero restarts, and zero CFS throttling.
- **Pay-as-you-go scaling**: Adjust CPU, memory, and storage through Canvas resource cards as your library, analysis depth, and engine concurrency grow.
- **Canvas, AI dialog, and resource cards**: Review topology, logs, events, and resource health in one workspace and apply targeted changes from the same interface.
- **Open-source control**: Run an AGPL-3.0-or-later chess platform on infrastructure you own while keeping control of your games and MCP keys.

## Deployment Guide

1. Open the [Blunderbase template](https://sealos.io/products/app-store/blunderbase) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. The template has no required inputs. Pulling the pinned image, running SQLite migrations, binding the `1Gi` volume, registering Stockfish, and passing all probes typically takes 2-3 minutes.
3. Open Canvas after deployment and confirm the StatefulSet is `1/1 Ready`, the Blunderbase Pod is `Running` with zero restarts, the `vn-data-<app-name>-0` PVC is `Bound`, and the Service, root Ingress, streaming Ingress, and App entry exist.
4. Inspect startup logs and the public health endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos domain>/health
```

Startup logs report `database at /data/blunderbase.db is at head`, `starting 1 analysis engine worker(s) with 1 database thread(s)`, `StreamableHTTP session manager started`, and `Uvicorn running on http://0.0.0.0:8765`. The health endpoint returns `{"status":"ok"}`.

5. Open `https://<app-host>.<Sealos domain>/` in a browser. A fresh installation displays **Choose the owner's password**. Enter a password of at least 8 characters in both fields and click **Set the password and sign in**. There is no username, email registration, or preset credential; whoever sets the password first becomes the owner, so open the URL immediately after deployment.
6. Open **Settings > Engines** (`/settings/engines`) and confirm that a `stockfish` row is present and enabled with version `Stockfish 15.1`. It is registered automatically on first start.
7. Open **Library > Import** (`/library/import`), drop a PGN file or enter a Lichess, Chess.com, or FICS account and click **Connect**. Live validation imported a PGN containing `QA White` vs `QA Black` (Ruy Lopez C95, 20 plies), and the game appeared at `/games/1`.
8. Open the imported game, queue analysis from the Analyse dialog, and verify the run completes. While the game analysis runs, open `/analysis`, `/board`, and `/stats`; the queue indicator in the top bar and the `/events` WebSocket update automatically.
9. To enable an AI assistant, open **Settings > General > Features** and switch **AI assistant** on. Open **Settings > AI / MCP** (`/settings/ai`), enter a name under **Bearer keys**, click **Create**, and copy the secret with **Copy key** before leaving. Then configure your MCP client with `https://<app-host>.<Sealos domain>/mcp` and `Authorization: Bearer <key>`, or verify the endpoint with curl:

```bash
curl -sS -N https://<app-host>.<Sealos domain>/mcp \
  -H "Authorization: Bearer <mcp-key>" \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

The valid key returns HTTP `200`, `content-type: text/event-stream`, and a JSON-RPC `initialize` result containing `"serverInfo":{"name":"blunderbase"}`. An unauthenticated or invalid key returns HTTP `401`.

10. Before deleting the Instance, download a backup from **Library > Manage > Download backup** and retain any environment values needed for a restore. Deleting the Instance removes the StatefulSet, Pod, Service, Ingresses, App, and derived PVC.

## Using Blunderbase

### Login and First Access

Blunderbase uses a single owner account with a password and no username. A fresh deployment exposes a one-time setup screen; no default password, email address, or registration flow exists.

1. Open `https://<app-host>.<Sealos domain>/`. On a fresh installation, the page title is **Choose the owner's password**.
2. Enter a password of at least 8 characters into **Password** and **Repeat it**, then click **Set the password and sign in**. The owner credential is stored in SQLite as a salted `scrypt` hash, and the browser receives an HTTP-only session cookie.
3. After setup, visits to the app show **Sign in** and require only that password. The 30-day session lifetime slides forward while you use the app.
4. Five consecutive wrong passwords lock that client IP for 5 seconds, doubling on further failures up to 5 minutes. Other client addresses remain unaffected.
5. Use the in-app password change dialog under **Settings > General** to change the password while signed in.

If the password is lost, reset it from the container and restart no services:

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- \
  blunderbase set-password
```

Enter the new password twice when prompted. The command replaces the owner password immediately and signs out every open browser session. It requires at least 8 characters. If the StatefulSet has one Pod, `<app-name>-0` also works as the exec target. Resetting the password leaves games, analysis, notes, settings, and MCP keys intact. Password changes do not revoke existing MCP Bearer keys; revoke those individually under **Settings > AI / MCP**.

### Library, Import, and Analysis

The left navigation exposes Dashboard (`/`), Games (`/games`), Collections (`/collections`), Explorer (`/explorer`), Notes (`/notes`), Stats (`/stats`), Library (`/library/import` and `/library/manage`), Analysis (`/analysis`), Board (`/board`), and Settings pages. Optional Correspondence (`/correspondence`), Repertoire (`/repertoire`), and AI / MCP (`/settings/ai`) pages appear only when their feature switches are enabled under **Settings > General > Features**.

- **Importing games**: Drop a PGN file anywhere in the window or open **Library > Import**. For Lichess, Chess.com, or FICS, enter the account name and click **Connect**; outbound internet access is required for remote sync. Newly imported games are queued automatically for a Stockfish pass.
- **Reviewing a game**: Open `/games` and select a game to see the moves, engine lines, evaluations, win-percent graph, notes, and engine-suggested review categories.
- **Analysis queue**: `/analysis` reports what has been analyzed and what remains. The top bar shows the live queue state (`Idle 0/0` when drained) with pause and clear controls when work is pending. Live validation completed a 500,000-node analysis with `multipv` set to 2 and recorded the run as `done`.
- **Shared live board**: `/board` hosts a continuously updating analysis board. MCP tools can move the board to a game or position, and browser and assistant changes propagate through `/events`.
- **Explorer, notes, and stats**: `/explorer` combines your games with reference positions, `/notes` searches and edits position notes, and `/stats` summarizes ratings, volume, openings, results, and trends. Live validation confirmed `/analysis`, `/board`, and `/stats` loaded without errors.

### AI Assistant and MCP

Blunderbase includes no hosted model. Instead, it exposes its own game database and services through the Streamable HTTP MCP endpoint at `https://<app-host>.<Sealos domain>/mcp`.

1. Open **Settings > General > Features** and enable **AI assistant**. The AI / MCP page appears immediately under Settings without a restart.
2. Open **Settings > AI / MCP**, create a named **Bearer key** under **Bearer keys**, copy the key with **Copy key**, and store it securely. The secret is shown only once; the database stores its SHA-256 hash.
3. Configure the client with the URL `https://<app-host>.<Sealos domain>/mcp` and the header `Authorization: Bearer <key>`. The page prints ready-made snippets for Claude Code, Codex, and generic MCP clients.
4. Test the connection with the curl command in the Deployment Guide. A valid key returns HTTP `200` with `text/event-stream`; a missing or invalid key returns HTTP `401`; a valid key while the assistant is disabled returns HTTP `403` with `assistant_disabled`.

Available tools cover searching and opening games, finding positions, querying the opening explorer and Lichess reference databases, reading statistics, writing and searching notes, queueing and inspecting analysis, reporting runner status, managing collections, opening repertoire tools when the repertoire feature is on, and placing games or positions on the shared `/board`. The assistant cannot change engines, API keys, feature switches, or settings, and it cannot register or revoke runners. Mint a separate key per client and revoke it under **Settings > AI / MCP** when a client is retired.

Live validation enabled the AI assistant, minted one Bearer key, completed a JSON-RPC `initialize` over SSE with HTTP `200`, and confirmed an invalid Bearer token returned HTTP `401`. The MCP session initialized successfully through the streaming Ingress at `/mcp`, where the proxy preserves the `Authorization` header, disables buffering, and uses 3600-second timeouts.

### Persistence and Backups

All durable state lives on `vn-data-${{ defaults.app_name }}-0` under `/data`:

- SQLite database `/data/blunderbase.db` in WAL mode: games, positions, notes, analysis evaluations, collections, owner password hash, sessions, settings, engine definitions, and MCP key hashes.
- Uploaded PGN files, downloaded engines and weights, and temporary files routed to `/data` by `TMPDIR`.

Live validation confirmed persistence across StatefulSet rollouts: the owner password, imported game, Stockfish registration, assistant switch, and minted MCP key all remained usable after the Pod was replaced at successive resource tiers.

To back up the database, open **Library > Manage > Download backup**. Blunderbase uses SQLite's online backup API to produce an integrity-checked snapshot containing committed WAL transactions. The same operation is available from the CLI:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  blunderbase db backup /data/blunderbase-backup.db
```

Store backups like passwords: they contain the hashed credentials, settings, and private game library. Copy the verified backup off the volume before deleting the Instance. Restoring replaces the database and must be done with Blunderbase stopped, following the [upstream backup and restore guide](https://github.com/philphilphil/blunderbase/blob/v1.16.0/manual/en/operate/backup.md); **Library > Manage > Export PGN** is a portable game archive and is not a full installation backup.

## Scaling

The template pins the StatefulSet to one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"` and includes no HorizontalPodAutoscaler. SQLite in WAL mode and the ReadWriteOnce `/data` volume make vertical scaling the supported path. Running multiple replicas would require a shared database, shared session and MCP-key storage, and shared engine coordination that the single-node template does not provide.

Adjust CPU and memory through Canvas resource cards or by patching the StatefulSet, changing one dimension at a time and waiting for a fresh rollout. The validated starting profile is:

- Blunderbase container: requests `300m` CPU / `51Mi` memory, limits `3` CPU / `512Mi` memory.

After each change, verify cold start, password login, game import and analysis, `/mcp` access if used, and at least a 60-second sampled window with CPU below 70% of the limit, CFS throttling below 10%, zero OOM kills, zero restarts, and stable readiness. Increase memory before raising `BLUNDERBASE_ANALYSIS_CONCURRENCY`, because each extra worker holds another Stockfish process. To move analysis work off this Pod entirely, create a runner through the upstream runner workflow and connect it through `https://<app-host>.<Sealos domain>/runner`.

The initial `1Gi` claim holds the SQLite database, PGN uploads, engine binaries, and temporary files. Expand the PVC when the storage class supports online expansion. If `openebs-backup` cannot expand in place, schedule a maintenance window, back up `/data`, create a larger claim, restore the database, and point the StatefulSet at the replacement claim. Monitor database size, uploaded PGN volume, and `/data` free space together before increasing engine depth or importing large archives.

## Troubleshooting

### Pod Restarts with OOMKilled or Analysis Fails Under Concurrent Load

The initial `500m / 256Mi` template profile triggered a real `OOMKilled` termination (exit code `137`, restart count `1`) when the resident analysis engine and a synchronous position evaluation ran together. Memory pressure appears in Pod status, `dmesg`, or cgroup `memory.events`:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> exec <app-name>-0 -- cat /sys/fs/cgroup/memory.events
kubectl -n <namespace> top pod <app-name>-0 --containers
```

Confirm the deployed template uses the `3` CPU / `512Mi` profile and that `BLUNDERBASE_ANALYSIS_CONCURRENCY` is `1`. If memory still peaks near the limit with large PGN imports or custom engine options such as a larger Stockfish `Hash`, move to the next memory tier (`1024Mi`) and lower the engine hash or concurrency before retrying. Never remove the `/data` mount while `readOnlyRootFilesystem` is enabled.

### Slow Analysis or CFS CPU Throttling

Stockfish is CPU-bound. On `500m`, `1` CPU, and `2` CPU limits, live tuning recorded respectively `582/1290`, `165/638`, and `16/698` throttled CFS periods, with sampled peaks exceeding the 70% acceptance line. The final `3` CPU limit recorded `0/705` throttled periods and a `50.4%` peak. Inspect throttling in the container:

```bash
kubectl -n <namespace> exec <app-name>-0 -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/cpu.max'
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}{"\n"}'
```

If `nr_throttled` rises during analysis, increase the CPU limit by one Sealos ladder tier (`3` to `4`) and rerun a 60-second check. Keep `BLUNDERBASE_ANALYSIS_CONCURRENCY` at `1` unless CPU and memory are increased together; raising it multiplies concurrent Stockfish processes and memory use. Also verify no stale analysis runs are queued at `/analysis`.

### Forgot Password or Account Lockout

Five consecutive wrong passwords temporarily block that client IP, starting at 5 seconds and doubling up to 5 minutes. Wait for the backoff to expire or reach the app from another client address; the owner account is never permanently locked.

If the password is forgotten, reset it from the running container:

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- \
  blunderbase set-password
```

Enter the new password twice. The command replaces the stored hash and signs out every open session immediately. Keep the `/data` volume intact and do not reinstall the template; resetting the password does not delete games or settings. If the command reports a matching or length error, retry with at least 8 matching characters.

### MCP Returns 401, 403, or the Stream Disconnects

- **HTTP `401`** means the `Authorization: Bearer` key is missing, mistyped, or revoked. Mint a key under **Settings > AI / MCP** and verify with the documented curl request. An MCP key is separate from the browser password.
- **HTTP `403` with `assistant_disabled`** means the **AI assistant** switch under **Settings > General > Features** is off. Turn it on; the key becomes valid again without a restart.
- **Streaming stalls or disconnects**: verify both Ingresses exist on the generated host and that the streaming Ingress carries `/mcp`, `/events`, and `/runner` with `backend-protocol: WS`, buffering disabled, and 3600-second timeouts. Additional proxies must pass `Authorization` through, disable buffering, and avoid redirecting `/mcp` to `/mcp/`.

```bash
kubectl -n <namespace> get ingress <app-name> <app-name>-streaming -o yaml | \
  grep -E 'name:|host:|path:|backend-protocol|proxy-buffering|proxy-read-timeout'
curl -i -sS https://<app-host>.<Sealos domain>/mcp | head -5
```

The first curl without a Bearer key should return HTTP `401` with `content-type: application/json`; a streamed `initialize` request with a valid key should return HTTP `200` with `content-type: text/event-stream`. If the MCP tool list changed after toggling a feature, reconnect the assistant client.

### Pod Stays Pending, Startup Fails, or the Web UI Appears Blank

Check the PVC, Pod events, and startup logs:

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

A healthy startup logs `database at /data/blunderbase.db is at head` followed by `Application startup complete` and `Uvicorn running on http://0.0.0.0:8765`. If the database cannot be opened, confirm the `vn-data-<app-name>-0` claim is `Bound`, `/data` is writable by UID/GID `10001` with `fsGroup: 10001`, and `TMPDIR=/data` is present. A missing hashed static asset correctly returns HTTP `404`; the app shell must load through the root Ingress Prefix `/` and serve the stock `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers. The bundled manual at `/manual/` is public and returns HTTP `200` without login, which provides a quick proxy and routing check.

For upstream help, see the [Blunderbase manual](https://blunderbase.org/manual/) and [GitHub Issues](https://github.com/philphilphil/blunderbase/issues).

## License

Blunderbase is licensed under [AGPL-3.0-or-later](https://github.com/philphilphil/blunderbase/blob/v1.16.0/LICENSE), copyright Phil Baum. Releases up to and including `v0.9.0` remain MIT-licensed. The container image ships Debian's unmodified Stockfish package (`GPL-3.0`) and the unmodified `@lichess-org/stockfish-web` build with its neural network (`AGPL-3.0-or-later`), both separately licensed and distributed as their own files.
