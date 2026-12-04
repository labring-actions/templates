# Deploy and Host Temporal on Sealos

Temporal is an open-source durable execution platform for building reliable applications, AI agents, and long-running workflows that recover from service, network, and process failures. This Sealos template runs Temporal Server, the Temporal Web UI, a Basic Authentication gateway, and PostgreSQL persistence in one deployable application.

![Temporal durable execution platform](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/temporal/website-screenshot.webp)

## About Hosting Temporal

Temporal records every Workflow step as durable state, so an application can resume from its latest completed Activity after a crash, deployment, or dependency outage. Developers write orchestration logic with the Temporal SDKs while the Temporal Service manages task queues, timers, retries, signals, visibility, and state persistence.

This template runs `temporalio/server:1.32.2` as a single all-in-one service on port `7233`, `temporalio/ui:2.59.0` on port `8081`, and an unprivileged Nginx gateway on port `8080`. KubeBlocks PostgreSQL `16.4.0` stores Workflow execution state and visibility records.

One public HTTPS Ingress opens the Temporal Web UI through Nginx Basic Authentication. An internal ClusterIP Service exposes the full gRPC Frontend for workers and other workloads in the same namespace. PostgreSQL uses a persistent 1Gi `openebs-backup` volume, so Workflows, namespaces, and execution history survive application Pod replacement.

## Common Use Cases

- **AI Agents and Pipelines**: Coordinate multi-step model calls, tools, human approvals, and retries across long-running agent sessions.
- **Order Fulfillment**: Keep payment, inventory, shipping, and notification steps moving through partial failures.
- **Saga and Compensation**: Model distributed transactions with durable Activities and explicit compensating actions.
- **CI/CD and Infrastructure Automation**: Run deploy, migration, verification, and rollback steps with durable state and retries.
- **Long-Running Business Workflows**: Execute processes that last for days or weeks while preserving progress, timers, and signals.

## Dependencies for Hosting Temporal

The template includes the Temporal Deployment, Web UI and Nginx containers, KubeBlocks PostgreSQL, three bootstrap Jobs, one dependency init container, two Services, the HTTPS Ingress, the App entry, workspace RBAC, and the Nginx ConfigMap. A modern browser is sufficient for Web UI access, and Temporal SDKs connect to the internal gRPC Service.

The cluster needs Docker Hub access for the Temporal images and Sealos registry access for the PostgreSQL image. No external database is required. Workers need network access to the internal gRPC Service in the same workspace namespace.

### Deployment Dependencies

