# Deploy and Host Sure on Sealos

Sure is a self-hosted personal finance platform for accounts, transactions, budgets, investments, and net-worth tracking. This Sealos template runs the official Sure 2026.12.9 image with KubeBlocks PostgreSQL 16.4, Redis 7.2.7 with Sentinel, and a private Sealos object storage option for uploaded files.

![Sure website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sure/website-screenshot.webp)

## About Hosting Sure

Sure is the community-maintained continuation of Maybe Finance. It brings bank accounts, cash accounts, investments, transactions, budgets, categories, rules, imports, reports, and net-worth tracking into one private finance workspace. The first account created on a new instance is automatically assigned the `super_admin` role.

This template runs one StatefulSet with a Puma web container and a Sidekiq worker container. PostgreSQL stores financial records, users, rules, settings, and encrypted provider credentials. Redis carries background jobs and application queues. The two application containers share the same application storage so uploads, account logos, statements, and exports remain available to both web requests and background processing.

The default deployment keeps uploaded files on a 1Gi local volume mounted at `/rails/storage`. Set `enable_s3_storage=true` during deployment to create a private Sealos `ObjectStorageBucket` instead. PostgreSQL and Redis keep their own KubeBlocks volumes in both modes, so the storage choice affects uploaded files while financial data remains in the managed database.

## Common Use Cases

- **Household budgeting**: track income, spending, account balances, and category budgets in one shared household.
- **Net-worth monitoring**: combine cash, savings, investment, property, and liability accounts into a long-term dashboard.
- **Transaction review**: categorize activity, add notes, attach documents, and reconcile imported statements.
- **Investment tracking**: follow holdings, trades, account values, and portfolio allocation across institutions.
- **Private financial records**: keep statements, account details, and reports on infrastructure controlled by the household.
- **Self-hosted finance operations**: use database persistence, background jobs, managed HTTPS, and optional object storage without assembling the stack manually.

## Dependencies for Sure Hosting

The template creates a Sure StatefulSet, two init containers, a generated `SECRET_KEY_BASE`, a worker ConfigMap, a KubeBlocks PostgreSQL 16.4 cluster, a database initialization Job, a KubeBlocks Redis 7.2.7 replication cluster with Sentinel, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The default path also creates a 1Gi application volume. The S3 path creates a private object storage bucket and omits the application volume.

### Deployment Dependencies

