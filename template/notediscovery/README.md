# Deploy and Host NoteDiscovery on Sealos

NoteDiscovery is a self-hosted knowledge base that stores every note as a plain Markdown file and adds full-text search, backlinks, graph navigation, drawing, sharing, and optional MCP access. This Sealos template runs NoteDiscovery 0.36.2 behind a single-password login with a 1Gi persistent volume and managed HTTPS.

![NoteDiscovery Markdown note preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/notediscovery/website-screenshot.webp)

## About Hosting NoteDiscovery

NoteDiscovery runs as one Python and Uvicorn process in a StatefulSet on port `8000`. Notes, media, drawings, and installed plugins live on a 1Gi volume at `/app/data`; the application rebuilds its in-memory file index from that vault whenever the process starts. No external database, Redis, object storage, or background worker is required.

This template enables the single-user password login and generates a separate 64-character session secret. The first request opens the login page, a correct password creates a seven-day session, and every API route uses the same protection. The public share origin is configured from the generated Sealos hostname so links and QR codes point to the HTTPS address.

The container image ships with the application files, themes, locales, and the built-in `note_stats` plugin. A `prepare-data` init container creates the notes and plugin directories, then copies the bundled plugin set into persistent storage when it is absent. This keeps the application image read-only while allowing plugins to remain installed across Pod restarts.

## Common Use Cases

- **Personal knowledge base**: Keep a private Markdown second brain with search, tags, backlinks, and graph navigation.
- **Engineering notes**: Store deployment runbooks, infrastructure checklists, and project documentation as portable files.
- **Research notebook**: Combine Markdown notes, images, PDFs, drawings, LaTeX, and Mermaid diagrams in one vault.
- **Shared reference library**: Publish selected notes through NoteDiscovery share links while the rest of the vault stays behind the password.
- **AI-assisted notes**: Connect an MCP-compatible client to search, create, append, edit, and organize notes through the optional `/mcp` endpoint.

## Dependencies for NoteDiscovery Hosting

- A Sealos workspace with at least 512Mi of available memory and 1Gi of persistent storage.
- A strong password for the single NoteDiscovery account.
- A modern browser for the editor, graph view, sharing dialog, and drawing tools.
- Network access to `ghcr.io` for the initial image pull.
- No database, Redis, object storage, CDN, or external search service.

### Deployment Dependencies

