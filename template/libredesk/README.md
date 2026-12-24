# Deploy and Host LibreDesk on Sealos

LibreDesk is an open-source customer support desk for shared email, live chat, and WhatsApp inboxes, with a help center, automation, reporting, and AI assistance. This Sealos template runs LibreDesk v2.10.0 in a single StatefulSet with KubeBlocks PostgreSQL 16.4, KubeBlocks Redis 7.2.7 with Sentinel, a PostgreSQL initialization Job, a 1Gi uploads volume, and public HTTPS plus WebSocket ingress routes.

![LibreDesk website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libredesk/website-screenshot.webp)

## About Hosting LibreDesk

LibreDesk gives a support team one self-hosted workspace for customer conversations. Agents can manage shared inboxes, reply to live chat visitors, organize conversations with teams and tags, publish a help center, automate routing, and review response and resolution reports. The template provisions the official LibreDesk v2.10.0 image together with PostgreSQL for structured application data and Redis for queues, sessions, and real-time coordination.

The deployment starts with a required administrator password input. On the first bootstrap run, LibreDesk installs its database schema, creates the built-in `System` administrator with that password, and applies all included migrations. A fresh deployment then opens the sign-in page, and the administrator can create a Live Chat inbox immediately. Email, WhatsApp, Google or Microsoft sign-in, and AI providers are optional integrations that require additional external credentials after deployment.

## Common Use Cases

- **Shared customer support inbox**: give multiple agents one place to read, assign, tag, snooze, and resolve customer conversations.
- **Website live chat**: create a Live Chat inbox inside LibreDesk and embed its widget on a public website without an external messaging provider.
- **Help center and knowledge base**: publish searchable help articles and use them to support customers and AI-assisted replies.
- **Support automation and SLA tracking**: route conversations automatically, apply saved replies with macros, and monitor response targets through SLA policies.
- **Self-hosted service desk**: keep customer conversations, account data, knowledge content, and file uploads on infrastructure controlled by your team.
- **Reporting and quality review**: inspect response times, resolution rates, agent activity, CSAT responses, and activity logs from the administrator workspace.

## Dependencies for LibreDesk Hosting

This template creates one StatefulSet with four init containers and the LibreDesk server, a KubeBlocks PostgreSQL 16.4.0 cluster with a database initialization Job, a KubeBlocks Redis 7.2.7 cluster with separate Redis and Sentinel components, one ClusterIP Service, a root HTTP Ingress, a WebSocket Ingress for `/ws` and `/widget/ws`, a generated ConfigMap, and a Sealos App entry. No external database, Redis service, object storage bucket, or email provider is required to start the application.

Public HTTPS is supplied by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. The root Ingress forwards all application and API traffic to the LibreDesk Service on port `80`, while the secondary Ingress forwards `/ws` and `/widget/ws` with WebSocket protocol settings and one-hour timeouts. The application connects to the KubeBlocks PostgreSQL Service with credentials from the `${{ defaults.app_name }}-pg-conn-credential` Secret and to the Redis Service with credentials from `${{ defaults.app_name }}-redis-redis-account-default`.

### Deployment Dependencies

