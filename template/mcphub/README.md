# Deploy and Host MCPHub on Sealos

MCPHub is an open-source gateway and control plane for Model Context Protocol servers. It connects stdio, SSE, Streamable HTTP, and OpenAPI servers behind one authenticated endpoint, then adds a web dashboard for server management, groups, bearer keys, logs, and health monitoring. This Sealos template runs MCPHub 1.3.3 with a 1Gi persistent volume and managed HTTPS access.

![MCPHub dashboard with connected MCP servers](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mcphub/website-screenshot.webp)

## About Hosting MCPHub

MCPHub runs as a single StatefulSet with a Node.js container and a short BusyBox init job. The gateway and dashboard listen on port `3000`, store configuration in `/app/data/mcp_settings.json`, and expose MCP routes such as `/mcp` and `/sse` on the public HTTPS host. The init job creates writable home and package-cache directories for the non-root runtime.

The container image bundles Node.js 22, Python, uv/uvx, Git, and build tools, so stdio servers that use `npx` or `uvx` can run without a custom image. The first start creates the `admin` account with the password supplied at deploy time; the dashboard then adds servers, groups, users, and bearer keys.

In live testing the Pod reached Ready with zero restarts, a cold `uvx mcp-server-fetch` server connected in about 21 seconds, a remote Streamable HTTP server exposed three tools, the gateway returned all four tools through `tools/list`, and a tool call returned live upstream content. Deleting the Pod preserved both servers and the bearer key. Idle usage was about `49m` CPU and `229Mi` of memory.

## Common Use Cases

- **Unified MCP gateway**: Connect multiple stdio and remote MCP servers once and expose stable endpoints to every client.
- **Team MCP control plane**: Group servers, control visibility, and issue scoped bearer keys for different projects.
- **Local tool hosting**: Run `npx` and `uvx` MCP servers inside the cluster with a persistent package cache.
- **Remote server aggregation**: Combine hosted Streamable HTTP or SSE servers with local stdio tools behind one URL.
- **MCP observability**: Review request activity, logs, connection health, and tool lists from one dashboard.

## Dependencies for MCPHub Hosting

- A Sealos workspace with at least 1Gi of memory and 1Gi of persistent storage.
- Outbound internet access to npm, PyPI, and any remote MCP endpoints you connect.
- An MCP-compatible client such as Claude Code, Cursor, Cherry Studio, or OpenWebUI for gateway access.
- Upstream API keys for servers that call third-party services.
- No external database, Redis, or object storage for the default file-based mode.

### Deployment Dependencies