- [Sure official website](https://sure.am/) - Product overview, feature tour, and client information
- [Sure GitHub repository](https://github.com/we-promise/sure) - Source code, releases, issues, and community development
- [Official Docker hosting guide](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md) - First-user setup, HTTPS, SMTP, backups, and upgrades
- [Official Compose example](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/compose.example.yml) - Upstream web, worker, PostgreSQL, Redis, and storage topology
- [Sure releases](https://github.com/we-promise/sure/releases) - Release notes and published image tags
- [Sure issue tracker](https://github.com/we-promise/sure/issues) - Bug reports and troubleshooting discussions
- [Sure Discord](https://discord.gg/36ZGBsxYEK) - Community support and deployment discussions

## Implementation Details

**Architecture Components:**

- **Sure StatefulSet**: one replica with a `web` container and a `worker` container running the digest-pinned official image.
- **Web container**: starts the Rails/Puma server on port `3000`, serves the application and `/up`, and writes uploaded files to the configured storage backend.
- **Worker container**: starts Sidekiq through a ConfigMap-backed startup script, which waits for the current schema migration before launching background jobs.
- **`wait-for-postgres` init container**: blocks the Pod until the generated PostgreSQL credentials can reach the `sure_production` database.
- **`wait-for-redis` init container**: checks the KubeBlocks Redis endpoint with the generated password before the application starts.
- **KubeBlocks PostgreSQL Cluster**: one `postgresql-16.4.0` replica with a 1Gi volume, the `postgres` database, and the generated connection Secret.
- **PostgreSQL initialization Job**: idempotently creates the `sure_production` database before the StatefulSet starts.
- **KubeBlocks Redis Cluster**: one `redis-7` component and one `redis-sentinel-7` component, each with a 1Gi volume; the application connects to the Redis endpoint on port `6379`.
- **Application ConfigMap**: stores the worker startup script under the Sealos path-safe name `vn-waitvn-forvn-schemavn-sh`.
- **Local storage path**: a 1Gi ReadWriteOnce volume mounted at `/rails/storage` in both application containers.
- **Object storage path**: a private `ObjectStorageBucket`; web and worker receive `generic_s3` settings from Sealos-managed Secrets.
- **Service and Ingress**: the ClusterIP Service exposes port `80` to the container's named `http` port; the managed HTTPS Ingress publishes the generated hostname with TLS redirect, 32Mi request bodies, 64k buffers, and 300-second proxy timeouts.
- **Sealos App entry**: a desktop shortcut that opens the generated public HTTPS URL.

**Configuration:**

- **Image**: `ghcr.io/we-promise/sure:2026.12.9@sha256:e0b7770bfcbeb6ea02a9508bd53b12ee20822c1c43111c7e73a204210ab99d67`
- **Runtime topology**: `SELF_HOSTED=true`, `ONBOARDING_STATE=open`, `RAILS_ENV=production`, `WEB_CONCURRENCY=1`, and `RAILS_MAX_THREADS=3`
- **Public origin**: `APP_DOMAIN`, `ALLOWED_HOSTS`, and `ALLOWED_ORIGINS` derive from `defaults.app_host` and the Sealos cluster domain; the Ingress uses the same HTTPS hostname
- **Session and encryption key**: `SECRET_KEY_BASE` receives a random 96-byte base64 value and must remain unchanged for the life of the instance
- **Database**: `DB_HOST`, `DB_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB=sure_production` come from the KubeBlocks connection Secret and the initialization Job
- **Redis**: `REDIS_URL` points to the KubeBlocks Redis service, uses database `/1`, and receives the generated password through `REDIS_PASSWORD`
- **Timezone**: `TZ=Asia/Shanghai`
- **Default file storage**: `ACTIVE_STORAGE_SERVICE=local`; the shared 1Gi volume is mounted at `/rails/storage`
- **Optional S3 input**: `enable_s3_storage` defaults to `'false'`
- **Optional S3 settings**: the enabled branch sets `ACTIVE_STORAGE_SERVICE=generic_s3`, `GENERIC_S3_REGION=us-east-1`, path-style requests, the private bucket name, the external endpoint, access key, and secret key
- **Health checks**: startup, readiness, and liveness probes call `/up`; startup allows 120 attempts at five-second intervals, readiness runs every ten seconds, and liveness runs every twenty seconds
- **Runtime security**: UID and GID `1000`, non-root execution, `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped
- **First boot**: Rails prepares the database, the worker waits for the expected schema version, and the public registration page creates the first `super_admin`
- **AI provider**: no provider is configured by the template; select **No AI** during onboarding or add OpenAI-compatible credentials through the self-hosting settings when needed

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sure web | 200m | 2 | 51Mi | 512Mi | 1Gi shared local volume, or none with S3 |
| Sure Sidekiq worker | 100m | 1 | 51Mi | 512Mi | Shared with web, or none with S3 |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-redis` init | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL init Job | 50m | 500m | 12Mi | 128Mi | Database only |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| Redis component | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| Redis Sentinel component | 50m | 500m | 51Mi | 512Mi | 1Gi data |

Live validation covered local and S3-backed instances on Sealos. The final template completed first-user registration, onboarding, account creation, a CNY transaction, budgets, reports, and authenticated `/sidekiq` access. Web used approximately `504-510Mi` at the `512Mi` limit and peaked at `759m` CPU during page actions, so the final profile uses a 2 CPU limit. The worker used approximately `459Mi` and peaked at `459m` CPU during cold start, so it uses 1 CPU. Both containers stayed Ready with zero restarts across Pod replacements. In the S3 profile, an account logo was uploaded, read back through a presigned URL with a matching SHA-256 checksum, and a direct anonymous object request returned HTTP `403`.

## Why Deploy Sure on Sealos?

- **One-click full stack**: create the application, PostgreSQL, Redis, Service, HTTPS Ingress, and desktop entry from one template.
- **Managed HTTPS**: publish Sure at a public TLS hostname without running a certificate or edge proxy workflow.
- **Persistent finance data**: keep accounts, transactions, budgets, rules, and users in KubeBlocks PostgreSQL across Pod replacements.
- **Background job readiness**: run Sidekiq with Redis and a migration-aware startup gate for imports, scheduled work, and reports.
- **Flexible uploads**: use the local application volume for a compact private deployment or enable a private Sealos bucket.
- **Kubernetes operations**: inspect Pods, logs, database health, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start with the tested resource profile and raise CPU, memory, or storage as the household data grows.

## Deployment Guide

1. Open the [Sure template](https://sealos.io/products/app-store/sure) and click **Deploy Now**.
2. Keep the generated application name and host, then choose whether uploaded files should use a private Sealos bucket through `enable_s3_storage`.
3. Submit the deployment. A typical first deployment completes in 2-3 minutes; the initial image pull and database initialization can take longer.
4. Open the public HTTPS URL after the StatefulSet, PostgreSQL, and Redis resources become Ready.
5. Open `/registration/new` and create the first account. Use an email address you control and a password with at least eight characters, uppercase and lowercase letters, a number, and a special character.
6. Complete the three onboarding screens: profile and household, display preferences, then tools and AI preference. The first account is already the instance `super_admin`.
7. Create an account, add a transaction, and open the budget and report pages to confirm that the core workspace is available.
8. Open **Settings > Self-Hosting > Onboarding** after the initial setup to set later registrations to **Closed** or **Invite-only** when the instance is private.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. Sure ships no default email address or password. On a new instance, go directly to `/registration/new`, enter the first email address and password, and submit the form. The first user becomes `super_admin`; later accounts receive the role determined by the onboarding mode and invitation flow.

The password form requires at least eight characters, an uppercase letter, a lowercase letter, a number, and a special character. After registration, complete the profile/household step, choose theme, language, currency and date format, then choose the finance tools and AI preference that match the household. The dashboard becomes available after the onboarding flow completes.

The Sidekiq dashboard is available at `/sidekiq`. Production access is limited to a signed-in `super_admin`. Confirm queue processing and scheduled jobs there after imports, report generation, or market-data work.

Password reset emails require SMTP, and this template does not include SMTP inputs. Add the SMTP variables from the official Docker guide to both application containers if email-based resets are required. For an instance without SMTP, reset a password from a shell in the running Pod:

```bash
kubectl exec -n <namespace> <app-name>-0 -- bin/rails runner \
  'u=User.find_by_email_with_legacy_fallback("you@example.com"); u.password="NewPassword!2026"; u.password_confirmation="NewPassword!2026"; u.save!'
```

## Using Sure

- **Accounts**: create cash, savings, investment, property, and liability accounts with the currency and balance used by the household.
- **Transactions**: enter or import activity, classify expenses, mark transfers, attach statements, and reconcile balances.
- **Budgets**: set category budgets and compare planned spending with current activity.
- **Investments**: add holdings and trades, then review account values, allocations, and portfolio changes.
- **Reports and net worth**: use the dashboard reports to follow cash flow, spending, balance history, and overall net worth.
- **Rules and automation**: create categorization rules and let Sidekiq process imports and scheduled finance jobs.
- **Family and administration**: manage household access, invitations, onboarding policy, integrations, and instance settings as a super admin.

## Optional S3 File Storage

Set `enable_s3_storage=true` to create a private Sealos `ObjectStorageBucket`. The web and worker containers then use `ACTIVE_STORAGE_SERVICE=generic_s3`, region `us-east-1`, path-style requests, and the Sealos-generated endpoint, bucket, access key, and secret key. Financial records remain in PostgreSQL; uploaded statements, documents, profile images, account logos, and exports use object storage.

The object storage path removes the application PVC and leaves the PostgreSQL and Redis volumes in place. Live validation uploaded an account logo, downloaded it through a presigned URL with the same SHA-256 checksum, and confirmed that an unsigned object request returned HTTP `403`. Copy existing files between `/rails/storage` and the bucket before changing storage modes, and use bucket versioning or replication for off-site file backups.

## Scaling

The template pins one StatefulSet replica and sets the Sealos minimum and maximum replicas to `1`. Local uploads use a ReadWriteOnce volume shared by web and Sidekiq, and the template keeps the application on the supported single-writer topology. Use vertical scaling first: raise CPU and memory on the StatefulSet resource card when imports, report generation, large statements, or concurrent household activity increase demand.

The web container runs one Puma worker with three threads. Increase `WEB_CONCURRENCY` and `RAILS_MAX_THREADS` together with CPU and memory after measuring database connections and memory headroom. The worker runs one Sidekiq process; raise its CPU and memory for larger import or market-data workloads. Expand the PostgreSQL volume and the Redis component volumes from their KubeBlocks resource cards as those stores grow, and monitor the private bucket independently when S3 storage is enabled.

Horizontal application scaling needs a dedicated deployment review. Web sessions live in Redis and uploaded files live on a shared backend, while Sidekiq workers also need coordinated concurrency and queue limits. This template stays at one replica and uses vertical scaling as the supported path.

## Troubleshooting

### The Pod stays in `Init:0/2`

Inspect the `wait-for-postgres` and `wait-for-redis` init container logs. Confirm that the PostgreSQL and Redis KubeBlocks clusters are `Running`, the `<app-name>-pg-conn-credential` Secret exists, and the Redis password Secret is present. The init containers retry for several minutes while the managed services start. A database initialization Job that has not completed also keeps the application unavailable.

### The web page returns 502 or stays on a startup screen

Check `/up` and the `web` container log. The first boot runs Rails database preparation and can take longer than a normal restart. Confirm that the Pod has a database connection, that the Ingress host matches the generated `APP_DOMAIN`, and that the Service has endpoints. If the container exits with a memory error, raise the web memory limit above the tested `512Mi` baseline.

### Sidekiq does not start

The worker startup script waits for the schema migration version used by the pinned image. If the script exits after its retry window, inspect the web log for migration failures, then restart the StatefulSet after PostgreSQL is healthy. Keep the `worker` ConfigMap, the `worker-start` mount path, and the `subPath` value aligned when changing the template.

### Registration redirects to the login page

The instance may already have a user or onboarding may be set to **Closed**. Open `/registration/new` on a fresh instance and confirm that PostgreSQL contains no previous application data. For an existing instance, sign in as a super admin and change **Settings > Self-Hosting > Onboarding** to **Open** or use an invitation. Changing the setting affects new signups; existing accounts stay intact.

### Uploads fail after switching to S3

Confirm that the private `ObjectStorageBucket` exists and that both web and worker started with the Sealos-generated object storage Secrets. The endpoint must include `https://`, `GENERIC_S3_REGION` must be `us-east-1`, and `GENERIC_S3_FORCE_PATH_STYLE` must be `true`. A private object request returns HTTP `403` by design; use the authenticated Sure interface or a presigned URL for verification. Copy existing files before changing the storage mode.

### Password reset email does not arrive

This template does not configure SMTP. Add the SMTP address, port, credentials, sender, and TLS values from the [official Docker guide](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md) to both containers, then restart the StatefulSet. For an immediate administrative recovery, use the Rails runner command in **Login and Access**.

### Preserve the secret key during an upgrade

`SECRET_KEY_BASE` signs sessions and seeds encryption keys used for provider credentials and other sensitive fields. Keep the existing value when upgrading an instance, and back up the database before changing the image. Replacing the key can make encrypted data unreadable and sign users out. Use PostgreSQL and bucket backups that are taken together before an upgrade.

### Getting Help

- [Sure Docker hosting guide](https://github.com/we-promise/sure/blob/11516da1e529cd6d335cc74040d152585cdf84a2/docs/hosting/docker.md)
- [Sure GitHub issues](https://github.com/we-promise/sure/issues)
- [Sure releases](https://github.com/we-promise/sure/releases)
- [Sure Discord](https://discord.gg/36ZGBsxYEK)
- [Sealos documentation](https://sealos.io/docs)

## License

Sure is distributed under the [GNU Affero General Public License v3.0](https://github.com/we-promise/sure/blob/main/LICENSE). This Sealos template is distributed under the templates repository license. Sure is a community fork of Maybe Finance and is independent of Maybe Finance Inc.
