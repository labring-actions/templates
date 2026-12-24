# Deploy and Host Sentry on Sealos

Sentry is an open-source error tracking and performance monitoring platform for production applications. This Sealos template deploys the complete self-hosted Sentry 26.11.0 server stack with PostgreSQL, Redis, Kafka, ClickHouse, Snuba, Relay, Symbolicator, background workers, and private object storage.

![Sentry issue detail page](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sentry/website-screenshot.webp)

## About Hosting Sentry

Sentry collects exceptions, messages, transactions, attachments, and release artifacts from applications, then groups them into issues with stack traces, tags, breadcrumbs, and alerting workflows. The self-hosted server combines a web console, an ingestion relay, asynchronous consumers, a query layer, and several stateful services.

This template keeps the full official server topology. Nginx publishes the public HTTPS entry and forwards requests to Sentry Web and Relay. Web serves the console and REST API. Relay accepts SDK envelopes and writes them to Kafka. Sentry consumers process events and attachments, Snuba consumers index data into ClickHouse, and the task broker and worker run asynchronous jobs. Symbolicator resolves native stack traces and source maps.

KubeBlocks provisions PostgreSQL `16.4.0` for metadata, Redis `7.2.7` with Sentinel for cache and queue coordination, and Kafka `3.3.2` for the event pipeline. ClickHouse `26.8.36.3` stores events and metrics, Memcached accelerates Sentry caches, and the bootstrap Job runs database migrations, Kafka topic creation, and Snuba schema setup before the application starts.

The template supports two object-storage modes. With `enable_s3_storage=true`, Sentry uses three private Sealos `ObjectStorageBucket` resources for node storage, uploaded files, and profiles. With `enable_s3_storage=false`, a bundled SeaweedFS StatefulSet provides the same S3-compatible contract with a persistent local volume.

## Common Use Cases

- **Application Error Tracking**: Capture exceptions from backend, frontend, mobile, and desktop applications with readable stack traces.
- **Release Health Monitoring**: Compare crash-free sessions and adoption across releases, then trace regressions to a deployment.
- **Source Map and Symbol Resolution**: Upload JavaScript source maps and native debug symbols for production-grade stack traces.
- **Alerting and Triage**: Route high-priority issues to email, chat, or issue-tracking integrations and assign owners.
- **Private Observability**: Keep event payloads, attachments, source maps, and user context inside your own Sealos workspace.
- **Performance Investigation**: Collect transactions, spans, and profiles for latency analysis and service dependency review.

## Dependencies for Sentry Hosting

The template includes every runtime component required by the self-hosted Sentry server. A modern browser is sufficient for setup and daily use.

**Provisioned services:**

- Sentry Web, Relay, Nginx, Taskbroker, Taskworker, Taskscheduler, and three Sentry consumers
- Snuba API with errors, outcomes, outcomes-billing, group-attributes, replacer, and subscription consumers
- Symbolicator with its cleanup sidecar
- PostgreSQL, Redis with Sentinel, Kafka, ClickHouse, and Memcached
- SeaweedFS when object storage is disabled
- Bootstrap Job, cleanup CronJob, Services, Ingress, and App entry

### Deployment Dependencies

