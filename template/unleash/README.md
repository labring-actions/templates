# Deploy and Host Unleash on Sealos

Unleash is an open-source feature flag platform for controlled releases, progressive delivery, experimentation, and kill switches. This Sealos template runs Unleash 8.3.1 with a dedicated PostgreSQL 16.4 database and a managed HTTPS dashboard.

![Unleash dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/unleash/website-screenshot.webp)

## About Hosting Unleash

Unleash gives product and engineering teams a central place to create feature flags, organize projects, expose environments, define activation strategies, and audit changes. Client SDKs evaluate flags through a token-authenticated API, while the web dashboard manages flags, projects, users, API tokens, integrations, and instance settings.

This template creates one Unleash StatefulSet and one KubeBlocks PostgreSQL cluster. Unleash listens on port `4242`; the Service and Ingress publish the dashboard through a managed HTTPS host. The database stores users, projects, environments, flags, strategies, API tokens, audit events, and configuration. A 1Gi persistent volume is attached to PostgreSQL, while the Unleash container remains stateless.

The required `admin_username` and `admin_password` inputs create the first administrator when the database has no users. A generated backend API token is also seeded for the `default` project and `development` environment. The template requests `200m` CPU and `25Mi` memory with limits of `2` CPU and `256Mi`; the database uses the standard `500m / 512Mi` Sealos profile.

## Common Use Cases

- **Progressive delivery**: Release a feature to a small audience, raise the rollout percentage, and stop the release with a kill switch.
- **Environment-specific control**: Enable a flag in development, staging, and production independently.
- **Experimentation**: Target users by attributes, segments, or custom strategies and compare behavior.
- **Operational switches**: Disable expensive or failing functionality without redeploying an application.
- **Team governance**: Separate projects, environments, API tokens, roles, and audit history across teams.

## Dependencies for Unleash Hosting

The template includes Unleash, PostgreSQL, the database credential Secret, Service, HTTPS Ingress, and App entry. A browser is required for administration. Client applications need network access to the public HTTPS endpoint. Optional integrations such as webhooks, email, and SSO require outbound access to their providers.

### Deployment Dependencies

