# Deploy and Host World Monitor on Sealos

World Monitor is a self-hosted real-time global intelligence dashboard for geopolitics, conflicts, shipping, markets, aviation, cyber threats, climate events, and country risk. This Sealos template runs the official World Monitor 2.11.11 stack with the web dashboard, AIS relay, Redis REST proxy, KubeBlocks Redis, persistent cache storage, a public HTTPS endpoint, and a measured resource profile.

![World Monitor official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/worldmonitor/website-screenshot.webp)

## About Hosting World Monitor

World Monitor combines a TypeScript browser dashboard, a local API sidecar, a background relay, a Redis-compatible cache, and a large catalog of public intelligence feeds. The dashboard renders 3D and WebGL maps, news and OSINT streams, market panels, maritime activity, conflict trackers, country-risk views, live media, and Mission presets from one interface.

This template creates three application Deployments, three ClusterIP Services, a KubeBlocks Redis 7.2.7 cluster with Redis Sentinel, a Redis REST proxy, one root HTTPS Ingress, and a Sealos App entry. The app, relay, and proxy use internal DNS names. Redis stores shared cache data, anonymous-session support data, seeded feed payloads, relay output, and rate-limit state on two 1Gi ReadWriteOnce volumes.

The stock self-hosted image opens the free dashboard directly and disables account sign-in. The template also disables desktop-key Pro forwarding so the public endpoint stays a free, self-contained intelligence dashboard. Operators can add optional third-party data-source keys through Deployment environment variables without changing the public route.

## Common Use Cases

- **Geopolitical monitoring**: track conflicts, protests, military activity, displacement, country risk, and diplomatic developments on one live map.
- **Maritime and aviation awareness**: review shipping chokepoints, vessel signals, aircraft activity, airport conditions, and transport disruptions.
- **Market and macro analysis**: combine equities, currencies, commodities, crypto, rates, and economic indicators with world events.
- **Newsroom and research workflows**: use source-backed feeds, map layers, regional views, and Mission presets to investigate a breaking event.
- **Operational watch floor**: present a shared situational-awareness dashboard on a public or access-controlled HTTPS route.
- **Personal intelligence archive**: retain feed and relay cache data on persistent storage across Pod replacement.

## Dependencies for World Monitor Hosting

The template supplies the World Monitor application, AIS relay, Redis REST proxy, KubeBlocks Redis and Sentinel components, secret wiring, persistent volumes, Services, HTTPS Ingress, App entry, and health probes. You provide a Sealos namespace with capacity for five Pods, up to about `2.5` CPU and `1.7Gi` memory in declared limits, and `2Gi` persistent storage.

World Monitor uses outbound HTTPS and WebSocket access to public data providers, news feeds, map resources, and optional market or maritime services. Core public data and several dashboard panels work without credentials. Optional API keys unlock additional feeds or higher provider limits. The application runs in Docker mode, so browser sessions are anonymous and no external account or entitlement service is required for the free dashboard.

### Deployment Dependencies

