# Deploy and Host Infisical on Sealos

Infisical is an open-source security platform for centralizing application secrets, project environments, machine identities, and integrations. This Sealos template runs the official Infisical image with KubeBlocks PostgreSQL, KubeBlocks Redis, Sentinel, private credentials, and a public HTTPS interface.

![Infisical developer security platform](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/infisical/website-screenshot.webp)

## About Hosting Infisical

Infisical gives development and security teams one private workspace for application secrets, environment-specific configuration, access controls, audit history, machine identities, and secret integrations. Teams can manage projects in the browser and connect workloads through the Infisical API, CLI, SDKs, and platform integrations.

This template runs `infisical/infisical:v0.167.21` as one Deployment. KubeBlocks PostgreSQL `16.4.0` stores users, organizations, projects, encrypted secrets, audit records, and application configuration. KubeBlocks Redis `7.2.7` provides the application queue, cache, cron coordination, and event bus through a Redis replica with Sentinel.

One ClusterIP Service and HTTPS Ingress publish the web console and API under the generated Sealos hostname. PostgreSQL and Redis use persistent `openebs-backup` volumes, so accounts, projects, and encrypted secrets survive application Pod replacement.

## Common Use Cases

- **Application Secret Management**: Centralize API keys, database credentials, tokens, and environment configuration across development, staging, and production.
- **Private Security Workspace**: Keep secrets and audit history inside your own Sealos workspace and cloud account.
- **Machine Identity Management**: Give applications, CI jobs, and automation controlled access through project identities and service tokens.
- **Team Access Control**: Organize projects, environments, members, and roles for development and operations teams.
- **Environment Configuration**: Deliver consistent configuration through the Infisical API, CLI, SDKs, and supported integrations.

## Dependencies for Infisical Hosting

The template includes the Infisical Deployment, PostgreSQL and Redis Clusters, a database initialization Job, two dependency init containers, Service, HTTPS Ingress, App entry, and persistent database volumes. A modern browser is sufficient for setup and daily secret management.

The application Pod needs outbound access to Docker Hub for the image and to the SMTP server when email delivery is enabled. Fresh deployments use internal PostgreSQL and Redis services and require no external database.

### Deployment Dependencies

