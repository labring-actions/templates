# Deploy and Host OpenStock on Sealos

OpenStock is a self-hosted stock research workspace with market dashboards, company pages, TradingView charts, persistent watchlists, named lists, and Finnhub quotes and news. This Sealos template runs the pinned OpenStock container with a KubeBlocks MongoDB cluster, a generated Better Auth secret, a public HTTPS endpoint, and a measured low-load resource profile.

![OpenStock website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openstock/website-screenshot.webp)

## About Hosting OpenStock

The template deploys one web Deployment and one single-replica KubeBlocks MongoDB `8.0.4` cluster. The Next.js application listens on port `3000`, saves accounts, sessions, starred symbols, named lists, and other application data in MongoDB, and publishes the complete workspace through one generated HTTPS hostname.

The prebuilt OpenStock image runs in its `cached` data mode. Quotes are cached and refreshed hourly, while TradingView charts and company views remain interactive. The shipped template does not enable realtime price alerts, SMTP email delivery, or Inngest background jobs; those features require a custom build and additional credentials documented by the upstream project.

Sign-in is public and account creation is self-service. OpenStock does not seed an administrator account, and the first registered visitor has ordinary user privileges. Add access controls in front of the deployment when registration should be limited to a private group.

## Common Use Cases

- **Personal stock research workspace**: Track a watchlist, inspect company pages, and review quotes, financials, technicals, and charts from one self-hosted interface.
- **Named watchlist organization**: Group symbols into persistent named lists that survive Pod replacement and remain tied to the user account.
- **Market exploration**: Browse supported markets, index pulse data, company profiles, and recent market news with a personal Finnhub API key.
- **Private investing dashboard**: Run the application with your own MongoDB data volume and generated HTTPS hostname behind a controlled Sealos workspace.
- **Small-team research instance**: Share one deployment and MongoDB cluster while each user keeps an independent OpenStock account.

## Dependencies for OpenStock Hosting

- A Sealos workspace able to schedule the combined `2.5` CPU and `768Mi` memory limits of the web application and MongoDB cluster, plus `1Gi` of persistent storage.
- A required Finnhub API key from a free account. One or more comma-separated keys can be supplied to increase the available request pool.
- Outbound HTTPS access from the cluster to Finnhub for quotes, company data, search, and news, and to the market-data endpoints used by supported regional markets.
- A modern browser able to render the TradingView chart and financials widgets.
- The template includes MongoDB. No Redis cache, object-storage bucket, message broker, or external database is required.
- Realtime quotes, email price alerts, welcome emails, and weekly digests require a custom realtime build plus Inngest, Nodemailer, and optional AI-provider configuration that the shipped template does not expose.

### Deployment Dependencies

