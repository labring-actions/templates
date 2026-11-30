# Deploy and Host Flatnotes on Sealos

Flatnotes is a self-hosted note-taking application that keeps every note as a plain Markdown file in one flat directory. It provides full-text search, tags, wikilinks, attachments, and a distraction-free editor without a database. This Sealos template runs Flatnotes 5.5.5 with password authentication and a 1Gi persistent volume.

![Flatnotes web interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/flatnotes/website-screenshot.webp)

## About Hosting Flatnotes

Flatnotes runs as a single StatefulSet with one Python container. The web server listens on port `8080`, stores notes under `/data`, and keeps its search index in `/data/.flatnotes`. Because the file system is the only data store, the deployment needs no database, cache, or background worker.

The template enables password authentication with the username and password you provide at deploy time. A generated 64-character secret signs the JWT session tokens. All notes remain readable Markdown files, so you can copy them out of the volume or open them with any text editor.

The tested profile uses `100m` CPU and `12Mi` memory as requests and `1` CPU and `128Mi` memory as limits. A cold start at a `500m` CPU limit produced throttled CFS periods, while the `1` CPU tier started with zero throttled periods and settled near `51Mi` of memory.

## Common Use Cases

- **Personal knowledge base**: Keep daily notes, meeting notes, and research in a searchable Markdown library.
- **Lightweight documentation**: Publish internal runbooks and project notes without running a wiki stack.
- **Portable note archive**: Store notes as plain files that remain usable outside the application.
- **Shared team notebook**: Give a small team one authenticated workspace with tags and full-text search.
- **Attachment-friendly notes**: Add images and files to notes through the built-in attachment endpoint.

## Dependencies for Flatnotes Hosting

- A Sealos workspace with at least 128Mi of memory and 1Gi of persistent storage.
- A browser for the web interface.
- A username and password for the single Flatnotes account.
- No external database, Redis, object storage, or SMTP service.

### Deployment Dependencies

