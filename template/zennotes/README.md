# Deploy and Host ZenNotes on Sealos

ZenNotes is a self-hosted, keyboard-first Markdown notes application with Vim motions, tasks, tags, diagrams, full-text search, daily notes, CSV databases, and MCP integration. This template deploys ZenNotes 2.97.0 as one StatefulSet with a persistent vault volume, a separate configuration volume, and an HTTPS endpoint on Sealos Cloud.

![ZenNotes website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/zennotes/website-screenshot.webp)

## About Hosting ZenNotes

ZenNotes stores every note as an ordinary Markdown file inside a vault directory. The browser client talks to the Go server, which reads and writes the vault, keeps server configuration and session state, and serves the web application over HTTPS.

This template runs the `adibhanna/zennotes:2.97.0` image on port `7878` with one StatefulSet, two 1Gi volumes, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The vault is mounted at `/workspace`, while `/data/server.json` and persisted sessions live on the data volume. The `auth_token` input protects the workspace.

The deployment sets `ZENNOTES_BEHIND_TLS=1`, so session cookies carry the `Secure` flag and the server emits HSTS. `ZENNOTES_PERSIST_SESSIONS=1` keeps signed-in sessions across Pod replacements. `/api/healthz`, `/api/version`, and `/api/session` are public; vault, note, and write endpoints require an authenticated session.

## Common Use Cases

- **Personal Knowledge Base**: Keep notes, daily logs, tasks, and reference material in one searchable Markdown vault.
- **Vim-Style Writing**: Use Vim motions, leader-key flows, the command palette, and split previews for fast note taking.
- **Plain-File Ownership**: Read, back up, and version notes directly from the persistent workspace volume.
- **Technical Documentation**: Render Mermaid, TikZ, JSXGraph, KaTeX math, callouts, footnotes, and wiki links from Markdown.
- **Task and Daily Note Workflows**: Track open tasks, capture quick notes, and open daily or weekly notes from the sidebar.
- **Remote Access**: Reach the same vault from laptops, tablets, and other browsers through the public HTTPS endpoint.

## Dependencies for ZenNotes Hosting

The template includes one ZenNotes StatefulSet, two 1Gi persistent volumes, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The vault, server configuration, and notes are created after deployment.

### Deployment Dependencies