- [Unleash website](https://www.getunleash.io/) - Product overview and plans
- [Unleash documentation](https://docs.getunleash.io/) - Deployment, feature flag, SDK, and API guides
- [Unleash source repository](https://github.com/Unleash/unleash) - Source code, releases, and issue tracker
- [Unleash server image](https://hub.docker.com/r/unleashorg/unleash-server) - Official container image used by this template
- [Unleash SDKs](https://docs.getunleash.io/reference/sdks) - Official client SDK reference
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Unleash StatefulSet**: One replica running `unleashorg/unleash-server:8.3.1` on port `4242`.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL 16.4 with one replica, a 1Gi volume, and generated credentials.
- **Database credentials**: The application reads host, port, username, and password from the KubeBlocks connection Secret.
- **Initialization container**: Waits for the PostgreSQL endpoint before starting Unleash migrations and the server.
- **Service**: ClusterIP port `80` forwards to the Unleash container on `4242`.
- **Ingress**: Managed HTTPS, a 32Mi request body limit, 64k header buffers, and 300-second proxy timeouts.
- **App entry**: Opens the Unleash dashboard and redirects unauthenticated visitors to `/login`.
- **Backend API token**: Generated during deployment and seeded for the `default` project and `development` environment.

**Configuration:**

- **Image**: `unleashorg/unleash-server:8.3.1`
- **Container port**: `4242`
- **Database**: PostgreSQL 16.4, database name `postgres`
- **Database storage**: 1Gi ReadWriteOnce volume
- **Initial administrator**: Inputs `admin_username` and `admin_password`
- **Authentication mode**: `simple`
- **Initial backend token**: Generated and stored in the Instance defaults
- **Health check**: `GET /health`
- **Version check**: Disabled
- **Telemetry**: Disabled
- **Timezone**: `Asia/Shanghai`
- **Security context**: Runs as UID and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Unleash | 200m | 2 | 25Mi | 256Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final profile completed a cold start with `1.5%` CFS throttled periods, administrator login, feature flag creation, backend API reads, and a Pod restart with the flag still enabled. A 60-second action window added zero throttled periods, used about `32m` CPU, and kept memory near `89Mi`. The Pod completed the run with zero restarts.

## Why Deploy Unleash on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, database, storage, networking, and operations layer for Unleash in one interface:

- **One-click deployment**: Create Unleash, PostgreSQL, credentials, Service, HTTPS Ingress, and App entry from one template.
- **Managed database**: Run PostgreSQL through KubeBlocks with a persistent volume and generated credentials.
- **Managed HTTPS**: Use a public TLS endpoint for the dashboard and SDK APIs.
- **Persistent configuration**: Keep projects, flags, strategies, users, tokens, and audit events across Pod restarts.
- **Resource control**: Adjust application and database resources as flag traffic grows.
- **Operational visibility**: Inspect Pods, logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Unleash template](https://sealos.io/products/app-store/unleash) and click **Deploy Now**.
2. Enter an administrator username and a strong password, then review the generated application name and public host.
3. Wait 2-3 minutes for the PostgreSQL cluster, migrations, StatefulSet, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. The login page is available at `/login`.
5. Sign in with the initial administrator credentials. The field labeled **Email** accepts the username configured during deployment.
6. Open **Projects**, select **Default**, and create a feature flag.
7. Turn the flag on in the **development** environment.
8. Create an SDK token in **Admin settings > API access** when a client application is ready to evaluate flags.

### First Login and Administrator Creation

Unleash creates the initial administrator only when the database contains no users. The deployment inputs provide the username and password for that first account. Later changes to the inputs do not overwrite the database password or create another administrator.

Change the password from the user menu after the first login, and store it in a password manager. Invite additional users from **Admin settings > Users**. The dashboard's login form labels the username field as **Email** even when the account uses a plain username.

### Backend API Token

The template generates one backend token for the `default` project and `development` environment. The full token has the form `default:development.<secret>` and is available in the deployed Instance defaults. Use the complete value in the `Authorization` header:

```bash
export UNLEASH_URL="https://<generated-host>"
export UNLEASH_TOKEN="default:development.<generated-secret>"

curl --fail -H "Authorization: $UNLEASH_TOKEN" \
  "$UNLEASH_URL/api/client/features"
```

Create additional frontend, backend, or admin tokens from **Admin settings > API access**. Give each client its own token so it can be rotated or revoked independently.

## Using Unleash

**Projects** group flags, environments, members, and API tokens. The template starts with the `default` project and the usual development, staging, and production environments.

**Feature flags** carry a type such as release, experiment, kill-switch, operational, permission, or sunset. Each environment stores its own enabled state and activation strategies. Strategies can target users, segments, gradual rollout percentages, IP ranges, hosts, or custom constraints.

**Flags overview** provides a cross-project view. **Playground** evaluates strategies against a user context before a change reaches clients. **Admin settings** manages users, roles, authentication, API access, environments, projects, banners, and instance configuration.

Client SDKs poll or stream the frontend API. Server SDKs use the client API. Both authenticate with a token scoped to a project and environment. The template's backend token is suitable for server-side calls and can be replaced with a narrower token for each application.

## Backups and Persistence

All application state lives in PostgreSQL. The KubeBlocks cluster owns a 1Gi volume and the template keeps one database replica. Back up the `postgres` database with the credentials from the `-pg-conn-credential` Secret, or use the KubeBlocks backup capabilities available in your workspace.

The Unleash container has no local persistent volume. Recreating the Pod keeps users, flags, projects, strategies, API tokens, and audit data as long as the PostgreSQL cluster and its volume remain. Deleting the database Cluster with its termination policy removes the data volume.

## Scaling

Start by increasing the Unleash CPU or memory limit when the dashboard or SDK APIs show latency. The tested `2` CPU and `256Mi` profile passed low-load validation; large projects, many API clients, or heavy audit traffic can justify `512Mi` or more memory.

Unleash is stateless and can run multiple replicas against the same PostgreSQL database. The template ships one replica for a compact self-hosted installation. For high availability, raise the StatefulSet replica count and keep the database available to every replica. Increase the PostgreSQL profile or storage separately when database CPU, connections, or disk usage grows.

## Troubleshooting

### The login page rejects the initial credentials

Confirm the username and password used at deployment. The initial administrator is created only once, when the user table is empty. If the database already contains users, the deployment inputs do not reset an existing account. Sign in with an existing administrator and change the password from the user menu.

### The Pod stays in `Init` or reports a database error

Check the PostgreSQL Cluster status and the `-pg-conn-credential` Secret. The `wait-for-postgres` init container requires a reachable database host and port. Inspect the Cluster events, PostgreSQL Pod logs, and application startup logs before changing credentials.

### The dashboard returns HTTP 502 or 503

Unleash runs database migrations before the HTTP server becomes ready. Wait for the startup probe and inspect container logs for migration failures. A cold image pull or database creation can take several minutes on a new node.

### The frontend or client API returns `401`

Send the entire token, including the project and environment prefix. A backend token for the default project and development environment looks like `default:development.<secret>`; sending only `<secret>` is rejected. Confirm that the token belongs to the environment used by the request.

### A flag is missing from the SDK response

Confirm that the flag is enabled in the same environment as the SDK token, and that the project matches. The client API returns the enabled configuration for that token's project and environment. Check the Playground or the project's flag view when a strategy does not match the test context.

### The Pod restarts with `OOMKilled`

The tested profile keeps memory near `89Mi`, so `256Mi` is sufficient for a small installation. Large projects, long audit histories, or many concurrent dashboard sessions can raise usage. Increase the memory limit to `512Mi` or the next ladder tier and retry the operation.

### Changes disappear after deleting the application

The database volume belongs to the PostgreSQL Cluster. Confirm that the `-pg` Cluster and its PVC remain, and that the Unleash StatefulSet still points to the same connection Secret. Deleting the Cluster with the `Delete` termination policy removes the database and its state.

### Getting Help

- [Unleash documentation](https://docs.getunleash.io/)
- [Unleash GitHub issues](https://github.com/Unleash/unleash/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Unleash is released under the [GNU Affero General Public License v3.0](https://github.com/Unleash/unleash/blob/main/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
