# Deploy and Host C³ CELERITY on Sealos

C³ CELERITY is a self-hosted web control plane for Hysteria 2 and Xray VLESS proxy servers, covering SSH node setup, cascade routing, subscriptions, user groups, traffic controls, REST API and MCP access, and MongoDB-backed persistence.

![C³ CELERITY official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/celerity-panel/website-screenshot.webp)

## About Hosting C³ CELERITY

This Sealos template deploys the pinned `clickdevtech/hysteria-panel:1.6.33` control panel with one single-replica KubeBlocks MongoDB `8.0.4` Cluster and one single-replica-per-component KubeBlocks Redis `7.2.7` Cluster using replication topology with Redis and Sentinel. The template creates one application StatefulSet, two database RBAC sets, two KubeBlocks Clusters, one ClusterIP Service, two TLS Ingresses, one App entry, and five `1Gi` ReadWriteOnce claims on `openebs-backup`.

The public root `/` serves CELERITY's intentional Nginx decoy welcome page; the control panel lives at `/panel`. The first visit to `/panel` redirects to `/panel/login` and presents a first-administrator setup form when the MongoDB database has no administrator. After setup, the panel sends the new administrator through `/panel/wizard`, where nodes can be configured or the wizard can be skipped before entering the main dashboard. The template provisions no seeded account and no automatic password recovery.

Live validation on 2026-12-20 confirmed deployment, `/health` HTTP `200`, first-administrator setup, login, logout, re-login, Dashboard, Nodes, Groups, Users, and Settings pages, node/group/user creation, API key and MCP key creation, authenticated REST and MCP calls, MongoDB persistence across Pod replacement, clean steady-state logs, and complete online resource cleanup.

## Common Use Cases

- **Unified Hysteria 2 and Xray VLESS operations**: Manage proxy nodes, routing cascades, users, and subscriptions from one self-hosted control plane.
- **Privacy-focused infrastructure control**: Keep node inventory, user records, subscription data, API keys, and operational settings inside your own Kubernetes namespace.
- **Automated node onboarding**: Prepare new proxy nodes through SSH workflows and organize them into groups for subscription delivery and traffic rules.
- **API-driven automation and AI tooling**: Integrate node, user, group, and statistics data through Bearer-authenticated REST endpoints or connect an MCP client to the panel's JSON-RPC endpoint.
- **Multi-tenant proxy administration**: Separate users and groups, issue individual credentials, and maintain persistent records for recurring subscription and traffic-management workflows.

## Dependencies for C³ CELERITY Hosting