- [Sentry official site](https://sentry.io/) - Product overview and hosted platform
- [Sentry GitHub repository](https://github.com/getsentry/sentry) - Source code, releases, and issue tracker
- [Self-hosted Sentry documentation](https://develop.sentry.dev/self-hosted/) - Official self-hosting guide
- [Self-hosted repository](https://github.com/getsentry/self-hosted) - Reference Docker Compose stack
- [Sentry documentation](https://docs.sentry.io/) - SDK, product, and API documentation
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations

## Implementation Details

**Architecture Components:**

- **Nginx**: Public entry on port `80`; routes `/api/<project-id>/envelope/` and `/api/<project-id>/store/` to Relay, and other requests to Sentry Web.
- **Sentry Web**: Console and REST API on port `9000`; two uWSGI workers with two threads each.
- **Relay**: Ingestion gateway on port `3000`; validates envelopes, applies filters and rate limits, and publishes accepted events to Kafka.
- **Taskbroker, Taskworker, Taskscheduler**: Durable asynchronous task execution with a two-slot taskworker.
- **Sentry consumers**: `events-consumer`, `attachments-consumer`, and `post-process-forwarder-errors` process the ingest pipeline.
- **Snuba API and consumers**: Query and indexing services for errors, outcomes, group attributes, replacements, subscriptions, and event analytics.
- **Symbolicator**: Symbol and source-map processing on port `3021`; a cleanup sidecar maintains its cache volume.
- **ClickHouse**: Event and metrics storage with a 1Gi persistent volume.
- **PostgreSQL**: KubeBlocks PostgreSQL `16.4.0` with a 1Gi persistent volume for accounts, projects, issues, and configuration.
- **Redis and Sentinel**: KubeBlocks Redis `7.2.7` in replication topology with generated authentication and persistent volumes.
- **Kafka**: KubeBlocks Kafka `3.3.2` broker with a 1Gi persistent volume for ingest topics.
- **Memcached**: Lightweight cache for Sentry metadata and rate-limit structures.
- **Object storage**: Three private Sealos buckets when enabled; bundled SeaweedFS with a 1Gi volume when disabled.
- **Bootstrap Job**: Waits for every dependency, prepares buckets, bootstraps Snuba, runs Sentry migrations, creates Kafka topics, and writes a completion marker.
- **Cleanup CronJob**: Runs `sentry cleanup --days 30` every day at 02:00.

**Configuration:**

- **Sentry version**: `26.11.0`
- **Runtime image**: `ghcr.io/yangchuansheng/sentry:26.11.0-s3.1`, based on the official Sentry image with the S3 node storage plugin
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Database**: PostgreSQL database `postgres`; credentials from `${{ defaults.app_name }}-pg-conn-credential`
- **Redis**: Authenticated connection to the KubeBlocks Redis service; credentials from `${{ defaults.app_name }}-redis-redis-account-default`
- **Kafka**: Single broker at `${{ defaults.app_name }}-kafka-broker:9092`
- **ClickHouse**: Single-node cluster with the generated password and `default` database
- **Secret key**: A 64-character generated `system.secret-key` stored in the template defaults
- **Registration**: First-user registration is enabled; the first account owns the default organization
- **Event retention**: 30 days
- **Task concurrency**: Two taskworker slots
- **Object storage switch**: `enable_s3_storage` defaults to `true`
- **S3 mode**: Private buckets `${{ defaults.app_name }}-nodestore`, `${{ defaults.app_name }}-profiles`, and `${{ defaults.app_name }}-files`
- **Local mode**: SeaweedFS buckets `nodestore`, `profiles`, and `files` behind `${{ defaults.app_name }}-storage:8333`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sentry Web | 100m | 1 | 102Mi | 1024Mi | None |
| Taskworker | 50m | 500m | 102Mi | 1024Mi | None |
| Events, attachments, post-process consumers | 50m | 500m | 102Mi | 1024Mi | None |
| Taskscheduler | 50m | 500m | 51Mi | 512Mi | None |
| Snuba API and consumers | 50m | 500m | 102Mi | 1024Mi | None |
| Relay | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Symbolicator | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Symbolicator cleanup sidecar | 50m | 200m | 25Mi | 256Mi | Shared 1Gi |
| Taskbroker | 50m | 500m | 25Mi | 256Mi | 1Gi |
| Nginx | 50m | 500m | 12Mi | 128Mi | None |
| Memcached | 50m | 500m | 12Mi | 128Mi | None |
| ClickHouse | 50m | 500m | 102Mi | 1024Mi | 1Gi |
| SeaweedFS | 50m | 500m | 51Mi | 512Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Kafka broker | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Bootstrap waits and storage preparation | 50m | 500m | 12-25Mi | 128-256Mi | None |
| Bootstrap Snuba and Sentry migration | 100m | 1 | 102Mi | 1024Mi | None |
| Cleanup CronJob | 50m | 500m | 51Mi | 512Mi | None |

The resource limits follow live tests in both storage modes. Sentry Web needed `1` CPU because a `500m` limit produced CFS throttling above the acceptance threshold during page rendering; `1` CPU reduced throttling to roughly `3%`. Taskworker passed at `500m` with about `5%` throttled periods. ClickHouse passed at `500m` with under `1%` throttled periods. The bootstrap Job keeps `1` CPU for database migrations. The daily cleanup command completed in about 20 seconds with a `512Mi` memory limit.

## Why Deploy Sentry on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Sentry on Sealos gives you:

- **Complete Self-Hosted Stack**: Provision Web, Relay, Snuba, Symbolicator, workers, PostgreSQL, Redis, Kafka, ClickHouse, and storage together.
- **Private Object Storage**: Choose private Sealos buckets or the bundled SeaweedFS volume for event payloads, attachments, and profiles.
- **Persistent Data Services**: Keep PostgreSQL, ClickHouse, Kafka, Redis, and application volumes across Pod replacements.
- **Automatic HTTPS Entry**: Publish the console and ingestion endpoints through one managed hostname and certificate.
- **Operational Visibility**: Inspect Pods, database clusters, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Vertical Scaling**: Adjust the tested CPU and memory allocations as event volume and team usage grow.

## Deployment Guide

1. Open the [Sentry template](https://sealos.io/products/app-store/sentry) and click **Deploy Now**.
2. Review the generated application name and host. Keep `enable_s3_storage` enabled for private Sealos buckets, or disable it to use the bundled SeaweedFS volume.
3. Submit the deployment. The stack typically becomes available in 5-10 minutes; the first boot runs database migrations and can take longer while images and dependencies warm up.
4. Open the generated URL. A fresh instance redirects to the Sentry sign-in page.
5. Click **Create account** or open `/auth/register/`, then enter a name, email address, and a strong password. The first registered account owns the default `sentry` organization and receives administrator access.
6. Create a project from the project picker or open `/organizations/sentry/insights/projects/new/`. Choose a platform, name the project, and create it.
7. Copy the DSN shown on the project setup page and configure your SDK. The same page includes framework-specific installation and verification snippets.
8. Send a test event, open **Issues**, and confirm that the event appears with its message, tags, and timestamp.

### Login and Access

A fresh deployment has no default account. Registration is enabled, and the first account becomes the owner of the default organization. Use `/auth/register/` for the first account and `/auth/login/` for later sign-ins. The root URL redirects to the login page, and the registration page stays available for additional accounts.

Keep the first account credentials in a password manager. The template uses the dummy mail backend, so password-reset emails are unavailable. Account recovery relies on the PostgreSQL backup or Sentry's Django management commands executed inside the Web Pod.

Organization members, teams, project access, API tokens, and authentication settings are managed from **Settings**. The organization slug defaults to `sentry`, and the automatically created first project uses the `internal` slug.

## Using Sentry

The **Issues** view groups events by fingerprint and shows event counts, users affected, tags, and first/last seen timestamps. Open an issue to inspect the event stack trace, breadcrumbs, request context, release, and attachments.

The **Explore** area queries events and traces through Snuba. **Dashboards** builds cross-project charts. **Monitors** manages cron and uptime checks. **Settings** manages projects, teams, API tokens, integrations, and alert rules.

The live smoke test for this template registered the first user, created the `sentry-smoke` project, sent Python events through the public DSN, confirmed the issue in the feed, uploaded an attachment, downloaded the attachment through the Sentry API, and matched its SHA-256 digest. The same flow passed with Sealos object storage and with the bundled SeaweedFS volume.

## Storage and Backups

PostgreSQL stores accounts, organizations, projects, issues, and configuration. ClickHouse stores events and metrics. Kafka buffers ingest traffic, Redis coordinates cache and queues, and object storage holds node payloads, attachments, source maps, and profiles.

With `enable_s3_storage=true`, the template creates three private Sealos buckets. Sentry reads and writes objects through its server-side S3 client, and direct anonymous object requests return `403`. Back up the three buckets together with PostgreSQL and ClickHouse.

With `enable_s3_storage=false`, SeaweedFS stores the same data in the `nodestore`, `profiles`, and `files` buckets on a 1Gi persistent volume. Back up that volume together with PostgreSQL and ClickHouse.

Use KubeBlocks snapshots or `pg_dump` for PostgreSQL, and snapshot the ClickHouse volume before major upgrades. Keep the generated Sentry secret key with the database backup because it protects sessions and signed values.

## Scaling

The template ships one replica per runtime process to match the personal low-load profile. Use Canvas resource cards to raise CPU or memory for Web, Relay, consumers, Snuba, ClickHouse, and the databases as traffic grows.

For higher ingest volume, scale Web, Relay, and Sentry consumers horizontally in a custom deployment, then verify Kafka partition counts, Snuba consumer groups, and ClickHouse capacity. Increase PostgreSQL, Redis, Kafka, and ClickHouse resources before raising worker concurrency.

## Troubleshooting

### The deployment stays in bootstrap

The bootstrap Job waits for PostgreSQL, Kafka, ClickHouse, and Redis, creates object-storage buckets, runs Snuba bootstrap, then runs Sentry migrations. Inspect the Job logs and the status of each database cluster. Fix the dependency, delete the failed Job, and let the template controller recreate it.

### The registration page shows a JavaScript loading message

Sentry loads a large frontend bundle. Allow JavaScript and static assets for the generated host, and disable ad blockers or content blockers for the page. Reload after the bundle finishes loading.

### Events are accepted but do not appear in Issues

Check Relay, Kafka, the Sentry event consumer, Snuba API, and Snuba consumers. Confirm that the DSN host matches the public Sentry URL and that the bootstrap Job completed. Events can take a few seconds to move through the pipeline.

### Attachment uploads fail

With Sealos object storage, confirm that all three `ObjectStorageBucket` resources are Ready and that the bucket Secrets exist. With local storage, confirm that the SeaweedFS Pod is Ready and that its 1Gi volume is mounted at `/data`.

### Password reset email does not arrive

The template uses Sentry's dummy mail backend, so email delivery is disabled. Keep the first account credentials and use the PostgreSQL backup for recovery. Configure a custom mail backend in a derived deployment when email delivery is required.

### The cleanup CronJob fails

Run `sentry cleanup --days 30` manually inside the Web container to inspect the output. Confirm that PostgreSQL and Redis are reachable and that the bootstrap marker table exists.

### Getting Help

- [Self-hosted Sentry documentation](https://develop.sentry.dev/self-hosted/)
- [Sentry GitHub Issues](https://github.com/getsentry/sentry/issues)
- [Sentry community forum](https://forum.sentry.io/)
- [Sealos documentation](https://sealos.io/docs)

## License

Sentry is licensed under the [Functional Source License 1.1 with an Apache 2.0 future license](https://github.com/getsentry/sentry/blob/master/LICENSE.md). This Sealos template is distributed under the templates repository license.
