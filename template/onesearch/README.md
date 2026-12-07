# Deploy and Host OneSearch on Sealos

OneSearch is a self-hosted full-text search service for local and network files. It extracts content and metadata from documents, notes, photos, audio, and video, then serves results through a web interface, REST API, and CLI. This template deploys OneSearch 1.9.0 on Sealos Cloud as a single StatefulSet with three persistent volumes and an HTTPS endpoint.

![OneSearch documentation](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/onesearch/website-screenshot.webp)

## About Hosting OneSearch

OneSearch combines a FastAPI backend, a React web interface, a SQLite metadata database, and a managed Meilisearch index in one container. The web interface supports filters by source and file type, rendered and raw document previews, scheduled scans, user roles, audit logs, and search-only API tokens.

The template runs the official `ghcr.io/demigodmode/onesearch:1.9.0` image with UID and GID `1000`. Three 1Gi ReadWriteOnce volumes hold the application database at `/app/data`, the Meilisearch index at `/app/meili_data`, and indexed source files at `/data`. The managed Meilisearch database uses `/app/meili_data/ms`, which keeps the volume root and its `lost+found` directory outside the index path.

The first visit opens a setup wizard that creates the administrator account. Source paths use the container view, so files placed under `/data` through `kubectl cp`, an init container, or an additional mount become searchable after indexing.

## Common Use Cases

- **Personal knowledge base**: index Markdown notes, text files, PDFs, and Office documents across a home lab.
- **NAS document search**: mount a read-only network share and search file contents and names from one interface.
- **Media library catalog**: search photo, RAW, audio, and video metadata across large collections.
- **Team document portal**: create member accounts, assign administrator roles, and review audit events.
- **Research archive**: schedule recurring scans, keep incremental indexes current, and rebuild the index after bulk imports.
- **API integration**: issue search-only tokens for scripts, dashboards, and internal tools.

## Dependencies for Hosting OneSearch

The template includes the OneSearch application, its managed Meilisearch process, three persistent volumes, a Service, an HTTPS Ingress, and a Sealos App entry. SQLite and Meilisearch run inside the same Pod, so the deployment needs no external database, cache, or object storage.

### Deployment Dependencies

