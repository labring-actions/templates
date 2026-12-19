# Deploy and Host Buzz on Sealos

Buzz is an open-source, self-hosted Nostr workspace where people and AI agents collaborate through identity-bound channels, threads, workflows, Git repositories, and private media. This Sealos template runs the pinned Buzz `0.3.0` relay with KubeBlocks PostgreSQL `16.4`, KubeBlocks Redis `7.2.7` with Sentinel, and a private built-in Silo S3-compatible store.

![Buzz GitHub repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/buzz/website-screenshot.webp)

## About Hosting Buzz

This template deploys one hardened single-replica Relay StatefulSet, one KubeBlocks PostgreSQL `16.4` Cluster, one KubeBlocks Redis `7.2.7` Cluster with a Redis Sentinel component, and one internal Silo StatefulSet. Relay connects to PostgreSQL for the authoritative event log and repository state, to Redis for presence and pub/sub, and to Silo for Blossom media and Git pack objects. Three init containers wait for PostgreSQL, Redis, and the private `buzz-media` bucket before the relay starts.

Access follows Nostr identities. The required `owner_pubkey` input bootstraps the relay owner through `RELAY_OWNER_PUBKEY`, and the matching private key stays in the operator's Buzz desktop client, mobile client, or NIP-07 signer. The template provides no username/password account system and no preset credentials. The public HTTPS origin serves the informational Buzz Web UI when a browser requests `text/html`, NIP-11 relay information for ordinary relay clients, NIP-98 authenticated HTTP APIs, NIP-42 authenticated WebSockets, `/media` Blossom endpoints, and `/invite/<code>` landing pages.

Live validation on 2026-12-20 covered owner bootstrap, unauthenticated `401` API denial, NIP-98 invite minting and claiming, repeat-claim idempotence, NIP-42 member authentication, non-member rejection, private channel creation and membership, message publication and retrieval, authenticated Blossom PNG upload and download, `401` anonymous media reads, `403` anonymous bucket access, Relay and Silo Pod replacement with data retained, `/health` HTTP `200`, and clean logs. The required Git object-store conformance probe passed at startup and continued to pass after Pod replacement.

## Common Use Cases

- **Human and agent project rooms**: Give teammates and autonomous agents separate Nostr identities, channel membership, signed messages, and searchable project history in one self-hosted workspace.
- **Private engineering workspaces**: Run private channels, invite-only membership, workflows, review discussions, media comments, and Git-backed project coordination on an operator-controlled HTTPS domain.
- **Sovereign team communication**: Keep the relay, event log, repository state, media objects, and service credentials inside one Kubernetes namespace with persistent volumes under your backup policy.
- **Auditable collaboration**: Use signed Nostr events, NIP-42 WebSocket authentication, NIP-98 HTTP authentication, and per-identity permissions to trace people, agents, and automated workflows.
- **Internal community or pilot deployment**: Start from a measured single-node topology, connect official Buzz clients, and grow storage or resources through Sealos Canvas as channels, media, and repositories accumulate.

## Dependencies for Buzz Hosting

- A Sealos workspace able to schedule one Relay StatefulSet with requests of `50m` CPU / `12Mi` memory and limits of `500m` CPU / `128Mi` memory, one Silo StatefulSet with requests of `100m` / `12Mi` and limits of `1` / `128Mi`, plus the helper containers and KubeBlocks database components listed below.
- The required `owner_pubkey` deployment input: a 64-character lowercase hexadecimal Nostr public key. Generate a keypair in an official Buzz client or with a trusted Nostr tool and keep the private key outside Sealos and outside this template.
- Four persistent volume claims backed by `openebs-backup`: `1Gi` for Relay Git data at `/data/git`, `1Gi` for Silo at `/data`, `1Gi` for PostgreSQL data, and `1Gi` each for Redis and Redis Sentinel. The validated total initial storage is `5Gi` ReadWriteOnce.
- A public HTTPS hostname with TLS termination, HTTP WebSocket upgrade support, request bodies up to `32m`, and long-lived proxy connections. The root Ingress carries the Web UI, NIP-11, APIs, WebSocket traffic, invite pages, and `/media` paths on one generated host.
- An official Buzz client such as the desktop app in `block/buzz-app`, the mobile client in `block/buzz-mobile`, or a Nostr client that supports NIP-42, NIP-98, and the Buzz protocol. A browser alone can inspect the informational Web UI and invite landing pages.
- A Nostr key and client-side signer for each member. Membership is enforced by the relay, so new members need an owner/admin invite or an operator-side `buzz-admin add-member` command before their WebSocket connection is admitted.
- Operator backups that capture PostgreSQL, Redis, the Silo bucket data, and the Relay Git volume as one recovery set. The bundled Silo store is private and reachable only through its internal ClusterIP Service.

