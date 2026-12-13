# Deploy and Host Swetrix on Sealos

Swetrix is a self-hosted, cookieless web analytics platform with traffic reports, custom events, funnels, error tracking, performance monitoring, and optional session replay storage. This Sealos template runs Swetrix Community Edition 5.5.4 with nginx, ClickHouse, KubeBlocks Redis, a private object-storage bucket, a public HTTPS endpoint, and a measured resource profile.

![Swetrix official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/swetrix/website-screenshot.webp)

## About Hosting Swetrix

Swetrix gives product, marketing, and engineering teams a browser workspace for understanding visitors without cookies or cross-site tracking. The application combines real-time traffic charts, referrers, campaigns, devices, countries, custom events, sessions, funnels, performance data, errors, and project-level access controls in one analytics interface.

This template creates six long-running Pods: one nginx entry Deployment, one frontend Deployment, one API Deployment, one ClickHouse StatefulSet, and a KubeBlocks Redis Cluster with one Redis Pod and one Sentinel Pod. nginx routes `/` to the frontend and `/backend/` to the API. ClickHouse stores analytics events, Redis handles application caching and sessions, and the optional Sealos ObjectStorageBucket stores session replay segments in a private bucket.

The first registered account becomes the instance administrator. Registration is then closed because the template sets `DISABLE_REGISTRATION=true`; Swetrix permits the first account while the user table is empty. Analytics data and replay metadata use separate persistence paths: ClickHouse uses a 1Gi volume, Redis and Sentinel each use a 1Gi volume, and the object bucket uses Sealos object storage.

## Common Use Cases

- **Privacy-first website analytics**: measure visitors, pageviews, sources, campaigns, devices, and locations without cookies or a consent banner.
- **Product analytics**: record custom events, sessions, goals, profiles, and conversion funnels for a SaaS product or storefront.
- **Frontend observability**: collect real-user performance metrics and client-side errors alongside traffic reports.
- **Conversion research**: review user journeys, drop-off points, experiments, and session replays in one project.
- **Multi-site reporting**: create separate projects and tracking snippets for marketing sites, documentation, and applications.
- **Sovereign analytics hosting**: keep project data, event history, and replay recordings inside a Sealos namespace.

## Dependencies for Swetrix Hosting

The template supplies nginx, frontend, API, ClickHouse, Redis, Sentinel, generated credentials, health probes, the HTTPS Ingress, and the Sealos App entry. A namespace needs capacity for six Pods, up to `6` CPU and `2.5Gi` memory in declared limits, `3Gi` persistent storage, and the optional private object bucket.

Core analytics works with the bundled services. Session recording requires `enable_s3_storage=true` and a private S3-compatible bucket; the template creates and wires that bucket automatically. SMTP uses `SMTP_MOCK=true`, so password-recovery messages are written to the API log. Configure an external S3 access path or SMTP service only when those capabilities must leave the namespace.

The tracked website needs a public route to the Swetrix deployment because the browser posts events to `https://<app-host>/backend`. Ad blockers may block analytics requests; test the tracking script with protections paused when diagnosing missing pageviews.

### Deployment Dependencies