- [OneSearch documentation](https://onesearch.readthedocs.io/en/latest/) - product overview, user guide, API, and administration reference
- [OneSearch installation guide](https://onesearch.readthedocs.io/en/latest/getting-started/installation/) - prerequisites and Docker installation steps
- [OneSearch GitHub repository](https://github.com/demigodmode/OneSearch) - source code, issues, and release history
- [Official Docker Compose file](https://github.com/demigodmode/OneSearch/blob/main/docker-compose.yml) - reference service layout and environment variables
- [OneSearch releases](https://github.com/demigodmode/OneSearch/releases) - published versions and changelogs
- [Meilisearch](https://www.meilisearch.com/) - the full-text search engine embedded in OneSearch

## Implementation Details

**Architecture Components:**

- **OneSearch StatefulSet**: one replica running `ghcr.io/demigodmode/onesearch:1.9.0` on container port `8000`.
- **Application volume**: a 1Gi ReadWriteOnce claim mounted at `/app/data` for the SQLite database, source configuration, users, sessions, and API tokens.
- **Index volume**: a 1Gi ReadWriteOnce claim mounted at `/app/meili_data` for the managed Meilisearch database and dumps.
- **Source volume**: a 1Gi ReadWriteOnce claim mounted at `/data` for the files that OneSearch indexes.
- **Service**: a ClusterIP Service exposing port `80` and forwarding to the OneSearch HTTP port.
- **Ingress**: a Sealos-managed HTTPS host with a `32m` request-body limit, 64k header and proxy buffers, and 300-second proxy timeouts.
- **App entry**: a Sealos desktop shortcut to the public HTTPS URL.

**Configuration:**

- **Image**: `ghcr.io/demigodmode/onesearch:1.9.0`
- **Container port**: `8000`; Service port `80`
- **Managed search engine**: `ONESEARCH_MANAGED_MEILI=true` starts Meilisearch inside the container.
- **Meilisearch key**: `MEILI_MASTER_KEY` receives a random 32-character value from `defaults.meili_master_key`.
- **Index path**: `ONESEARCH_MEILI_DB_PATH=/app/meili_data/ms` isolates the database from the volume root.
- **Allowed source root**: `ALLOWED_SOURCE_PATHS=/data` restricts source selection to the mounted source volume.
- **Runtime identity**: `PUID=1000`, `PGID=1000`, and the upstream `onesearch` user own application files.
- **Scheduler**: `SCHEDULER_ENABLED=true`, with `SCHEDULE_TIMEZONE=Asia/Shanghai` and `TZ=Asia/Shanghai`.
- **Health checks**: startup, readiness, and liveness probes call `/api/health`.
- **Authentication**: the setup wizard creates the first administrator; sessions are JWT-based and expire after 24 hours by default.
- **File limits**: text files default to 10MB, PDF and Office files to 50MB, and images, EPUB, and comics to 100MB.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Ephemeral Storage | Persistent Storage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OneSearch | 100m | 1 | 102Mi | 1024Mi | 1Gi / 2Gi | 3 × 1Gi |

Live validation covered first-run administrator creation, a source containing 1,502 indexed documents including a 9.4MB file, full-text search, document preview, and a Pod replacement that preserved the session, source configuration, and index. A full reindex peaked near `370Mi` of memory and the container restarted zero times. The 1 CPU and 1024Mi profile targets personal libraries; raise both limits for large libraries because upstream recommends 4GB of RAM for full Docker deployments.

## Why Deploy OneSearch on Sealos?

- **One-click deployment**: start the StatefulSet, three persistent volumes, Service, Ingress, and App entry as one application.
- **Managed HTTPS**: receive a public TLS hostname for the web interface and API.
- **Persistent storage**: keep the application database, search index, and source files on dedicated volumes across Pod replacements.
- **Kubernetes operations**: inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Elastic resources**: adjust CPU and memory from the StatefulSet resource card as the library grows.
- **Pay-as-you-go infrastructure**: allocate only the compute and storage that the deployment uses.

## Deployment Guide

1. Open the [OneSearch template](https://sealos.io/products/app-store/onesearch) and click **Deploy Now**.
2. Keep the generated application name and hostname, then confirm the deployment.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and complete the setup wizard with a username and a password of at least 8 characters.
5. Open **Settings > Sources**, select **Add Source**, set the root path to `/data`, and add include patterns such as `**/*.md, **/*.pdf, **/*.txt`.
6. Copy files into `/data` with the command below, then run **Reindex** for the source.

```bash
POD=$(kubectl get pod -n <namespace> -l app=<app-name> -o jsonpath='{.items[0].metadata.name}')
kubectl cp ./documents "${POD}:/data/documents"
kubectl exec -n <namespace> "${POD}" -- chown -R 1000:1000 /data/documents
```

## Login and Access

The first visit to the public URL opens `/setup`. The first account created there becomes the administrator; the template generates no default password. Usernames accept 3 to 50 characters and passwords require at least 8 characters. After setup, the login page is available at `/login`.

Administrators manage sources, users, agents, indexing settings, and the audit log. Members can search, preview, and download documents. Everyone searches the same document set; per-source access control is not available in version 1.9.0.

API tokens are created on the Account page and grant search-only access. Session tokens last 24 hours by default and are stored in the browser.

If the only administrator password is lost, reset it inside the Pod:

```bash
kubectl exec -it <pod-name> -n <namespace> -- onesearch-admin reset-password <username>
```

The command prints a temporary password and invalidates the user's existing sessions. The user must choose a new password at the next sign-in.

## Adding Sources and Searching

A source is a directory visible inside the container. With this template, place source files under `/data` and use paths such as `/data/documents` or `/data/notes`. Files must be readable by UID `1000` and GID `1000`; the `kubectl cp` example above applies that ownership after copying.

Include patterns accept comma-separated globs such as `**/*.md, **/*.pdf`. Exclude patterns skip directories such as `**/.git/**` and `**/node_modules/**`. Incremental reindexing processes changed and new files, removes deleted files, and preserves the rest of the index. Full reindexing clears and rebuilds the source index, which is useful after changing extractors or repairing an index.

Scans can run manually, follow a global default, or use a per-source interval or cron expression. The Status page reports indexed file counts and recent failures.

## Scaling

OneSearch runs as a single StatefulSet replica because SQLite and the embedded Meilisearch instance use ReadWriteOnce volumes. Multiple users and API clients can share that replica. Run a separate OneSearch instance for each independent library.

Increase CPU or memory from the StatefulSet resource card when indexing large documents, scanning network storage, or serving many concurrent searches. The default 1 CPU and 1024Mi limit suits personal libraries; large collections should move toward the upstream 4GB RAM recommendation. Expand the three claims through the Sealos storage interface when the storage class supports online expansion.

Horizontal scaling requires external shared storage, a shared SQLite writer, and a shared Meilisearch cluster. Treat this template as a vertically scaled single-writer deployment.

## Troubleshooting

### Meilisearch reports an unknown database on first boot

A new volume contains `lost+found` at its root. Meilisearch treats every directory under its data path as a database, so pointing it at the volume root produces an unknown-database error. This template sets `ONESEARCH_MEILI_DB_PATH=/app/meili_data/ms` to keep the index in a dedicated subdirectory. Keep that environment variable when customizing the deployment.

### A file is skipped as too large

OneSearch defaults to 10MB for text files, 50MB for PDF and Office files, and 100MB for images, EPUB, and comics. Raise the matching limit under **Settings > Indexing** or with variables such as `MAX_TEXT_FILE_SIZE_MB`, then run a full reindex. The Ingress accepts request bodies up to `32m`; raise `proxy-body-size` before uploading larger files through the web interface.

### A source returns no files or permission errors

Confirm the root path uses the container view under `/data`, and confirm the files are readable by UID and GID `1000`. Run `chown -R 1000:1000 /data/<directory>`, then reindex the source. Files added directly to the PVC through a host path or another Pod need the same ownership.

### Search results are stale after replacing files

Run an incremental reindex for the affected source. Use a full reindex when files were replaced with the same size and modification time, or when extractor settings changed.

### The administrator password is unknown

Run `onesearch-admin reset-password <username>` inside the Pod as shown in the login section. The command works for administrators and members and records the reset in the audit log.

### The Pod cannot start after a resource change

Check the Pod events for OOM kills and confirm the memory limit stays at or above the measured `370Mi` reindex peak. Restore the StatefulSet to the template resource profile, start the Pod, and then increase limits gradually.

### Getting Help

- [OneSearch troubleshooting guide](https://onesearch.readthedocs.io/en/latest/administration/troubleshooting/)
- [OneSearch GitHub issues](https://github.com/demigodmode/OneSearch/issues)
- [OneSearch documentation](https://onesearch.readthedocs.io/en/latest/)

## License

OneSearch is licensed under the GNU Affero General Public License v3.0. The repository includes the complete license text and third-party notices.