- [OpenStock official website](https://openstock.opendevsociety.org/) - Product overview, public features, and hosted application.
- [OpenStock GitHub repository](https://github.com/Open-Dev-Society/OpenStock) - Application source, release history, and self-hosting documentation.
- [OpenStock self-hosting guide](https://github.com/Open-Dev-Society/OpenStock#self-hosting) - Environment variables, Docker Compose, prebuilt image, and realtime-build guidance.
- [OpenStock Docker Compose](https://github.com/Open-Dev-Society/OpenStock/blob/86506cf5520ca628f010e645703cd24f4c176d71/docker-compose.yml) - Official application and MongoDB topology used as the conversion baseline.
- [OpenStock container image](https://github.com/Open-Dev-Society/OpenStock/pkgs/container/openstock) - Official GHCR image for amd64 and arm64.
- [Finnhub API dashboard](https://finnhub.io/dashboard) - Free API key creation and request management.
- [OpenStock issues](https://github.com/Open-Dev-Society/OpenStock/issues) - Upstream support and defect reports.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/openstock`)**: Defines the title, official URLs, bilingual descriptions and README links, icon, screenshot, generated `app_name`, `app_host`, and 64-character `better_auth_secret`, plus the required `finnhub_api_key` input.
- **OpenStock Deployment (`${{ defaults.app_name }}`)**: Runs one application replica with `revisionHistoryLimit: 1` and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting, uses `RuntimeDefault` seccomp, disables privilege escalation, and drops all Linux capabilities.
- **OpenStock container (`${{ defaults.app_name }}`)**: Runs the pinned Next.js image, listens on named port `http` at `3000/tcp`, and serves the marketing pages, sign-up and sign-in routes, dashboard, watchlist, stock pages, profile, and public stock pages.
- **KubeBlocks MongoDB Cluster (`${{ defaults.app_name }}-mongo`)**: Runs the `mongodb-8.0.4` component with one replica, `500m` CPU / `512Mi` memory limits, `50m` CPU / `51Mi` memory requests, and one 1Gi ReadWriteOnce `data` claim using the `openebs-backup` storage class. Its `Delete` termination policy removes database resources with the deployment unless a backup is made first.
- **MongoDB credentials and RBAC**: KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster. The application reads the root password from Secret `${{ defaults.app_name }}-mongo-mongodb-account-root`. The URI targets Service `${{ defaults.app_name }}-mongo-mongodb` on port `27017` with database `openstock` and `authSource=admin`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as `http` and forwards to container port `3000/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with managed TLS, HTTP-to-HTTPS redirect, 32Mi request bodies, 64k buffers, 300-second proxy read and send timeouts, and 30-day caching for common static asset extensions.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS root URL from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered template contains one Deployment, one single-replica MongoDB Cluster with a 1Gi claim, one Service, one Ingress, and one App entry. It creates no init container, Job, CronJob, sidecar, Redis, object-storage bucket, or local application volume.

**Configuration:**

- **Image and port**: `ghcr.io/open-dev-society/openstock:sha-86506cf@sha256:86ae0d0faea87c216af7ad6b723ddfb3256a61a571c92294df637cb4393ea22c`, with `imagePullPolicy: IfNotPresent`, container port `3000`, `PORT=3000`, and `HOSTNAME=0.0.0.0`.
- **Public URL and authentication**: `BETTER_AUTH_URL=https://<app-host>.<Sealos domain>`, `NODE_ENV=production`, and a generated 64-character `BETTER_AUTH_SECRET` sign Better Auth sessions. The shipped template supports email/password accounts; Google and GitHub sign-in are not configured.
- **Required market-data input**: `finnhub_api_key` is mandatory and becomes `FINNHUB_API_KEY`. The upstream code splits this value on commas and rotates the resulting keys when Finnhub returns HTTP `429`.
- **MongoDB connection**: The app receives `MONGO_PASSWORD` from the KubeBlocks Secret and constructs `MONGODB_URI` against the internal MongoDB Service. No database credentials are requested from the deployer.
- **Data mode**: The prebuilt image is compiled in `cached` mode, refreshing shared quotes hourly. Changing to `realtime` requires rebuilding with `NEXT_PUBLIC_OPENSTOCK_DATA_MODE=realtime`; this template intentionally uses the official prebuilt cached image.
- **Email and background jobs**: `NODEMAILER_EMAIL` and `NODEMAILER_PASSWORD` are unset, so welcome, reset, and alert email delivery is skipped and the log includes the upstream email-disabled warning. Inngest event and signing keys are also unset; sign-up succeeds even though the non-critical `app/user.created` event cannot be sent.
- **Persistence**: All durable application records live in the single-replica MongoDB Cluster on its 1Gi `data` claim. The application Pod is stateless and can be replaced without losing accounts, sessions, named lists, or watchlist entries.
- **Health probes**: Startup, readiness, and liveness request `GET /sign-in` on port `3000`. Startup uses a 5-second period, 5-second timeout, and failure threshold `60`; readiness uses 10 seconds, 5 seconds, and threshold `6`; liveness uses 30 seconds, 5 seconds, and threshold `3`.
- **Timezone and telemetry**: `TZ=Asia/Shanghai` and `NEXT_TELEMETRY_DISABLED=1`.
- **Runtime identity and security**: The upstream `node:22-alpine` image runs as its default `root` user. The Pod uses `RuntimeDefault` seccomp, disables privilege escalation, drops all capabilities, and does not mount a ServiceAccount token.
- **First-boot behavior**: KubeBlocks provisions MongoDB and its credentials before the web Pod can resolve the password Secret. The application then connects to MongoDB, serves the public marketing pages, and accepts its first self-registered account through `/sign-up`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenStock web | 200m | 2 | 25Mi | 256Mi | None |
| KubeBlocks MongoDB 8.0.4 | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data/db` |

Live Sealos validation on 2026-12-17 tested registration, sign-in, sign-out, named-list creation, AAPL retrieval, live Finnhub quotes and news, TradingView charts, Pod replacement, and a 60-second stability window. A `1` CPU limit recorded `36/184` throttled CFS periods (`19.6%`), while the final `2` CPU limit passed with a `0.618`-core peak and `2/314` throttled periods (`0.64%`) on the final rollout. The `128Mi` memory limit was OOMKilled during startup; `256Mi` passed the full workflow with a `178.4MiB` peak in the 119-second run and `170.8MiB` in the final 70-second sample, zero OOM kills, zero restarts, and no readiness flaps.

## Why Deploy OpenStock on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, database, storage, networking, and operations layer for OpenStock from one interface:

- **One-click deployment**: Create the web Deployment, KubeBlocks MongoDB Cluster, credentials, persistent claim, Service, Ingress, and App entry from one template.
- **Managed HTTPS access**: Publish an authenticated browser workflow through a generated public hostname and TLS certificate.
- **Persistent storage**: Keep accounts, sessions, watchlists, and named lists on the MongoDB claim across Pod replacements.
- **Kubernetes foundation**: Run the application and database with health probes, restart recovery, resource requests and limits, and visible workload state.
- **Resource cards and pay-as-you-go scaling**: Increase CPU, memory, or MongoDB storage when concurrent research sessions demand more capacity.
- **Canvas operations**: Inspect Pods, logs, events, cluster status, and storage usage in the same workspace.
- **AI dialog**: Review workload status and get operational guidance without leaving Sealos.

## Deployment Guide

1. Open the [OpenStock template](https://sealos.io/products/app-store/openstock) and click **Deploy Now**.
2. Keep the generated application name and host, paste a free Finnhub API key into `finnhub_api_key`, and submit the deployment. A comma-separated key pool is accepted; MongoDB credentials and the Better Auth secret are generated automatically.
3. A typical deployment completes in 2-3 minutes. First image pulls and database startup can take longer; open Canvas after deployment to follow the Deployment, MongoDB Cluster, PVC, Service, Ingress, and App entry.
4. Wait for the MongoDB Cluster to report `Running`, the `data` PVC to report `Bound`, and the OpenStock Pod to report `1/1 Running` with zero restarts.
5. Inspect the OpenStock log for `Ready`, `MongoDB Connected`, and the absence of repeated `Invalid API key` errors.
6. Open the App card or generated HTTPS URL, select **Create an account**, and complete the registration form.
7. Confirm that the dashboard loads index quotes and market news, then open **Watchlist**, create a named list, add a symbol such as `AAPL`, and verify that the row shows price and market-cap data.
8. Open `/stocks/AAPL` and confirm that the quote, company profile, TradingView chart, financials, and technicals load.
9. Sign out and sign back in, replace the web Pod, and confirm that the session or re-login flow, named list, and symbol remain available. Delete test accounts, lists, and unused deployments after validation.

## Login and Access

The access entry is `https://<app-host>.<Sealos domain>/`. Signed-out visitors are redirected to `/sign-in`.

OpenStock has no preseeded administrator or default password. Create an account at `/sign-up`:

1. Enter a full name, email address, and password. The tested password policy requires at least eight characters with uppercase, lowercase, and numeric characters.
2. Select a country, investment goal, risk tolerance, and preferred industry. These fields are required by the upstream sign-up server action and are used to tailor the optional welcome email.
3. Submit **Create account**. In the validated deployment, the account became active immediately and the browser entered `/dashboard`; email verification was not required when email delivery was disabled.
4. Open **Watchlist**, create a named list, add a symbol, and return to **Overview** or a stock page to confirm access.
5. Use the account menu to open `/profile` or **Sign out**. Sign in again at `/sign-in` with the same email and password.

The first account has ordinary user permissions; OpenStock does not create a privileged site administrator. Each visitor can self-register while the public Ingress remains reachable, so place an authenticating proxy or allowlist in front of the deployment when accounts should be restricted.

Password recovery uses `/forgot-password` and sends a Better Auth reset link through Nodemailer. The shipped template intentionally omits SMTP credentials, so the reset form reports that email is not configured. To enable password recovery, create a custom deployment with `NODEMAILER_EMAIL`, `NODEMAILER_PASSWORD`, and the generated `BETTER_AUTH_URL`, then verify outbound mail delivery before relying on it.

## Using OpenStock

After sign-in, **Overview** exposes the market selector, index pulse, leaders, quotes, and top stories. `/watchlist` stores the starred watchlist and named lists. The named-list workflow validated on Sealos created `Sealos QA Final256`, added `AAPL`, and displayed the live price and market capitalization in the list table.

Open a stock from search or a watchlist row to reach `/stocks/<symbol>`. The AAPL validation showed the Finnhub quote, market cap, day range, company profile, TradingView advanced chart, financials, technicals, and dividend information. TradingView widgets are embedded by the browser, while OpenStock server actions retrieve Finnhub data and cache responses according to the compiled data mode.

The shipped image uses cached hourly quotes. Realtime quotes and price alerts require a custom image built with `NEXT_PUBLIC_OPENSTOCK_DATA_MODE=realtime`, Inngest signing and event keys, an Inngest production app pointing to `https://<app-host>/api/inngest`, and working Nodemailer credentials. Welcome emails and weekly digests additionally depend on an upstream AI provider or Kit configuration. These optional components are outside the shipped Sealos template.

## Data Persistence and MongoDB

The web container stores no durable application state on its local filesystem. Accounts, sessions, watchlist records, named lists, and application metadata are written to the `openstock` database in the KubeBlocks MongoDB Cluster. Replacing the web Pod in the live test preserved the authenticated browser session, the named list, the AAPL entry, and the loaded price data.

MongoDB uses one replica and one 1Gi ReadWriteOnce claim mounted under `/data/db`. The root password is generated in Secret `${{ defaults.app_name }}-mongo-mongodb-account-root` and injected as `MONGO_PASSWORD`; the application receives the complete internal connection URI without exposing the database through a public Service.

Deleting the deployment also deletes the MongoDB Cluster and its claim because the template uses `terminationPolicy: Delete`. Make a logical backup before removing or replacing the volume. For a larger dataset, expand the claim with a storage class that supports volume expansion or redeploy with a larger MongoDB storage request and restore the backup.

## Scaling

This template fixes the web Deployment to one replica and MongoDB to one replica. MongoDB is the only stateful component and uses a single ReadWriteOnce volume, while the template publishes one Service and one Ingress. Vertical scaling through the Deployment resource card is the supported path: increase CPU or memory one Sealos ladder step at a time, then perform a fresh rollout and repeat registration or login, named-list creation, stock loading, log review, OOM checks, and a 60-second stability window.

The validated profile uses `200m` CPU / `25Mi` memory requests and `2` CPU / `256Mi` memory limits. For more simultaneous users or heavier server rendering, raise the web resources first and verify CPU throttling and memory headroom. Horizontal web scaling requires a higher-capacity MongoDB topology and a deliberate update to the fixed replica annotations; the shipped single-replica template does not configure that topology. Deploying multiple independent instances is the simplest way to separate workloads that do not need to share accounts.

MongoDB begins with a 1Gi data claim. Monitor PVC usage in Canvas, retain only needed accounts and lists, and expand storage before the claim fills. A larger database topology should use a replicated KubeBlocks configuration and tested failover rather than multiple replicas sharing one ReadWriteOnce volume.

## Troubleshooting

### The web Pod waits with a missing MongoDB Secret

The Deployment references `${{ defaults.app_name }}-mongo-mongodb-account-root`, which KubeBlocks creates during database provisioning. If the Pod reports `CreateContainerConfigError` or `secret not found`, inspect the database cluster and events first:

```bash
kubectl get cluster,pvc,pod,secret -n <namespace> | grep <app-name>
kubectl describe cluster <app-name>-mongo -n <namespace>
kubectl get events -n <namespace> --sort-by=.lastTimestamp
```

Wait for the MongoDB Cluster to reach `Running`, its `data` PVC to become `Bound`, and the root Secret to appear. Restarting only the web Pod before the database is ready does not create the missing credentials.

### Quotes show HTTP 401 or no recent news

`401 Invalid API key` means `FINNHUB_API_KEY` is empty, expired, mistyped, or rate-limited. Replace it with a key from [Finnhub](https://finnhub.io/dashboard). The template accepts comma-separated keys and the application rotates them when Finnhub returns HTTP `429`.

Finnhub requests time out after five seconds. During validation, one `/news` timeout triggered a short in-memory failure cooldown and showed no recent news while quotes and watchlists stayed healthy. After the cooldown, a reload recovered real headlines. Check the Pod log for `Error fetching quote` or `getNews error`, confirm cluster egress to `finnhub.io`, and retry with a valid key.

### The Pod is OOMKilled or becomes slow

A `128Mi` limit was OOMKilled during startup. A `1` CPU limit recorded `19.6%` CFS throttling during the acceptance flow. Keep the validated `2` CPU / `256Mi` limits for low-load use, and raise them for concurrent users or heavy rendering.

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --tail=300
kubectl top pod -n <namespace> <app-pod>
```

Confirm OOM state in the container status, then increase memory one Sealos tier and repeat a fresh rollout. Do not lower the limit below `256Mi`.

### Email, password reset, or price alerts are unavailable

The log states that `NODEMAILER_EMAIL` and `NODEMAILER_PASSWORD` are missing, and sign-up can log an Inngest event-key warning. These are expected with the shipped cached image: email delivery and Inngest background jobs are not configured. The account still works for sign-in, quotes, news, watchlists, and named lists.

Password reset requires Nodemailer credentials. Email price alerts additionally require a custom realtime build, both Inngest keys, and an Inngest app registered for `/api/inngest`. Add those values in a custom deployment and rebuild the image when changing `NEXT_PUBLIC_OPENSTOCK_DATA_MODE`.

### The log shows a Next.js streaming TypeError

The validated release occasionally logs `controller[kState].transformAlgorithm is not a function` during startup or page rendering. Pages, sign-in, watchlists, quotes, news, and Pod replacement remained functional with zero restarts. Treat a repeated error accompanied by failed pages as an application issue to report upstream; a single warning without user-visible failure did not affect acceptance.

### Public visitors can create accounts

OpenStock has no built-in administrator approval or invitation gate. Any visitor who can reach `/sign-up` can create an ordinary account. Restrict the Ingress with an authenticating proxy, network policy, or workspace-level access control before storing private watchlists.

### Getting Help

- [OpenStock self-hosting documentation](https://github.com/Open-Dev-Society/OpenStock#self-hosting)
- [OpenStock issues](https://github.com/Open-Dev-Society/OpenStock/issues)
- [Finnhub API documentation](https://finnhub.io/docs/api)
- [Sealos documentation](https://sealos.io/docs)

## License

OpenStock is distributed under the [GNU Affero General Public License v3.0](https://github.com/Open-Dev-Society/OpenStock/blob/86506cf5520ca628f010e645703cd24f4c176d71/LICENSE). Operators who modify the application and make it available over a network must review the AGPL source-availability obligations. This Sealos template follows the templates repository license.