- [Swetrix official website](https://swetrix.com/) - Product overview, live demo, cloud plans, and feature comparison
- [Swetrix documentation](https://swetrix.com/docs/) - Product, analytics, API, and project guides
- [Self-hosting guide](https://swetrix.com/docs/selfhosting/how-to) - Docker-based Community Edition installation
- [Self-hosting configuration reference](https://docs.swetrix.com/selfhosting/configuring) - Environment variables, SMTP, authentication, and storage settings
- [Session replay setup](https://swetrix.com/docs/selfhosting/session-replays) - Private S3-compatible bucket configuration and replay retention
- [Swetrix GitHub repository](https://github.com/Swetrix/swetrix) - Source code, releases, issues, and contributor documentation
- [Swetrix 5.5.4 release](https://github.com/Swetrix/swetrix/releases/tag/v5.5.4) - Upstream release used by this template
- [Official self-hosting Compose topology](https://github.com/Swetrix/selfhosting/blob/7b277ab1975e9471a76f2c94e7253f8c0077eb0f/compose.yaml) - Frontend, API, ClickHouse, Redis, nginx, and environment wiring
- [Swetrix API container](https://hub.docker.com/r/swetrix/swetrix-api) - Published API image tags
- [Swetrix frontend container](https://hub.docker.com/r/swetrix/swetrix-fe) - Published frontend image tags
- [Swetrix GitHub issues](https://github.com/Swetrix/swetrix/issues) - Upstream defect reports and support
- [Swetrix Discord](https://swetrix.com/discord) - Community support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **nginx Deployment and ConfigMap**: one nginx `1.31.8-alpine` replica; the ConfigMap mounts `/etc/nginx/conf.d/default.conf`, proxies `/` to the frontend and `/backend/` to the API, sets forwarded headers, and permits replay requests up to 15 MiB.
- **Frontend Deployment**: one official Swetrix frontend container on port `3000`; receives `BASE_URL` and the internal `API_ORIGIN`.
- **API Deployment**: one official Swetrix API container on port `5005`; handles event collection, account and project APIs, session replay coordination, and public `/backend/` traffic.
- **API init containers**: `wait-for-clickhouse` and `wait-for-redis` poll their services for up to six minutes before the API starts.
- **ClickHouse StatefulSet**: one ClickHouse `26.8.36.3-alpine` replica on ports `8123` and `9000`, with a 1Gi volume at `/var/lib/clickhouse`.
- **ClickHouse ConfigMaps**: mount network, memory, logging, user-profile, and password settings for low-memory operation.
- **KubeBlocks Redis Cluster**: Redis `7.2.7` and Redis Sentinel `7.2.7`, each with one replica and one 1Gi volume. Sentinel provides the internal Redis discovery path used by the API.
- **KubeBlocks support resources**: a ServiceAccount, Role, and RoleBinding support the Redis Cluster resources managed by KubeBlocks.
- **ObjectStorageBucket**: created when `enable_s3_storage=true`; it is private and stores session replay segments beneath `session-replays/`.
- **Disabled-storage ConfigMap**: created when `enable_s3_storage=false`; the API runs core analytics with empty replay endpoint and bucket values.
- **Application Services**: ClusterIP Services expose nginx `80`, frontend `3000`, API `5005`, ClickHouse `8123/9000`, and KubeBlocks Redis/Sentinel ports inside the namespace.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/` and `/backend/`, with TLS, a `32m` request-body limit, 64k buffers, 300-second upstream timeouts, and 30-day static-asset caching.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Security context**: ClickHouse, API, frontend, and init containers use explicit non-root users where supported; seccomp uses `RuntimeDefault`, privilege escalation is disabled, and container capabilities are dropped.

**Configuration:**

- **Images**: API `swetrix/swetrix-api:v5.5.4@sha256:4444c3445e1d7b233e20371771ed044b335c1d952cd20b8fb2cc984ddedb653d`; frontend `swetrix/swetrix-fe:v5.5.4@sha256:29edb8211782bf6a4487d09b460861fbf740d12520920b2e608b7d990e2eb4ed`; nginx `nginx:1.31.8-alpine@sha256:fed7e14be83cbd2661a75cdc5b872d936cf155d46c327084d30b8df19ae88d72`.
- **Data images**: ClickHouse `clickhouse/clickhouse-server:26.8.36.3-alpine@sha256:f5443f9ffa48f0154cdd50cab39fed732201762574a27f04f1f564bbba81832d`; Redis and Sentinel use KubeBlocks `redis-7` and `redis-sentinel-7` service version `7.2.7`.
- **Generated defaults**: `app_name` and `app_host` use `swetrix-<random>`; `secret_key_base` is a generated 64-character value; `clickhouse_password` is a generated 32-character value.
- **Storage input**: `enable_s3_storage` is a boolean and defaults to `false`. Set it to `true` at deployment to create the private bucket and enable replay uploads, playback, retention cleanup, and MP4 export.
- **Replay storage wiring**: `SESSION_REPLAY_S3_ENDPOINT`, `SESSION_REPLAY_S3_BUCKET`, access keys, region `us-east-1`, and path-style access are populated from the Sealos bucket Secret.
- **Public URL**: `BASE_URL`, the Ingress host, and the App entry use `https://<app_host>.<Sealos domain>`.
- **Ports and routes**: frontend `3000/tcp`, API `5005/tcp`, nginx `80/tcp`, ClickHouse `8123/tcp` and `9000/tcp`; only nginx is public. The API is public under `/backend/`.
- **Authentication behavior**: `DISABLE_REGISTRATION=true` closes public registration after the first account exists. The first account created at `/signup` becomes the instance administrator.
- **Generated database credentials**: ClickHouse uses the template input password; KubeBlocks generates the Redis password and account Secret.
- **ClickHouse tuning**: analytics inserts use `async_insert=0`, request parallelism is reduced, soft query threads are limited to one, logging is muted, and the mark cache is bounded to 512MiB.
- **Email behavior**: `SMTP_MOCK=true`; recovery links are generated for `/password-reset/<token>`, remain valid for 12 hours in Redis, and their email content is written to the API log.
- **Disabled integrations**: external integrations, Telegram, and Sentry are disabled. OIDC is left unconfigured.
- **Persistence**: ClickHouse uses 1Gi at `/var/lib/clickhouse`; Redis uses 1Gi; Sentinel uses 1Gi. Replay objects use Sealos object storage when enabled.
- **Health checks**: frontend, API, ClickHouse, and nginx use HTTP startup, readiness, and liveness probes. API startup allows up to six minutes for ClickHouse and Redis.
- **Timezone**: application, ClickHouse, frontend, and nginx containers use `Asia/Shanghai`.
- **Request limits**: the nginx replay route accepts 15 MiB; the Sealos Ingress accepts up to 32 MiB per request.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx container | 50m | 500m | 12Mi | 128Mi | - |
| Frontend container | 200m | 2 | 51Mi | 512Mi | - |
| API container | 200m | 2 | 51Mi | 512Mi | - |
| `wait-for-clickhouse` init container | 50m | 500m | 12Mi | 128Mi | - |
| `wait-for-redis` init container | 50m | 500m | 12Mi | 128Mi | - |
| ClickHouse container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/var/lib/clickhouse` |
| Redis 7.2.7 component | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel 7.2.7 component | 50m | 500m | 51Mi | 512Mi | 1Gi |

Live Sealos validation registered the first administrator, completed onboarding, created project `Final QA`, recorded one user and three pageviews, and opened a three-event session replay in the player canvas. After replay playback, the six application Pods remained Ready with zero restarts; an instant sample showed the API near `269Mi`, frontend near `207Mi`, ClickHouse near `140Mi`, and the remaining components near `98Mi` combined. The `2` CPU limits held API cold-start throttling at `6.38%` and frontend throttling at `7.47%`. A private-bucket upload and readback produced matching SHA-256 digests, and an anonymous bucket request returned HTTP `403`.

## Why Deploy Swetrix on Sealos?

- **One-click analytics stack**: create the public entry, frontend, API, ClickHouse, Redis, Sentinel, storage, HTTPS route, and App entry from one template.
- **Private replay storage**: attach a Sealos-managed private bucket for session recordings and keep access keys inside the namespace.
- **Persistent analytics history**: keep ClickHouse event data, Redis state, replay objects, projects, and accounts across Pod replacement.
- **Public HTTPS tracking endpoint**: collect events from any website through the generated Sealos certificate and domain.
- **Measured resources**: start with CPU and memory profiles tested through registration, onboarding, tracking, replay recording, and playback.
- **Kubernetes operations**: inspect workloads, logs, events, Services, Ingress, PVCs, KubeBlocks resources, and object storage from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust workload resources from cards and expand each persistent volume independently.
- **Compact community deployment**: run analytics, errors, performance, funnels, and replay workflows inside one namespace.

## Deployment Guide

1. Open the [Swetrix template](https://sealos.io/products/app-store/swetrix) and click **Deploy Now**.
2. Keep the generated application name and host, then set `enable_s3_storage=true` when session replays are required.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas to watch the six Pods, three PVCs, Services, Ingress, Redis Cluster, object bucket, and App entry.
4. Wait for nginx, frontend, API, and ClickHouse to report `1/1 Running`, and both Redis components to report Ready.
5. Open `https://<app-host>/signup` immediately and create the first account. This account becomes the instance administrator.
6. Complete `/onboarding` by selecting a language, naming the project, and entering the website URL. The tracking-script step can be skipped and revisited later.
7. Add the generated tracking snippet to the monitored website and confirm a pageview appears in **Traffic**.
8. To test replay storage, start a replay with the current tracker and confirm the recording appears in the project's **Replays** tab.

## Access and First Login

The entry is `https://<app-host>`, the sign-in page is `/login`, and the first-account page is `/signup`. Swetrix allows the first account even with `DISABLE_REGISTRATION=true`; after that account exists, later self-service registrations are rejected.

First login:

1. Open `https://<app-host>/signup`.
2. Enter an email address and a password of at least eight characters, then submit the form.
3. Complete `/onboarding`: choose the interface language, enter a project name, enter the website URL, and finish the project setup.
4. Open **Traffic** and confirm the project dashboard loads.
5. Use the account menu to sign out, then open `/login` and sign in again to verify the persisted administrator account.
6. Create additional projects or invite collaborators from the project settings.

Password recovery starts at `/recovery`. The API creates a 12-hour token and sends a `/password-reset/<token>` link. This template uses `SMTP_MOCK=true`, so the recovery email is printed in the API log:

```bash
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200 | grep -i -A8 'password'
```

Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, FROM_EMAIL, and `SMTP_MOCK=false` when recovery and notification email must be delivered outside the cluster.

## Using Swetrix

- **Traffic analytics**: review visitors, pageviews, sources, campaigns, countries, devices, browsers, pages, entry pages, and exit pages.
- **Events and goals**: send custom events and event properties from the tracker, then use them in goals and reports.
- **Sessions and profiles**: inspect visits, user journeys, session metadata, and identified profiles.
- **Funnels**: define ordered steps and measure conversion and drop-off between them.
- **Performance monitoring**: collect TTFB, DNS, TLS, render, and other real-user timing data.
- **Error tracking**: aggregate browser errors and open affected sessions.
- **Feature flags and experiments**: configure project-level flags and compare experiment outcomes.
- **Team access**: invite project collaborators and manage roles.
- **Data export**: download report data and use the statistics API for automation.

### Analytics and Session Replays

Use the public API prefix when initializing the tracker:

```javascript
swetrix.init("YOUR_PROJECT_ID", {
  apiURL: "https://<app-host>/backend",
});

await swetrix.startSessionReplay({ privacy: "total" });
```

Replay recording requires `enable_s3_storage=true`; core analytics remains available when the bucket branch is disabled. Recordings are private, playable in the project's **Replays** tab, retained for 30 days by default, and can be exported to MP4. Keep ClickHouse and the bucket on the same backup schedule because project metadata and replay objects are both needed for a complete recovery.

## Scaling

The template runs one nginx, frontend, API, ClickHouse, Redis, and Sentinel replica. ClickHouse, Redis, and Sentinel use ReadWriteOnce volumes, and the API acts as the single primary replay coordinator. This provides a tested single-writer deployment with predictable replay cleanup and object retention.

The frontend is stateless, while horizontal API and ClickHouse scaling require a reviewed topology with shared replay storage, coordinated primary-node behavior, ClickHouse replication, and a production Redis topology. Keep the current six-Pod layout at one replica unless those constraints are addressed explicitly.

Vertical scaling is available from each workload resource card. The tested API and frontend profile uses `200m` CPU and `51Mi` memory requests with `2` CPU and `512Mi` memory limits. Raise API memory before large replay exports or high event concurrency, and raise frontend memory for many concurrent dashboard sessions. ClickHouse, Redis, and Sentinel each use `50m` CPU and `51Mi` memory requests with a `500m` CPU and `512Mi` memory limit; increase ClickHouse CPU and memory before sustained high-volume ingestion.

ClickHouse, Redis, and Sentinel each start with 1Gi. Expand `/var/lib/clickhouse` as event history, replays metadata, and indexes grow; expand the Redis volumes as sessions and cache keys grow. Expand or replace the object bucket according to replay count, retention period, and MP4 export retention.

## Troubleshooting

### First-user registration returns HTTP 500

The API writes the account row and then reads the generated identifier. ClickHouse asynchronous inserts can return before the row is readable and cause this failure. The template sets `async_insert=0` in the ClickHouse user profile to keep registration reads consistent.

Confirm the mounted profile and inspect the API log:

```bash
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
kubectl get configmap -n <namespace> <app-name>-clickhouse -o yaml | grep -A3 async_insert
```

After the first account exists, `/signup` is expected to reject additional registrations. Create teammates through project invitations or manage the administrator through an existing account.

### The public page returns HTTP 502 during first startup

The API init containers wait for ClickHouse and Redis before the application starts. Initial image pulls, ClickHouse initialization, and the Redis Cluster can take several minutes:

```bash
kubectl get pod,pvc,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-clickhouse --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-redis --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

Wait for ClickHouse, Redis, Sentinel, API, frontend, and nginx to report Ready. Resolve pending storage claims or image-pull events before restarting workloads.

### Replays are missing or fail to play

Confirm the deployment used `enable_s3_storage=true`, then inspect the API environment, bucket resource, and API log:

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get deployment -n <namespace> <app-name>-api -o yaml | grep -A4 SESSION_REPLAY
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200 | grep -i -E 's3|replay|storage'
```

The tracker must initialize with the public `/backend` route and call `startSessionReplay`. Anonymous bucket access should return HTTP `403`; replay playback uses the API, so public bucket access is unnecessary.

### Password recovery email does not arrive

`SMTP_MOCK=true` in this template. The recovery link is written to the API log instead of being delivered by email. Read the log with the command in **Access and First Login**, then supply real SMTP settings and set `SMTP_MOCK=false` for external delivery.

### Pageviews do not appear

Verify the tracker uses `https://<app-host>/backend`, the published host resolves, and the browser is not blocking the analytics request. Inspect nginx and API traffic for `/backend/`, and confirm the project identifier matches the one shown in project settings:

```bash
kubectl logs -n <namespace> deployment/<app-name> --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

### ClickHouse reports low available disk space

ClickHouse logs a warning when its volume approaches the startup headroom. Expand the `/var/lib/clickhouse` claim before it fills and keep the object bucket on a matching retention schedule. Use the Sealos volume card to grow the claim, then verify the StatefulSet and ClickHouse readiness.

### Getting Help

- [Swetrix documentation](https://swetrix.com/docs/)
- [Self-hosting guide](https://swetrix.com/docs/selfhosting/how-to)
- [Session replay setup](https://swetrix.com/docs/selfhosting/session-replays)
- [Swetrix GitHub issues](https://github.com/Swetrix/swetrix/issues)
- [Swetrix Discord](https://swetrix.com/discord)
- [Sealos documentation](https://sealos.io/docs)

## License

Swetrix Community Edition is licensed under the [GNU Affero General Public License v3.0](https://github.com/Swetrix/swetrix/blob/v5.5.4/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