- [LibreDesk website](https://libredesk.io/) - Official product website, feature overview, and hosted demo
- [LibreDesk GitHub repository](https://github.com/abhinavxd/libredesk) - Source code, releases, and issue tracker
- [LibreDesk installation guide](https://docs.libredesk.io/getting-started/installation) - Official Docker, binary, and PostgreSQL/Redis installation guidance
- [Official LibreDesk Docker Compose file](https://github.com/abhinavxd/libredesk/blob/v2.10.0/docker-compose.yml) - Upstream runtime topology, bootstrap command, and environment contract
- [LibreDesk live chat guide](https://docs.libredesk.io/configuration/livechat) - Widget setup and Live Chat inbox behavior
- [LibreDesk GitHub issues](https://github.com/abhinavxd/libredesk/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, networking, persistent storage, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **LibreDesk StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad replica annotations fixed at `1` minimum and `1` maximum. The Pod disables ServiceAccount token mounting, uses `fsGroup: 1000` with `OnRootMismatch`, enables `RuntimeDefault` seccomp, and runs its init and application containers as non-root UID/GID `1000:1000`.
- **`wait-for-postgres` init container**: uses the PostgreSQL 16.4 Alpine client image to run `pg_isready` against the KubeBlocks PostgreSQL connection Secret and waits up to 360 seconds for the `libredesk` database to accept connections. It runs as UID/GID `1000:1000` with all Linux capabilities dropped.
- **`wait-for-redis` init container**: uses the digest-pinned Redis 7.2.7 Alpine image to send an authenticated `PING` to the Redis Service and waits up to 360 seconds for `PONG`. It reads the password from the KubeBlocks Redis account Secret and runs as UID/GID `1000:1000`.
- **`prepare-data` init container**: runs BusyBox as UID/GID `1000:1000` and creates `/data/uploads` on the persistent volume before the LibreDesk bootstrap or server starts.
- **`bootstrap` init container**: runs with the pinned LibreDesk image and executes `./libredesk --install --idempotent-install --yes` followed by `./libredesk --upgrade --yes`. On a fresh database it installs the schema, creates the `System` user with `LIBREDESK_SYSTEM_USER_PASSWORD`, and runs every bundled migration. On later starts the install step is skipped and the upgrade step becomes a no-op when the schema is current.
- **LibreDesk server container (`${{ defaults.app_name }}`)**: runs `./libredesk` from `/libredesk` on port `9000`. It reads `/libredesk/config.toml` from the generated ConfigMap, stores uploads under `/data/uploads`, and connects to PostgreSQL and Redis through the KubeBlocks Secrets and Service DNS names.
- **KubeBlocks PostgreSQL cluster (`${{ defaults.app_name }}-pg`)**: a `postgresql-16.4.0` Cluster with one `postgresql` component, a dedicated ServiceAccount, Role, RoleBinding, a 1Gi `openebs-backup` data volume, and the standard `50m/51Mi` to `500m/512Mi` resource profile.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: waits for PostgreSQL with `pg_isready`, creates the non-default `libredesk` database when it does not exist, and verifies that the database is reachable. It uses the PostgreSQL 16.4 Alpine client image, runs as UID/GID `1000:1000`, and uses the KubeBlocks connection Secret.
- **KubeBlocks Redis cluster (`${{ defaults.app_name }}-redis`)**: a `redis-7.2.7` Cluster with `topology: replication`, one `redis` component and one `redis-sentinel` component, each with its own 1Gi `openebs-backup` volume and standard `50m/51Mi` to `500m/512Mi` resources. Redis provides queue, caching, and real-time coordination for LibreDesk.
- **Generated ConfigMap (`${{ defaults.app_name }}`)**: stores the `vn-configvn-toml` key with the full LibreDesk TOML configuration, including the public `root_url`, upload provider, PostgreSQL/Redis defaults, worker counts, rate limits, and application session settings. It is mounted read-only at `/libredesk/config.toml` through `subPath`.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80` and forwarding to the LibreDesk container's `http` port on `9000`.
- **Root HTTP Ingress (`${{ defaults.app_name }}`)**: publishes the HTTPS URL defined by `app_host`, redirects HTTP to HTTPS, forwards `/` to the application Service, accepts request bodies up to `32m`, sets 64k client and proxy buffers, disables proxy buffering, configures 300-second read and send timeouts, and caches common static assets for 30 days.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: routes `/ws` and `/widget/ws` to the same Service with `backend-protocol: WS`, disabled buffering, and 3600-second read and send timeouts so agent and visitor real-time connections stay open.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent storage**: `vn-data` is a 1Gi ReadWriteOnce volume claim mounted at `/data` for `/data/uploads`. PostgreSQL, Redis, and Redis Sentinel each use a separate 1Gi ReadWriteOnce KubeBlocks data claim on `openebs-backup`. No object storage bucket is created.

**Configuration:**

- **Images**: LibreDesk `libredesk/libredesk:v2.10.0@sha256:84a1640e169a0aa67c985b3530a8c7790171480ad6ddc6b8d53efb4467b478d2`; PostgreSQL client and init Job `public.ecr.aws/docker/library/postgres:16.4-alpine`; Redis client `redis:7.2.7-alpine@sha256:ddd16a9b1575a774c7e62956be8daa1de5b32cfb5c25b7a216aefed8e0919f9b`; data preparation `busybox:1.37.0`. KubeBlocks provisions PostgreSQL `16.4.0` and Redis `7.2.7`.
- **Generated defaults**: `app_name` and `app_host` follow `libredesk-<random>`; `libredesk_encryption_key` generates a random 32-character value shared by the bootstrap, server, and generated `config.toml`. Keep the key consistent for the lifetime of the deployment.
- **Template inputs**:

  | Input | Required | Default | Purpose |
  | --- | --- | --- | --- |
  | `system_user_password` | Yes | None | Initial password for the `System` administrator, at 10 to 72 characters with uppercase, lowercase, a number, and a special character |

- **Public and internal endpoints**: the public entry is `https://<app_host>.<Sealos domain>` and is written to `app.root_url`. The root Ingress covers `/`, the secondary Ingress covers `/ws` and `/widget/ws`, and health checks use `GET /health` on port `9000`. Inside the Pod, PostgreSQL is reached through `${{ defaults.app_name }}-pg-conn-credential`, and Redis uses `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379` with the `${{ defaults.app_name }}-redis-redis-account-default` password.
- **Runtime settings**: `TZ=Asia/Shanghai`; `LIBREDESK_UPLOAD__FS__UPLOAD_PATH=/data/uploads`; `config.toml` sets `app.log_level=info`, `app.env=prod`, `app.check_updates=false`, `app.server.address=0.0.0.0:9000`, `disable_secure_cookies=false`, `session_lifetime=9h`, `local_login_enabled=true`, `upload.provider=fs`, `max_file_upload_size=32`, and the listed 32 MB maximum request body. PostgreSQL and Redis host, port, user, and password values are injected from KubeBlocks Secrets rather than hardcoded in the ConfigMap.
- **Persistence and first-boot behavior**: `vn-data` retains uploaded files at `/data/uploads`; PostgreSQL stores application records and Redis stores queue and session state. The `pg-init` Job creates the `libredesk` database before bootstrap runs. Bootstrap installs the schema and the initial `System` user once, then upgrades idempotently on each restart. Deleting the Instance removes the application and KubeBlocks claims.
- **Health probes**: the LibreDesk server uses `GET /health` for startup, readiness, and liveness checks. The startup probe runs every 5 seconds with 60 failures allowed; readiness runs every 10 seconds with 3 failures allowed; liveness runs every 20 seconds with 3 failures allowed. A healthy response is HTTP `200` with `{"status":"success","data":true}`.
- **Security context**: the Pod uses `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp. Every application and init container runs as UID/GID `1000:1000` with `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped. The Pod disables ServiceAccount token mounting.
- **Authentication and recovery**: local login is enabled and the built-in administrator username is `System`; there is no default password. The required `system_user_password` input supplies the first password. The template configures no SMTP or external identity provider, so password-reset email delivery and invitation email delivery require an external email integration after deployment. The administrator password can be reset inside the running container with the official command.
- **Channel behavior**: Live Chat works without external credentials and is ready to create in the admin inbox screen. Email channels require IMAP/SMTP or Google/Microsoft OAuth settings, WhatsApp requires Meta Cloud API credentials, and AI features require a separate provider configuration. None of those external integrations are prefilled by this template.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-redis` init container | 50m | 500m | 12Mi | 128Mi | None |
| `prepare-data` init container | 50m | 500m | 12Mi | 128Mi | Shared 1Gi ReadWriteOnce at `/data` |
| `bootstrap` init container | 50m | 500m | 12Mi | 128Mi | None |
| LibreDesk server container | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce at `/data` |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL component | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| Redis component | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| Redis Sentinel component | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

The final profile was validated on Sealos with the server at `500m / 128Mi` and requests `50m / 12Mi`. A fresh final-template deployment initialized the database schema and migrations at `500m / 128Mi`; the server settled between `49Mi` and `61Mi` memory and `9m` to `18m` CPU, recorded `4/1316` (`0.30%`) cumulative CFS throttled periods, and showed zero OOM kills and zero restarts across a 60-second stability window. Login, administrator navigation, Live Chat inbox creation, Pod replacement, and authenticated API readback all passed. The bootstrap and wait init containers also completed from cold Pod rollouts at `500m / 128Mi`.

## Why Deploy LibreDesk on Sealos?

- **One-click service desk**: create the StatefulSet, PostgreSQL, Redis with Sentinel, database initialization Job, Service, TLS Ingresses, App entry, and persistent volumes from one template.
- **Managed public HTTPS and WebSockets**: receive a Sealos hostname and certificate, with separate long-lived WebSocket routing for `/ws` and `/widget/ws`.
- **Persistent self-hosted data**: keep uploaded files, conversations, settings, and knowledge content on Kubernetes persistent volumes across Pod replacement.
- **Kubernetes-native operations**: inspect the StatefulSet, KubeBlocks clusters, Pod, Jobs, Services, Ingresses, PVCs, and logs from Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent storage through resource cards as the team and conversation volume grow.
- **Security-focused defaults**: use digest-pinned images, generated secrets, non-root containers, dropped capabilities, disabled privilege escalation, seccomp, and masked ServiceAccount tokens.
- **Canvas and AI dialog**: review usage, container health, logs, and storage consumption from the Sealos workspace.
- **Repeatable deployment**: recreate a complete private LibreDesk installation with the same topology and verified resource profile.

## Deployment Guide

1. Open the [LibreDesk template](https://sealos.io/products/app-store/libredesk) and click **Deploy Now**.
2. Enter the required `system_user_password` using 10 to 72 characters with uppercase, lowercase, a number, and a special character. Keep the generated `app_name` and `app_host` values or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, KubeBlocks PostgreSQL and Redis clusters, `pg-init` Job, PVCs, Services, Ingresses, and logs.
4. Wait for the Pod to report `1/1 Running` with all init containers completed, both KubeBlocks clusters to report `Running`, and the `pg-init` Job to report `Completed`. Confirm `GET https://<app-host>.<Sealos domain>/health` returns HTTP `200`.
5. Open `https://<app-host>.<Sealos domain>/` and sign in with username `System` and the password supplied during deployment.
6. Open **Admin** > **Inboxes** and create a **Live Chat** inbox with a name and brand settings. Then send a test message through the widget or create a conversation to confirm real-time delivery.
7. Configure optional email, WhatsApp, help center, AI, and team settings only after the base deployment is healthy. Review logs, resource cards, and persistent volume usage in Canvas before production use.

## Login and First Access

The public entry is `https://<app-host>.<Sealos domain>`. Unauthenticated visits open the LibreDesk sign-in page. The built-in administrator account has username `System`, and its initial password comes from the required `system_user_password` input. There is no default password and no first-user registration step for this administrator.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>/` and wait for the sign-in page to load.
2. Enter `System` in the **Email** field and the password from `system_user_password` in **Password**, then click **Sign in**.
3. The administrator lands at `/inboxes/assigned` and can open **Admin** from the sidebar to reach workspace, inbox, conversation, productivity, teammate, notification, security, and integration settings.
4. Open **Admin** > **Inboxes** > **New inbox**, choose **Live Chat**, provide a name and brand name, and click **Create**. The new inbox appears in the inbox table immediately.
5. Open the inbox's **Setup** tab to copy the widget snippet or test the widget from the public site. Real-time agent and visitor messages use the `/ws` and `/widget/ws` routes.
6. Sign out and sign in again to confirm the credentials. On a fresh deployment the session lifetime in `config.toml` is 9 hours.

To reset the built-in `System` password, run the official command in the running LibreDesk container and follow its password prompt:

```bash
kubectl exec -it -n <namespace> <app-pod> -c <app-name> -- \
  ./libredesk --set-system-user-password
```

The template does not configure SMTP, so password-reset emails and teammate invitations cannot be delivered until an email integration is configured. Changing the `system_user_password` input on a redeployed instance does not replace an existing password; use the command above instead.

## Using LibreDesk

- **Inboxes and conversations**: create Live Chat inboxes and organize conversations with My Inbox, Mentions, Unassigned, and All views. Email, WhatsApp, and additional channels are configured from **Admin** > **Inboxes** when their external credentials are available.
- **Live Chat testing**: open a Live Chat inbox's **Setup** tab to preview the visitor widget, copy its embed snippet, and verify that a visitor conversation reaches the agent inbox.
- **Administrator workspace**: use **Admin** > **General** for site name, root URL, language, timezone, branding, upload limits, and workspace defaults. The live validation confirmed this page loads with the authenticated session.
- **Help center and AI**: the built-in Help Center and AI sections are available from the admin navigation. AI features require an external model or provider configuration; they are not enabled by the template.
- **Health and API checks**: `GET /health` returns HTTP `200`; an authenticated request to `/api/v1/inboxes` returns the created inbox; an unauthenticated request to `/api/v1/inboxes` returns HTTP `401` with an invalid-session message; and a missing static asset returns HTTP `404`.
- **Logs and persistence**: server startup logs should show the build version, locale loading, and `server starting` on `0.0.0.0:9000`. Bootstrap logs should show `database schema installed successfully`, `system user created successfully`, and `upgrade complete` on first installation. After a Pod replacement, the administrator session and the `Sealos QA Support` inbox remained available through the authenticated API.

## Scaling

Keep the LibreDesk StatefulSet at one replica. The deployment uses a ReadWriteOnce uploads volume and a single application server connected to one PostgreSQL instance and one Redis data replica with Sentinel. The Launchpad minimum and maximum replica annotations are fixed at `1` to match this topology. The KubeBlocks PostgreSQL component and Redis replication topology also remain single-data-replica deployments in this template.

Scale vertically through the container resource cards and KubeBlocks resource settings. The validated profile is: the LibreDesk server and every init container at requests `50m / 12Mi` and limits `500m / 128Mi`; PostgreSQL, Redis, and Redis Sentinel at requests `50m / 51Mi` and limits `500m / 512Mi`. Keep values on the Sealos resource ladder and watch `kubectl top`, CFS throttling, OOM events, readiness, and restart counts after changing a tier.

As uploads, conversations, help center content, and attachments grow, expand the `vn-data` claim at `/data` and the KubeBlocks PostgreSQL claim. Redis data and Sentinel state each have a 1Gi claim; expand them if queues or cached state become persistent. Back up `/data/uploads` and PostgreSQL together before upgrades, larger migrations, or storage changes.

## Troubleshooting

### Pod remains in Init and `prepare-data` logs `chown` permission errors

The persistent volume is mounted with `fsGroup: 1000`; the `prepare-data` init container creates `/data/uploads` as UID/GID `1000:1000`. A manual `chown` command that drops `CHOWN` capabilities fails with `Operation not permitted`. Inspect the init container logs and keep the non-root ownership model:

```bash
kubectl logs -n <namespace> <app-pod> -c prepare-data --tail=100
kubectl logs -n <namespace> <app-pod> -c wait-for-postgres --tail=100
kubectl logs -n <namespace> <app-pod> -c wait-for-redis --tail=100
kubectl get pod,pvc,clusters.apps.kubeblocks.io -n <namespace> | grep <app-name>
```

If PostgreSQL or Redis is still creating, wait for both KubeBlocks clusters to report `Running`. If `/data/uploads` has incorrect ownership, delete the failed test Pod so it recreates with the template's `fsGroup` and UID `1000` settings.

### Sign-in fails for `System` or the administrator password is unknown

Use `System` as the username in the sign-in **Email** field. The initial password is the required `system_user_password` supplied at deployment time; there is no built-in default password. Verify that the bootstrap log contains `system user created successfully` and that no password-policy error occurred in the bootstrap or main container:

```bash
kubectl logs -n <namespace> <app-pod> -c bootstrap --tail=100
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=100
```

If the password is lost or a fresh deployment reused an existing database, reset it with `kubectl exec -it -n <namespace> <app-pod> -c <app-name> -- ./libredesk --set-system-user-password`. Password reset email is unavailable until SMTP is configured.

### `/health` is unavailable or PostgreSQL connection failures appear

Confirm that `pg-init` completed, all four init containers completed, and the PostgreSQL and Redis KubeBlocks clusters are healthy:

```bash
kubectl get job,pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/health
```

A healthy response is HTTP `200` with `{"status":"success","data":true}`. If bootstrap reports a database connection error, verify that the `pg-init` Job completed and that the PostgreSQL connection Secret exists. If Redis queue operations fail, verify that the Redis cluster is `Running` and that the authenticated Redis Service hostname resolves inside the Pod.

### Uploads fail or the browser receives HTTP 413

The template sets the application upload limit to 32 MB, request body size to `33554432` bytes, and Ingress `proxy-body-size` to `32m`. Files larger than the configured limit are rejected by the application or ingress. Confirm the uploads volume is mounted and writable:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data/uploads
```

Check free space on the `vn-data` claim and increase it before growing the allowed upload size. If you change the application's `max_file_upload_size`, keep the Ingress body limit aligned.

### Real-time chat or widget messages do not update

LibreDesk uses WebSocket routes at `/ws` and `/widget/ws`. Verify that both the root Ingress and the `<app-name>-ws` Ingress exist at the public hostname and that the WebSocket Ingress uses `backend-protocol: WS` with 3600-second timeouts:

```bash
kubectl get ingress -n <namespace> | grep <app-name>
kubectl describe ingress <app-name>-ws -n <namespace>
```

Also check the browser network panel for failed WebSocket handshakes and inspect the server logs. A missing or misconfigured WebSocket Ingress leaves the sign-in and HTTP routes working while real-time updates fail.

### KubeBlocks database or Redis pods are not ready

Inspect the cluster status, component pods, and events. KubeBlocks resources can take a minute or two on a cold cluster, and the LibreDesk init containers wait up to 360 seconds for both services:

```bash
kubectl get clusters.apps.kubeblocks.io,pods,services -n <namespace> | grep <app-name>
kubectl describe cluster <app-name>-pg -n <namespace>
kubectl describe cluster <app-name>-redis -n <namespace>
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -n 40
```

Do not delete the KubeBlocks claims while diagnosing unless the deployment is a disposable test instance. If the PostgreSQL cluster is running but the `libredesk` database is missing, verify the `pg-init` Job logs and rerun the Job through a fresh deployment.

### Getting help

- [LibreDesk installation guide](https://docs.libredesk.io/getting-started/installation)
- [LibreDesk live chat guide](https://docs.libredesk.io/configuration/livechat)
- [LibreDesk GitHub repository](https://github.com/abhinavxd/libredesk)
- [LibreDesk GitHub issues](https://github.com/abhinavxd/libredesk/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

LibreDesk is licensed under the [GNU Affero General Public License v3.0](https://github.com/abhinavxd/libredesk/blob/v2.10.0/LICENSE). Review the upstream license and notices before modifying or redistributing the application.