- [Infisical official site](https://infisical.com) - Product overview and hosted platform
- [Infisical GitHub repository](https://github.com/Infisical/infisical) - Source code, releases, and issue tracker
- [Self-hosting overview](https://infisical.com/docs/self-hosting/overview) - Official deployment options and upgrade guidance
- [Environment variable reference](https://infisical.com/docs/self-hosting/configuration/envars) - Database, Redis, encryption, authentication, and SMTP settings
- [Infisical container image](https://hub.docker.com/r/infisical/infisical) - Docker Hub image used by this template
- [Community forum](https://community.infisical.com/) - Product discussions and self-hosting support
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations

## Implementation Details

**Architecture Components:**

- **Infisical Deployment**: One replica running the official web console and API on port `8080`, with the `Recreate` strategy and a generated public hostname.
- **`wait-for-postgres` init container**: Waits for the generated PostgreSQL credential Secret and the `infisical` database before the application starts.
- **`wait-for-redis` init container**: Authenticates with the generated KubeBlocks Redis password and waits for a `PONG` response.
- **`pg-init` Job**: Creates the `infisical` database when it is absent.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL `16.4.0` with one server replica, generated credentials, and a 1Gi `openebs-backup` volume.
- **Redis Cluster**: KubeBlocks Redis `7.2.7` in replication topology with one Redis replica, one Sentinel replica, generated authentication, and 1Gi persistent volumes for each component.
- **Service and Ingress**: The ClusterIP Service exposes port `80` and forwards to application port `8080`; the Ingress publishes the same hostname over HTTPS with a 32Mi request body limit and long proxy timeouts.
- **App entry**: Opens the generated Infisical URL from the Sealos desktop.
- **Health probes**: Startup, readiness, and liveness probes request `/api/status`.

**Configuration:**

- **Image**: `infisical/infisical:v0.167.21`
- **Container and Service ports**: Application port `8080`; Service port `80`
- **Public route**: `https://<generated-host>/`
- **Site URL**: `SITE_URL` uses the generated public HTTPS hostname for links, redirects, and browser sessions
- **PostgreSQL**: Database `infisical`; host, port, username, and password come from the generated KubeBlocks connection Secret
- **Redis**: Standalone client mode against the generated KubeBlocks Redis Service; the password comes from the generated account Secret
- **Redis URL**: Built from the generated host, port, and password for queues, caching, cron coordination, and the event bus
- **Encryption key**: The template generates a 32-character hexadecimal `ENCRYPTION_KEY` for stored secrets
- **Authentication secret**: The template generates a 64-character `AUTH_SECRET` for session and token signing
- **SMTP inputs**: Optional host, port, username, password, and sender address for invitations, email verification, and password recovery
- **Telemetry**: Infisical telemetry is disabled
- **Persistence**: PostgreSQL and each Redis component use 1Gi persistent volumes; application code and runtime files use the container image
- **Runtime isolation**: The application runs as UID `1001`; the PostgreSQL and Redis init tools use non-root users with privilege escalation disabled and all Linux capabilities dropped
- **Ingress limits**: 32Mi request bodies, 64k header and buffer settings, 300-second proxy send and read timeouts, and 30-day caching for static assets
- **First boot**: PostgreSQL and Redis wait checks run first, the database Job creates `infisical`, and the application runs schema migrations before serving `/api/status`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Infisical Deployment | 200m | 2 | 204Mi | 2048Mi | None |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-redis` init | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final profile passed first-user setup, Super Admin access, organization and project creation, secret creation and update, a full Pod replacement, logout, and password login with zero restarts. The replacement Pod reached Ready in about 87 seconds. During idle operation after the validation flow, the application used about `824Mi` of memory and `12m` of CPU.

## Why Deploy Infisical on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Infisical on Sealos gives you:

- **One-Click Security Platform**: Create Infisical, PostgreSQL, Redis, Sentinel, HTTPS, and the App entry together.
- **Managed Data Services**: Use KubeBlocks for persistent PostgreSQL and Redis while retaining generated private credentials.
- **Private Secret Storage**: Keep application secrets and audit data inside your own workspace.
- **Persistent Workspace**: Preserve users, organizations, projects, and encrypted secrets across Pod replacement.
- **Operational Visibility**: Inspect Pods, database clusters, logs, volumes, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Vertical Scaling**: Adjust the validated CPU, memory, and database storage allocations as usage grows.

## Deployment Guide

1. Open the [Infisical template](https://sealos.io/products/app-store/infisical) and click **Deploy Now**.
2. Review the generated application name and public host. Add the optional SMTP values when invitations and password-recovery email are required.
3. Submit the deployment and wait for completion, typically in 2-3 minutes. The first run can take longer while the image pulls and PostgreSQL and Redis initialize.
4. Open `https://<generated-host>/admin/signup`.
5. Enter the first administrator name, email address, and a password with at least 14 characters, one letter, and one number or special character. Click **Continue**.
6. Enter the organization name and click **Create organization**.
7. Choose the account creation rule and allowed authentication methods, then click **Continue**.
8. Review the summary and click **Finish setup**. The first account becomes the instance Super Admin.
9. Click **Go to dashboard**, open **Secrets Management**, create a project, and add a secret.

### Login and Access

Fresh instances have no default account. The first user who completes `/admin/signup` becomes the Super Admin, creates the initial organization, and chooses the initial sign-up policy. Later visits use `/login` with the registered email address and password.

The administrator can manage users, authentication methods, sign-up policy, and instance settings from **Server Console**. Project access is managed from **Access Control** inside each project. Keep the Super Admin credentials in a password manager and back up PostgreSQL before major upgrades.

Password authentication works without SMTP. The SMTP inputs enable invitations, email verification, and password-recovery messages. Configure a reachable SMTP provider before relying on those email flows.

## Using Infisical

**Secrets Management** is the first workspace for application secrets. Create a project, select an environment, and add a key and value. Use **Commit History** to review version history and **Access Control** to manage project members and roles.

The validated workflow created the `SEALOS_QA_SECRET` key, updated its value, replaced the application Pod, and read the updated value after logout and login. The same project and organization remained available after the replacement.

Projects support environment-specific secrets, folders, imports, exports, and secret sharing. The **Integrations** area connects supported external services, while **Server Console** provides instance-wide authentication, user, and configuration controls.

## Storage and Backups

PostgreSQL stores users, organizations, projects, environment metadata, encrypted secret versions, and audit records. Its 1Gi persistent volume survives Pod replacement. Redis stores queue and coordination state and also uses persistent volumes.

Back up PostgreSQL with KubeBlocks snapshots or `pg_dump` before upgrades and after major access-control changes. Retain `ENCRYPTION_KEY` and `AUTH_SECRET` with the database backup. The encryption key protects stored secret values, and the authentication secret signs sessions and tokens.

Keep the generated KubeBlocks PostgreSQL and Redis credentials with the backup. Replacing either credential requires a coordinated update so the application continues to reach both data services.

## Scaling

Run one Infisical application replica with the current template. The Deployment uses the `Recreate` strategy and a single replica because the application relies on shared initialization and session behavior. PostgreSQL and Redis remain separate stateful Clusters.

Use vertical scaling as the supported path. Raise the application memory limit above `2048Mi` when secret volume, project activity, audit history, or integration traffic increases memory pressure. Raise the CPU limit when cold starts or interactive requests produce CFS throttling. PostgreSQL and Redis CPU and memory limits can be adjusted independently. Expand the 1Gi database and cache volumes from the Sealos resource card as persisted data grows.

## Troubleshooting

### The application Pod stays in `Init`

Inspect the `wait-for-postgres` and `wait-for-redis` containers. Confirm that the PostgreSQL and Redis Clusters are Ready and that the generated connection Secrets exist in the namespace. The `pg-init` Job must complete and the `infisical` database must accept connections before the application starts.

### `/api/status` returns HTTP 503 after deployment

The application has not passed its readiness probe yet. Open the Pod logs and look for `Migrations completed successfully`, Redis initialization, and the `Running Infisical` banner. Wait for the Pod to report `1/1 Ready`, then refresh the public URL. A new deployment can take several minutes while the database schema initializes.

### Secrets remain unavailable after a configuration change

Confirm that the Deployment still uses the original `ENCRYPTION_KEY`. Changing the key prevents existing encrypted values from being decoded. Restore the previous key and restart the Pod, or restore a database backup together with its matching key.

### Password recovery email is unavailable

The default deployment has no SMTP provider. Configure the optional SMTP host, port, username, password, and sender inputs during deployment, then restart the application. Verify that the Pod can reach the SMTP endpoint before testing account recovery.

### The sole administrator account is lost

Restore the PostgreSQL backup that contains the administrator user and organization state, then keep the matching `AUTH_SECRET` and `ENCRYPTION_KEY`. For production deployments, configure SMTP and create a second administrator account before relying on password recovery.

### The Pod reports a Redis connection error

Confirm that the generated Redis Service has a Ready primary and that the application environment uses the matching host and generated password. Inspect Sentinel readiness and the application logs for `redis` or `ECONNREFUSED` messages, then restart the application Pod after the Redis Cluster is healthy.

### Getting Help

- [Self-hosting overview](https://infisical.com/docs/self-hosting/overview)
- [Environment variable reference](https://infisical.com/docs/self-hosting/configuration/envars)
- [Infisical GitHub Issues](https://github.com/Infisical/infisical/issues)
- [Infisical Community](https://community.infisical.com/)
- [Sealos documentation](https://sealos.io/docs)

## License

Infisical content outside its `ee` directories is available under the [MIT Expat License](https://github.com/Infisical/infisical/blob/main/LICENSE). Enterprise-edition directories use the license in their `ee/LICENSE` files. This Sealos template is distributed under the templates repository license.
