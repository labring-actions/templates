# Deploy and Host Pitot on Sealos

Pitot is a self-hosted OpenTelemetry observability platform that keeps traces, logs, and metrics in one binary and one data directory. It stores telemetry as local Parquet, queries it with DuckDB, and provides dashboards, alerts, a query workspace, an investigation UI, and an MCP server for external agents.

![Pitot observability dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pitot/website-screenshot.webp)

## About Hosting Pitot

Pitot combines OTLP ingest, Parquet storage, DuckDB analytics, dashboards, alert evaluation, a browser client, and an MCP endpoint in one process. The container runs as an unprivileged user and keeps telemetry, the control SQLite database, query state, users, dashboards, alerts, and settings under `/var/lib/pitot/data`.

This template runs one StatefulSet with a 1Gi volume at `/var/lib/pitot/data`. The Service publishes port `80` to the application on port `7520`, and the Ingress provides the generated HTTPS address with a `32m` request-body limit for OTLP batches. No external database, object store, or cache is required.

The first boot prints a one-time setup URL to the Pod log. Opening that URL creates the first administrator and displays the ingest token once. The template generates `PITOT_AUTH_CODE_SECRET` automatically and sets `PITOT_PUBLIC_URL` to the generated HTTPS origin so browser sessions and MCP discovery use the public address.

## Common Use Cases

- **Application Observability**: Send OpenTelemetry traces, logs, and metrics from services, collectors, or SDKs into a private store.
- **Incident Investigation**: Search slow traces, inspect error logs, compare services, and correlate telemetry in one query workspace.
- **Dashboards and Alerts**: Use the built-in system overview or create dashboards and alerts for error rate, latency, throughput, and log volume.
- **Agent-Assisted Operations**: Connect an MCP client to the authenticated `/mcp` endpoint and expose typed telemetry queries to an external agent.
- **Local-First Telemetry Retention**: Keep a 30-day searchable window on your own volume with no managed observability service.

## Dependencies for Pitot Hosting

The template includes the application StatefulSet, a 1Gi ReadWriteOnce data volume, a ClusterIP Service, an HTTPS Ingress, and the Sealos App entry. A modern browser is required for setup, dashboards, traces, logs, alerts, and settings.

The cluster needs outbound access to Docker Hub for the pinned image. OTLP clients need network access to the generated HTTPS host. AI chat remains disabled until an Anthropic or OpenAI provider and key are supplied through the Pod environment. SMTP is optional; without it, later sign-ins use a short-lived login link minted inside the container.

### Deployment Dependencies