- [Flatnotes website](https://flatnotes.io) - Project homepage and demo
- [Flatnotes GitHub repository](https://github.com/dullage/flatnotes) - Source code and releases
- [Docker Hub image](https://hub.docker.com/r/dullage/flatnotes) - Official container image used by this template
- [Environment variable reference](https://github.com/dullage/flatnotes/wiki/Environment-Variables) - Authentication, storage, and UI settings
- [Docker installation guide](https://github.com/dullage/flatnotes#self-hosted) - Official `docker run` and Compose examples
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Flatnotes StatefulSet**: One replica running the FastAPI server, the compiled web client, and the Markdown indexer on port `8080`.
- **Application volume**: A 1Gi volume at `/data` for Markdown notes, attachments, and the `.flatnotes` search index.
- **Service**: ClusterIP port `80` forwarding to the Flatnotes HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit and 300-second proxy timeouts.
- **App entry**: Opens the login page at `/login` and redirects authenticated users to the note list.

**Configuration:**

- **Image**: `dullage/flatnotes:v5.5.5`
- **HTTP port**: `8080`
- **Notes path**: `/data`
- **Search index**: `/data/.flatnotes`
- **Authentication**: `FLATNOTES_AUTH_TYPE=password`
- **Username**: value of the `admin_username` input, default `admin`
- **Password**: value of the required `admin_password` input
- **Session secret**: generated 64-character `FLATNOTES_SECRET_KEY`
- **Health check**: `GET /health`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **Security context**: Runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flatnotes | 100m | 1 | 12Mi | 128Mi | 1Gi |

The values above are the live-tested profile. The Pod reached Ready with zero restarts, the configured account signed in, notes were created and found through search, and a Pod restart preserved every note. The `1` CPU limit avoided the cold-start throttling seen at `500m`; memory stayed near `51Mi` during the action window.

## Why Deploy Flatnotes on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for Flatnotes in one interface:

- **One-Click Deployment**: Create the StatefulSet, volume, Service, Ingress, and App entry from one template.
- **Plain-File Storage**: Keep every note as Markdown on a dedicated persistent volume.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate for the editor.
- **Resource Control**: Adjust CPU and memory from the resource card as the note library grows.
- **Persistent Data**: Survive Pod restarts and template updates without exporting notes first.
- **Operational Visibility**: Inspect Pod logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Flatnotes template](https://sealos.io/products/app-store/flatnotes) and click **Deploy Now**.
2. Enter the account username and password.
3. Confirm the generated application name and start the deployment.
4. Wait 2-3 minutes for the Pod to become ready and for the HTTPS certificate to be issued.
5. Open the App card and sign in with the username and password you provided.

### First Login

Flatnotes has no separate setup wizard. The template creates the single account from the `admin_username` and `admin_password` inputs on every start, so the first login uses exactly those values. To change the password later, update the template inputs and redeploy; the account is environment-driven and is not stored in the volume.

After signing in, use the **New** button to create a note, `/` to focus search, and the tag field to group notes. Notes appear immediately as `.md` files under `/data`.

## Using Flatnotes

The main screen lists recently modified notes and provides full-text search across titles and content. The editor supports Markdown preview, tags, wikilinks between notes, and attachments. The quick-access panel can be configured with `FLATNOTES_QUICK_ACCESS_TITLE`, `FLATNOTES_QUICK_ACCESS_TERM`, and `FLATNOTES_QUICK_ACCESS_LIMIT`; the template keeps the upstream defaults.

Attachments are served from `/api/attachments/<filename>` and stored in `/data/attachments`. Search results come from the local index in `/data/.flatnotes`, which is rebuilt automatically when missing. A deployment with thousands of notes still uses the same single process and one volume.

## Scaling

Flatnotes uses a single writable volume and a local search index, so the template runs one replica. Scale vertically by raising the memory limit for very large note libraries or heavy concurrent editing, and increase the volume when attachments grow. The CPU limit mainly covers Markdown parsing, index updates, and attachment handling.

Horizontal scaling would require shared storage and a shared index, which the upstream file-system backend does not provide. For read-heavy use, keep one writer and place a caching proxy in front of static assets. Take a volume snapshot before resizing storage.

## Troubleshooting

### The login page rejects the configured credentials

The account is recreated from `FLATNOTES_USERNAME` and `FLATNOTES_PASSWORD` at every start, and the username comparison is case-insensitive. Confirm the current template inputs, then restart the Pod so the new values take effect. A forgotten password is recovered by setting a new `admin_password` and redeploying.

### Notes disappear after a redeploy

Notes live only on the `/data` volume. Deleting the Instance removes the StatefulSet and its PVC, which also removes every note and attachment. Keep the volume bound for the lifetime of the deployment and take a snapshot before deleting or recreating the application.

### The Pod logs `Permission denied` under `/data`

The container runs as UID `1000` with `fsGroup: 1000`. A volume created by a different ownership policy can block writes. Recreate the StatefulSet so the volume claim template applies the expected group, or correct the directory ownership before starting the Pod.

### Search returns no results after a restart

Flatnotes rebuilds `/data/.flatnotes` when the index is missing or stale. Wait for the `Index synchronized` log line, then retry the search. A read-only volume prevents index writes and produces repeated indexing errors.

### Large attachments return HTTP 413

The Sealos Ingress accepts request bodies up to 32Mi. Raise `nginx.ingress.kubernetes.io/proxy-body-size` in the template for larger files, then redeploy. The application itself has no separate upload limit.

### The Pod restarts with `OOMKilled`

The tested `128Mi` limit covers startup and normal editing, with about `51Mi` in use. Very large notes, many attachments, or a large index can raise memory use. Move to the next memory tier from the resource card and keep the volume below its 1Gi request unless you resize it.

### Getting Help

- [Flatnotes wiki](https://github.com/dullage/flatnotes/wiki)
- [Flatnotes GitHub issues](https://github.com/dullage/flatnotes/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Flatnotes is released under the [MIT License](https://github.com/dullage/flatnotes/blob/develop/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Flatnotes project. This Sealos template is distributed under the templates repository license.
