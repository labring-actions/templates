# Deploy and Host Activepieces on Sealos

Activepieces is an open-source AI automation platform for building agent workflows, MCP tools, and no-code integrations across more than 400 services. This Sealos template runs the official Community edition image with KubeBlocks PostgreSQL, KubeBlocks Redis, optional private Sealos object storage, and a public HTTPS interface.

![Activepieces AI automation platform](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/activepieces/website-screenshot.webp)

## About Hosting Activepieces

Activepieces combines a visual workflow builder, a library of prebuilt pieces, a flow runner, MCP tools, and a table workspace in one application. Teams use it to connect SaaS products, move data between services, run AI-assisted workflows, and expose selected automations as MCP tools.

This template runs `ghcr.io/activepieces/activepieces:0.94.0-hotfix.1` as one StatefulSet with the API and worker in the same container. KubeBlocks PostgreSQL `16.4.0` stores accounts, projects, flows, runs, and default file data. KubeBlocks Redis `7.2.7` provides queue and realtime coordination through a Redis replica and Sentinel. The PostgreSQL component includes `pgvector` for embedding-backed features.

The template publishes the web console, API, webhooks, and MCP routes through one HTTPS hostname. A 1Gi volume at `/usr/src/app/cache` preserves the application cache across Pod replacements. Users can keep file data and flow logs in PostgreSQL or enable a private Sealos object storage bucket during deployment.

## Common Use Cases

- **Business Process Automation**: Connect forms, email, CRM, spreadsheets, databases, and messaging tools in a visual workflow.
- **AI Agent Tooling**: Build MCP tools and agent workflows that call approved business systems through reusable pieces.
- **Private Integration Hub**: Keep workflow definitions, credentials, execution logs, and data inside your own Sealos workspace.
- **No-Code Operations**: Give operations teams a browser-based builder for recurring sync, enrichment, notification, and reporting jobs.
- **Developer Automation**: Add code steps for transformations, validation, and custom API calls while keeping workflow orchestration visual.

## Dependencies for Activepieces Hosting

The template includes the Activepieces StatefulSet, PostgreSQL and Redis Clusters, a database initialization Job, Service, HTTPS Ingress, App entry, a 1Gi application cache volume, and optional private object storage. A modern browser is sufficient for setup and workflow management.

The application Pod needs outbound access to `ghcr.io` for the image and to the configured integration providers when flows call external APIs. The default deployment needs no external database or cache. When object storage is enabled, the template creates a private `ObjectStorageBucket` and connects the application to the Sealos S3-compatible endpoint.

### Deployment Dependencies

