# Deploy and Host Traceway on Sealos

Traceway is an open-source, OpenTelemetry-native observability platform that combines traces, logs, metrics, exceptions, session replay, alerts, status pages, and on-call workflows. This Sealos template runs the all-in-one Traceway image with SQLite for application state and DuckDB for telemetry on a persistent volume.

![Traceway OpenTelemetry observability](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/traceway/website-screenshot.webp)

## About Hosting Traceway

Traceway accepts OpenTelemetry data directly through OTLP/HTTP, so applications can send traces, logs, and metrics without a separate Collector. The dashboard links telemetry across services, projects, exceptions, releases, and user sessions, while the built-in alerting and status-page features turn operational data into incident workflows.

This template runs one StatefulSet with the `duckdb` variant of `ghcr.io/tracewayapp/traceway`. The image contains the web application and API on port `8082`. Application records live in SQLite, telemetry lives in DuckDB, and uploaded recordings and source maps live under `/data/storage`.

The StatefulSet owns a 1Gi persistent volume mounted at `/data`. The first account created at `/register` becomes the owner of the single organization, and later users can join through organization invitations. A generated JWT secret signs dashboard sessions, and the public HTTPS host is preconfigured as the OTLP backend URL.

## Common Use Cases

- **Application Observability**: Search trace waterfalls, correlate logs with spans, and inspect endpoint latency and error rates.
- **Exception Tracking**: Group production exceptions, follow release regressions, and review stack traces with source-map symbolication.
- **Real User Monitoring**: Collect browser performance, visitor paths, and session replays from frontend applications.
- **AI Tracing**: Inspect model calls, token usage, cost, tool calls, and agent conversations through OpenTelemetry GenAI attributes.
- **Incident Response**: Configure alerts, uptime monitors, status pages, escalation schedules, and post-incident reviews in one place.
- **Platform Monitoring**: Centralize telemetry from multiple services and projects in a small self-hosted instance.

## Dependencies for Hosting Traceway

The template includes the Traceway StatefulSet, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and the Sealos App entry. A browser is required for account setup and the dashboard. Applications send OTLP/HTTP traffic to the generated HTTPS host and authenticate with their project token.

The cluster needs access to GitHub Container Registry for the pinned Traceway image. SQLite, DuckDB, dashboard assets, and local blob storage are bundled in the image and the persistent volume. No external PostgreSQL, ClickHouse, object storage, or message broker is required for the DuckDB deployment.

### Deployment Dependencies

