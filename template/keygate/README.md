# Deploy and Host Keygate on Sealos

Keygate is an open-source license management platform for software vendors. This Sealos template runs the official Keygate 0.1.23 image with a KubeBlocks PostgreSQL 16.4 database, an optional private Sealos object storage bucket for release artifacts, generated HTTPS access, and a first-run setup wizard.

![Keygate official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/keygate/website-screenshot.webp)

## About Hosting Keygate

Keygate combines a Go license server, a PostgreSQL database, and a React administration dashboard. Products, plans, licenses, activations, customers, API keys, usage records, webhooks, audit events, and release metadata live in PostgreSQL. Release artifacts use a private S3-compatible bucket when object storage is enabled.

This template creates one Keygate Deployment, a KubeBlocks PostgreSQL 16.4 Cluster, a database preparation Job, a `wait-for-postgres` init container, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The optional `enable_s3_storage` input adds a private `ObjectStorageBucket` and wires its bucket name, access key, secret key, and external endpoint into the application.

The application applies its embedded database migrations on startup. The first visitor completes the setup wizard at `/setup`, which creates the owner account, the site name, the first product, and a default `Pro` plan. Later sign-ins use a six-digit email OTP. When SMTP is unset, Keygate prints the OTP code in the Pod log.

## Common Use Cases

- **Desktop and CLI licensing**: issue license keys with per-device activation limits, trials, grace periods, and signed offline tokens.
- **Subscription and perpetual sales**: connect Stripe, sell plans and seats, and manage renewals, upgrades, refunds, and customer self-service.
- **Usage-based products**: meter API calls, storage, bandwidth, or custom units with atomic quota enforcement.
- **Software update delivery**: publish signed Sparkle, Velopack, and Tauri release feeds from private object storage.
- **Internal license operations**: run a private license server and customer portal inside a dedicated Kubernetes namespace.

## Dependencies for Keygate Hosting

The template supplies the Keygate Deployment, the PostgreSQL Cluster, the database preparation Job, the Service, the HTTPS Ingress, the App entry, and the optional private object storage bucket. You provide a Sealos namespace with enough quota for one application Pod, one PostgreSQL Pod, and one 1Gi database volume.

The application connects to PostgreSQL through the `<app-name>-pg-conn-credential` Secret on port `5432`. The `pg-init` Job creates the `keygate` database before the application starts. The Deployment waits for that database through its `wait-for-postgres` init container.

The template delivers login codes through email when SMTP is configured. With SMTP unset, the six-digit code appears in the Keygate Pod log. Release artifact storage is optional; the default deployment runs without it.

### Deployment Dependencies