- [Pitot official site](https://pitot.dev) - Product overview, documentation, and hosted demo
- [Pitot documentation](https://pitot.dev/docs) - Concepts, guides, and reference material
- [Installation guide](https://pitot.dev/docs/get-started/install) - Image defaults, bind-mount ownership, and first-run guidance
- [First boot guide](https://pitot.dev/docs/get-started/first-boot) - Setup URL, administrator creation, and sign-in options
- [Send telemetry guide](https://pitot.dev/docs/get-started/send-telemetry) - OTLP/HTTP, OTLP/gRPC, collector, and authentication examples
- [MCP guide](https://pitot.dev/docs/guides/mcp) - Remote MCP discovery and OAuth authorization
- [GitHub repository](https://github.com/labstack/pitot) - Source code, releases, and issue tracker
- [Docker Hub image](https://hub.docker.com/r/labstack/pitot) - Published Pitot container images
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **Pitot StatefulSet**: One replica running `labstack/pitot:2026.12.1-alpha` on port `7520`, serving the browser UI, API, OTLP/HTTP ingest, OTLP/gRPC ingest, MCP, health checks, and metrics.
- **Persistent telemetry volume**: A 1Gi ReadWriteOnce volume mounted at `/var/lib/pitot/data` for Parquet telemetry batches, DuckDB query state, the control SQLite database, users, dashboards, alerts, saved queries, and retention metadata.
- **Service**: ClusterIP Service on port `80` forwarding to the container's named `http` port `7520`.
- **Ingress**: Root-path HTTPS Ingress for the generated Sealos host, with a `32m` request-body limit, 300-second proxy timeouts, larger request buffers, and static-asset caching.
- **App entry**: A Sealos desktop link to the generated Pitot URL.
- **Generated authentication secret**: A 64-character secret feeds `PITOT_AUTH_CODE_SECRET`, which signs local authentication codes and supports break-glass recovery.
- **Public origin**: `PITOT_PUBLIC_URL` uses the generated HTTPS host so session cookies are secure and MCP discovery returns the correct external origin.
- **Pod networking**: Service links are disabled because Kubernetes otherwise injects `PITOT_*` variables from the Service name, and Pitot rejects unknown `PITOT_` configuration keys.

**Configuration:**

- **Image**: `labstack/pitot:2026.12.1-alpha`
- **Ports**: Application port `7520`, Service port `80`, HTTPS Ingress on the generated host
- **Public routes**: `/` for the UI, `/explore`, `/logs`, `/traces`, `/alerts`, `/settings`, `/dashboards/*`, `/mcp`, `/healthz`, `/readyz`, and `/v1/{traces,logs,metrics}`
- **Ingest endpoint**: `https://<generated-host>` with an `Authorization: Bearer <ingest-token>` header and OTLP protobuf payloads
- **Server settings**: `PITOT_ADDR=:7520`, `PITOT_DATA_DIR=/var/lib/pitot/data`, `PITOT_PUBLIC_URL=https://<generated-host>`, `PITOT_TRUSTED_PROXY_CIDRS=10.0.0.0/8`, and `PITOT_RETENTION_DAYS=30`
- **Authentication**: Local mode with the generated `PITOT_AUTH_CODE_SECRET`; the first administrator is created through the one-time setup URL in the Pod log
- **Persistence**: `/var/lib/pitot/data` on a 1Gi volume; validation with three spans, two logs, two metrics, and dashboard queries used less than 1MiB of telemetry data
- **Health checks**: Startup and readiness probes call `/readyz`; liveness calls `/healthz`
- **Runtime security**: `runAsNonRoot`, UID/GID `65532`, `fsGroup: 65532` with `OnRootMismatch`, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Ingress limits**: `nginx.ingress.kubernetes.io/proxy-body-size: 32m`, 300-second proxy read and send timeouts, and 30-day caching for static assets
- **First boot**: Pitot attaches the DuckDB catalog, runs maintenance, prints the setup URL, starts the UI and both OTLP listeners, and keeps ingest closed until the first administrator exists

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pitot | 100m | 1 | 204Mi | 2048Mi | 1Gi data |

On a fresh Sealos instance, the Pod completed first-admin setup, three OTLP/HTTP trace exports, two log records, two metrics, dashboard queries, login-link recovery, and Pod replacement with zero restarts. Idle RSS settled between 87Mi and 100Mi with CPU between 7m and 22m. The 2GiB ceiling leaves room for DuckDB scans, Parquet compaction, and retention work on a single-node store.

## Why Deploy Pitot on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Pitot on Sealos gives you:

- **One-Click Private Observability**: Create the application, persistent volume, Service, HTTPS endpoint, and App entry from one template.
- **Automatic HTTPS**: Reach the UI, OTLP ingest, and MCP endpoint through a managed public hostname with a valid certificate.
- **Persistent Telemetry**: Keep Parquet batches, dashboards, users, alerts, and settings across Pod replacement.
- **Standard OpenTelemetry Ingest**: Point existing collectors and SDKs at the generated HTTPS origin with a bearer ingest token.
- **Agent Access**: Use the authenticated MCP endpoint from compatible external agents.
- **Operational Visibility**: Inspect the Pod, logs, events, storage, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Growth**: Adjust CPU, memory, and storage from the application resource view as retention and query load increase.

## Deployment Guide

1. Open the [Pitot template](https://sealos.io/products/app-store/pitot) and click **Deploy Now**.
2. Review the generated application name and public host, then submit the deployment. The template requires no credential input.
3. Wait for the StatefulSet to become ready, typically in 2-3 minutes while the image pulls and DuckDB initializes. Use Canvas to follow the Pod and volume.
4. Open the Pod log and find the `PITOT SETUP` banner. Open the printed `login?setup_token=...` URL within one hour.
5. Enter your email and display name, submit **Create admin**, and save the ingest token shown on the next screen.
6. Continue to **System overview**, then send telemetry to `https://<generated-host>/v1/traces`, `/v1/logs`, and `/v1/metrics` with the saved token.

### Login and Access

The setup URL is a one-time administrator credential printed once to the container log. It expires after one hour and disappears after the first administrator is created. Double-check the public host in the URL before opening it; the Pod also prints a loopback form that is useful only inside the container.

Local accounts use email codes when SMTP is configured. This template leaves SMTP unset, so later sign-ins use a short-lived login link minted against the running container:

```bash
kubectl exec -n <namespace> <pitot-pod> -- pitot login-link admin@example.com
```

Open the printed `login?login_token=...` URL within 15 minutes. The link is single use. The same command works during recovery when a browser session expires. Keep access to the namespace kubeconfig restricted because the command mints an administrator-level credential.

SMTP can be supplied through the Pod environment with `PITOT_SMTP_HOST`, `PITOT_SMTP_PORT`, `PITOT_SMTP_USERNAME`, `PITOT_SMTP_PASSWORD`, `PITOT_SMTP_FROM`, and `PITOT_SMTP_FROM_NAME`. Restart the Pod after changing any of them.

### OpenTelemetry Ingest

The UI, API, MCP, OTLP/HTTP, and OTLP/gRPC share port `7520`. The public HTTPS origin accepts OTLP/HTTP protobuf at `/v1/traces`, `/v1/logs`, and `/v1/metrics`. Every request requires the ingest token:

```bash
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_EXPORTER_OTLP_ENDPOINT=https://<generated-host>
export OTEL_EXPORTER_OTLP_HEADERS="authorization=Bearer%20<ingest-token>"
```

OTLP/HTTP JSON returns `415`; encode the payload as `application/x-protobuf`. For OTLP/gRPC, use the generated host on port `443` with a TLS-terminating client and the same bearer token. Collectors inside the cluster can target the Service or Pod directly when the ingress path is unsuitable.

### Dashboards, Queries, and Alerts

The default **System overview** dashboard fills after the first rollup interval and shows request rate, error rate, p95 latency, error logs, service trends, slowest endpoints, host and container capacity, and service versions. The **Explore** page runs PitotQL, for example `spans | count() by service` or `spans | p95(duration) by service every 5m`. The **Traces** page opens individual spans, and **Logs** filters by service, severity, and body text.

Open **Alerts** to review or create alert rules for service error rate, latency, throughput, and log volume. The default evaluation interval is 30 seconds; webhook delivery and rule thresholds are configured in the application.

### MCP and AI

Set `PITOT_PUBLIC_URL` to the generated HTTPS origin, which this template does. A remote MCP client can discover the server at `https://<generated-host>/mcp` and authorize scopes in the browser. The in-app investigation agent remains disabled until `PITOT_AI_PROVIDER` is set to `anthropic` or `openai` and the matching API key is added to the Pod environment.

## Scaling

Run one Pitot replica with this template. Pitot is a single-node system: ingest, Parquet publication, DuckDB query state, alert evaluation, and the control database share one data directory and one writer. Multiple replicas would create independent stores behind one Service.

Scale vertically from the Sealos application resource view. Increase CPU for concurrent OTLP ingest and dashboard queries, and increase memory for large DuckDB scans, compaction, and longer retention. Expand the 1Gi volume as telemetry accumulates, or lower `PITOT_RETENTION_DAYS` to reclaim space. For workloads beyond one node, use a horizontally scalable observability backend instead of adding Pitot replicas.

## Troubleshooting

### The setup banner is missing, expired, or the administrator already exists

The banner prints once when the user table is empty. An expired setup token cannot be reused. If no administrator exists, restart the Pod to print a fresh banner. If an administrator exists but the password or session is unavailable, mint a login link with `pitot login-link`. Rebuilding the database is the recovery path for a leaked setup URL.

### Login codes never arrive

This template starts without SMTP, so the email-code form has no delivery path. Use the `pitot login-link` command documented in **Login and Access**, or configure all SMTP settings and restart the Pod.

### OTLP ingest returns 415

Pitot requires OTLP protobuf over HTTP. Set the exporter protocol to `http/protobuf` and the content type to `application/x-protobuf`. JSON payloads are rejected even when their structure matches OTLP JSON.

### OTLP ingest returns 401 or 403

Copy the ingest token exactly, including the `foi_` prefix, and send it as `Authorization: Bearer <token>`. The token appears once after setup. Administrators can review or rotate ingest credentials from **Settings**.

### The Pod starts and exits with unknown environment variables

Pitot rejects unknown `PITOT_*` keys. This template disables Service links to prevent Kubernetes from injecting `PITOT_<APP>_*` variables from the Service name. Keep `enableServiceLinks: false` when adapting the manifest. When adding settings, use documented Pitot names only.

### The Pod cannot write to the data volume

The image runs as UID/GID `65532`. Keep `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch` on the Pod security context so a new volume becomes writable. A volume created by another workload with incompatible ownership needs an administrative ownership reset.

### Dashboards are empty while Explore returns data

The default dashboard reads rollup tables, which update after the rollup interval. Run `spans | count() by service` in **Explore** to confirm raw data arrived, then wait for the next rollup. Check that the browser time range covers the event timestamps.

### A large query is slow or the Pod runs out of memory

DuckDB scans, trace searches, compaction, and long retention windows share the 2GiB container limit. Shorten the time range, reduce retention, run one heavy query at a time, or raise the memory limit from the Sealos resource card. Watch the resource card during compaction.

### Getting Help

- [Pitot documentation](https://pitot.dev/docs)
- [Pitot installation guide](https://pitot.dev/docs/get-started/install)
- [Pitot first boot guide](https://pitot.dev/docs/get-started/first-boot)
- [Pitot send telemetry guide](https://pitot.dev/docs/get-started/send-telemetry)
- [Pitot MCP guide](https://pitot.dev/docs/guides/mcp)
- [Pitot GitHub Issues](https://github.com/labstack/pitot/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Pitot is released under the [Apache License 2.0](https://github.com/labstack/pitot/blob/main/LICENSE). This Sealos template is an independent deployment definition distributed under the templates repository license.