- [Temporal official site](https://temporal.io/) - Product overview, use cases, and platform information
- [Temporal Server repository](https://github.com/temporalio/temporal) - Server source code, releases, and issue tracker
- [Temporal UI repository](https://github.com/temporalio/ui) - Web UI source code and configuration reference
- [Self-hosted deployment guide](https://docs.temporal.io/self-hosted-guide/deployment) - Official server, schema, UI, and database guidance
- [Small self-hosted deployment](https://docs.temporal.io/self-hosted-guide/small-deployment) - PostgreSQL-backed single-service topology
- [Official PostgreSQL compose example](https://github.com/temporalio/samples-server/blob/main/compose/docker-compose-postgres.yml) - Server, admin-tools, schema, namespace, and UI sequence
- [Temporal Server image](https://hub.docker.com/r/temporalio/server) - Docker image used by the main container
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations

## Implementation Details

**Architecture Components:**

- **Temporal Deployment**: One replica with three containers. The main `temporalio/server` container runs the Frontend, History, Matching, and Worker services in one process on port `7233`; the Web UI listens on port `8081`; Nginx publishes the authenticated web entry on port `8080`.
- **`wait-for-schema` init container**: Waits until both `temporal` and `temporal_visibility` databases expose the versioned Temporal schema tables before the server starts.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL `16.4.0` with one server replica, generated credentials, and a 1Gi `openebs-backup` volume.
- **`pg-init` Job**: Waits for PostgreSQL and idempotently creates the `temporal` and `temporal_visibility` databases.
- **`schema-init` Job**: Uses `temporalio/admin-tools:1.32.2` to detect unversioned databases, initialize schema version `0.0` when required, and apply the matching PostgreSQL v12 schema to both databases.
- **`namespace-init` Job**: Waits for Temporal cluster health, then creates or confirms the `default` namespace through the `temporal` CLI.
- **Public Service**: ClusterIP Service on port `80`, forwarding to the Nginx container on port `8080`.
- **Internal gRPC Service**: ClusterIP Service named `<app>-grpc` on port `7233`, exposing the Temporal Frontend to workers and clients in the workspace.
- **Ingress and App entry**: Root HTTPS Ingress with a 32Mi request body limit and 300-second proxy timeouts; the App entry opens the generated web URL.
- **ConfigMap**: Supplies the Nginx reverse-proxy configuration and startup wrapper that creates the Basic Authentication file from the deployment inputs.
- **Health probes**: The server uses TCP probes on `7233`; the Web UI uses `/healthz`; Nginx uses `/healthz` and exposes that path without authentication.

**Configuration:**

- **Images**: Temporal Server `1.32.2`, Temporal Admin Tools `1.32.2`, Temporal UI `2.59.0`, Nginx `1.31.7-alpine-slim`, and PostgreSQL `16.4-alpine`
- **Web UI credentials**: `ui_username` defaults to `admin`; `ui_password` is required and has no default
- **Container and Service ports**: Temporal gRPC `7233`; Web UI `8081`; Nginx `8080`; public Service `80`
- **Public route**: `https://<generated-host>/` through the HTTPS Ingress
- **CORS origin**: The Web UI allows the generated public HTTPS hostname
- **Databases**: `temporal` stores execution state and `temporal_visibility` stores visibility records
- **PostgreSQL connection**: Host, port, username, and password come from the generated KubeBlocks `-pg-conn-credential` Secret
- **Temporal address**: The Web UI uses the server loopback address; the internal Service is `<app>-grpc.<namespace>.svc:7233`
- **Temporal namespace**: The bootstrap Job creates the `default` namespace when it is absent
- **Schema contract**: PostgreSQL v12 schema files are applied from the matching `temporalio/admin-tools:1.32.2` image
- **Runtime isolation**: Temporal and admin-tools use UID/GID `1000`; Nginx uses UID/GID `101`; PostgreSQL init tools use UID/GID `70`; privilege escalation and Linux capabilities are removed
- **Persistence**: PostgreSQL owns the only persistent application volume; server, UI, and Nginx runtime files remain in their container images or writable container filesystem
- **Deployment behavior**: The `Recreate` strategy and one replica preserve the single-service topology and avoid two incompatible server processes during replacement
- **First boot**: PostgreSQL starts, the `pg-init` Job creates both databases, schema setup runs, the server becomes healthy, and the `default` namespace is created before application use

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Temporal Server | 200m | 2 | 204Mi | 2048Mi | None |
| Temporal UI | 50m | 500m | 51Mi | 512Mi | None |
| Nginx gateway | 50m | 200m | 12Mi | 128Mi | None |
| `wait-for-schema` init | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| `schema-init` Job | 100m | 1 | 51Mi | 512Mi | None |
| `namespace-init` Job | 50m | 500m | 25Mi | 256Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

The profile provides headroom for the four-service Temporal process, schema tooling, and the Web UI while keeping the bootstrap containers small. In a live 100-Workflow burst test submitted in ten batches, Temporal Server peaked at 57m CPU and 100Mi memory, the Web UI at 6m and 16Mi, Nginx at 4m and 25Mi, and PostgreSQL at 11m and 185Mi. The 12Mi Nginx and 51Mi PostgreSQL requests follow the Sealos baseline; their 128Mi and 512Mi limits cover the measured peaks. Limits leave room for larger histories and higher concurrency; revalidate startup time and memory after changing the schema version, namespace count, or workflow volume.

## Why Deploy Temporal on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Temporal on Sealos gives you:

- **One-Click Durable Execution**: Create Temporal Server, Web UI, authentication, PostgreSQL, bootstrap Jobs, and HTTPS in one application.
- **Managed Data Persistence**: Use KubeBlocks PostgreSQL and Sealos persistent storage with generated private credentials.
- **Private gRPC Endpoint**: Connect workers inside the workspace through the internal Frontend Service.
- **Protected Web Console**: Publish the Temporal Web UI with Basic Authentication and a public HTTPS certificate.
- **Operational Visibility**: Inspect Pods, logs, database clusters, volumes, and resource usage from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Operations**: Adjust CPU, memory, and PostgreSQL storage from the application and database resource cards.

## Deployment Guide

1. Open the [Temporal template](https://sealos.io/products/app-store/temporal) and click **Deploy Now**.
2. Review the generated application name and public host. Set `ui_username` and a strong `ui_password`.
3. Submit the deployment and wait for completion, typically in 2-3 minutes. The first run can take longer while images pull and PostgreSQL and the schema Jobs complete.
4. Open the generated public URL. Enter the configured Basic Authentication username and password.
5. Open the `default` namespace and confirm that the Workflow list and namespace controls load.

### Login and Access

The public Web UI uses HTTP Basic Authentication. The configured `ui_username` and `ui_password` inputs are the credentials for every browser session. The template does not create a separate Temporal account inside the UI.

Use a username without `:` or newline characters. Keep `ui_password` non-empty. To rotate the credentials, update both inputs and apply the deployment change; the Pod is recreated and the Nginx authentication file is regenerated.

The unauthenticated `/healthz` path supports Kubernetes probes and only returns a health response. All other paths require Basic Authentication.

### Connecting Workers and SDKs

Applications in the same namespace connect to:

```text
<application-name>-grpc.<namespace>.svc:7233
```

For example, set `TEMPORAL_ADDRESS=temporal-abcd1234-grpc.ns-example.svc:7233` in a worker Deployment. Use the `default` namespace unless you create an additional namespace with the Temporal CLI.

The gRPC Frontend remains cluster-internal. The public Ingress serves the Web UI only. For external worker networks, add the required TCP exposure and Temporal TLS or an authorizer according to your security model.

## Using Temporal

The Web UI provides namespace selection, Workflow search, execution history, Event History, stack traces, pending Activities, schedules, task queues, and Workflow controls such as signal, cancel, terminate, and reset. Start a Workflow from the UI or an SDK after a worker registers its Workflow Type and Task Queue.

The Web UI reads execution state from Temporal Server. A worker connects through the internal gRPC Service and polls its Task Queue. Temporal Server persists execution and visibility state in PostgreSQL, so a browser refresh, Web UI restart, or application Pod replacement keeps completed Workflow progress.

Use the `temporal` CLI from a local client connected to the gRPC Service for namespace, search-attribute, cluster, and batch operations. Keep server and admin-tools image versions aligned during upgrades.

## Storage and Backups

PostgreSQL stores Workflow execution state, mutable state, events, task queues, namespace records, and visibility data. The 1Gi `openebs-backup` volume survives Temporal Pod replacement and Web UI changes.

Back up PostgreSQL with KubeBlocks snapshots or `pg_dump` before server upgrades and after major Workflow changes. The `temporal` and `temporal_visibility` databases form one logical backup set. Keep the generated PostgreSQL connection Secret with the backup.

The Temporal Server and Web UI containers keep runtime files outside persistent storage. Recreate them from the pinned images and database backup when needed.

## Scaling

Run one application replica with this template. The single Temporal process shares the schema, namespace state, and PostgreSQL storage across its internal services, and the Deployment uses the `Recreate` strategy.

Use vertical scaling as the supported path. Raise the Temporal Server memory limit above `2048Mi` when history volume, concurrent Workflow counts, task queue activity, or Web UI traffic increases. Raise the CPU limit when startup or replay produces sustained throttling. Adjust PostgreSQL CPU, memory, and storage independently.

For horizontal production scaling, use Temporal's dedicated service topology for Frontend, History, Matching, and Worker roles with a highly available PostgreSQL deployment. Expand the database volume from the Sealos database resource card before storage pressure appears.

## Troubleshooting

### The application Pod stays in `Init`

Inspect the `wait-for-schema` container. The `pg-init` and `schema-init` Jobs must complete, and both databases must contain the versioned Temporal schema tables. If a Job failed, inspect its logs and the PostgreSQL Cluster status before restarting the application.

### `schema-init` reports an existing schema version error

The Job detects unversioned databases and initializes schema `0.0` before applying the versioned files. Confirm that the admin-tools image matches the server version and that both database connections use the generated KubeBlocks credential Secret. Delete the failed Job after fixing the cause; the next deployment recreates it.

### The browser receives HTTP 401

Confirm the Basic Authentication username and password against the inputs and enter the username without a colon. Update the deployment after changing either value and refresh the page. `/healthz` is intentionally available without credentials and does not confirm the password.

### Nginx returns HTTP 502 or 503

Check the `temporal-ui` container readiness on `/healthz` and the Temporal Server startup probe on port `7233`. The Web UI depends on the server process inside the same Pod. Inspect the server logs for PostgreSQL connection or schema errors before restarting the Deployment.

### `namespace-init` fails to create the namespace

Run `temporal operator cluster health` against the internal gRPC Service from a debug Pod in the same namespace. Confirm that the `<application-name>-grpc` Service has Ready endpoints and port `7233`. The Job retries namespace creation and reports success when `default` already exists.

### Workers cannot connect to Temporal

Use the full internal address `<application-name>-grpc.<namespace>.svc:7233`. A worker in another namespace needs a cross-namespace route or a copied Service; the public Web UI Ingress carries browser traffic and the Web UI proxy, and the HTTP port is used for the authenticated console.

### Workflows retain old visibility results

Temporal visibility records reside in PostgreSQL and depend on regular server processing. Confirm that both `temporal` and `temporal_visibility` schemas are current and that the `default` namespace appears in the Web UI. Restore a matching database backup if data was removed outside Temporal.

### Getting Help

- [Self-hosted deployment guide](https://docs.temporal.io/self-hosted-guide/deployment)
- [Small self-hosted deployment](https://docs.temporal.io/self-hosted-guide/small-deployment)
- [Temporal Server configuration reference](https://docs.temporal.io/references/configuration)
- [Temporal community forum](https://community.temporal.io/)
- [Temporal GitHub Issues](https://github.com/temporalio/temporal/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Temporal Server and Temporal UI are available under the [MIT License](https://github.com/temporalio/temporal/blob/main/LICENSE). The official deployment samples use the [MIT License](https://github.com/temporalio/samples-server/blob/main/LICENSE). PostgreSQL, Nginx, and KubeBlocks retain their respective licenses. This Sealos template is distributed under the templates repository license.