- [World Monitor GitHub repository](https://github.com/koala73/worldmonitor) - Source code, feature catalog, architecture, releases, and issue tracker
- [World Monitor official website](https://www.worldmonitor.app/) - Hosted dashboard, product documentation, and live feature reference
- [World Monitor self-hosting guide](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md) - Required secrets, Docker architecture, Pro-key behavior, seeding, and provider keys
- [Official application Dockerfile](https://github.com/koala73/worldmonitor/blob/main/Dockerfile) - Multi-stage web dashboard and API sidecar image
- [Official relay Dockerfile](https://github.com/koala73/worldmonitor/blob/main/Dockerfile.relay) - AIS and background relay image
- [Official Redis REST proxy Dockerfile](https://github.com/koala73/worldmonitor/blob/main/docker/Dockerfile.redis-rest) - Upstash-compatible proxy image
- [Official Docker Compose topology](https://github.com/koala73/worldmonitor/blob/main/docker-compose.yml) - Dashboard, Redis, Sentinel-compatible proxy, and relay reference stack
- [Environment variable reference](https://github.com/koala73/worldmonitor/blob/main/.env.example) - Required secrets, data-source keys, LLM settings, and relay configuration
- [World Monitor data-source guide](https://www.worldmonitor.app/docs/data-sources) - Provider catalog, feed freshness, licenses, and collection methods
- [World Monitor container packages](https://github.com/koala73/worldmonitor/pkgs/container/worldmonitor-selfhosted) - Published GHCR application images
- [World Monitor GitHub issues](https://github.com/koala73/worldmonitor/issues) - Upstream support and known issues
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guides

## Implementation Details

**Architecture Components:**

- **World Monitor Deployment**: one application Pod with the main `worldmonitor` container and one `wait-for-redis` initContainer.
- **Web dashboard and API sidecar**: the official image serves the interface and local API through nginx on port `8080`; the internal sidecar listens on `46123`.
- **AIS relay Deployment**: one relay container and one Redis initContainer; connects to maritime, market, conflict, and news providers and calls the application through its ClusterIP Service.
- **Redis REST proxy Deployment**: one Upstash-compatible HTTP proxy container and one Redis initContainer; exposes port `8080` inside the namespace and authenticates with a generated bearer token.
- **KubeBlocks Redis cluster**: one `redis` component and one `redis-sentinel` component at version `7.2.7`; both use `openebs-backup` storage and the template’s generated database password.
- **Application ConfigMap**: stores the internal Redis REST URL for the main dashboard.
- **AIS relay ConfigMap**: stores the internal Redis REST URL for the relay.
- **Three ClusterIP Services**: route dashboard port `80` to container port `8080`, relay port `3004` to the named relay port, and proxy port `8080` to the proxy container.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and 30-day static-asset caching.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated HTTPS URL from Sealos Desktop and Launchpad.
- **Redis volumes**: one 1Gi claim for the Redis primary and one 1Gi claim for Sentinel, both using `ReadWriteOnce`.
- **Runtime security**: the Pods disable automatic service-account token mounting; each Redis initContainer runs as UID/GID `999`, drops all capabilities, and disables privilege escalation.

**Configuration:**

- **Dashboard image**: `ghcr.io/koala73/worldmonitor-selfhosted:2.11.11`
- **Relay image**: `ghcr.io/koala73/worldmonitor-ais-relay@sha256:9a2c7eea804c101899db3c2c2f7f3cd268155a4fc7e028b294c5ffe266a0c5b6`
- **Redis REST image**: `ghcr.io/koala73/worldmonitor-redis-rest@sha256:d48b2d043847656a455c7af84499c4c47cebf87db00f5d51a046e7c7102cdb05`
- **Redis service**: KubeBlocks `redis-7.2.7` with the `redis-7` and `redis-sentinel-7` component definitions.
- **Ports**: dashboard `8080/tcp`, AIS relay `3004/tcp`, and Redis REST proxy `8080/tcp`; only the dashboard is published by the Ingress.
- **Public URL**: `WORLDMONITOR_PUBLIC_HTTPS=1` marks the self-hosted session path as HTTPS behind the Sealos edge.
- **Session secret**: `WM_SESSION_SECRET` is generated as a 64-character default and signs anonymous `wms_` browser sessions.
- **Relay security**: `RELAY_SHARED_SECRET` authenticates dashboard-to-relay calls; `WORLDMONITOR_RELAY_KEY` lets the relay read this installation’s API routes.
- **Redis security**: `REDIS_TOKEN` protects the REST proxy, and the KubeBlocks generated account Secret supplies the Redis AUTH password.
- **Connection URLs**: both ConfigMaps point to `http://<app>-redis-rest.<namespace>.svc.cluster.local:8080`; the relay is configured as `http://<app>-ais-relay.<namespace>.svc.cluster.local:3004`.
- **Local API mode**: `LOCAL_API_MODE=docker` and `LOCAL_API_CLOUD_FALLBACK=false` keep API handling inside the self-hosted stack.
- **Authentication mode**: account sign-in is disabled in the stock Docker image; visitors receive anonymous sessions and can open the free dashboard directly.
- **Pro forwarding**: `WORLDMONITOR_SELFHOST_RELAY=off` disables desktop-key forwarding and the Settings entry for Pro panels.
- **Optional provider keys**: the Deployment includes empty slots for `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`, `OPENROUTER_API_KEY`, `AISSTREAM_API_KEY`, `FINNHUB_API_KEY`, `ALPHA_VANTAGE_API_KEY`, `EIA_API_KEY`, `FRED_API_KEY`, `ACLED_EMAIL`, `ACLED_PASSWORD`, `ACLED_ACCESS_TOKEN`, `NASA_FIRMS_API_KEY`, `CLOUDFLARE_API_TOKEN`, `AVIATIONSTACK_API`, and `TRAVELPAYOUTS_API_TOKEN`.
- **MCP and REST operator keys**: `WORLDMONITOR_VALID_KEYS` starts empty and can be populated manually for the bundled operator API.
- **Persistence**: Redis uses two 1Gi ReadWriteOnce claims on `openebs-backup`; dashboard and relay containers keep no local writable state.
- **Health checks**: the dashboard startup probe calls `/api/wm-session`, while readiness and liveness call `/api/sidecar-health`; relay and proxy probes use TCP sockets.
- **Relay refresh**: `MARKET_YAHOO_REFRESH_INTERVAL_MS=900000` refreshes the relay market cache every 15 minutes.
- **Ingress limits**: the public route accepts request bodies up to `32m` and uses 64k header and proxy buffers.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| World Monitor container | 50m | 500m | 25Mi | 256Mi | - |
| World Monitor `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| AIS relay container | 50m | 500m | 25Mi | 256Mi | - |
| AIS relay `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| Redis REST proxy container | 50m | 500m | 12Mi | 128Mi | - |
| Redis REST `wait-for-redis` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| KubeBlocks Redis primary | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data` |
| KubeBlocks Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data` |
| Redis primary PVC | - | - | - | - | 1Gi |
| Redis Sentinel PVC | - | - | - | - | 1Gi |

Live Sealos validation returned HTTP 200 from the public dashboard, loaded the dashboard map and Mission presets, opened Breaking World News, minted an anonymous `wms_` session, and returned data from the news and market APIs. All five Pods reached Ready with zero restarts. After the warm-up period, the dashboard used about `1m` CPU and `184Mi` memory, the AIS relay used about `5m` and `51Mi`, and the Redis REST proxy used about `1m` and `25Mi`.

## Why Deploy World Monitor on Sealos?

- **One-click intelligence stack**: create the dashboard, AIS relay, Redis REST proxy, managed Redis topology, persistent cache, HTTPS route, and App entry from one template.
- **Persistent shared cache**: keep Redis feed, relay, and rate-limit data on managed volumes across Pod replacement.
- **Public HTTPS access**: use the generated Sealos certificate and domain from a desktop, wall display, or mobile browser.
- **Measured resources**: start with a profile validated through dashboard, map, market, news, and session workflows.
- **Kubernetes operations**: inspect Deployments, Pods, logs, Services, Redis components, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from workload resource cards and expand each Redis volume independently.
- **Namespace isolation**: keep cache data, generated secrets, and optional provider credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [World Monitor template](https://sealos.io/products/app-store/worldmonitor) and click **Deploy Now**.
2. Keep the generated application name and public host. The template needs no input values.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas after deployment to watch the three Deployments, Redis cluster, two PVCs, Services, Ingress, and App entry.
4. Wait until the World Monitor, AIS relay, and Redis REST proxy Pods report `1/1 Running`, the Redis primary reports `3/3 Running`, and the Sentinel Pod reports `2/2 Running`.
5. Confirm both Redis claims report `Bound`.
6. Open `https://<app-host>`. The dashboard loads directly without a sign-in page.
7. Confirm `https://<app-host>/api/sidecar-health` returns `{"status":"ok","mode":"docker","port":46123}`.
8. Add optional provider keys to the World Monitor or AIS relay Deployment environment and restart the affected Pods.

## Access and First Use

The entry is `https://<app-host>`. The stock self-hosted image has no username, password, first-user registration, or default administrator account. Every visitor who can reach the URL receives an anonymous session and opens the free dashboard.

First use:

1. Open the public URL and allow 30-60 seconds for the map, first session, and initial feed refresh.
2. Confirm the top bar shows the active region, time range, and layer controls.
3. Open the layer selector and enable or disable conflict, military, infrastructure, market, maritime, climate, or cyber layers.
4. Choose a Mission preset to load a focused workspace for a breaking event, chokepoint, market move, or country-risk review.
5. Open **Breaking World News** and a market or country panel to confirm that feeds populate.
6. Use the browser settings panel to switch regions, projections, visual density, and language where the dashboard exposes those options.

The template publishes a public dashboard. Add Sealos ingress authentication, place the service behind an access-controlled reverse proxy, or restrict network access when the information or usage needs protection.

### Pro Panels and Accounts

World Monitor’s hosted Pro panels use a paid desktop key on installations that enable desktop-key forwarding. This template sets `WORLDMONITOR_SELFHOST_RELAY=off`, so the free dashboard is fully self-contained and the Settings entry for a desktop key is disabled. Account sign-in stays disabled because the published Docker image is built without the hosted Clerk configuration.

## Using World Monitor

- **Global map**: switch between the 3D globe and flat WebGL map, change regions, adjust the time range, and combine the available layers.
- **Mission presets**: load a ready-made workspace for crisis monitoring, shipping chokepoints, financial risk, country instability, or regional analysis.
- **Breaking World News**: review current headlines and the source-backed event stream.
- **Country risk**: inspect instability scores, risk bands, and recent movement for supported countries.
- **Markets**: review equities, commodities, crypto, currencies, rates, and macro indicators.
- **Maritime awareness**: inspect vessel flows, ports, chokepoints, and disruptions when an AISStream key is configured.
- **Health and session APIs**: use `GET /api/sidecar-health` for the local sidecar and `POST /api/wm-session` for a signed anonymous browser session.
- **Operator API**: populate `WORLDMONITOR_VALID_KEYS` to authenticate the bundled MCP and REST operator routes with `X-WorldMonitor-Key`.
- **Optional data keys**: edit the workload environment in Sealos, save the key, and restart the affected Deployment so the provider is available on the next refresh.

The template uses the application image’s internal feed refresh and the relay’s scheduled market refresh. Upstream’s host-side seed scripts are an optional external workflow; the live dashboard and relay continue to load public feeds after startup.

## Scaling

The template runs one replica for each application workload and one Redis primary plus one Sentinel. The validated topology assumes one dashboard writer path, one relay, and one Redis REST proxy. Horizontal scaling the dashboard needs a load test of anonymous-session cookies, relay concurrency, Redis connection handling, and Ingress behavior; that topology is outside the current template.

Vertical scaling is available from each Deployment resource card. The validated profile uses `50m` CPU requests, `500m` CPU limits, `25Mi` application and relay memory requests, and `256Mi` limits. Raise the dashboard or relay memory before enabling many simultaneous feeds, large data panels, or multiple browser displays. Raise the proxy memory before increasing publish concurrency or request body sizes.

Redis and Sentinel each start with a 1Gi ReadWriteOnce volume. Expand both through the KubeBlocks storage controls as cache size and history grow. Back up the Redis cluster before a major upgrade, topology change, or namespace migration.

## Troubleshooting

### A Pod stays in `Init` while waiting for Redis

The three application Deployments wait for the KubeBlocks Redis primary before starting. Check the cluster, Pods, account Secret, and initContainer log:

```bash
kubectl get cluster,pod,secret -n <namespace> | grep <app-name>-redis
kubectl logs -n <namespace> <app-name>-0 -c wait-for-redis --tail=100
kubectl get pods -n <namespace> -l app.kubernetes.io/instance=<app-name>-redis
```

Wait for the Redis primary and Sentinel Pods to become Ready. Confirm the `<app-name>-redis-redis-account-default` Secret exists and the service host matches `<app-name>-redis-redis-redis.<namespace>.svc.cluster.local`.

### The Redis REST proxy logs `EACCES` on port `80`

The official proxy image runs as a non-root user and cannot bind a privileged port in Kubernetes. The template sets `PORT=8080` and aligns the container port, Service, probes, and ConfigMap URL. Keep port `8080` when modifying the Deployment, or grant the required low-port capability in a controlled image variant.

### The dashboard stays behind the startup probe

The startup probe calls `POST /api/wm-session` to warm the anonymous session path. Check the application log and verify that `WM_SESSION_SECRET` contains at least 32 characters:

```bash
kubectl logs -n <namespace> <deployment-pod> -c <app-name> --tail=200
kubectl get deployment -n <namespace> <app-name> -o yaml | grep -A2 WM_SESSION_SECRET
curl -X POST https://<app-host>/api/wm-session
```

A successful response contains `{"ok":true,...}` and a signed `wms_` token. Rotate the secret only with a planned restart because existing browser sessions become invalid.

### Feed panels or map layers remain empty

Several providers require optional credentials, and some public providers rate-limit cloud egress. Add the relevant key from the [self-hosting guide](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md#-api-keys) to the World Monitor or AIS relay Deployment, restart the Pod, and inspect the provider-specific log line. Check namespace egress, DNS, and provider status when a key is already present.

### Pro panels or account sign-in are unavailable

The published Docker image has sign-in disabled, and this template sets `WORLDMONITOR_SELFHOST_RELAY=off`. The free dashboard, public feeds, anonymous session routes, and locally configured operator routes remain available. A custom build with hosted identity and a full entitlement backend is outside the template’s tested scope.

### The public route returns HTTP 502 after startup

Confirm all application and Redis Pods are Ready, then inspect Services and the Ingress:

```bash
kubectl get pods,services,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <deployment-pod> -c <app-name> --tail=200
curl -v https://<app-host>/api/sidecar-health
```

The first startup includes image extraction, Redis initialization, and sidecar warm-up. Retry after the five-minute startup window. Verify the Ingress backend uses the `<app-name>` Service on port `80`.

### Getting Help

- [World Monitor self-hosting guide](https://github.com/koala73/worldmonitor/blob/main/SELF_HOSTING.md)
- [World Monitor documentation](https://www.worldmonitor.app/docs/documentation)
- [World Monitor data sources](https://www.worldmonitor.app/docs/data-sources)
- [World Monitor GitHub issues](https://github.com/koala73/worldmonitor/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

World Monitor source code is licensed under the [GNU Affero General Public License v3.0](https://github.com/koala73/worldmonitor/blob/main/LICENSE). The project name and wordmark identify the official hosted site; review the upstream license and trademark policy before modifying, distributing, or operating a public instance.
