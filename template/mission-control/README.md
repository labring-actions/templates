# Deploy and Host Mission Control on Sealos

Mission Control is a self-hosted control plane for dispatching work to AI agents, reviewing runs, tracking spend, and coordinating agent runtimes from one SQLite-backed dashboard. This template deploys Mission Control 2.4.0 as one StatefulSet with a persistent data volume and a public HTTPS endpoint on Sealos Cloud.

![Mission Control website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mission-control/website-screenshot.webp)

## About Hosting Mission Control

Mission Control sits above agent runtimes and gives operators one place to manage the work around them. The dashboard combines a task inbox, assignment and review pipeline, agent registry, activity stream, schedules, webhooks, token and cost views, API keys, security events, memory browsing, and a skills registry. A REST API, CLI, MCP server, WebSocket, and SSE surface expose the same control plane to agents and automation.

This template runs Mission Control 2.4.0 on port `3000` with a 1Gi volume at `/app/.data`. The volume stores the SQLite database, authentication state, generated API key, schedules, task history, agent records, and application settings. A Pod replacement keeps the administrator account, registered agents, tasks, and configuration available.

The first start seeds an administrator from the `admin_username` and `admin_password` inputs when the user table is empty. Mission Control generates a control-plane API key in `/app/.data/.generated-secrets`. The deployment configures a host allowlist, secure session cookies, non-root execution, dropped Linux capabilities, and HTTP probes that carry the public hostname. Standalone dashboard mode covers tasks, projects, agents, schedules, webhooks, alerts, and cost reporting; live runtime sessions connect to an OpenClaw gateway when one is available.

## Common Use Cases

- **Multi-Agent Task Operations**: Route work through inbox, assignment, execution, review, and completion states with an owner for each task.
- **Runtime Fleet Visibility**: Track OpenClaw, Claude Code, Codex, and other runtime registrations, heartbeats, sessions, and workspace state.
- **Cost and Token Oversight**: Review token use, spend, failures, and activity across agents from one operations dashboard.
- **Approval and Audit Workflows**: Keep security events, approvals, quality reviews, completion receipts, and user roles in a persistent control plane.
- **Scheduled Automation**: Create recurring task templates, webhooks, and alerts that drive agent work on a schedule.
- **Headless Agent Access**: Connect scripts and runtimes through the REST API, CLI, or MCP server with a scoped control-plane key.

## Dependencies for Mission Control Hosting

The template includes one Mission Control StatefulSet, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. Agent runtimes run separately on connected hosts or inside the control plane as supported by the selected runtime adapter. Live gateway sessions require an OpenClaw gateway reachable from Mission Control and from the operator's browser.

### Deployment Dependencies