- A Sealos workspace able to schedule one StatefulSet, two KubeBlocks database Clusters, and five `1Gi` ReadWriteOnce claims with the requests and limits in [Resource Allocation](#resource-allocation).
- Five `1Gi` claims on `openebs-backup`: application `/app/data`, application `/app/backups`, MongoDB `data`, Redis `data`, and Redis Sentinel `data`.
- A generated public HTTPS hostname with TLS termination and two Ingress paths: `/` for the web UI and REST API, and `/ws` for WebSocket traffic with extended proxy timeouts.
- Outbound network reachability from the panel to the Hysteria 2 and Xray nodes that operators add for provisioning, health checks, statistics collection, and subscription management.
- Operator-managed backups for the five persistent claims. MongoDB holds the primary control-plane state, while the application claims hold data and backups and Redis/Sentinel provide the cache and replication topology used by the panel.
- A chosen first-administrator credential and TOTP decision. The username must contain at least 3 characters and the password at least 6 characters; TOTP enrollment is optional during first-run setup.

### Deployment Dependencies

- [C³ CELERITY official website](https://celerity.help/) — Product overview and project links.
- [C³ CELERITY GitHub repository](https://github.com/ClickDevTech/CELERITY-panel) — Source code, releases, issues, and project documentation.
- [C³ CELERITY v1.6.33 README](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/README.md) — Upstream feature, configuration, and deployment reference.
- [Official Docker Compose file](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/docker-compose.hub.yml) — Pinned `hysteria-panel:1.6.33` image, MongoDB, and Redis topology.
- [CELERITY-panel GitHub issues](https://github.com/ClickDevTech/CELERITY-panel/issues) — Upstream bug reports and support.
- [C³ CELERITY MIT license](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/LICENSE) — Project license text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/celerity-panel`)**: Declares the `C³ CELERITY` title, official website `https://celerity.help`, GitHub repository, author `ClickDevTech`, bilingual descriptions, logo, website screenshot, bilingual README links, `dev-ops` and `tool` categories, generated `app_name` and `app_host` defaults, and generated `encryption_key` and `session_secret` defaults. The template defines no user-facing inputs.
- **MongoDB RBAC and Cluster (`${{ defaults.app_name }}-mongo`)**: Creates a namespace-scoped ServiceAccount, Role, and RoleBinding together with an `apps.kubeblocks.io/v1alpha1` Cluster using `componentDef: mongodb` and `serviceVersion: 8.0.4`. The `mongodb` component runs one replica with preferred Pod anti-affinity, `SharedNode` tenancy, `terminationPolicy: Delete`, and a `1Gi` ReadWriteOnce `data` claim on `openebs-backup`.
- **Redis RBAC and Cluster (`${{ defaults.app_name }}-redis`)**: Creates a namespace-scoped ServiceAccount, Role, and RoleBinding together with an `apps.kubeblocks.io/v1alpha1` Cluster using `clusterDefinitionRef: redis`, `topology: replication`, and `terminationPolicy: Delete`. The Cluster declares one `redis` component (`componentDef: redis-7`, `serviceVersion: 7.2.7`, `switchPolicy.type: Noop`, `enabledLogs: [running]`) and one `redis-sentinel` component (`componentDef: redis-sentinel-7`, `serviceVersion: 7.2.7`). Each component runs one replica and owns a separate `1Gi` ReadWriteOnce `data` claim on `openebs-backup`.
- **Application StatefulSet (`${{ defaults.app_name }}`)**: Runs one hardened replica of `clickdevtech/hysteria-panel:1.6.33@sha256:27d3e34038d5ffe1606e2bad2e3f5eedf4fa407398bcfd4de04fe2eb719b8f61` with `imagePullPolicy: IfNotPresent`, `revisionHistoryLimit: 1`, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `RuntimeDefault` seccomp. It listens on container port `http` (`3000`) and mounts the StatefulSet's two claim templates at `/app/data` and `/app/backups`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service maps port `80` to the StatefulSet's named `http` port (`3000`) for both Ingress resources.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to the application Service, forces TLS redirects, uses `${{ SEALOS_CERT_SECRET_NAME }}`, allows `32m` request bodies, sets 300-second proxy timeouts, and applies static-image cache headers.
- **WebSocket TLS Ingress (`${{ defaults.app_name }}-ws`)**: Routes `/ws` on the same generated hostname to the application Service with `backend-protocol: WS`, TLS redirects, the shared certificate Secret, and 3600-second proxy read/send timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `C³ CELERITY` with `displayType: normal` and the generated HTTPS URL so the application appears in Launchpad, Desktop, and Canvas.
- **Persistent claims and runtime inventory**: The StatefulSet's claim templates create `vn-appvn-data` at `/app/data` and `vn-appvn-backups` at `/app/backups`; MongoDB, Redis, and Redis Sentinel each create one `data` claim. The complete template contains one Template, two ServiceAccounts, two Roles, two RoleBindings, two KubeBlocks Clusters, one StatefulSet, five `1Gi` ReadWriteOnce claims, one Service, two Ingresses, and one App entry.

**Configuration:**

- **Pinned image and port**: `clickdevtech/hysteria-panel:1.6.33@sha256:27d3e34038d5ffe1606e2bad2e3f5eedf4fa407398bcfd4de04fe2eb719b8f61` listens on HTTP port `3000`; `/health` is the startup, readiness, and liveness probe path, and `/panel` is the management UI entry point.
- **Generated names and public URL**: `app_name` and `app_host` default to `celerity-panel-${{ random(8) }}`. `PANEL_DOMAIN`, both Ingress hosts, the TLS host, and the Sealos App URL all resolve to `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Generated secrets**: `encryption_key` and `session_secret` are generated as 64-character lowercase hexadecimal values in `spec.defaults`. The StatefulSet injects them as `ENCRYPTION_KEY` and `SESSION_SECRET` and sets `SESSION_COOKIE_SECURE=true`.
- **Application environment**: `NODE_ENV=production`, `TZ=Asia/Shanghai`, `USE_CADDY=true`, `PORT=3000`, `ACME_EMAIL=admin@example.com`, `LOG_LEVEL=info`, and `SYNC_INTERVAL=2` configure the runtime. `ACME_EMAIL` remains a template default that operators can edit if their policy requires a real contact address.
- **MongoDB wiring**: The application reads `username` and `password` from the KubeBlocks-generated Secret `${{ defaults.app_name }}-mongo-mongodb-account-root`, then builds `MONGO_URI` as `mongodb://$(MONGO_USER):$(MONGO_PASSWORD)@${{ defaults.app_name }}-mongo-mongodb.${{ SEALOS_NAMESPACE }}.svc:27017/hysteria?authSource=admin`. The `hysteria` database persists users, nodes, groups, settings, and API/MCP keys.
- **Redis wiring**: The application reads `username` and `password` from `${{ defaults.app_name }}-redis-redis-account-default`, connects to `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379`, and builds `REDIS_URL` for database `0`.
- **Health probes and startup**: Startup probes call `GET /health` every 5 seconds with a 5-second timeout and failure threshold `60`; readiness runs every 10 seconds with threshold `6`; liveness runs every 30 seconds with threshold `3`. This allows the panel to wait through initial database and cache startup while retaining steady-state health detection.
- **Authentication and first-boot flow**: CELERITY has no default account. The first visit to `/panel` redirects to `/panel/login` and offers first-administrator setup. Usernames require at least 3 characters, passwords require at least 6 characters, and TOTP enrollment is optional. Later visits use `/panel/login`; successful setup proceeds to `/panel/wizard`, where operators can configure a node or skip directly into `/panel`.
- **Public and internal routes**: `/` serves the intentional decoy Nginx page; `/panel` serves the control panel; `/health` serves the health endpoint; `/api/*` serves authenticated REST endpoints; `/api/mcp` accepts authenticated JSON-RPC requests; `/ws` is published through the WebSocket Ingress. The application Service and KubeBlocks database Services remain cluster-internal.
- **Persistent storage paths**: `vn-appvn-data` is a `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/app/data`; `vn-appvn-backups` is another `1Gi` claim mounted at `/app/backups`; MongoDB, Redis, and Redis Sentinel each use a `1Gi` `data` claim on `openebs-backup`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Application StatefulSet (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | Two `1Gi` ReadWriteOnce claims on `openebs-backup` at `/app/data` and `/app/backups` |
| KubeBlocks MongoDB `8.0.4` `mongodb` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |
| KubeBlocks Redis `7.2.7` `redis` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |
| KubeBlocks Redis `7.2.7` `redis-sentinel` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |

Resource tuning rejected `500m` CPU on the application container because the cold-start peak reached `0.4628` cores with insufficient 70% headroom, and rejected `1` CPU / `256Mi` after a `0.9674`-core peak. The final `2` CPU / `128Mi` application profile recorded a `1.1285`-core cold-start peak, `69.89Mi` peak memory, `0/455` throttled CFS periods, zero OOM kills, zero restarts, and zero readiness flaps through cold start, login, CRUD/API/MCP activity, Pod replacement, and a final 60-second window peaking at `0.0803` cores.

## Why Deploy C³ CELERITY on Sealos?

Sealos packages Kubernetes workloads, KubeBlocks databases, persistent storage, public HTTPS, and an operations workspace into one deployment flow for CELERITY:

- **One-click deployment**: Start from a Sealos template that provisions the panel, MongoDB, Redis, Sentinel, storage claims, Services, Ingresses, and App entry in one operation.
- **Self-hosted persistence**: Keep MongoDB control-plane records and application data on `openebs-backup` claims inside your own namespace while managing backups directly.
- **Managed Kubernetes operations**: Inspect the StatefulSet, KubeBlocks Clusters, Pods, Services, Ingresses, Secrets, and PVCs in Canvas with Kubernetes-native controls.
- **Public HTTPS and WebSocket routing**: Obtain a generated HTTPS hostname with separate `/` and `/ws` routing, TLS termination, request-body limits, and long-lived WebSocket timeouts.
- **Pay-as-you-go resources**: Begin with measured CPU and memory requests, observe actual usage in Canvas, and adjust resource cards as node count or administrative traffic grows.
- **Canvas, AI dialog, and resource cards**: Operate, observe, and tune the deployment from one workspace while reviewing logs, topology, and resource health.
- **Open-source control**: Run the MIT-licensed panel on your own infrastructure and connect it to your chosen proxy nodes and API/MCP clients.

## Deployment Guide

1. Open the [C³ CELERITY template](https://sealos.io/products/app-store/celerity-panel) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them, then submit the deployment. Pulling the pinned image, forming the MongoDB and Redis/Sentinel clusters, binding five claims, and making the panel Ready typically takes 2-3 minutes.
3. Open Canvas and confirm the application StatefulSet is `1/1 Running` with zero restarts, the MongoDB and Redis KubeBlocks Clusters are running, all five PVCs are `Bound`, both Ingresses exist, and the App entry is present.
4. Verify the Service, health endpoint, and generated database wiring before opening the panel:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,cluster | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --tail=160
curl -fsS https://<app-host>.<Sealos domain>/health
```

The health response reports `status: ok` with the Redis cache connected. Application logs progress from initial cache connection retries to `[Redis] Connected` once Redis becomes Ready.

5. Open `https://<app-host>.<Sealos domain>/panel`. The first visit redirects to `/panel/login` and displays the first-administrator setup form.
6. Create the initial administrator with a username of at least 3 characters and a password of at least 6 characters, optionally enable TOTP, and submit the form.
7. Complete or skip `/panel/wizard`, then verify the Dashboard opens and shows live statistics. Add a node under Nodes, organize it under Groups, create a user, and issue API and MCP keys from Settings when automation is required.
8. Before sharing the control plane, record the administrator credentials in your password manager and configure backups for the five persistent claims. CELERITY provides no automated password recovery, so preserve the credentials and database backups.

## Login and First Boot

CELERITY creates its initial administrator on the first setup request. The template contains no default username, default password, or seeded account.

1. Open `https://<app-host>.<Sealos domain>/panel`. `/` shows the decoy Nginx page; `/panel` is the real control panel and redirects anonymous visitors to `/panel/login`.
2. On an empty database, use the first-administrator form to set a username of at least 3 characters and a password of at least 6 characters. TOTP can be enabled during setup.
3. Submit the form to create the administrator. CELERITY then opens `/panel/wizard`; configure an initial node or skip the wizard.
4. Sign in at `/panel/login` with the administrator credentials. Logout and re-login are supported, and live validation confirmed both flows.
5. Store the administrator password securely. The setup page warns that CELERITY has no automatic recovery. If the administrator credential is lost, restore the MongoDB backup or deploy a clean database and recreate the administrator before resuming operations.
6. Issue automation credentials under **Settings -> Security**: create an API key for Bearer-authenticated REST calls and an MCP key for JSON-RPC requests to `/api/mcp`.

## Using C³ CELERITY

### Dashboard, nodes, groups, and users

The live validation opened Dashboard, Nodes, Groups, Users, and Settings after creating the administrator. It created a test node, a test group, and a test user, then replaced the application Pod and confirmed that the node, group, user, and issued API key remained available from MongoDB.

- **Nodes**: Track Hysteria 2 and Xray VLESS nodes and their connection and statistics status. The wizard and Nodes page support adding an initial node; the panel continuously collects node statistics using the configured sync interval.
- **Groups**: Organize nodes and users into reusable groups for subscriptions and access policies.
- **Users**: Create individual user records for subscription and traffic-management workflows.
- **Settings**: Review panel configuration and use **Settings -> Security** to generate or manage API and MCP keys.

### REST API

Create an API key in the authenticated panel, then send it as a Bearer token:

```bash
curl -fsS -H 'Authorization: Bearer <api-key>' \
  https://<app-host>.<Sealos domain>/api/users
```

Live validation confirmed HTTP `200` for `GET /api/users`, `GET /api/nodes`, and `GET /api/stats` with the generated API key. An unauthenticated request to `/api/users` returned HTTP `401`. The panel also exposes `POST /api/auth`: valid user credentials returned `{"ok":true}`, while a wrong password returned `{"ok":false}`.

### MCP endpoint

Generate an MCP key under **Settings -> Security** and send JSON-RPC requests to `POST /api/mcp`:

```bash
curl -fsS -X POST https://<app-host>.<Sealos domain>/api/mcp \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <mcp-key>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Live validation confirmed that `tools/list` returned 10 tools, including `health_check`. Use the MCP key for MCP requests and keep both API and MCP keys out of public URLs and logs.

### Health, routes, and expected decoy page

- `/health` returns HTTP `200` with `status: ok` and reports the Redis cache as connected.
- `/` returns the panel's intentional Nginx decoy welcome page. Operators reach the actual application at `/panel` and `/panel/login`.
- `/api/*` and `/api/mcp` enforce authentication; anonymous API access returns HTTP `401`.
- Missing static resources return HTTP `404`.
- `/ws` is routed through the dedicated WebSocket Ingress with 3600-second proxy timeouts.

## Storage and Persistence

The deployment uses five `1Gi` ReadWriteOnce claims on `openebs-backup`, for `5Gi` total:

- **Application data (`vn-appvn-data-<app-name>-0`)**: Mounted at `/app/data`; holds application runtime data.
- **Application backups (`vn-appvn-backups-<app-name>-0`)**: Mounted at `/app/backups`; holds backup files managed by the panel.
- **MongoDB (`data-<app-name>-mongo-mongodb-0`)**: Stores users, nodes, groups, settings, API keys, MCP keys, and other control-plane records in the `hysteria` database.
- **Redis (`data-<app-name>-redis-redis-0`)**: Persistent data claim for the single Redis replica.
- **Redis Sentinel (`data-<app-name>-redis-sentinel-0`)**: Persistent data claim for the single Sentinel replica.

Live validation replaced the application Pod and confirmed that test nodes, groups, users, and API keys persisted. Deleting the Instance removes the StatefulSet and KubeBlocks Clusters together with the derived PVCs. Preserve all five claims for a consistent recovery set, and verify both MongoDB records and the `/app/data` and `/app/backups` content after a restore.

## Scaling

This template fixes every workload at one replica: the application StatefulSet uses `replicas: 1` with `minReplicas` and `maxReplicas` both set to `1`, MongoDB runs one `mongodb` replica, and the Redis replication Cluster runs one `redis` replica plus one `redis-sentinel` replica. The template includes no HorizontalPodAutoscaler. Increase replicas of the application StatefulSet only after validating shared-storage coordination, session behavior, and any singleton leader assumptions; deploy a separate template instance for an isolated proxy control plane.

Scale vertically through Canvas resource cards or by updating the StatefulSet or KubeBlocks Cluster resources and rolling the affected Pods. The verified starting profile is application requests `200m` CPU / `12Mi` memory with limits `2` CPU / `128Mi` memory, and `50m` CPU / `51Mi` memory requests with `500m` CPU / `512Mi` memory limits for MongoDB, Redis, and Sentinel. Tune one dimension at a time and repeat cold start, login, CRUD, API/MCP, Pod replacement, and a 60-second stability sample while watching OOM events, restarts, readiness flaps, and CFS throttling.

Each claim starts at `1Gi`. When node history, user counts, backups, or cache data grow, expand the relevant claim only if `openebs-backup` supports volume expansion; otherwise take a coordinated backup, create larger claims through a new template revision or instance, and restore the data. Keep enough free space in the MongoDB and `/app/backups` claims for database growth and scheduled backups.

## Troubleshooting

### `/` shows a plain Nginx welcome page

The root page is CELERITY's intentional decoy response. Open `/panel` or `/panel/login` for the actual control plane.

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/health
curl -fsS -I https://<app-host>.<Sealos domain>/panel
kubectl -n <namespace> get statefulset,svc,ingress | grep <app-name>
```

`/health` should return `200`, the StatefulSet should be Ready, and both Ingresses should resolve to the application Service. If the panel still does not load, inspect the StatefulSet logs and confirm the generated hostname matches `PANEL_DOMAIN`.

### First-administrator setup or panel login fails

Confirm the username contains at least 3 characters and the password contains at least 6 characters. On a fresh database, `/panel` should display setup; after an administrator exists, `/panel` redirects to `/panel/login` and the setup form is unavailable.

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=240 | grep -i -E 'auth|login|mongo|session|error'
kubectl -n <namespace> get secret <app-name>-mongo-mongodb-account-root <app-name>-redis-redis-account-default
kubectl -n <namespace> get cluster,pod,pvc | grep <app-name>
```

CELERITY provides no automated password recovery. Preserve the original administrator credentials and MongoDB backups. If the password is lost, restore MongoDB to a known-good state or deploy a clean instance with fresh storage and create a new administrator.

### Logs show transient Redis connection errors during startup

During cold start, the panel can temporarily log `connect EPERM` or `Connection closed` before Redis and Sentinel finish warming up. Once Redis is Ready, the logs should show `[Redis] Connected` and `/health` should report the cache connected.

```bash
kubectl -n <namespace> get cluster,pod,pvc | grep <app-name>-redis
kubectl -n <namespace> logs statefulset/<app-name> --tail=240 | grep -i redis
kubectl -n <namespace> describe pod -l app=<app-name> | grep -A8 -E 'Events|Conditions'
```

Persistent Redis errors indicate a Cluster, Service, Secret, or claim problem. Confirm the Redis and Sentinel claims are `Bound`, the KubeBlocks Clusters are running, and the `redis` and `redis-sentinel` Pods are Ready before restarting the application Pod.

### A newly added node reports statistics unavailable

The panel polls each node for statistics. An unreachable address or blocked management port produces a log warning such as `Stats unavailable - timeout`; documentation-only addresses such as `203.0.113.10` always time out.

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=300 | grep -i -E 'stats|timeout|node'
kubectl -n <namespace> get svc,pod | grep <app-name>
```

Verify the node address, firewall rules, SSH provisioning access where required, and the Hysteria 2 or Xray service state, then wait one `SYNC_INTERVAL` cycle or refresh the node status in the panel.

### Application Pod OOMs, throttles, or becomes unready

The validated `2` CPU / `128Mi` limit handled setup, login, CRUD, API/MCP calls, and Pod replacement with `0/455` throttled CFS periods and zero OOM events. Larger node counts, frequent statistics synchronization, or many API/MCP clients can raise CPU and memory use.

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe statefulset <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --previous --tail=240
```

Raise the application limit to the next CPU or memory tier, then repeat cold start, login, API/MCP, Pod replacement, and a 60-second sampling window. If MongoDB or Redis/Sentinel hit limits, raise their resource profiles while keeping them aligned across database components.

### Getting help

- [C³ CELERITY GitHub issues](https://github.com/ClickDevTech/CELERITY-panel/issues)
- [C³ CELERITY repository](https://github.com/ClickDevTech/CELERITY-panel)
- [Sealos documentation](https://sealos.io/docs)

## License

C³ CELERITY is licensed under the [MIT License](https://github.com/ClickDevTech/CELERITY-panel/blob/v1.6.33/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