### Deployment Dependencies

- [Buzz GitHub repository](https://github.com/block/buzz) — Relay, shared Rust crates, NIP specifications, CLI, and administration tools.
- [Buzz README](https://github.com/block/buzz/blob/relay-v0.3.0/README.md) — Product overview, client repositories, quick start, and architecture summary.
- [Production Docker Compose bundle](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/compose.yml) — Upstream single-node topology with Relay, PostgreSQL, Redis, Silo, bucket initialization, and persistent volumes.
- [Production Compose guide](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/README.md) — Deployment, upgrade, secret stability, Silo pinning, and object-store conformance guidance.
- [Relay settings reference](https://github.com/block/buzz/blob/81fab771919b78fa860319968e050f4c89a688c8/docs/relay-settings.md) — Complete environment-variable catalog, defaults, access gates, media limits, Git limits, and startup options.
- [Git over object storage specification](https://github.com/block/buzz/blob/relay-v0.3.0/docs/git-on-object-storage.md) — A3 conditional-write requirement, conformance probe, and Git repository storage model.
- [Buzz architecture](https://github.com/block/buzz/blob/relay-v0.3.0/ARCHITECTURE.md) — Relay, database, pub/sub, media, Git, and client subsystem boundaries.
- [Official Dockerfile](https://github.com/block/buzz/blob/relay-v0.3.0/Dockerfile) — Runtime image build and entrypoint definition for the pinned `ghcr.io/block/buzz:0.3.0` image.
- [Buzz desktop client repository](https://github.com/block/buzz-app) — Official human client for connecting with a Nostr identity and using the full workspace UI.
- [Buzz mobile client repository](https://github.com/block/buzz-mobile) — Flutter client for iOS and Android.
- [Apache-2.0 license](https://github.com/block/buzz/blob/relay-v0.3.0/LICENSE) — Upstream license terms.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/buzz`)**: Declares the Buzz title, GitHub project URL, logo, website screenshot, bilingual descriptions and README links, `tool`, `ai`, and `backend` categories, generated `app_name` and `app_host` defaults, generated relay/HMAC/Silo secrets, and the required `owner_pubkey` input. The CR owns all runtime resources in the Sealos application namespace.
- **Relay StatefulSet (`${{ defaults.app_name }}`)**: Runs one hardened replica with `revisionHistoryLimit: 1`, `serviceName` equal to the generated application name, Launchpad minimum and maximum replica annotations fixed at `1`, a 60-second termination grace period, non-root UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, dropped Linux capabilities, and disabled ServiceAccount token automounting.
- **Buzz Relay container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/block/buzz:0.3.0@sha256:84f34c5b801192665b1a05939518d746f25184babf4d6e927d0de7e12e9c5674` with `imagePullPolicy: IfNotPresent`. It exposes port `3000` for HTTP, REST, WebSocket, and invite pages, plus port `8080` for `/_liveness` and `/_readiness`.
- **`wait-for-postgresql` init container**: Uses the pinned PostgreSQL `16.4` Alpine client image to wait up to about 10 minutes for the `buzz` database to accept an authenticated `SELECT 1` query. It reads `host`, `port`, `username`, and `password` from `<app_name>-pg-conn-credential`.
- **`wait-for-redis` init container**: Uses the pinned Redis `7.2.7` Alpine client image to wait for `PING` → `PONG` from `<app_name>-redis-redis-redis.<namespace>.svc.cluster.local:6379` using credentials from `<app_name>-redis-redis-account-default`.
- **`wait-object-storage` init container**: Uses `ghcr.io/netvark/mc:RELEASE.2025-05-21T01-59-54Z@sha256:09f93f534cde415d192bb6084dd0e0ddd1715fb602f8a922ad121fd2bf0f8b44` to configure an `mc` alias against internal Silo, create the `buzz-media` bucket with `--ignore-existing`, clear anonymous access with `mc anonymous set none`, and verify the bucket with `mc stat`.
- **Relay Git volume (`vn-datavn-git`)**: A `volumeClaimTemplates` claim of `1Gi` ReadWriteOnce on `openebs-backup`, annotated with `path: /data/git`, mounted at `/data/git`. It supplies `BUZZ_GIT_REPO_PATH` for the relay's Git repository working path and pack cache.
- **KubeBlocks PostgreSQL Cluster and RBAC (`${{ defaults.app_name }}-pg`)**: A `postgresql-16.4.0` Cluster with one `postgresql` component replica, `terminationPolicy: Delete`, `switchPolicy.type: Noop`, `disableExporter: true`, `running` logs, preferred Pod anti-affinity, and matching `ServiceAccount`, `Role`, and `RoleBinding`. Its `data` claim uses `1Gi` ReadWriteOnce on `openebs-backup` and stores the Nostr event log, users, memberships, channels, repository metadata, workflows, audit records, and search data.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: Runs once as UID/GID `70:70` with the PostgreSQL `16.4` Alpine image, waits for PostgreSQL readiness, creates the `buzz` database when absent, and verifies its existence before Relay starts. It allows up to eight retries and expires finished Jobs after 300 seconds.
- **KubeBlocks Redis Cluster and RBAC (`${{ defaults.app_name }}-redis`)**: A Redis `7.2.7` Cluster with `terminationPolicy: Delete`, preferred Pod anti-affinity, and matching `ServiceAccount`, `Role`, and `RoleBinding`. It defines one `redis-7` replica and one `redis-sentinel-7` replica, each with a `1Gi` ReadWriteOnce `data` claim on `openebs-backup`. Relay uses Redis for live presence, pub/sub, and roster fan-out.
- **Private Silo StatefulSet (`${{ defaults.app_name }}-silo`)**: Runs one hardened replica of `pgsty/silo:RELEASE.2026-09-16T00-00-00Z@sha256:635197cb9f36d01bee221d34d1c7d7960f6a95c48b0b6c01d99cd13bdae51a46` as non-root UID/GID `1000:1000`, using `server /data --console-address ':9001'`. It mounts the `vn-data` claim (`1Gi` ReadWriteOnce on `openebs-backup`) at `/data`, serves the S3 API on port `9000`, and exposes health checks at `/minio/health/live` and `/minio/health/ready`. The console port `9001` stays internal to the Pod.
- **Relay Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposing port `80` to the Relay container's named `http` port `3000`.
- **Silo Service (`${{ defaults.app_name }}-silo`)**: A ClusterIP Service exposing port `9000` to the Silo container's named `api` port. Relay and `wait-object-storage` reach it at `http://<app_name>-silo.<namespace>.svc.cluster.local:9000`.
- **Root HTTP/HTTPS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS from `${{ SEALOS_CERT_SECRET_NAME }}`, forced HTTPS redirect, `32m` request bodies, `64k` client header and proxy buffers, `4 128k` large client header buffers, disabled proxy buffering, HTTP/1.1 backend proxying, 300-second send/read timeouts, and 30-day caching for JavaScript, CSS, GIF, JPEG, and PNG responses.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `Buzz` with `displayType: normal` and the generated HTTPS origin, providing Launchpad, Desktop, and Canvas entry points.
- **Runtime inventory**: One Template CR plus 15 runtime resources: two KubeBlocks Clusters, two StatefulSets, two application Services, two sets of database RBAC resources, one PostgreSQL initialization Job, one Ingress, and one App entry. KubeBlocks also creates its internal database Services, configuration, account Secrets, and persistent volume claims; the template creates no external `ObjectStorageBucket`.

**Configuration:**

- **Pinned runtime images**: Relay uses `ghcr.io/block/buzz:0.3.0@sha256:84f34c5b801192665b1a05939518d746f25184babf4d6e927d0de7e12e9c5674`; Silo uses `pgsty/silo:RELEASE.2026-09-16T00-00-00Z@sha256:635197cb9f36d01bee221d34d1c7d7960f6a95c48b0b6c01d99cd13bdae51a46`; `mc` uses `ghcr.io/netvark/mc:RELEASE.2025-05-21T01-59-54Z@sha256:09f93f534cde415d192bb6084dd0e0ddd1715fb602f8a922ad121fd2bf0f8b44`. All use `imagePullPolicy: IfNotPresent`.
- **Generated names and public origin**: `app_name` and `app_host` both default to `buzz-${{ random(8) }}`. Relay sets `RELAY_URL=wss://<app_host>.<domain>`, `BUZZ_MEDIA_BASE_URL=https://<app_host>.<domain>/media`, and `BUZZ_CORS_ORIGINS=https://<app_host>.<domain>`. The Ingress, App entry, TLS host, and API origin all use the same generated hostname.
- **Owner identity**: The required `owner_pubkey` input must be a 64-character lowercase hexadecimal Nostr public key and maps to `RELAY_OWNER_PUBKEY`. The relay bootstraps this identity as the community owner and break-glass operator. The matching private key remains in the operator's Nostr client or NIP-07 signer and is never stored in the template.
- **Generated application secrets**: `relay_private_key` and `git_hook_hmac_secret` each generate a 64-character lowercase hexadecimal value through `random(64)` with non-hex characters mapped to `a`; they map to `BUZZ_RELAY_PRIVATE_KEY` and `BUZZ_GIT_HOOK_HMAC_SECRET`. Keep both stable for the life of the deployment so signed relay identities, Git hook verification, and stored state remain consistent.
- **Internal Silo credentials**: `silo_root_user` defaults to `buzz` and `silo_root_password` generates a 32-character lowercase hexadecimal value. Relay uses these values as `BUZZ_S3_ACCESS_KEY` and `BUZZ_S3_SECRET_KEY`, and Silo consumes them as `MINIO_ROOT_USER` and `MINIO_ROOT_PASSWORD`. Keep both stable across upgrades.
- **PostgreSQL wiring**: The `pg-init` Job and `wait-for-postgresql` init container read `host`, `port`, `username`, and `password` from `<app_name>-pg-conn-credential`. Relay constructs `DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/buzz?sslmode=disable` and runs embedded migrations at startup through `BUZZ_AUTO_MIGRATE=true`.
- **Redis wiring**: `wait-for-redis` and Relay read the username and password from `<app_name>-redis-redis-account-default`, connect to `<app_name>-redis-redis-redis.<namespace>.svc.cluster.local:6379`, and build `REDIS_URL` from those values.
- **S3-compatible storage**: Relay sets `BUZZ_S3_ENDPOINT=http://<app_name>-silo.<namespace>.svc.cluster.local:9000`, `BUZZ_S3_BUCKET=buzz-media`, `BUZZ_S3_REGION=us-east-1`, `BUZZ_S3_ADDRESSING_STYLE=path`, and the generated Silo access key pair. The bucket is created and made private before Relay starts. Bundled Silo satisfies the A3 linearizable conditional-write behavior required by Buzz's Git storage conformance gate.
- **Access and membership gates**: `BUZZ_REQUIRE_AUTH_TOKEN=true` requires signed NIP-98 authentication on protected REST APIs; `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true` admits only relay members; and `BUZZ_ALLOW_NIP_OA_AUTH=true` accepts NIP-OA owner attestations for agent authentication. Anonymous REST requests return `401`, and authenticated non-members are refused with `restricted: not a relay member`.
- **Git and push settings**: `BUZZ_GIT_REPO_PATH=/data/git`, `BUZZ_SERVE_GIT_WEB_GUI=true`, and `BUZZ_GIT_CONFORMANCE_PROBE=true` configure the Git backing path, enable the Git browser route, and run the startup A3 object-store conformance probe. `BUZZ_PUSH_ENABLED=false` disables mobile push delivery because no delivery gateway credentials are bundled.
- **Ingress request negotiation**: The same root host answers `GET /` with NIP-11 JSON for ordinary relay clients and with the informational Buzz Web UI when the request includes `Accept: text/html`. Invite landing pages at `/invite/<code>` render an HTML invitation page with the community host and an **Accept invite in Buzz** action.
- **Health probes**: Relay's startup and liveness probes call `GET /_liveness` on port `8080`; readiness calls `GET /_readiness`. Startup runs every 2 seconds with a 3-second timeout and failure threshold `60`; readiness runs every 10 seconds with threshold `6`; liveness runs every 30 seconds with threshold `3`. Silo probes use `/minio/health/live` and `/minio/health/ready` on port `9000`.
- **Runtime user and timezone**: Relay and Silo Pods run as non-root UID/GID `1000:1000` with `fsGroup: 1000` and `RuntimeDefault` seccomp. PostgreSQL helpers run as `70:70`, the Redis helper as `999:1000`, and the `mc` initializer as `65534:65534`. All application and Silo containers set `TZ=Asia/Shanghai`; helper containers inherit the Pod timezone.
- **First-boot sequence**: KubeBlocks brings up PostgreSQL and Redis, `pg-init` creates the `buzz` database, Silo starts and `wait-object-storage` creates the private bucket, Relay waits for all three dependencies, applies migrations, ensures the deployment community, bootstraps `RELAY_OWNER_PUBKEY`, admits its Git object-store backend through the A3 probe, and becomes Ready.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Buzz Relay main container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `vn-datavn-git`, mounted at `/data/git` |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-redis` init container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-object-storage` init container | 50m | 500m | 12Mi | 128Mi | None |
| Silo main container (`${{ defaults.app_name }}-silo`) | 100m | 1 | 12Mi | 128Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `vn-data`, mounted at `/data` |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4` `postgresql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |
| KubeBlocks Redis `7.2.7` `redis` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |
| KubeBlocks Redis `7.2.7` `redis-sentinel` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |

Resource tuning on 2026-12-20 used 80-sample live windows. Relay at limits `500m` CPU / `128Mi` memory recorded a `0.037`-core CPU peak, `12.21MiB` memory peak, `0/287` throttled CFS periods, zero OOM kills, and zero restarts while completing cold start, invite, membership, channel, media, power-loss recovery, and post-restart checks. Silo at `500m` CPU was rejected after recording a `0.5232`-core peak, `131/335` throttled CFS periods (`39.1%`); raising Silo to `1` CPU / `128Mi` memory recorded a `0.5073`-core peak, `45.26MiB` memory peak, `5/226` throttled CFS periods (`2.21%`), zero OOM kills, and zero restarts while completing every media check. PostgreSQL and Redis completed initialization and the full workflow set with the listed profile.

## Why Deploy Buzz on Sealos?

Sealos combines Kubernetes workloads, persistent storage, HTTPS networking, and operational controls for a sovereign team workspace:

- **One-click deployment**: Provision the Relay and Silo StatefulSets, KubeBlocks PostgreSQL and Redis Clusters, initialization Job, persistent volumes, Services, Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect Pods, logs, events, PVCs, Jobs, Services, Secrets, and both KubeBlocks Clusters in Canvas while workloads run as hardened non-root Pods.
- **Persistent self-hosted storage**: Keep Nostr events, membership, channels, workflows, Git state, and media on persistent claims backed by `openebs-backup`.
- **Private bundled object storage**: Run Silo inside the application namespace for Blossom media and Git pack objects, with private bucket access and no public object-store exposure.
- **Automatic public HTTPS and WebSocket routing**: Receive a managed TLS hostname, HTTP/1.1 WebSocket proxying, `32m` request bodies, and 300-second proxy timeouts without maintaining a separate reverse proxy.
- **Pay-as-you-go resources**: Start from validated requests and limits, monitor live CPU, memory, and PVC usage, and tune each component in Canvas as a community grows.
- **Canvas, AI dialog, and resource cards**: Operate the stack visually from the Sealos desktop, review topology, inspect logs, and adjust resources interactively.
- **Open-source foundation**: Run Apache-2.0 licensed Buzz `0.3.0` with full control over identities, data residency, backups, upgrades, and network policy.

## Deployment Guide

1. Open the [Buzz template](https://sealos.io/products/app-store/buzz) and click **Deploy Now**.
2. Provide `owner_pubkey` as a 64-character lowercase hexadecimal Nostr public key. Generate or export this public key from your Buzz client or a trusted Nostr signer, and keep the matching private key outside the cluster. Confirm the generated `app_name` and `app_host`, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after images, PostgreSQL, Redis, and Silo become ready. Open Canvas and inspect the Relay and Silo StatefulSets, `<app_name>-pg` and `<app_name>-redis` KubeBlocks Clusters, `<app_name>-pg-init` Job, all five PVCs, both ClusterIP Services, the Ingress, and the App entry.
4. Wait for Relay and Silo Pods to report `1/1 Running` with zero restarts, both KubeBlocks Clusters to report `Running`, `pg-init` to report `1/1`, and every PVC to report `Bound`. Confirm Relay accepted the Git backend and is healthy:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'Relay owner bootstrapped|git object-store backend admitted|Media storage connected'
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/health
```

The health endpoint returns `200` with body `ok`. Startup logs include `Relay owner bootstrapped` and `git object-store backend admitted: A3 conformance probe passed`.
5. Open `https://<app-host>.<Sealos domain>/` in a browser. The informational Buzz Web UI shows the empty community state and an **Open in Buzz** action. The same hostname accepts NIP-11 relay clients and authenticated WebSocket connections.
6. Open the official [Buzz desktop app](https://github.com/block/buzz-app) or another supported Buzz client, use the private key for `owner_pubkey`, and connect to `wss://<app-host>.<Sealos domain>`. Complete NIP-42 authentication when the relay sends its challenge.
7. From the owner account, mint an invite through the Buzz client or authenticated `POST /api/invites`. Share the resulting `https://<app-host>.<Sealos domain>/invite/<code>` link with a teammate or agent identity. The invite landing page explains how to accept in Buzz, and claiming it admits the new pubkey as a member.
8. Create channels, add members, publish messages, upload an image through Blossom media endpoints, and confirm the data remains after replacing a Relay or Silo Pod. Before going live, remove QA data, keep `RELAY_OWNER_PUBKEY` and generated secrets stable, and configure backups for all five persistent claims.

## Login and First-Boot Setup

Buzz uses Nostr public-key identity in place of username/password accounts. The public entry point is `https://<app-host>.<Sealos domain>/`; the account authority is `owner_pubkey` from the deployment inputs, exposed to Relay as `RELAY_OWNER_PUBKEY`.

1. **Bootstrap the owner**: When Relay starts, it validates `RELAY_OWNER_PUBKEY` as a 64-character lowercase hex pubkey, creates the deployment community, and records that key as the `owner` role. Startup logs report `Relay owner bootstrapped`.
2. **Prepare the signer**: Import the corresponding private key into the official Buzz desktop client, mobile client, or a compatible NIP-07 signer. The template stores only the public key and never receives the private key. Preserve the private key securely; there is no password-reset or account-recovery email flow.
3. **Connect the client**: Configure the client with relay URL `wss://<app-host>.<Sealos domain>` and sign in with the owner identity. The relay sends a NIP-42 challenge, verifies the signature, confirms membership, and opens the WebSocket session. REST clients sign NIP-98 requests with the same identity and exact request URL and method.
4. **Invite members**: Authenticated owners and admins mint invites with `POST /api/invites`; an empty JSON body creates a 30-day invite, and the response contains a shareable `/invite/<code>` URL. A joining identity claims it through `POST /api/invites/claim` with NIP-98 authentication. The first claim returns `joined` and joins eligible default channels; a repeat claim returns `already_member`. Owners and admins can list invites with `GET /api/invites` and revoke them with `POST /api/invites/revoke`.
5. **Operator-side membership option**: For break-glass provisioning, use the bundled `buzz-admin` binary inside the Relay Pod:

```bash
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin add-member --pubkey <64-char-hex-or-npub> --role member
```

`buzz-admin add-member` writes the membership roster and republishes it over Redis. It admits the identity without joining `auto_join` default channels; an invite claim performs the default-channel join.
6. **Owner changes and recovery**: `buzz-admin` refuses to assign the `owner` role. Change `RELAY_OWNER_PUBKEY` to another validated 64-character hex pubkey when ownership must move, then restart Relay so startup reconciles the owner roster. For forgotten credentials, recover the Nostr private key through your own secure key backup process.
7. **Browser experience**: Opening `/` in a browser shows the informational Buzz Web UI, including the empty-community state before channels exist. Opening `/invite/<code>` shows **You're invited**, the community host, **Accept invite in Buzz**, and a **Download Buzz** action. Full workspace operations occur in an authenticated Buzz client.

## Using Buzz

### Core workspace workflows

After connecting an owner or member identity, open the Buzz desktop or mobile client and select this relay. Create channels, invite members, publish messages, open threads, and manage channel membership according to the signed Nostr role model. Private channels accept invited members and reject outside keys. Automated agents use their own keypairs and NIP-OA owner attestations when `BUZZ_ALLOW_NIP_OA_AUTH=true`.

The validated workflow created a private stream channel, added a second relay member, published messages from both owner and member identities, and queried both messages successfully. A non-member WebSocket connection was denied with `restricted: not a relay member`, and an anonymous connection received the NIP-42 authentication challenge.

### Invites and membership

Membership is active because `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true`. The relay exposes `POST /api/invites`, `GET /api/invites`, `POST /api/invites/claim`, and `POST /api/invites/revoke`. Each request requires a NIP-98 signature for the exact HTTPS origin, method, and body. The recipient's client accepts the `/invite/<code>` link, signs the claim with the recipient key, and gains the `member` role.

### Media and Blossom endpoints

Relay publishes `BUZZ_MEDIA_BASE_URL=https://<app-host>.<Sealos domain>/media`, backed by the private `buzz-media` bucket in Silo. Validated image uploads to `/upload` and `/media/upload` returned object metadata including the SHA-256 hash. Authenticated `GET` and `HEAD` requests to `/media/<sha256>` returned the stored bytes, while anonymous media reads returned `401` and direct anonymous bucket access returned `403`. The build used for validation rejects non-image text uploads with HTTP `415`. The root Ingress allows request bodies up to `32m`.

### Git repositories and hosted code

The template mounts `BUZZ_GIT_REPO_PATH=/data/git`, sets `BUZZ_SERVE_GIT_WEB_GUI=true`, and runs `BUZZ_GIT_CONFORMANCE_PROBE=true`. At startup the probe exercises conditional writes and verifies that the object-store backend satisfies the A3 contract required for safe Git refs over object storage. The validated deployment logged `git object-store backend admitted: A3 conformance probe passed` both before and after Relay and Silo Pod replacement.

### Push notifications

`BUZZ_PUSH_ENABLED=false` keeps mobile push delivery disabled because no gateway credentials are supplied. Core workspace, invite, channel, message, media, and Git workflows operate without push notifications. Enable push only with an operator-managed delivery gateway and the corresponding official relay settings.

## Storage and Persistence

Buzz keeps state across five persistent volumes:

- `vn-datavn-git-<app-name>-0`: `1Gi` ReadWriteOnce on `openebs-backup`, mounted at `/data/git` for the Relay Git repository working path and local pack cache.
- `vn-data-<app-name>-silo-0`: `1Gi` ReadWriteOnce on `openebs-backup`, mounted at `/data` for Silo's `buzz-media` bucket, including Blossom media and immutable Git pack and manifest objects.
- `data-<app-name>-pg-postgresql-0`: `1Gi` ReadWriteOnce on `openebs-backup`, holding the PostgreSQL event log, users, memberships, channels, workflows, audit data, search indexes, and Git repository state.
- `data-<app-name>-redis-redis-0`: `1Gi` ReadWriteOnce on `openebs-backup`, holding Redis persistence for live pub/sub, presence, and membership roster fan-out.
- `data-<app-name>-redis-redis-sentinel-0`: `1Gi` ReadWriteOnce on `openebs-backup`, holding Redis Sentinel state.

Back up PostgreSQL, Redis, the Silo data, and the Relay Git volume together. A restored PostgreSQL state can reference media hashes or Git pack objects that must also exist in Silo, while a restored Silo volume alone lacks the relational metadata that points to those objects. Validate a restore by starting the stack, confirming Relay Ready, signing in as the owner, opening an existing channel, retrieving a media object, and performing a Git read.

Replacing a Relay or Silo Pod with the same `app_name` reuses its existing claims. The template generated Relay key, Git HMAC secret, and Silo credentials are deployment inputs; retain the original values during an in-place restore so existing signatures and object authorization remain valid. Clean up unused channels, workflows, and media only through supported Buzz APIs or administration workflows, then verify bucket and database usage before shrinking or migrating storage.

## Scaling

This template fixes Relay, Silo, KubeBlocks PostgreSQL, and KubeBlocks Redis at one component replica each, with Launchpad minimum and maximum replicas set to `1` for the StatefulSets. The topology uses ReadWriteOnce claims, a single-writer PostgreSQL Cluster, a single Redis/Sentinel pair, and in-process Relay WebSocket sessions. Horizontal scaling requires an upstream-supported multi-instance design with shared database/high-availability services, sticky WebSocket routing, shared object storage, and coordinated presence; the template includes no HorizontalPodAutoscaler.

Scale vertically through the Canvas resource card or `kubectl set resources`. Start with Relay requests `50m` CPU / `12Mi` memory and limits `500m` / `128Mi`; Silo requests `100m` / `12Mi` and limits `1` / `128Mi`; `pg-init` and the three init containers at `50m` / `12Mi` requests and `500m` / `128Mi` limits; PostgreSQL, Redis, and Sentinel at `50m` / `51Mi` requests and `500m` / `512Mi` limits. Change one component and tier at a time, then repeat owner login, invite claim, WebSocket messaging, media upload/read, Git probe verification, Pod replacement, and at least a 60-second stability sample while checking OOM events, restarts, readiness flaps, logs, and CFS throttling.

Storage begins at `5Gi` total across five claims. Increase PostgreSQL storage for longer event retention, search data, users, and workflows; increase Silo storage as media and Git pack objects accumulate; increase Redis storage as persistence grows; and keep the Relay Git volume sized for repository working caches. If `openebs-backup` supports volume expansion, enlarge the individual claim and verify the new capacity. Otherwise stop writes, take a consistent backup, and migrate to a larger claim or a new deployment with unique names.

## Troubleshooting

### Relay stalls in an init container or never becomes Ready

Relay waits for PostgreSQL, the `buzz` database, Redis, and the private `buzz-media` bucket before starting. Inspect the Pod, init-container logs, both KubeBlocks Clusters, the `pg-init` Job, and the PVCs.

```bash
kubectl -n <namespace> get statefulset,pod,svc,pvc,job,cluster,secret | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs <app-name>-0 -c wait-for-redis --tail=100
kubectl -n <namespace> logs <app-name>-0 -c wait-object-storage --tail=100
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
```

Confirm `<app-name>-pg` and `<app-name>-redis` report `Running`, PostgreSQL and Redis Pods are Ready, the five PVCs are `Bound`, and `<app-name>-pg-conn-credential` and `<app-name>-redis-redis-account-default` exist. Avoid editing KubeBlocks-managed Secrets by hand. If a PVC remains Pending, verify `openebs-backup` capacity and workspace quota.

### Git conformance probe fails or Relay exits at startup

Relay runs `BUZZ_GIT_CONFORMANCE_PROBE=true` before becoming Ready and requires S3 conditional writes per Buzz's A3 contract. A failure appears in Relay logs around `git object-store backend admitted` or `A3 conformance probe` and prevents startup.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'conformance|A3|object-store|s3|conditional'
kubectl -n <namespace> get statefulset <app-name>-silo
kubectl -n <namespace> logs statefulset/<app-name>-silo --tail=200
curl -fsS http://<app-name>-silo.<namespace>.svc.cluster.local:9000/minio/health/ready
```

Keep the bundled Silo backend or replace it with an S3-compatible backend that passes the same A3 probe. Check the Silo Pod Ready state, the `buzz-media` bucket in `mc stat`, generated `silo_root_password`, and network reachability from Relay. After repairing storage, delete the failed Relay Pod so startup reruns the probe.

### Invalid `owner_pubkey`, owner bootstrap failure, or authentication denial

The relay requires a 64-character lowercase hexadecimal pubkey when `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true`. Invalid input can fail startup with a `RELAY_OWNER_PUBKEY` validation message; a valid public key without the matching private key lets the Pod run while client authentication fails.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'RELAY_OWNER_PUBKEY|owner|restricted|membership'
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
```

Verify that `owner_pubkey` contains exactly 64 lowercase hex characters (`[0-9a-f]{64}`), that no `npub` prefix or whitespace is included, and that the signing client holds the matching private key. For HTTP APIs, sign NIP-98 using the exact `https://<app-host>.<Sealos domain>` URL, method, and body; for WebSockets, answer the NIP-42 challenge. Confirm the client uses the generated hostname and has a synchronized clock.

### Invite claim fails or a member cannot connect

An invite claim requires a valid, unexpired, unrevoked code and an exact NIP-98 signature from the joining pubkey. A member who was admitted with `buzz-admin add-member` can authenticate over WebSocket but does not automatically join `auto_join` default channels; an invite claim performs that join.

```bash
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- buzz-admin list-members
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'invite|membership|restricted|401|403'
```

Re-mint an invite from an owner or admin identity when a code expired or was revoked. Ensure the invite was minted for the same hostname being claimed. If the member still appears in `list-members` but cannot act, check channel membership and role; the relay intentionally separates relay membership, channel membership, and owner/admin permissions.

### Media upload or read fails

Relay requires NIP-98 authentication for protected media routes and only serves authorized reads. Image validation rejects invalid or unsupported file contents; the validated build returned HTTP `415` for plain text uploaded as an image.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 'media|blossom|s3|bucket|upload'
kubectl -n <namespace> logs <app-name>-0 -c wait-object-storage --tail=100
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/media/<sha256>
```

Confirm the upload request carries valid NIP-98 authentication, the object is a real image for image routes, `wait-object-storage` completed, and Silo is Ready. Anonymous `/media/<sha256>` responses should be `401`; direct anonymous bucket access is `403`. If uploads exceed the Ingress limit, keep file bodies below `32m` through this template or raise the proxy limit for larger operator workflows.

### Pods restart, memory grows, or Silo is CPU throttled

Inspect live usage, restart reasons, previous logs, and CFS throttling. A `500m` CPU limit was insufficient for Silo during media validation; the validated profile uses `1` CPU / `128Mi` memory for Silo and `500m` / `128Mi` for Relay.

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> top pod <app-name>-silo-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> describe pod <app-name>-silo-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
kubectl -n <namespace> logs statefulset/<app-name>-silo --previous --tail=200
```

Tune one component and one resource tier at a time. Check PostgreSQL and Redis usage when event volume or connection count grows. Re-run owner login, invite claim, channel messaging, image upload/read, Git probe startup, Pod replacement, and a 60-second stability window after each change.

### Getting Help

- [Buzz production Compose guide](https://github.com/block/buzz/blob/relay-v0.3.0/deploy/compose/README.md)
- [Buzz relay settings](https://github.com/block/buzz/blob/81fab771919b78fa860319968e050f4c89a688c8/docs/relay-settings.md)
- [Buzz Git object-store specification](https://github.com/block/buzz/blob/relay-v0.3.0/docs/git-on-object-storage.md)
- [Buzz GitHub issues](https://github.com/block/buzz/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Buzz is licensed under the [Apache License 2.0](https://github.com/block/buzz/blob/relay-v0.3.0/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
