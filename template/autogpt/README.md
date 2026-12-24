# Deploy and Host AutoGPT on Sealos

AutoGPT is a self-hosted AI agent platform for building, running, and sharing autonomous workflows. This Sealos template runs AutoGPT Platform 0.12.1 as one stateful appliance with a bundled database, queue, cache, graph store, web proxy, persistent storage, and a public HTTPS endpoint.

![AutoGPT website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/autogpt/website-screenshot.webp)

## About Hosting AutoGPT

AutoGPT Platform combines an AI expert team interface, a block-based workflow builder, scheduled and event-driven agent runs, marketplace listings, credential management, and a shared file workspace. Teams can describe a task in plain language, let the coordinating expert delegate work, and inspect the resulting files and run history.

The official `significantgravitas/autogpt:v0.12.1` image packages the Next.js frontend, FastAPI backend services, PostgreSQL 15, a three-node Valkey cluster, RabbitMQ, FalkorDB, nginx, and the process supervisor in one container. Nginx is the only public listener and exposes port `3000`. A 1Gi volume at `/data` keeps the complete application state, and a 1Gi volume at `/dev/shm` supplies shared memory for PostgreSQL and browser-backed tools.

Sealos creates the StatefulSet, both volumes, a ClusterIP Service, an HTTPS Ingress, and an App entry. The template enables new-account signup and disables email verification so the first account can be created immediately. Model-backed tasks use a provider configured from the AutoGPT interface or the single-container runtime environment.

## Common Use Cases

- **AI expert teams**: Create specialists for research, content, sales, support, finance, and engineering work.
- **Agent workflow development**: Assemble multi-step automations in the block builder and test them from the platform.
- **Scheduled operations**: Run recurring reports, monitoring checks, content preparation, and internal follow-up tasks.
- **Team knowledge work**: Keep generated documents, research notes, and working files in a shared workspace.
- **Prototype delivery**: Publish reusable agents and workflows to a private team or a marketplace-style catalog.

## Dependencies for AutoGPT Hosting

The template includes every runtime service required by the platform. A Sealos workspace needs a node profile capable of the validated `8 CPU / 16Gi` limit, two 1Gi volume claims, and outbound access for the image pull and any configured model provider.

The StatefulSet requests `800m` CPU and `1638Mi` memory and allows bursts to `8` CPU and `16Gi` memory. The higher limits cover the supervised application stack and its first-boot migrations. Use a password with at least 12 characters for the first account.

Model-backed features need a supported AI provider. Provider-free blocks, account management, the builder, and file operations remain available before that connection is configured.

### Deployment Dependencies