- [Traceway official site](https://tracewayapp.com/) - Product overview, screenshots, and feature summary
- [Traceway documentation](https://docs.tracewayapp.com/) - Self-hosting, OpenTelemetry integration, and operation guides
- [Traceway repository](https://github.com/tracewayapp/traceway) - Source code, releases, and issue tracker
- [OpenTelemetry documentation](https://opentelemetry.io/docs/) - SDK and exporter guidance for traces, logs, and metrics
- [Traceway container package](https://github.com/tracewayapp/traceway/pkgs/container/traceway) - Published container variants used by the template
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **Traceway StatefulSet**: One replica running the pinned `ghcr.io/tracewayapp/traceway` DuckDB image with the web application, API, ingestion endpoints, notification evaluator, retention workers, and synthetics scheduler on port `8082`.
- **Persistent data volume**: A 1Gi ReadWriteOnce volume mounted at `/data`, holding the SQLite database, DuckDB telemetry database, local recordings, source maps, and generated files.
- **Service**: ClusterIP Service on port `80` forwarding to the Traceway container on port `8082`.
- **Ingress**: Root-path HTTPS Ingress with a 32Mi request body limit, 300-second proxy timeouts, and static asset caching.
- **App entry**: Opens the generated Traceway dashboard URL from the Sealos desktop.
- **Generated session secret**: A 64-character `JWT_SECRET` signs dashboard sessions and remains stable for the lifetime of the deployment.
- **No external database components**: SQLite stores users, organizations, projects, dashboards, and settings; DuckDB stores spans, logs, metrics, exceptions, and telemetry indexes.

**Configuration:**

- **Image**: `ghcr.io/tracewayapp/traceway@sha256:a1f839f3067c6c55aa2c46f493cf268d917fab1cc05c3572633aabd541e67f7b`, the DuckDB all-in-one build
- **Container and Service ports**: Traceway listens on `8082`; the Service publishes port `80`
- **Public route**: `https://<generated-host>/` through the HTTPS Ingress
- **Backend URL**: `APP_BASE_URL` uses the generated public HTTPS host, so new projects receive the correct OTLP endpoint
- **Session signing**: `JWT_SECRET` is generated from 64 random characters and is not exposed as a user input
- **DuckDB memory budget**: `DUCKDB_MEMORY_LIMIT=512MB`, sized for the 512Mi container limit
- **Port list**: `PORTS=8082` keeps the server on an unprivileged port
- **Proxy trust**: `TRUSTED_PROXIES=172.16.0.0/12` accepts client address headers from the Sealos ingress network
- **Retention**: `SQLITE_RETENTION_DAYS=30` and `SESSION_RECORDING_RETENTION_DAYS=30` prune telemetry and local recordings hourly
- **Runtime user**: UID/GID `1000` with `runAsNonRoot`, privilege escalation disabled, and all Linux capabilities dropped
- **Storage ownership**: `fsGroup: 1000` with `OnRootMismatch` keeps `/data` writable across Pod replacement
- **Health checks**: HTTP startup, readiness, and liveness probes use `/health` on port `8082`
- **First boot**: Traceway applies SQLite and DuckDB migrations, starts the web server and background workers, and opens the first-user registration flow at `/register`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Traceway | 50m | 500m | 51Mi | 512Mi | 1Gi data |

The profile passed a cold start, first-user registration, project creation, OTLP trace ingestion, authenticated trace search, login, and Pod replacement with zero restarts. Idle usage measured around 16m CPU and 26Mi memory; the 512Mi limit keeps headroom for DuckDB ingestion, session recordings, and temporary query work.

## Why Deploy Traceway on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Traceway on Sealos gives you:

- **One-Click Observability**: Create the dashboard, API, OTLP ingestion endpoint, persistent storage, and HTTPS in one application.
- **Automatic HTTPS Ingestion**: Send telemetry to a managed public hostname with a valid certificate.
- **Persistent Telemetry**: Keep accounts, projects, traces, logs, recordings, and dashboards across Pod replacement.
- **Private Project Tokens**: Generate and rotate ingestion credentials inside the application.
- **Operational Visibility**: Inspect Pods, logs, persistent volumes, and resource usage from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Resources**: Adjust CPU, memory, and storage from the application resource view as telemetry volume grows.

## Deployment Guide

1. Open the [Traceway template](https://sealos.io/products/app-store/traceway) and click **Deploy Now**.
2. Review the generated application name and public host, then submit the deployment.
3. Wait for the StatefulSet to become ready, typically in 2-3 minutes while the image pulls and database migrations complete.
4. Open the generated public URL and choose **Create account** or navigate to `/register`.
5. Enter your name, email, password, organization name, and timezone. The first account becomes the organization owner.
6. Create a project, copy its token and backend URL, then configure an OpenTelemetry exporter with those values.
7. Send a test trace and open **Spans** or **Traces** to confirm that telemetry appears.

### Login and Access

The first registered user owns the only organization in this self-hosted configuration. Registration is available while no organization exists. Use a strong password with at least eight characters and keep the first account secure because organization administration belongs to it.

After onboarding, sign out and back in through `/login` to verify the account. Additional users can be added from organization settings through invitations. Dashboard sessions use the generated JWT secret and remain valid across Pod replacement.

### Sending OpenTelemetry Data

Use the project token from **Project Settings** and the generated backend URL. A generic OTLP/HTTP exporter configuration looks like:

```text
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_EXPORTER_OTLP_ENDPOINT=https://<generated-host>/api/otel
OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer <project-token>
```

The template enables traces, logs, metrics, profiles, and browser telemetry endpoints. Ingestion requests without a valid `Authorization: Bearer <project-token>` header return HTTP 401.

### Session Recordings and Source Maps

Local blob storage is enabled by default and writes under `/data/storage`. Browser session recordings and uploaded source maps share the 1Gi volume. Monitor free space when recordings, profiles, or source maps represent a large share of telemetry.

For production volumes with long retention or heavy session replay, change `STORAGE_TYPE` to an external S3-compatible service and provide the corresponding storage settings, or increase the persistent volume from the Sealos application resource view.

## Using Traceway

- **Projects**: Separate applications, environments, or teams and issue one ingestion token per project.
- **Traces and Spans**: Search by service, name, trace ID, duration, status, and attributes; inspect waterfall relationships and linked logs.
- **Logs and Metrics**: Search structured logs, chart attributes, and review generated application dashboards.
- **Exceptions**: Group repeated errors, inspect stack traces, symbolize JavaScript or mobile builds, and archive resolved issues.
- **Real User Monitoring**: Review Core Web Vitals, user sessions, visitor paths, and release regressions.
- **AI Tracing**: Inspect model calls, prompts, token counts, cost, tool calls, and conversation replay.
- **Alerts and On-Call**: Configure notification channels, uptime monitors, escalations, SLOs, incidents, and status pages.
- **API and CLI**: Use project-scoped API tokens, personal access tokens, the Traceway CLI, MCP, and agent integrations for automation.

## Storage and Backups

The 1Gi volume at `/data` contains all durable state for this deployment. Back up the entire volume before upgrades, storage changes, or large data-retention adjustments. For a consistent filesystem backup, stop the StatefulSet or use a storage snapshot that captures the SQLite database, DuckDB files, and local blobs together.

SQLite and DuckDB files are coupled to the selected Traceway image version. Restore a backup with the same or a compatible image version, and review the upstream migration notes before changing versions.

## Scaling

Run one Traceway replica with this template. SQLite and DuckDB use local files on a ReadWriteOnce volume, and multiple replicas would create independent state. The supported scaling path is vertical: raise CPU and memory when ingestion, search, session recordings, or dashboards increase load.

For sustained telemetry volume, use a Traceway deployment backed by ClickHouse and PostgreSQL and scale those services independently. Expand the Sealos persistent volume before `/data` approaches capacity, and lower retention when storage growth comes from recordings or historical telemetry.

## Troubleshooting

### The Pod fails while binding a port

The template sets `PORTS=8082` and publishes Service port `80` to container port `8082`. If a custom image or environment reintroduces port `80`, run the process as an unprivileged user and accept the fallback port, or grant only the `NET_BIND_SERVICE` capability. Use port `8082` for probes and the Service target.

### Registration returns HTTP 409

This self-hosted configuration allows one organization. The first completed registration claims it. Use `/login` for that account, invite additional members from organization settings, or delete the `/data` volume only when you intentionally want to reset the entire instance.

### OTLP requests return HTTP 401

Use the project token from project settings as a Bearer token. Project tokens differ from dashboard session tokens and personal access tokens. Confirm the exporter sends `Authorization: Bearer <token>` and that the endpoint includes `/api/otel`.

### Dashboard or ingestion returns HTTP 413

The Ingress accepts request bodies up to 32Mi. Reduce batch size, compress OTLP payloads, or raise the Ingress `proxy-body-size` annotation for workloads that send larger batches. Large session recordings and source maps can also consume significant volume space.

### The Pod reports permission errors on `/data`

Keep UID/GID `1000` and `fsGroup: 1000` aligned with the mounted volume. A replacement volume from another application or a manually changed ownership can block SQLite and DuckDB writes. Restore ownership to UID/GID `1000` or recreate the volume for a clean deployment.

### DuckDB or the server is OOM-killed

`DUCKDB_MEMORY_LIMIT` must stay below the container memory limit. Raise the container memory tier and the DuckDB budget together when large queries, high-cardinality telemetry, or session replay processing cause sustained memory pressure. Keep the DuckDB budget near half of the container limit.

### Getting Help

- [Traceway self-hosting documentation](https://docs.tracewayapp.com/server)
- [Traceway OpenTelemetry guides](https://docs.tracewayapp.com/client/otel)
- [Traceway GitHub Issues](https://github.com/tracewayapp/traceway/issues)
- [Traceway Discord community](https://discord.gg/RZq9NT62nc)
- [Sealos documentation](https://sealos.io/docs)

## License

Traceway is released under the [MIT License](https://github.com/tracewayapp/traceway/blob/main/LICENSE). OpenTelemetry and third-party integrations retain their respective licenses. This Sealos template is distributed under the templates repository license.