- [Activepieces official site](https://www.activepieces.com) - Product overview and hosted platform
- [Activepieces GitHub repository](https://github.com/activepieces/activepieces) - Source code, releases, and issue tracker
- [Self-hosting overview](https://www.activepieces.com/docs/install/overview) - Official installation options
- [Environment variable reference](https://www.activepieces.com/docs/install/reference/environment-variables) - Database, Redis, storage, and worker settings
- [Activepieces container image](https://github.com/activepieces/activepieces/pkgs/container/activepieces) - GHCR package used by this template
- [Community support](https://discord.gg/activepieces) - Activepieces community discussions
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations

## Implementation Details

**Architecture Components:**

- **Activepieces StatefulSet**: One replica running the API, worker, web console, webhooks, and MCP routes on port `80`; the container uses `AP_CONTAINER_TYPE=WORKER_AND_APP`, `AP_EXECUTION_MODE=UNSANDBOXED`, and one worker slot.
- **`wait-for-postgres` init container**: Waits for the generated PostgreSQL credential Secret and the `activepieces` database before the API starts.
- **`pg-init` Job**: Creates the `activepieces` database when missing and installs the `vector` extension when PostgreSQL exposes it.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL `16.4.0` with one server replica, a 1Gi `openebs-backup` volume, generated credentials, and `KB_EMBEDDED_PGVECTOR=on`.
- **Redis Cluster**: KubeBlocks Redis `7.2.7` in replication topology with one Redis replica, one Sentinel replica, generated authentication, and 1Gi persistent volumes.
- **Optional Object Storage**: When `enable_s3_storage=true`, the template creates a private `ObjectStorageBucket`, an S3 configuration ConfigMap, and the connection Secret used by the application.
- **Service and Ingress**: The ClusterIP Service exposes port `80`; the Ingress publishes the same hostname over HTTPS with long proxy timeouts, 32Mi request bodies, and static asset caching.
- **App entry**: Opens the generated Activepieces URL from the Sealos desktop.
- **Health probes**: Startup, readiness, and liveness probes request `/api/v1/health`.

**Configuration:**

- **Image**: `ghcr.io/activepieces/activepieces:0.94.0-hotfix.1`
- **Container and Service ports**: Application port `80`; Service port `80`
- **Public route**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Frontend URL**: `AP_FRONTEND_URL` uses the generated public hostname for redirect URLs and webhooks
- **PostgreSQL**: Database `activepieces`; host, port, username, and password come from `${{ defaults.app_name }}-pg-conn-credential`
- **Redis**: Standalone client mode against `${{ defaults.app_name }}-redis-redis-redis`; the password comes from the generated KubeBlocks Secret
- **Secrets**: The template generates a 32-character encryption key and a 64-character JWT secret
- **Worker settings**: Execution mode `UNSANDBOXED`, worker concurrency `1`, flow timeout `600` seconds, webhook timeout `30` seconds, and a five-second default trigger poll interval
- **File storage**: `AP_FILE_STORAGE_LOCATION=DB` by default; set `enable_s3_storage=true` to use `AP_FILE_STORAGE_LOCATION=S3` with a private Sealos bucket and API-mediated file transport
- **Telemetry**: Activepieces telemetry is disabled; the template catalog uses the official Activepieces cloud template endpoint
- **Persistence**: The cache claim stores 1Gi at `/usr/src/app/cache`; PostgreSQL and each Redis component use 1Gi claims
- **Runtime isolation**: PostgreSQL initialization runs as UID `70`; the application image uses its upstream runtime user and receives a graceful termination window of 705 seconds
- **Ingress limits**: 32Mi request body, 300-second proxy send and read timeouts, and 30-day caching for static assets
- **First boot**: The database Job and init container prepare PostgreSQL, then the API and worker initialize the schema and publish `/api/v1/health`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Activepieces StatefulSet | 200m | 2 | 204Mi | 2048Mi | 1Gi cache |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final profile follows live tests across both storage modes. A `1Gi` application limit exhausted the Node heap during startup. A `1536Mi` limit supported the PostgreSQL storage mode, while the object storage mode ran close to the limit. The `2` CPU and `2048Mi` limits completed cold starts, first-user registration, a published manual-trigger workflow, and object-storage readback with zero restarts. The workflow runner returned success in `117-193 ms`, and the application settled around `1.1-1.5Gi` of memory depending on storage mode and warmup progress.

## Why Deploy Activepieces on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Activepieces on Sealos gives you:

- **One-Click Automation Platform**: Create the application, PostgreSQL, Redis, Sentinel, HTTPS route, and optional object storage together.
- **Managed Data Services**: Use KubeBlocks for PostgreSQL with pgvector and Redis with Sentinel while retaining private credentials.
- **Private File Storage**: Switch flow data and logs to a private Sealos bucket with one deployment setting.
- **Persistent Workspace**: Keep accounts, projects, workflows, cache, database rows, and object data across Pod replacements.
- **Operational Visibility**: Inspect Pods, database clusters, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Vertical Scaling**: Adjust the tested CPU, memory, and database storage allocations as workflow volume grows.

## Deployment Guide

1. Open the [Activepieces template](https://sealos.io/products/app-store/activepieces) and click **Deploy Now**.
2. Review the generated application name and public host. Keep `enable_s3_storage` disabled to store file data in PostgreSQL, or enable it to create a private Sealos object storage bucket.
3. Submit the deployment and wait for completion, typically in 2-3 minutes. The first run can take longer while the image, PostgreSQL, Redis, and application pieces warm up.
4. Open `https://<generated-host>/`. The sign-in dialog appears over the product welcome screen.
5. Click **Create your account**, enter a name, email address, and a strong password, then click **Register**. The first registered user becomes the platform administrator.
6. Open the **Personal Project**, click **New** under **Build a Flow**, select **Manual Trigger**, add a **Code** action, test it, and publish the flow.
7. Click **Run Flow** and confirm that both steps show **Succeeded** and that the run duration appears in the result panel.
8. Open **Platform Admin** to review platform users, projects, and configuration. Open **Explore** to browse the official template catalog.

### Login and Access

The application entry is `/`. Fresh instances have no default administrator and no preconfigured account. The first user who completes registration becomes the platform administrator. That account can create projects, invite users, enable public sign-up, and review platform settings from **Platform Admin**.

Use a valid email address and a unique password during registration. The template enables password sign-up, and the first account can enter the console immediately after registration. Keep the administrator credentials in a password manager and back up the PostgreSQL data before major upgrades.

This template does not configure an SMTP server, so password-reset email delivery is unavailable out of the box. Retain administrator access, use the platform user controls for account management, and restore the database backup if the sole administrator account is lost.

## Using Activepieces

The Personal Project is the first workspace. The **Automations** tab builds flows, the **Runs** tab reviews execution history, and the **Connections** tab stores reusable service connections. The **Variables** tab provides project-level values for workflow steps.

The manual-trigger smoke flow in this template used one Code step and returned `true`. A separate object-storage test returned a unique JSON object with 30 rows. Activepieces completed that run in `193 ms` and stored the flow bundle, webhook payload, and compressed run log in the private Sealos bucket. The log was downloaded through the S3 API, decompressed with zstd, and matched the unique test marker.

The **Explore** area opens the official template catalog. The **MCP** page creates MCP access for selected tools and automations. The **Platform Admin** area manages instance-wide user access, projects, branding, and authentication settings available in the Community edition.

## Storage and Backups

PostgreSQL holds accounts, projects, flows, runs, and default file data. The 1Gi database volume survives Pod replacement. Redis holds active queue and coordination state; its persistent volume protects service state across restarts.

With the default setting, `AP_FILE_STORAGE_LOCATION=DB` keeps run logs, flow bundles, and payload files in PostgreSQL. With `enable_s3_storage=true`, the template writes those files to a private Sealos `ObjectStorageBucket` while PostgreSQL keeps their metadata. File access continues through the application API, with `AP_S3_USE_SIGNED_URLS=false`.

Back up PostgreSQL with KubeBlocks snapshots or `pg_dump` before upgrades. When S3 storage is enabled, include the bucket in the backup plan and retain the generated object-storage credentials. Keep the Activepieces encryption key and JWT secret with any database backup because they protect stored connections and sessions.

## Scaling

Run one Activepieces replica with the combined API and worker container. The template sets `AP_CONTAINER_TYPE=WORKER_AND_APP`, one worker slot, and one StatefulSet replica. Persistent cache, Redis queues, and webhook routing support a clean Pod replacement; horizontal worker separation requires a custom worker deployment model beyond this single-Pod template.

Use vertical scaling as the supported path. Raise the application memory limit when flow history, large payloads, or object storage use increases memory pressure. Raise the CPU limit when cold starts, code steps, or concurrent requests produce CFS throttling. PostgreSQL and Redis limits can be adjusted independently. Expand their 1Gi volumes from the Sealos resource card as data grows, and increase the cache claim when downloaded dependencies or temporary files fill it.

## Troubleshooting

### Pod reports `getaddrinfo ENOTFOUND ...redis...`

The application is using a Redis hostname that does not match the generated KubeBlocks Service. Redeploy from the current template and delete the StatefulSet Pod so it receives the current environment. Confirm that `${{ defaults.app_name }}-redis-redis-redis` exists in the namespace and that the Pod environment points to it before restarting.

### Application restarts with a Node heap out-of-memory error

A `1Gi` memory limit exhausts the heap while Activepieces initializes the application and piece catalog. Set the StatefulSet memory limit to at least `2048Mi` and keep the tested `2` CPU limit for startup headroom. Inspect `kubectl describe pod` for `OOMKilled` and review the API process memory in the logs.

### The startup probe returns connection refused for `/api/v1/health`

The API has not bound port `80` yet. Check the `wait-for-postgres` init container, the `pg-init` Job, PostgreSQL readiness, Redis readiness, and the application logs. The generated `activepieces` database must exist before schema initialization can complete.

### S3 mode fails to upload files

Confirm that the deployment enabled `enable_s3_storage`, that the `ObjectStorageBucket` reached its Ready state, and that the `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` Secret exists. The application logs should show `uploading file to s3` followed by `file uploaded to s3`. Check that the Pod can reach the external object-storage endpoint.

### A published flow still uses an old configuration

Save or publish the flow again, then start a new run from the builder. Open **Runs** to confirm that the new execution used the expected version. When the Pod was replaced, wait for the readiness probe before starting webhook or manual runs.

### Getting Help

- [Self-hosting overview](https://www.activepieces.com/docs/install/overview)
- [Environment variable reference](https://www.activepieces.com/docs/install/reference/environment-variables)
- [Activepieces GitHub Issues](https://github.com/activepieces/activepieces/issues)
- [Activepieces Discord](https://discord.gg/activepieces)
- [Sealos documentation](https://sealos.io/docs)

## License

Activepieces content outside its `packages/ee/` and `packages/server/api/src/app/ee` directories is available under the [MIT Expat License](https://github.com/activepieces/activepieces/blob/main/LICENSE). Enterprise-edition directories use the license in `packages/ee/LICENSE`. This Sealos template is distributed under the templates repository license.