- [NoteDiscovery website](https://www.notediscovery.com) - Product overview and hosted demo
- [NoteDiscovery documentation](https://github.com/gamosoft/NoteDiscovery/tree/main/documentation) - Feature, API, authentication, storage, and MCP guides
- [NoteDiscovery GitHub repository](https://github.com/gamosoft/NoteDiscovery) - Source code and release notes
- [NoteDiscovery container image](https://github.com/gamosoft/NoteDiscovery/pkgs/container/notediscovery) - GHCR image used by this template
- [Authentication guide](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/AUTHENTICATION.md) - Password, session secret, and API key behavior
- [Environment variable reference](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/ENVIRONMENT_VARIABLES.md) - Storage, sharing, upload, and MCP settings
- [MCP integration guide](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/MCP.md) - Remote Streamable HTTP setup and available tools
- [REST API reference](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/API.md) - Notes, search, sharing, plugins, and archive endpoints
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **NoteDiscovery StatefulSet**: One replica running the FastAPI application and Uvicorn server on port `8000`, including the editor UI, REST API, search, sharing, graph data, and plugin loader.
- **prepare-data init container**: Creates `/app/data/notes` and `/app/data/plugins`; when `note_stats.py` is absent, copies the image's bundled plugins into the persistent plugin directory.
- **Persistent volume**: A 1Gi ReadWriteOnce volume at `/app/data` containing the Markdown vault, uploaded media, drawings, templates, plugin files, and plugin configuration.
- **Service**: ClusterIP port `80` forwarding to the named `http` port on the StatefulSet Pod.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, enlarged request-header buffers, 300-second proxy timeouts, and 30-day caching for static image and frontend assets.
- **App entry**: Opens the knowledge base at `/`; unauthenticated visitors are redirected to `/login`.
- **Health endpoint**: `GET /health` drives the startup, readiness, and liveness probes.
- **Single-user authentication**: A bcrypt-hashed password from the deployment input and a generated session secret protect the UI and API for seven days per login.
- **Persistent plugin layer**: The built-in statistics plugin is enabled from `/app/data/plugins`, and additional compatible plugins can be maintained on the same volume.
- **Optional MCP endpoint**: `MCP_ENABLED` is `false` in this template; setting it to `true` together with `AUTHENTICATION_API_KEY` exposes Streamable HTTP at `/mcp` with API-key authentication.

**Configuration:**

- **Image**: `ghcr.io/gamosoft/notediscovery:0.36.2`
- **Container port**: `8000`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Share origin**: `SHARE_PUBLIC_ORIGIN` uses the generated public URL so share links, QR codes, and API share URLs remain valid outside the current browser origin.
- **Login**: `AUTHENTICATION_ENABLED=true`; the required `authentication_password` input is passed as `AUTHENTICATION_PASSWORD`.
- **Session secret**: `AUTHENTICATION_SECRET_KEY` receives a generated 64-character value and remains stable for the life of the deployment.
- **Notes path**: `NOTES_DIR=/app/data/notes`
- **Plugins path**: `PLUGINS_DIR=/app/data/plugins`
- **MCP**: `MCP_ENABLED=false` by default; enable it with an API key when an external assistant must reach `/mcp`.
- **Timezone**: `TZ=Asia/Shanghai`
- **Storage**: One 1Gi volume named `vn-appvn-data`, mounted at `/app/data`.
- **Health checks**: HTTP `GET /health`; startup allows up to 150 seconds for a large vault index, readiness runs every 10 seconds, and liveness runs every 20 seconds.
- **Security context**: Runs as UID `1000` and GID `1000` with `fsGroup: 1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile.
- **First boot**: The init container seeds the plugin directory, then the application scans the Markdown vault and rebuilds its in-memory index before serving requests.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| NoteDiscovery | 100m | 1 | 51Mi | 512Mi | 1Gi |
| prepare-data (init) | 50m | 500m | 12Mi | 128Mi | - |

The live Sealos test kept the main container near `48m` CPU and `48Mi` memory after a Pod recreation. Password login, Markdown note retrieval, full-text search, plugin-directory writes, and note and plugin hashes all passed after the restart with zero application restarts; the cgroup recorded 3 throttled CFS periods and `6.97ms` of throttled time across 138 periods under the 1 CPU limit.

## Why Deploy NoteDiscovery on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, HTTPS entry, and operational surface for NoteDiscovery in one interface:

- **One-click deployment**: Create the StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Managed HTTPS**: Publish the login page and share links on a stable public hostname with an automatically managed certificate.
- **Persistent Markdown vault**: Keep notes, media, drawings, and plugins on a dedicated volume across Pod restarts.
- **Resource control**: Adjust CPU and memory from the resource card as the vault, plugins, and media collection grow.
- **Operations visibility**: Inspect Pod logs, events, volume use, and resource metrics from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: Start with a small single-replica profile and raise limits for larger vaults or heavier editing sessions.

## Deployment Guide

1. Open the [NoteDiscovery template](https://sealos.io/products/app-store/notediscovery) and click **Deploy Now**.
2. Enter a strong password for the single NoteDiscovery account.
3. Confirm the generated application name and deploy with the default resources.
4. Wait 2-3 minutes for the container, health checks, and HTTPS certificate to become ready.
5. Open the App card, sign in, create a note, and confirm that it appears in search.

### Access and Initial Setup

Open the public URL and enter the password supplied as `authentication_password`. NoteDiscovery uses a password-only form and has no separate username. A correct password redirects to the note list; an incorrect password returns to `/login?error=incorrect_password`.

Create the first note from the **New** control in the file sidebar. The editor supports Markdown, split and preview modes, tags, internal links, backlinks, graph view, favorites, outline navigation, LaTeX, Mermaid, and media uploads. Content is saved automatically and written as `.md` files in `/app/data/notes`.

To change the password, update the `authentication_password` deployment input and redeploy. The vault and plugin directory remain on the persistent volume. Changing the generated app name or deleting and recreating the deployment creates a new session secret, so existing browser sessions must sign in again.

### Working with Notes and Sharing

The file sidebar shows the Markdown vault and folders. Search uses the in-memory full-text index, while tags and backlinks are derived from note content. The graph view visualizes links between notes. Images, audio, video, PDFs, and drawings are stored under the same data volume beside their notes.

Select a note and use the share action to create a public share link. The generated URL uses `SHARE_PUBLIC_ORIGIN`, so it points to the Sealos HTTPS address even when the note is opened through another hostname. Shared notes can be reviewed and revoked from the sharing controls.

The MCP endpoint stays disabled by default. To use it, add `MCP_ENABLED=true` and a strong `AUTHENTICATION_API_KEY` to the workload environment, restart the Pod, and connect a compatible client to `https://<app-host>/mcp` with a Bearer token or `X-API-Key` header. The same API key also enables scripted access to the REST API.

## Scaling

This template runs one replica because the Markdown vault is a ReadWriteOnce volume and the search index lives in process memory. Scale vertically by raising CPU for heavier search, graph, archive, or plugin work and raising memory for large vaults or many concurrent browser sessions. Apply changes from the resource card; the Pod restarts with the new limits and rebuilds the index.

The 1Gi volume stores notes, media, drawings, and plugins. Expand `vn-appvn-data` as the vault grows, and remove unused media or archived notes before approaching capacity. A multi-replica topology requires shared storage and a different upstream deployment architecture, so this template keeps the file-backed single-writer model.

## Troubleshooting

### The login page rejects the password

Confirm the `authentication_password` value in the deployment inputs. Update it and redeploy when the value is unknown, then open a fresh browser session. The password is hashed when the application starts, and the current environment variable takes priority over the bundled `config.yaml`.

### Plugins fail to load or the plugin directory is read-only

Inspect the `prepare-data` init container and main container logs. The writable plugin path is `/app/data/plugins`, and the init container copies the bundled plugin set only when `note_stats.py` is missing. Confirm that the PVC is mounted at `/app/data`; a read-only image filesystem without that mount leaves `/app/plugins` unavailable for configuration writes.

### Notes disappear after a restart

Check that the StatefulSet still uses the `vn-appvn-data` claim and that `NOTES_DIR` points to `/app/data/notes`. Inspect the volume contents from the Pod or Sealos volume view. A notes directory outside `/app/data` lives in the container filesystem and is lost when the Pod is replaced.

### A large vault takes a long time to become ready

The application scans the Markdown vault and rebuilds its search and link indexes at startup. Watch the startup probe and container log for the index rebuild line. Raise the startup probe allowance or reduce an unusually large vault when the Pod exceeds 150 seconds before becoming ready.

### Uploads fail with HTTP 413

The Ingress accepts request bodies up to 32Mi. NoteDiscovery also has per-type upload limits, such as 10Mi for images and 20Mi for PDFs. Raise the relevant application limit and the Ingress body-size annotation together when larger media is required.

### Share links open the wrong hostname

Verify `SHARE_PUBLIC_ORIGIN` matches the generated Sealos App URL with `https://` and no trailing slash. After changing the app host or exposing the instance through another domain, update this variable and restart the Pod.

### The MCP endpoint is unavailable

The endpoint is disabled by default. Set `MCP_ENABLED=true` and `AUTHENTICATION_API_KEY` in the workload, restart the Pod, and confirm that the startup log reports `MCP Streamable HTTP endpoint enabled at /mcp`. Send the API key as `Authorization: Bearer <key>` or `X-API-Key: <key>`.

### The Pod restarts under load

Review main-container logs and memory use while importing media, opening large notes, generating graphs, or building ZIP archives. Raise the 512Mi memory limit for larger operations, and disable an incompatible plugin if the restart follows its load. Keep the 1Gi volume below capacity to leave room for temporary archive files.

### Getting Help

- [NoteDiscovery documentation](https://github.com/gamosoft/NoteDiscovery/tree/main/documentation)
- [NoteDiscovery GitHub issues](https://github.com/gamosoft/NoteDiscovery/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

NoteDiscovery is released under the [MIT License](https://github.com/gamosoft/NoteDiscovery/blob/main/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the NoteDiscovery project. This Sealos template is distributed under the templates repository license.