- [MCPHub website](https://www.mcphub.app/) - Project overview and hosted demo
- [MCPHub documentation](https://docs.mcphub.app/) - Configuration, server types, and client setup
- [MCPHub GitHub repository](https://github.com/samanhappy/mcphub) - Source code and releases
- [MCPHub Docker Hub image](https://hub.docker.com/r/samanhappy/mcphub) - Official container image used by this template
- [Docker deployment guide](https://docs.mcphub.app/configuration/docker-setup) - Image variants and runtime requirements
- [Model Context Protocol](https://modelcontextprotocol.io/) - Protocol specification and client ecosystem
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **MCPHub StatefulSet**: One replica running the gateway, authentication layer, embedding scheduler, and React dashboard on port `3000`.
- **prepare-data init container**: BusyBox job that creates `/app/data/home`, `/app/data/npm-cache`, and `/app/data/uv-cache` before each start.
- **Data volume**: 1Gi volume at `/app/data` for `mcp_settings.json`, users, bearer keys, staged files, and downloaded runtime packages.
- **Service**: ClusterIP port `80` forwarding to the MCPHub HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit, disabled proxy buffering, HTTP/1.1 upstream connections, and 300-second proxy timeouts for streaming responses.
- **App entry**: Opens the dashboard, which redirects unauthenticated visitors to `/login`.
- **MCP endpoints**: `/mcp` for all permitted servers, `/mcp/$smart` for smart routing, `/mcp/<server>` for one server, `/sse` for the legacy transport, and `/<user>/mcp` for user-scoped routes.

**Configuration:**

- **Image**: `samanhappy/mcphub:1.3.3`
- **HTTP port**: `3000`
- **Node environment**: `NODE_ENV=production`
- **Administrator username**: `admin`
- **Administrator password**: value of the required `admin_password` input, applied when the first user is created
- **Session signing key**: generated 64-character `JWT_SECRET`, kept stable across Pod restarts
- **Settings path**: `/app/data/mcp_settings.json`
- **Request timeout**: `DEFAULT_REQUEST_TIMEOUT=300000` to cover first-time package installs and long tool calls
- **Home and caches**: `/app/data/home`, `/app/data/npm-cache`, and `/app/data/uv-cache`
- **Health checks**: `GET /health` for startup, readiness, and liveness
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **Security context**: Runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile
- **Ingress body limit**: 32Mi, with proxy buffering disabled for SSE and Streamable HTTP responses

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| MCPHub | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| prepare-data (init) | 50m | 500m | 12Mi | 128Mi | - |

The values above are the live-tested profile. The Pod reached Ready with zero restarts, the configured administrator signed in, one stdio server and one remote server connected, the HTTPS gateway listed four tools, a tool call returned upstream content, and a Pod restart restored both servers and the bearer key. Idle usage was about `49m` CPU and `229Mi` of memory; the 1Gi memory limit leaves headroom for several stdio runtimes.

## Why Deploy MCPHub on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for MCPHub in one interface:

- **One-Click Deployment**: Create the StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Stable Public Endpoint**: Give every MCP client the same HTTPS URL with managed certificates.
- **Persistent Configuration**: Keep servers, users, and keys on a dedicated volume across restarts.
- **Streaming-Ready Ingress**: Disable buffering and keep upstream HTTP/1.1 for SSE and Streamable HTTP sessions.
- **Resource Control**: Adjust CPU and memory from the resource card as more stdio runtimes connect.
- **Operational Visibility**: Inspect Pod logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [MCPHub template](https://sealos.io/products/app-store/mcphub) and click **Deploy Now**.
2. Enter a strong password for the built-in `admin` account.
3. Confirm the generated application name and deploy with the default resources.
4. Wait 2-3 minutes for the Pod to become ready and for the HTTPS certificate to be issued.
5. Open the App card, sign in as `admin`, and change the password after the first login.

### First Login

MCPHub creates the administrator on first start with username `admin` and the password from the `admin_password` input. After login, open the user menu or the **Users** page to change the password. Changed passwords must contain at least 8 characters, a letter, a number, and a special character.

The `admin_password` input applies only while the first user is being created. Updating the environment variable does not change an existing password. If the password is lost, scale the StatefulSet to zero, back up and remove `/app/data/mcp_settings.json`, then start it again: MCPHub recreates the file and the `admin` account with the current input value. This reset also clears servers, users, groups, and bearer keys, so keep the backup for recovery.

### Connect Your First Server

Click **Add** on the dashboard and choose the server type:

- **STDIO**: Run a command such as `npx -y @modelcontextprotocol/server-fetch` or `uvx mcp-server-fetch`.
- **Streamable HTTP**: Enter a remote endpoint such as `https://mcp.deepwiki.com/mcp`.
- **SSE**: Enter a legacy event-stream endpoint.
- **OpenAPI**: Point MCPHub at an OpenAPI document and expose its operations as tools.

The dashboard shows each server as connecting, online, offline, or disabled, and lists the tools, prompts, and resources it exposes. First-time stdio installs download packages into the persistent cache, so later restarts reconnect quickly.

### Connect an MCP Client

Create a bearer key under **Settings** → **Bearer Keys**, then point the client at the public gateway:

```json
{
  "mcpServers": {
    "mcphub": {
      "type": "http",
      "url": "https://<your-app-host>.sealoshzh.site/mcp",
      "headers": {
        "Authorization": "Bearer mcphub_..."
      }
    }
  }
}
```

Use `/mcp` for the servers allowed by the key, `/mcp/<server>` for one server, or `/mcp/$smart` for smart routing. Legacy clients can use `/sse`. The dashboard also publishes OpenAPI execution routes under `/api/tools/<server>/<tool>`.

## Scaling

MCPHub stores its configuration in one JSON file and mounts the volume as ReadWriteOnce, so this template runs a single replica. Scale vertically by raising the CPU limit when several stdio servers start or run tools concurrently, and raise the memory limit when many Node.js or Python runtimes stay connected. Adjust resources from the Deployment resource card; the Pod restarts with the new values.

The 1Gi volume holds settings and package caches. Clear `/app/data/npm-cache` and `/app/data/uv-cache` when old packages accumulate, or expand the `vn-appvn-data` PVC on a storage class that supports volume expansion. Database mode with PostgreSQL enables multiple replicas upstream, but it requires a separate database deployment outside this template.

## Troubleshooting

### A STDIO server stays in connecting or disconnects on first run

The first `npx` or `uvx` start downloads packages, which can exceed a short client timeout. This template sets `DEFAULT_REQUEST_TIMEOUT=300000`; inspect the Pod log for `Upstream server stderr` lines to see download progress. Confirm the Pod has outbound access to npm or PyPI, wait for the install to finish, then reload the server from the dashboard. Later starts reuse `/app/data/npm-cache` and `/app/data/uv-cache`.

### An MCP client gets 401 or an empty tool list

Create an enabled bearer key and send it as `Authorization: Bearer mcphub_...`. Use the `/mcp` URL for Streamable HTTP, `/sse` only for legacy clients, and make sure the key scope includes the target servers or groups. A key restricted to another group returns no tools even when the server list is healthy.

### SSE sessions drop after a long idle period

The Ingress uses a 300-second proxy read timeout, while clients keep SSE sessions open with heartbeats or reconnect on failure. For long-running interactions, prefer the Streamable HTTP endpoint at `/mcp`. Proxy buffering is already disabled, so a buffered response points to a client or intermediary outside this template.

### Configuration disappears after redeploying or deleting the Instance

Servers, users, and keys live in `/app/data/mcp_settings.json` on the StatefulSet volume. Deleting the Instance removes the PVC and its contents. Back up that file before destructive operations, and keep the volume bound for the lifetime of the deployment.

### The volume fills up

Package caches, staged files, and configuration share the 1Gi volume. Clear `/app/data/npm-cache` and `/app/data/uv-cache` when they grow, remove unused staged files, then restart the Pod. Expand the `vn-appvn-data` PVC from the volume panel when the working set no longer fits.

### The Pod fails with permission errors

The container runs as UID `1000` with `fsGroup: 1000`, and the init job prepares writable subdirectories. Check `kubectl logs <pod> -c prepare-data` and the main container log. A volume owned by a different user or a full volume blocks settings writes and stdio cache updates.

### Getting Help

- [MCPHub documentation](https://docs.mcphub.app/)
- [MCPHub GitHub issues](https://github.com/samanhappy/mcphub/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

MCPHub is released under the [Apache License 2.0](https://github.com/samanhappy/mcphub/blob/main/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the MCPHub project. This Sealos template is distributed under the templates repository license.
