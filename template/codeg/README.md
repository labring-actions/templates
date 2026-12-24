# Deploy and Host Codeg on Sealos

Codeg is a self-hosted multi-agent coding workspace that brings Claude Code, Codex, Gemini CLI, OpenCode, and other runtimes into one browser interface with sessions, diffs, terminals, worktrees, automations, and token-usage views. This template deploys Codeg 0.52.0 as one StatefulSet with a persistent data volume and an HTTPS endpoint on Sealos Cloud.

![Codeg website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/codeg/website-screenshot.webp)

## About Hosting Codeg

Codeg combines a coding agent workspace, session history, file browser, diff review, Git operations, terminals, project boot, automation, and multi-agent collaboration in one web application. The server stores workspace metadata, sessions, settings, uploads, model-provider configuration, and runtime integration state in SQLite under `/data`.

This template runs `codeg-server` on port `3080` with one StatefulSet, a 1Gi data volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The access token comes from the `access_token` deployment input, and the login page validates it before storing the browser session. The container keeps the upstream image's process user so agent runtimes and package installers can write to the paths they manage.

The service exposes an authenticated control API and WebSocket transport over the public HTTPS host. `POST /api/health` with the bearer token returns the application status and version. The port bridge for agent-started dev servers is disabled to keep the deployment on one HTTPS host; agent editing, Git, terminal, session, and automation workflows remain available.

## Common Use Cases

- **Multi-Agent Development**: Run Claude Code, Codex, Gemini CLI, OpenCode, and other ACP-compatible agents from one workspace.
- **Remote Coding Sessions**: Open a persistent browser workspace from any device without keeping a desktop application running.
- **Session Search and Handoff**: Import, search, resume, and hand sessions between supported runtimes.
- **Git and Worktree Workflows**: Review diffs, manage branches and worktrees, stage files, and commit from the built-in Git surface.
- **Scheduled Agent Work**: Configure automations and queued to-dos that run in isolated worktrees.
- **Token and Cost Oversight**: Review usage trends, cache-hit rate, activity, models, agents, and list-price cost estimates.
- **Team Workspaces**: Give several operators a shared coding workspace behind one access token and HTTPS endpoint.

## Dependencies for Codeg Hosting

The template includes one Codeg StatefulSet, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. Agent runtimes, model-provider credentials, Git remotes, and optional chat-channel integrations are configured after deployment inside Codeg.

### Deployment Dependencies