- [AutoGPT website](https://agpt.co/) - Product overview and feature tour
- [AutoGPT repository](https://github.com/Significant-Gravitas/AutoGPT) - Platform source code and issue tracker
- [Single-container guide](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md) - Upstream runtime, account, storage, and proxy guidance
- [Models and memory](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md#models-and-memory) - Provider and Graphiti memory configuration
- [Platform 0.12.1 release](https://github.com/Significant-Gravitas/AutoGPT/releases/tag/autogpt-platform-beta-v0.12.1) - Release used by this template
- [Container image](https://hub.docker.com/r/significantgravitas/autogpt) - Official single-container image
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Architecture Components

**AutoGPT appliance:**

- **StatefulSet**: One replica runs the official all-in-one image with a fixed single-writer layout.
- **Supervisor stack**: The entrypoint starts the database migrations, frontend, REST API, WebSocket service, scheduler, executor, batch executor, notification service, copilot executor, and database manager.
- **PostgreSQL 15**: Stores users, organizations, agents, graphs, runs, credentials, and platform metadata under `/data/postgres`.
- **Valkey cluster**: Three local nodes provide queue and cache state for the application services.
- **RabbitMQ**: Carries background jobs between the API and worker processes.
- **FalkorDB**: Stores graph memory used by the platform's agent memory features.
- **Nginx**: Presents a single public HTTP service on port `3000`; `/healthz` reports proxy health while the application routes stay on the same origin.
- **Data volume**: A 1Gi volume at `/data` holds PostgreSQL, RabbitMQ, Valkey, FalkorDB, runtime secrets, frontend state, workspaces, and generated media.
- **Shared-memory volume**: A 1Gi volume at `/dev/shm` provides the shared memory required by PostgreSQL and browser tooling.
- **Auth permission initializer**: A ConfigMap-backed `postStart` script waits for first boot and grants the frontend role access to the authentication functions and audit tables.
- **Service and Ingress**: ClusterIP port `3000` forwards to nginx; the Ingress provides managed HTTPS, 64k header buffers, a 32Mi request body limit, and 300-second proxy timeouts.
- **App entry**: Opens the generated public URL at the AutoGPT login page.

**Configuration:**

- **Image**: `significantgravitas/autogpt:v0.12.1`
- **Public port**: `3000`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **New accounts**: `AUTH_ALLOW_NEW_ACCOUNTS=true`
- **Email verification**: `AUTH_REQUIRE_EMAIL_VERIFICATION=false`
- **Persistence**: `/data` on a 1Gi volume and `/dev/shm` on a 1Gi volume
- **Health checks**: TCP checks on port `3000`, with 180 startup attempts at 10-second intervals
- **Pod security**: Service account token mounting is disabled and the termination grace period is 30 seconds

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AutoGPT appliance | 800m | 8 cores | 1638Mi | 16Gi | 2Gi across two volumes |

The profile was verified on Sealos with a complete account registration, onboarding flow, logout, and login. A 60-second navigation window across Home, Team, Marketplace, Build, and Files averaged `0.36` CPU, peaked near `9.19GiB` memory, and recorded no CFS throttling. Startup reached about `5.7` CPU in the node sample. The Pod stayed Ready with zero restarts.

## Why Deploy AutoGPT on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and lifecycle controls for a self-hosted agent platform:

- **One-Click Deployment**: Create the complete AutoGPT stack, both volumes, Service, Ingress, and App entry from one template.
- **Bundled Data Services**: Run PostgreSQL, Valkey, RabbitMQ, and FalkorDB inside the appliance without assembling separate databases.
- **Managed HTTPS**: Reach the platform through a generated public domain and edge TLS certificate.
- **Persistent Workspaces**: Keep users, agents, files, and run history across Pod restarts.
- **Resource Control**: Adjust CPU and memory from the resource card as agent usage and model traffic grow.
- **Operational Visibility**: Inspect Pods, logs, volumes, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [AutoGPT template](https://sealos.io/products/app-store/autogpt) and click **Deploy Now**.
2. Review the generated application name and public host, then submit the deployment.
3. Wait 2-3 minutes for the StatefulSet and volumes to be created, then allow additional time for the image pull and database migrations during first boot. Use Canvas to follow the Pod and volume claims.
4. Open the App card and select **Sign up** to create the first account with an email address and a password of at least 12 characters.
5. Complete the onboarding flow. The platform creates the initial expert team and opens the Home workspace.
6. Open **Settings > Integrations** and connect an AI provider before running model-backed tasks.
7. After provisioning the accounts you need, set `AUTH_ALLOW_NEW_ACCOUNTS=false` or add `AUTH_SIGNUP_ALLOWLIST` in the StatefulSet environment to restrict public signup.

### First Account

The template opens signup for first-run access and keeps email verification disabled. Finish account creation before sharing the public URL, then close signup or apply an exact-address or domain allowlist.

To give an account administrator permissions, run the bundled administration command inside the AutoGPT container and sign out and back in:

```bash
autogpt-admin promote owner@example.com
```

### Model Provider

AutoGPT boots, creates accounts, and opens the Builder without a provider key. Model-backed chats, expert work, and memory features return an actionable missing-credential message until a provider is configured.

Connect a supported provider from **Settings > Integrations**, or provide the provider credentials supported by the single-container image. Keep model keys in the deployment environment or the platform's credential store, and avoid placing them in template files.

## Using AutoGPT

The Home view gives Otto, the coordinating expert, a prompt box and a suggested first-task list. Chats stay grouped by expert, and each task keeps its own conversation and output history.

The Team view lists the current experts and their roles. The Marketplace provides reusable agents to add to the workspace. Build opens the block editor for creating and testing graphs, including triggers, schedules, and webhooks.

Files stores generated and uploaded files in the shared workspace. Settings manages integrations, credentials, account details, and platform connections. The interface reports storage use, expert activity, and task status as the team runs work.

## Data and Backups

The `/data` volume contains the durable state for the appliance: PostgreSQL, RabbitMQ, Valkey, FalkorDB, runtime configuration, frontend state, workspaces, and generated media. Pod restarts and rescheduling reuse the same volume.

For a consistent backup, pause application writes and archive the complete `/data` volume. Keep the PostgreSQL, RabbitMQ, Valkey, and FalkorDB directories together because the application state spans all four services. Protect the archive as sensitive data; `/data/config/runtime.env` contains generated service credentials.

The `/dev/shm` volume holds shared memory. Its contents are runtime state and reset on restart. Deleting the Instance and its volumes removes the account database, agents, files, and run history.

## Scaling

Run one replica. PostgreSQL, RabbitMQ, Valkey, and FalkorDB are embedded in the Pod and use ReadWriteOnce volumes, so additional replicas would create independent application state.

Scale vertically by raising the CPU and memory limits. The validated `8 CPU / 16Gi` profile leaves headroom for normal platform use; larger agent workloads, local models, or many concurrent runs can justify the next resource tier. Increase the `/data` volume when workspaces and generated files approach its capacity.

## Troubleshooting

### The Pod stays Pending

Confirm that the node has enough allocatable memory for the `16Gi` limit and that both 1Gi volumes can bind. Review the Pod events and PVC status in Canvas.

### The first page returns HTTP 502 or 503

The bundled proxy can accept connections before the application services finish their first-boot migrations. Follow the container log until the watchdog reports its initial healthy state, then reload the App URL. Image pull and first boot can take several minutes on a new node.

### Login reports a database permission error

This template includes an idempotent `postStart` helper that grants `autogpt_frontend` access to the authentication functions and audit tables after the database becomes ready. Confirm that the ConfigMap is mounted at `/opt/sealos/configure-auth-permissions.sh` and review the Pod events if an older deployment reports `permission denied`.

### The page says no AI model is connected

Open **Settings > Integrations** and configure a supported provider. The platform needs a model provider for chats, expert work, and memory-backed features.

### Signup is open to the public

The first-run configuration enables new accounts. After creating the intended accounts, set `AUTH_ALLOW_NEW_ACCOUNTS=false` or set `AUTH_SIGNUP_ALLOWLIST` to a comma-separated list of exact addresses or `@domain` entries.

### The Pod restarts or reaches the memory limit

Raise the memory limit from the resource card. The validated profile peaked near `9.19GiB` during a navigation test and used about `5.7` CPU during startup, with the `16Gi` and `8` core ceilings providing headroom for active agents.

### A redeployment starts with empty data

Confirm that the deployment still references the original `/data` volume claim. Removing the Instance and its PVCs deletes the platform database and workspaces.

### Getting Help

- [AutoGPT single-container documentation](https://github.com/Significant-Gravitas/AutoGPT/blob/master/docs/platform/single-container.md)
- [AutoGPT GitHub issues](https://github.com/Significant-Gravitas/AutoGPT/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

The `autogpt_platform` directory is released under the [PolyForm Shield License 1.0.0](https://github.com/Significant-Gravitas/AutoGPT/blob/master/LICENSE). The remaining portions of the AutoGPT repository use the MIT License. This Sealos template is distributed under the templates repository license.