- [Mission Control official site](https://mc.builderz.dev) - Product overview and live demonstration
- [Mission Control GitHub repository](https://github.com/builderz-labs/mission-control) - Source code, issues, and release history
- [Mission Control quickstart](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/quickstart.md) - First agent registration and task loop
- [Mission Control deployment guide](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/deployment.md) - Docker, persistent data, reverse proxy, and gateway guidance
- [Mission Control security hardening](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/SECURITY-HARDENING.md) - Host allowlist, cookie, secret, and network controls
- [Mission Control CLI and MCP reference](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/cli-agent-control.md) - Headless commands and agent tools
- [Mission Control container image](https://github.com/builderz-labs/mission-control/pkgs/container/mission-control) - Published `ghcr.io/builderz-labs/mission-control` image
- [Mission Control releases](https://github.com/builderz-labs/mission-control/releases) - Version history and release notes

## Implementation Details

**Architecture Components:**

- **Mission Control StatefulSet**: One replica running `ghcr.io/builderz-labs/mission-control:2.4.0` on port `3000`.
- **Persistent volume**: A 1Gi ReadWriteOnce volume at `/app/.data` stores the SQLite database, API key, sessions, tasks, agents, schedules, and settings.
- **SQLite control-plane store**: Keeps local control-plane state in `mission-control.db` with WAL sidecar files.
- **Generated secrets file**: `/app/.data/.generated-secrets` holds the control-plane `API_KEY` generated at first start.
- **Health probes**: Startup, readiness, and liveness requests target `/api/status?action=health` with the public hostname in the `Host` header.
- **Service**: ClusterIP port `80` forwards to the Mission Control HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static-asset caching.
- **App entry**: Opens the Mission Control dashboard from the Sealos desktop.
- **Optional runtime gateway**: Connects live sessions and runtime events when an OpenClaw gateway is deployed.

**Configuration:**

- **Image**: `ghcr.io/builderz-labs/mission-control:2.4.0`
- **Web port**: `3000`
- **Service port**: `80`
- **Administrator username**: Required `admin_username` input, default `admin`
- **Administrator password**: Required `admin_password` input, generated as a 16-character value by default and used to seed the first account
- **Auth secret**: Required `auth_secret` input, generated as a 32-character value by default
- **Host allowlist**: `MC_ALLOWED_HOSTS` contains the generated public hostname
- **Secure cookies**: `MC_COOKIE_SECURE=true` for the HTTPS endpoint
- **Runtime scan**: Disabled with `MC_DISABLE_RUNTIME_SCAN=1`
- **Gateway mode**: `NEXT_PUBLIC_GATEWAY_OPTIONAL=true` for standalone dashboard operation
- **Data directory**: `/app/.data` through `MISSION_CONTROL_DATA_DIR`
- **Runtime user**: Non-root UID/GID `1001` with `fsGroup: 1001`, `allowPrivilegeEscalation: false`, all capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Persistence**: 1Gi ReadWriteOnce volume at `/app/.data`
- **Health checks**: HTTP startup probe with a 600-second budget, plus readiness and liveness probes against `/api/status?action=health`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mission Control | 100m | 1 | 102Mi | 1024Mi | 1Gi data |

The profile passed a cold start, administrator login, agent registration, task creation, Bearer API key access, and Pod replacement with zero restarts. Memory settled near 116Mi during browser activity. The 1024Mi limit leaves substantial headroom for the dashboard, API, and SQLite workload; the upstream deployment guide recommends 2G when `/chat` terminal sessions run alongside heavy task dispatch.

## Why Deploy Mission Control on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Mission Control on Sealos gives you:

- **One-Click Deployment**: Launch the control plane without assembling a StatefulSet, Service, Ingress, and persistent volume.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the dashboard and API.
- **Persistent Control-Plane State**: Keep tasks, agents, sessions, API keys, and settings on a dedicated volume.
- **Managed Credentials**: Seed the first administrator and auth secret from deployment inputs.
- **Private Network Defaults**: Run behind a host allowlist with secure cookies and a non-root application container.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Gateway-Free Core Workflows**: Use tasks, projects, agents, schedules, webhooks, alerts, and cost views from the first start.

## Deployment Guide

1. Open the [Mission Control template](https://sealos.io/products/app-store/mission-control) and click **Deploy Now**.
2. Keep the generated `admin_password` and `auth_secret`, or replace them with strong values. Record the administrator username and password.
3. Wait for deployment to complete, typically in 2-3 minutes. Mission Control initializes the SQLite database and seeds the administrator on first start.
4. Open the public URL and sign in with the `admin_username` account and the password from the deployment input.
5. Open **Settings → Security** when an agent or script needs headless access, and copy or rotate the control-plane API key.
6. Register an agent with `POST /api/agents/register`, then create work through the task board, REST API, CLI, or MCP server.

## Login and Access

The deployment input seeds the first administrator only while the user table is empty. Manage later password changes through the user management panel in Mission Control. The stored account keeps its current credential across Pod replacements, and the deployment input retains its role as the initial bootstrap value.

The control-plane API key lives in `/app/.data/.generated-secrets` and is available for rotation under **Settings → Security**. Treat the key and the data volume as privileged resources because the API can create tasks, register agents, and read control-plane state. Restrict namespace access to the operators who manage the deployment.

Mission Control enforces `MC_ALLOWED_HOSTS` on browser and API requests. The template includes the generated hostname in the allowlist and sends that hostname in each probe request. A custom domain requires the matching hostname in `MC_ALLOWED_HOSTS` and in the Ingress rule.

## Scaling

The SQLite store and ReadWriteOnce volume define a single-writer topology, so this template keeps one Mission Control replica. Scale vertically by opening the StatefulSet resource card in Canvas and raising CPU or memory limits. Use the 2G memory level when `/chat` terminals, runtime installers, or heavy task dispatch run inside the control plane.

The data volume starts at 1Gi. Expand the PVC from the Sealos storage interface when the storage class supports online expansion, and take a backup before changing capacity. For larger teams, keep one control-plane replica and connect additional agent runtimes through the public API or a shared gateway.

## Troubleshooting

### Login fails after a deployment update

The administrator password is seeded during the first start while the database has no users. Later password changes happen through Mission Control user management. Sign in with the current application password, or use another administrator account to reset the credential.

### Health checks or browser requests return 403

Mission Control rejects requests whose hostname falls outside `MC_ALLOWED_HOSTS`. Confirm that the allowlist contains the exact public hostname, including a custom domain, and that the Ingress forwards the original `Host` header. The template probes already send the generated hostname.

### Agent API requests return 401

Send the key as `Authorization: Bearer <API_KEY>`. Read the generated key from `/app/.data/.generated-secrets` or rotate a fresh key under **Settings → Security**, then update the agent configuration.

### The Pod stays in startup longer than expected

The startup probe allows up to 600 seconds for volume attachment, SQLite recovery, and Next.js initialization. Check the Pod events and logs when startup exceeds that window, and confirm that the 1Gi PVC is Bound.

### Getting Help

- [Mission Control deployment guide](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/deployment.md)
- [Mission Control security hardening](https://github.com/builderz-labs/mission-control/blob/v2.4.0/docs/SECURITY-HARDENING.md)
- [Mission Control issue tracker](https://github.com/builderz-labs/mission-control/issues)

## License

Mission Control is licensed under the MIT License. The source repository includes the full license text and copyright notice.