- [Codeg documentation](https://docs.codeg.app) - Product documentation and feature guides
- [Codeg deployment guide](https://docs.codeg.app/getting-started/deployment) - Docker, token, reverse proxy, and storage details
- [Codeg configuration reference](https://docs.codeg.app/getting-started/configuration) - Environment variables, upload limits, and runtime settings
- [Codeg GitHub repository](https://github.com/spacering-net/codeg) - Source code, issues, and release history
- [Codeg container image](https://github.com/spacering-net/codeg/pkgs/container/codeg) - Published `ghcr.io/spacering-net/codeg` image
- [Codeg releases](https://github.com/spacering-net/codeg/releases) - Version history and release assets

## Implementation Details

**Architecture Components:**

- **Codeg StatefulSet**: One replica running `ghcr.io/spacering-net/codeg:0.52.0` on port `3080`.
- **Persistent volume**: A 1Gi ReadWriteOnce volume at `/data` stores the SQLite database, uploads, settings, agent configuration, model-provider metadata, and CLI endpoint files.
- **Codeg web workspace**: Serves the browser UI, authenticated REST API, and WebSocket transport.
- **Codeg supervisor**: Runs the server as the image entrypoint and supports in-app software updates while the container remains alive.
- **Service**: ClusterIP port `80` forwards to the Codeg HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static-asset caching.
- **App entry**: Opens the Codeg login page from the Sealos desktop.

**Configuration:**

- **Image**: `ghcr.io/spacering-net/codeg:0.52.0`
- **Web port**: `3080`
- **Service port**: `80`
- **Bind address**: `0.0.0.0`
- **Access token**: Required `access_token` input, generated as a 32-character value by default and passed through `CODEG_TOKEN`
- **Data directory**: `/data` through the image default and the mounted volume
- **Port bridge**: Disabled with `CODEG_BRIDGE_PORTS=off`
- **Timezone**: `Asia/Shanghai`
- **Runtime user**: The upstream image process user, with `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Persistence**: 1Gi ReadWriteOnce volume at `/data`
- **Health endpoint**: Authenticated `POST /api/health` returns `{"status":"ok","version":"0.52.0"}`
- **Health checks**: TCP startup, readiness, and liveness probes on the HTTP port

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codeg | 100m | 1 | 102Mi | 1024Mi | 1Gi data |

The profile passed token login, workspace load, authenticated health checks, conversation-tag creation, and Pod replacement with zero restarts. Memory settled near 50Mi after startup and stayed well below the 1024Mi limit. Agent processes, terminal sessions, and runtime installers draw additional memory from the limit; raise it to 2Gi or 4Gi when several large agents run concurrently.

## Why Deploy Codeg on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Codeg on Sealos gives you:

- **One-Click Deployment**: Launch a complete coding-agent server without assembling a StatefulSet, Service, Ingress, and volume.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the workspace and API.
- **Persistent Sessions**: Keep SQLite state, settings, uploads, and agent configuration on a dedicated volume.
- **Managed Access Token**: Generate the server token from a deployment input and rotate it through the Deployment environment.
- **Browser Workspace**: Reach the same coding environment from laptops, tablets, and other browsers.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Updates**: Recreate from a newer image tag or use the in-app updater while the container remains alive.

## Deployment Guide

1. Open the [Codeg template](https://sealos.io/products/app-store/codeg) and click **Deploy Now**.
2. Keep the generated `access_token`, or replace it with a strong value and record it for the first login.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and enter the access token on the login page.
5. Open a local folder, clone a repository, or create a chat session from the workspace.
6. Install or authenticate the agent runtimes you plan to use under the Agents settings, then add model-provider credentials as needed.

## Login and Access

The Codeg login page checks the entered token against the server before storing it in browser local storage. Every API and WebSocket request carries that credential. A token change in the StatefulSet environment invalidates previous browser sessions; sign in again with the new value.

The token grants command execution, file access, Git operations, and agent control inside the workspace. Treat it as an administrative credential and restrict the Sealos namespace to trusted operators. The `/data` volume also contains SQLite records, uploads, and stored workspace configuration, so protect volume access with the same care.

For automation, send `Authorization: Bearer <access_token>`. The authenticated `POST /api/health` endpoint is a lightweight connection check, while workspace operations use the `/api/*` control endpoints.

## Scaling

Codeg keeps its SQLite database and active agent processes on one StatefulSet, so this template runs one replica. Increase CPU or memory from the StatefulSet resource card when several agents, terminals, or long-running builds execute together.

The data volume starts at 1Gi. Expand the PVC through the Sealos storage interface when the storage class supports online expansion, and take a backup before changing capacity. For larger installations, keep one control-plane replica and connect additional operators through the public HTTPS endpoint.

## Troubleshooting

### The login page reports an invalid token

Confirm the value matches `CODEG_TOKEN` in the StatefulSet environment. After a token rotation, clear the old token from the login form and sign in again. The deployment input value is the source of truth for the current server token.

### Requests return 404 or 401 after logging in

Include the bearer token on API calls and use the `/api/` prefix. Codeg answers only a small set of public assets without authentication; workspace data and WebSocket transport require the token.

### Agent cards show that an adapter is missing

Open the Agents settings and install the adapter for the selected runtime. Authentication for each agent is separate from the Codeg access token. The container includes `git`, `ssh`, and the Codeg MCP and CLI companions.

### A development server preview stays unavailable

The template sets `CODEG_BRIDGE_PORTS=off`, so agent-started dev servers stay inside the container. Enable the port bridge with an additional Service and Ingress, or use Codeg's workspace terminal and file previews. A wildcard host pattern is another option when DNS and the Ingress support it.

### The workspace briefly reports no healthy upstream after a restart

The Ingress needs a few seconds to observe the new ready endpoint after a Pod replacement. Confirm that the Pod reaches `1/1 Ready` and that the 1Gi PVC stays Bound. Startup then resumes with the existing `/data` state.

### Getting Help

- [Codeg deployment guide](https://docs.codeg.app/getting-started/deployment)
- [Codeg configuration reference](https://docs.codeg.app/getting-started/configuration)
- [Codeg GitHub issues](https://github.com/spacering-net/codeg/issues)

## License

Codeg is licensed under the Apache License 2.0. The source repository includes the full license text and copyright notice.