- [ZenNotes website](https://zennotes.org) - Product overview and download links
- [ZenNotes GitHub repository](https://github.com/ZenNotes/zennotes) - Source code, issues, and release history
- [Self-host with Docker](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/self-host-with-docker.md) - Vault mounting, authentication, and permission guidance
- [Secure self-hosting guide](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/secure-self-hosting.md) - TLS, trusted proxies, browse roots, and token handling
- [ZenNotes server repository](https://github.com/ZenNotes/znserver) - Go server source and API behavior
- [ZenNotes container image](https://hub.docker.com/r/adibhanna/zennotes) - Published server images and tags
- [ZenNotes releases](https://github.com/ZenNotes/zennotes/releases) - Desktop and server version history

## Implementation Details

**Architecture Components:**

- **ZenNotes StatefulSet**: One replica running `adibhanna/zennotes:2.97.0` on container port `7878`.
- **Vault volume**: A 1Gi ReadWriteOnce volume at `/workspace` stores every note, folder, asset, and CSV database as plain files.
- **Data volume**: A 1Gi ReadWriteOnce volume at `/data` stores `server.json`, persisted browser sessions, and server-side configuration.
- **ZenNotes Go server**: Serves the browser application, the authenticated vault API, and the note read and write endpoints.
- **Service**: ClusterIP port `80` forwards to the ZenNotes HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static-asset caching.
- **App entry**: Opens the ZenNotes workspace from the Sealos desktop.

**Configuration:**

- **Image**: `adibhanna/zennotes:2.97.0`
- **Web port**: `7878`
- **Service port**: `80`
- **Bind address**: `0.0.0.0:7878` through `ZENNOTES_BIND`
- **Authentication**: Required `auth_token` input, generated as a 32-character value by default and passed through `ZENNOTES_AUTH_TOKEN`
- **Config path**: `/data/server.json`
- **Default vault**: `/workspace` through `ZENNOTES_DEFAULT_VAULT_PATH`
- **Browse roots**: `/workspace` through `ZENNOTES_BROWSE_ROOTS`
- **Allowed origin**: `https://<app_host>.<cloud_domain>` through `ZENNOTES_ALLOWED_ORIGINS`
- **Session persistence**: Enabled with `ZENNOTES_PERSIST_SESSIONS=1`
- **TLS handling**: Enabled with `ZENNOTES_BEHIND_TLS=1`, which marks cookies `Secure` and adds HSTS
- **Timezone**: `Asia/Shanghai`
- **Runtime user**: UID and GID `65532`, with `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Health checks**: TCP startup, readiness, and liveness probes on the HTTP port

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| ZenNotes | 50m | 500m | 25Mi | 256Mi | 2Gi (vault and data) |

The profile passed token login, vault selection, Markdown note creation, note readback, Pod replacement with the existing session and note intact, and zero restarts. Idle usage settled near `1m` CPU and `4Mi` memory. The Go server derives a soft memory limit from the 256Mi container limit; raise the limit when very large vaults, heavy full-text indexing, or many concurrent tabs are expected.

## Why Deploy ZenNotes on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying ZenNotes on Sealos gives you:

- **One-Click Deployment**: Launch a complete notes server with the StatefulSet, Service, Ingress, volumes, and App entry already wired together.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the workspace.
- **Durable Vault Storage**: Keep Markdown notes and configuration on dedicated persistent volumes that survive Pod replacements.
- **Managed Access Token**: Generate the workspace token from a deployment input and rotate it through the StatefulSet environment.
- **Browser Workspace**: Reach the same vault from any device with a modern browser.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Updates**: Recreate from a newer image tag while the vault and data volumes remain in place.

## Deployment Guide

1. Open the [ZenNotes template](https://sealos.io/products/app-store/zennotes) and click **Deploy Now**.
2. Keep the generated `auth_token`, or replace it with a strong value and record it for the first sign-in.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and enter the access token in the server authentication dialog.
5. Select the `/workspace` vault, or confirm the default selection, then create or open a note.
6. Configure daily notes, tasks, themes, and optional MCP access from the ZenNotes settings.

## Login and Access

The ZenNotes web client asks for the server auth token once. The server validates the token, creates an `HttpOnly` session cookie marked `Secure`, and uses that cookie for later requests. `ZENNOTES_PERSIST_SESSIONS=1` stores sessions on the `/data` volume, so a Pod replacement keeps the browser signed in.

The token grants read and write access to the vault and to server configuration. Treat it as an administrative credential and restrict the Sealos namespace to trusted operators. A token change or a rebuilt instance requires a fresh sign-in.

Public endpoints include `/api/healthz`, `/api/version`, and `/api/session`. Authenticated endpoints include `/api/vault`, `/api/notes`, `/api/notes/read`, and `/api/notes/write`. The browser client uses the same HTTPS host for the API and the WebSocket transport.

## Scaling

ZenNotes runs one StatefulSet because the self-hosted model targets a single owner, the SQLite-style server state lives on one RWO volume, and the vault directory expects one writer. Multiple browsers and devices can share the same instance.

Raise CPU or memory from the StatefulSet resource card when indexing large vaults, rendering many diagrams, or keeping several tabs open. The vault and data volumes start at 1Gi each. Expand them through the Sealos storage interface when the storage class supports online expansion, and take a backup before changing capacity.

For larger or multi-user deployments, run separate ZenNotes instances with dedicated vaults and keep each instance behind its own HTTPS host.

## Troubleshooting

### The sign-in dialog rejects the token

Confirm the value matches `ZENNOTES_AUTH_TOKEN` in the StatefulSet environment. After a token rotation, reload the page and enter the new value. The deployment input is the source of truth for the current token.

### The application shows an origin or CORS error

`ZENNOTES_ALLOWED_ORIGINS` must match the public HTTPS origin exactly, including the scheme and host. The template derives it from `defaults.app_host` and `SEALOS_CLOUD_DOMAIN`. A custom domain requires updating this value and the Ingress host together.

### The vault reports a permission error

ZenNotes runs as UID and GID `65532` and writes notes with restrictive permissions. The template mounts both volumes with `fsGroup: 65532` and `OnRootMismatch`, which lets Kubernetes adjust ownership on the persistent volumes. Confirm both PVCs are Bound and that the Pod starts with the provided security context.

### The browser session ends after a restart

Check that `/data` is mounted and writable, and that `ZENNOTES_PERSIST_SESSIONS` remains `1`. A token rotation, a rebuilt instance with a new volume, or a cleared browser cookie jar also requires a fresh sign-in.

### The public URL returns 502 after a restart

The Ingress needs a few seconds to observe the new ready endpoint. Confirm the Pod reaches `1/1 Ready`, both PVCs stay Bound, and the startup probe completes. The server then resumes with the existing vault and configuration.

### Getting Help

- [Self-host with Docker](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/self-host-with-docker.md)
- [Secure self-hosting guide](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/secure-self-hosting.md)
- [ZenNotes GitHub issues](https://github.com/ZenNotes/zennotes/issues)

## License

ZenNotes is licensed under the MIT License. The source repository includes the full license text and copyright notice.