- [Keygate official website](https://keygate.app) - Product overview, feature tour, and hosted service
- [Keygate documentation](https://keygate.app/docs) - Installation, configuration, API, and SDK guides
- [Keygate GitHub repository](https://github.com/tabloy/keygate) - Source code, issues, releases, and deployment files
- [Keygate v0.1.23 release](https://github.com/tabloy/keygate/releases/tag/v0.1.23) - Release used by this template
- [Official Docker Compose file](https://github.com/tabloy/keygate/blob/v0.1.23/docker-compose.yml) - Keygate and PostgreSQL topology
- [Keygate container image](https://github.com/tabloy/keygate/pkgs/container/keygate) - Published GHCR image used by this template
- [Keygate GitHub issues](https://github.com/tabloy/keygate/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Sealos platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Keygate Deployment**: one replica running the Go server and the embedded React dashboard on port `9000`.
- **Keygate container**: serves `/setup`, `/login`, `/admin`, `/portal`, the public SDK endpoints, the release feeds, and the `/health` endpoint.
- **`wait-for-postgres` init container**: waits until `SELECT 1` succeeds against the `keygate` database, so the application starts after the preparation Job creates it.
- **`pg-init` Job**: waits for PostgreSQL readiness and creates the `keygate` database when absent.
- **PostgreSQL Cluster**: a KubeBlocks `postgresql` Cluster on `postgresql-16.4.0` with one replica, a 1Gi data volume, the `Noop` switch policy, and exporter disabled.
- **PostgreSQL credentials**: the `<app-name>-pg-conn-credential` Secret supplies `host`, `port`, `username`, and `password` to the Job, the init container, and the Keygate container.
- **PostgreSQL RBAC**: a dedicated ServiceAccount, Role, and RoleBinding for the KubeBlocks PostgreSQL provider.
- **`keygate-storage` ConfigMap**: carries `STORAGE_BACKEND=s3` when object storage is enabled and `STORAGE_BACKEND=disabled` otherwise; the Deployment reads it through `envFrom`.
- **Optional `ObjectStorageBucket`**: a private bucket named `<app-name>-private`, created when `enable_s3_storage` is `true`.
- **Object storage credentials**: the bucket-scoped Secret supplies the bucket name, while the shared `object-storage-key` Secret supplies the access key, secret key, and external endpoint.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `9000`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public HTTPS URL from the Sealos desktop and Launchpad.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, runs as UID/GID `65534`, disables privilege escalation, drops all capabilities, and mounts no service account token.
- **Persistence**: PostgreSQL data uses a 1Gi ReadWriteOnce volume; Keygate keeps its state in PostgreSQL and the optional object storage bucket.

**Configuration:**

- **Image**: `ghcr.io/tabloy/keygate:0.1.23@sha256:7cb714b0326e0beef1edda2853220ce3b4c4a2355419f32099fd47877f65ffc9`
- **Ports**: container `9000`, Service `80/tcp`, and public HTTPS through the root Ingress
- **Public URL**: `BASE_URL=https://<app_host>.<Sealos domain>`; the value must match the browser origin for session cookies and CORS checks
- **Database**: `DATABASE_URL=postgres://<username>:<password>@<host>:<port>/keygate?sslmode=disable`; all connection fields come from the `-pg-conn-credential` Secret
- **JWT signing**: `JWT_SECRET` receives a random 64-character value; Keygate requires at least 32 characters
- **License signing**: `LICENSE_SIGNING_KEY` receives a random 64-character hexadecimal value, which is a 32-byte Ed25519 seed
- **Release signing encryption**: `RELEASE_KEY_ENCRYPTION_KEY` receives a random 64-character hexadecimal value, which encrypts license keys at rest and release-signing private keys when storage is enabled
- **Owner email**: the required `admin_email` input becomes `ADMIN_EMAILS`; only this address can complete the first-run setup
- **Object storage input**: `enable_s3_storage` is a boolean with default `'false'`; `true` creates the private bucket and enables release artifact storage
- **Object storage wiring**: `S3_BUCKET` comes from the bucket Secret; `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` come from `object-storage-key`; `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, and `STORAGE_ENDPOINT` compose those values
- **Storage client**: `STORAGE_REGION=us-east-1`, `STORAGE_FORCE_PATH_STYLE=true`, and a 10-minute download URL lifetime
- **Proxy trust**: `TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` lets rate limits use the client address forwarded by the Sealos ingress
- **Health checks**: startup, readiness, and liveness probes request `/health`; startup allows five minutes for the first migration run
- **Timezone**: `TZ=Asia/Shanghai`
- **First boot**: `pg-init` creates the database, Keygate applies 48 embedded migrations, `/setup` creates the owner and first product, and `/login` starts the OTP flow

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keygate container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `ObjectStorageBucket` with `enable_s3_storage=true` | - | - | - | - | Private bucket, grows with release artifacts |
| `keygate-storage` ConfigMap | - | - | - | - | None |

Live Sealos validation covered both storage branches. The default deployment completed setup, OTP login, license issuance from the admin UI, and a 60-second stability window with zero restarts. The object storage deployment uploaded a 32MiB release artifact through a presigned URL, finalized it with a matching server-computed SHA-256 digest, published the release, downloaded it through a license-gated presigned URL with a matching digest, and confirmed that the same object without a signature returns HTTP 403. At `500m` CPU and `128Mi` memory the container completed the 32MiB upload and publish with zero restarts, about `49MiB` current memory, and `5.1%` CFS-throttled periods. A `200m` CPU candidate reached `12.9%` throttled periods during the same test, so the template keeps `500m`.

## Why Deploy Keygate on Sealos?

- **One-click license server**: create the application, PostgreSQL, credentials, HTTPS route, and optional object storage from one template.
- **Managed PostgreSQL**: KubeBlocks supplies PostgreSQL 16.4 with generated credentials and a persistent volume.
- **Private release storage**: enable a Sealos object storage bucket for signed release artifacts with presigned uploads and downloads.
- **Public HTTPS**: publish the dashboard and SDK endpoints through the generated Sealos host and certificate.
- **Persistent license data**: keep products, licenses, activations, customers, and audit history across Pod replacements.
- **Kubernetes operations**: inspect Pods, Jobs, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start with measured requests and raise CPU or memory from the workload resource card.
- **Namespace isolation**: keep license data, database credentials, and object storage credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [Keygate template](https://sealos.io/products/app-store/keygate) and click **Deploy Now**.
2. Keep the generated application name and public host. Set `admin_email` to the owner address. Turn on `enable_s3_storage` when you need release artifact storage.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first boot can take longer while PostgreSQL starts and the 48 migrations run. Open Canvas after deployment to watch the Cluster, Job, and Pod.
4. Wait until the PostgreSQL Cluster reports `Running`, the `<app-name>-pg-init` Job reports `Completed`, and the Keygate Pod reports `1/1 Running`.
5. Open `https://<app-host>/login`. A fresh instance redirects to `/setup`.
6. Complete the setup form with the configured `admin_email`, an administrator name, a site name, a product name, a product slug, and a product type. The setup creates the owner account and a default `Pro` plan.
7. Sign in at `/login` with the same email, request a login code, and enter the six-digit code. With SMTP unset, read the code from the Keygate Pod log.
8. Open `/admin/licenses` and issue a license, or open `/admin/products` and `/admin/releases` to configure products and release feeds.
9. When object storage is enabled, attach a release artifact from `/admin/releases`, upload it through the generated presigned URL, finalize the SHA-256 digest, and publish the release.

## Login and Access

The setup entry is `https://<app-host>/setup`. The owner email is the required `admin_email` input, which becomes `ADMIN_EMAILS`. Keygate accepts only that address during the first-run setup.

The regular entry is `https://<app-host>/login`. Keygate uses email OTP authentication:

1. Enter the owner email and click **Send login code**.
2. Read the six-digit code from the email when SMTP is configured.
3. Without SMTP, read the code from the Pod log:

```bash
kubectl logs -n <namespace> deploy/<app-name> | grep 'OTP code'
```

4. Enter the code at `/login` and click **Verify**. A code is valid for ten minutes, and Keygate allows three code requests per email in a ten-minute window.
5. After sign-in, `/admin` opens the dashboard, `/admin/licenses` issues licenses, `/admin/api-keys` creates server API keys, and `/admin/releases` manages signed release feeds.

The setup output used during validation was `owner2@example.com`, `Sealos QA`, `Keygate QA`, `QA Product`, `qa-product`, and `desktop`. The first license was issued from the admin UI and appeared in the license table as `KG-••••-H8PT`. Password recovery is not part of the flow because the account has no password; request a new OTP or read the current code from the log. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM` in the Deployment environment to deliver codes by email.

## Using Keygate

- **Products and plans**: define a product type (`saas`, `desktop`, or `hybrid`), then create subscription, perpetual, trial, or floating plans with activation and seat limits.
- **Licenses**: issue a license to a customer email, choose a product and plan, set an optional expiry, and review activation counts and status.
- **API keys**: create scoped server keys for CI/CD, license provisioning, usage exports, or release publishing.
- **Customers and portal**: review customers and their licenses; customers use the portal to manage activations, seats, and billing links.
- **Release feeds**: create a product signing key, upload platform artifacts, finalize server-side SHA-256 values, and publish the release for Sparkle, Velopack, and Tauri clients.
- **Usage metering**: record usage against a license and enforce hourly, daily, monthly, or yearly quotas.
- **Audit and analytics**: review license, customer, release, and admin activity in the audit log and dashboard.

The validated flow created two licenses, one through the public admin API and one through the **Issue License** dialog, and both appeared in the license table. The object storage flow created release `1.0.0`, uploaded a 32MiB artifact, finalized the digest, published the release, and downloaded it through `/api/v1/license/download` with a matching SHA-256 value. The raw object URL without a signature returned HTTP 403.

## Scaling

The template runs one Keygate replica. The embedded migration runner and the in-memory rate limiter make a single replica the tested topology. Horizontal scaling requires a shared Redis rate-limit backend (`REDIS_URL`), a migration strategy that avoids concurrent first-start migrations, and a load-balanced session setup; that configuration is outside the tested template.

Vertical scaling is available from the Deployment resource card. The validated profile uses a `50m` CPU request, a `500m` CPU limit, a `12Mi` memory request, and a `128Mi` memory limit. A `200m` CPU limit produced `12.9%` CFS-throttled periods during a 32MiB artifact upload and publish, while `500m` produced `5.1%` with the same workload. Keygate signs release artifacts in memory up to `MAX_RELEASE_SIGN_SIZE`, which defaults to 500MiB; raise the memory limit before publishing artifacts far above the tested 32MiB size.

The PostgreSQL volume starts at 1Gi. Expand it from the Cluster volume claim or the Sealos volume resource card as license, activation, usage, audit, and release metadata grows. With `enable_s3_storage=true`, release artifacts live in the private bucket and consume object storage capacity separately from the database volume. Back up PostgreSQL and the bucket together to preserve metadata and artifacts at the same point.

## Troubleshooting

### The Pod stays in Init because PostgreSQL is unavailable

The `wait-for-postgres` init container runs `SELECT 1` against the `keygate` database. Check that the PostgreSQL Cluster is `Running`, that the `<app-name>-pg-conn-credential` Secret exists, and that the `pg-init` Job completed.

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> deploy/<app-name> -c wait-for-postgres
```

### The setup page rejects the owner email

`ADMIN_EMAILS` contains the `admin_email` input. The setup form compares the lower-cased address exactly, so a different address returns `SETUP_EMAIL_NOT_ALLOWED`. Use the configured address, or update `ADMIN_EMAILS` in the Deployment environment and restart the Pod before completing setup.

### The login code never arrives by email

The template leaves SMTP unset, so Keygate prints the code to the Pod log. Read the latest code with the log command in the login section. To deliver codes by email, add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM` to the Deployment environment and restart the Pod. The application logs `email service disabled: SMTP not configured` while SMTP is unset.

### Release uploads return 503 STORAGE_DISABLED

The default `enable_s3_storage=false` branch disables release artifact storage. Redeploy with `enable_s3_storage=true`, or confirm that the `<app-name>-private` ObjectStorageBucket and its bucket-scoped Secret exist. The Keygate log shows `storage: initialized` with the bucket name when the S3 path is active, and `storage: disabled` when it is not.

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> deploy/<app-name> | grep storage
```

### The Pod restarts with exit code 137 during a release publish

Exit code 137 means the container exceeded its memory limit. Keygate reads and signs release artifacts in memory, so a large artifact can exceed `128Mi`. Raise the memory limit from the Deployment resource card, keep the CPU limit at `500m` or higher, and retry the publish. The validated 32MiB artifact used about `49MiB` of memory at the `128Mi` limit.

### CPU throttling rises during artifact operations

The `200m` CPU candidate reached `12.9%` CFS-throttled periods during the 32MiB upload and publish, above the 10% acceptance bound. Use `500m` or higher for the Keygate container; the validated `500m` profile reached `5.1%` with the same workload and zero restarts.

### An anonymous object URL returns 403

The bucket is private. Use the license-gated download endpoint or a presigned URL from Keygate. A raw request without a signature returning HTTP 403 confirms the private bucket policy; it is the expected result.

### Getting Help

- [Keygate documentation](https://keygate.app/docs)
- [Keygate GitHub issues](https://github.com/tabloy/keygate/issues)
- [Keygate Docker Compose reference](https://github.com/tabloy/keygate/blob/v0.1.23/docker-compose.yml)
- [Sealos documentation](https://sealos.io/docs)

## License

Keygate is licensed under the [GNU Affero General Public License v3.0](https://github.com/tabloy/keygate/blob/v0.1.23/LICENSE) with additional terms under Section 7(b). The **"Powered by Keygate"** attribution in the interface must remain visible. Review the upstream license and NOTICE before modifying, distributing, or offering the application as a network service.
