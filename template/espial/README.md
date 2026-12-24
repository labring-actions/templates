# Deploy and Host Espial on Sealos

Espial is a self-hosted bookmarking server with multi-user accounts, tags, full-text search, notes, browser and Pinboard imports, and a JSON API. This template deploys Espial 0.0.42 as one StatefulSet with a SQLite data volume, an idempotent administrator bootstrap, and an HTTPS endpoint on Sealos Cloud.

![Espial website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/espial/website-screenshot.webp)

## About Hosting Espial

Espial stores bookmarks, users, tags, notes, and search indexes in a single SQLite database under `/app/data`. The web application provides a bookmark list, tag views, private and public filters, full-text search, bookmarklets, account settings, and import and export pages.

This template runs `jonschoning/espial:0.0.42` on port `3000` with one StatefulSet, a 1Gi data volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. An init container runs the official `migration` binary to create or migrate the database and to seed the initial administrator when the account is absent.

The administrator username and password come from the `admin_username` and `admin_password` deployment inputs. The password defaults to a generated 16-character value. The init step creates the account once; later password changes made inside Espial stay in the database, and a forgotten password can be reset with the documented CLI command.

## Common Use Cases

- **Personal Bookmark Library**: Collect, tag, search, and annotate links from one private server.
- **Research Collections**: Keep reading lists, private notes, and topic tags for ongoing projects.
- **Team Bookmark Hub**: Host several accounts on one instance and give each person a separate bookmark collection.
- **Browser Migration**: Import Pinboard, Firefox, and Netscape bookmark files through the settings interface or CLI.
- **Automated Saving**: Create an API key and post URLs from scripts, shortcuts, or other applications.
- **Shared and Private Lists**: Mark bookmarks private or public and share curated pages with other people.

## Dependencies for Espial Hosting

The template includes one Espial StatefulSet, one 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. Users, bookmarks, tags, and notes are created after deployment.

### Deployment Dependencies

- [Espial GitHub repository](https://github.com/jonschoning/espial) - Source code, CLI reference, API documentation, and release history
- [Espial Docker setup](https://github.com/jonschoning/espial-docker) - Official Compose deployment and volume guidance
- [Espial API documentation](https://github.com/jonschoning/espial#api) - `/api/add` and `/api/addBulk` request formats and API-key authentication
- [Espial container image](https://hub.docker.com/r/jonschoning/espial) - Published server images and tags
- [Espial releases](https://github.com/jonschoning/espial/releases) - Version history and release assets
- [Espial demo](https://espdemo.ae8.org/u:demo) - Public demo with the `demo` account

## Implementation Details

**Architecture Components:**

- **Espial StatefulSet**: One replica running `jonschoning/espial:0.0.42` on container port `3000`.
- **Administrator init container**: Runs the official `migration` binary to apply schema migrations, check for the configured account, and create it when absent.
- **SQLite data volume**: A 1Gi ReadWriteOnce volume at `/app/data` stores `espial.sqlite3`, users, bookmarks, tags, notes, and API-key hashes.
- **Espial web server**: Serves the bookmark UI, account settings, imports, exports, and the JSON API.
- **Service**: ClusterIP port `80` forwards to the Espial HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static-asset caching.
- **App entry**: Opens the Espial bookmark list from the Sealos desktop.

**Configuration:**

- **Image**: `jonschoning/espial:0.0.42`
- **Web port**: `3000`
- **Service port**: `80`
- **Database**: `/app/data/espial.sqlite3` through `SQLITE_DATABASE`
- **Administrator inputs**: `admin_username` defaults to `admin`; `admin_password` defaults to a generated 16-character value
- **Init behavior**: `migration createdb` applies schema migrations on every start; `migration createuser` runs only when the configured account is missing
- **Client address source**: `IP_FROM_HEADER=true`, which uses the forwarding header set by the Sealos Ingress
- **Session key**: `CLIENT_SESSION_KEY`, generated per deployment, encrypts browser session cookies
- **Archive backend**: `ARCHIVE_BACKEND=disabled`
- **Logging**: `SHOULD_LOG_ALL=false`
- **Timezone**: `Asia/Shanghai`
- **Runtime user**: UID and GID `65532`, with `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Health checks**: HTTP startup, readiness, and liveness probes on `/`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Espial | 100m | 1 | 102Mi | 1024Mi | 1Gi data |
| Administrator init | 50m | 500m | 25Mi | 256Mi | Shared data volume |

The profile passed administrator login, API-key creation, `POST /api/add` with HTTP 201, bookmark rendering in the web list, and two Pod replacements with the schema migrations and bookmark intact. Both init runs completed and the main container restarted zero times. Runtime usage settled near `26m` CPU and `27-51Mi` memory, well below the 1024Mi limit.

## Why Deploy Espial on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Espial on Sealos gives you:

- **One-Click Deployment**: Launch a complete bookmark server with the StatefulSet, Service, Ingress, volume, and App entry already wired together.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the bookmark UI and API.
- **Durable SQLite Storage**: Keep users, bookmarks, tags, and notes on a persistent volume that survives Pod replacements.
- **Managed Administrator Bootstrap**: Seed the first account from deployment inputs while keeping later in-app password changes.
- **API Access**: Generate API keys for scripts and save bookmarks through `/api/add` and `/api/addBulk`.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Updates**: Recreate from a newer image tag while the SQLite volume remains in place.

## Deployment Guide

1. Open the [Espial template](https://sealos.io/products/app-store/espial) and click **Deploy Now**.
2. Keep the generated `admin_password`, or replace it with a strong value, and confirm the `admin_username`.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and sign in with the configured administrator credentials.
5. Use **add url** to save a bookmark, then add tags, notes, and private or public visibility settings.
6. Open **settings** to create an API key, import browser bookmarks, or change the account password.

## Login and Access

Espial provides a username and password form at `/auth/login`. A successful sign-in creates an encrypted session cookie, and the bookmark list opens at `/u:<username>`. The session key stays fixed for the life of the Deployment, so a Pod replacement keeps browser sessions valid.

The administrator inputs seed the first account. Additional accounts can be created from a terminal with the official CLI:

```bash
kubectl -n <namespace> exec <pod> -- /app/migration createuser \
  --userName alice --userPassword '<strong-password>'
```

The same command acts as an upsert and resets an existing account password. API keys are created from **settings** or with `migration createapikey --userName <name>`. Send the key with `Authorization: ApiKey <key>` to `POST /api/add` or `POST /api/addBulk`.

The administrator account can read and manage every user's bookmarks through the web interface and the database volume. Restrict namespace access to trusted operators, and protect volume snapshots with the same care as the live service.

## Scaling

Espial runs one StatefulSet because SQLite expects a single writer and the database lives on one ReadWriteOnce volume. The instance supports several user accounts and a large bookmark collection from that single replica.

Raise CPU or memory from the StatefulSet resource card when full-text search, imports, or concurrent users push the process above the current profile. The data volume starts at 1Gi. Expand it through the Sealos storage interface when the storage class supports online expansion, and back up `espial.sqlite3` before changing capacity.

For backup, stop writes during a volume snapshot or use the CLI export commands to write a portable bookmark file. Restore by replacing the SQLite file while the Pod is stopped, then start the StatefulSet and confirm the init container completes.

## Troubleshooting

### The init container reports `no such table: user`

Espial needs the schema before it can create an account. The template runs `migration createdb` first and then checks for the account. Recreate the Pod from the current template revision when an older revision only ran `createuser`.

### The configured password stops working after a redeploy

The init container creates the account only when it is missing, so later password changes stay in SQLite. Use the CLI `createuser` command to reset an existing account, or delete the account and restart the Pod to recreate it from the deployment inputs.

### Bookmarks show no archived copy

The template sets `ARCHIVE_BACKEND=disabled`. Enable ArchiveBox or the Wayback Machine backend with the additional service, endpoint, and credentials described by the upstream project, then restart the Pod.

### Every browser is signed out after a redeploy

`CLIENT_SESSION_KEY` encrypts session cookies and is generated per deployment. A new value invalidates existing sessions. Sign in again; the users, bookmarks, and API keys remain in the SQLite database.

### The public URL returns 502 after a restart

The init container applies migrations before the main container starts. Wait for the Pod to reach `1/1 Ready`, confirm the PVC stays Bound, and check the init logs when the process takes longer than expected.

### Search slows down on a large library

SQLite search performance depends on CPU and storage latency. Raise the CPU limit, keep the volume on fast storage, and archive or export older bookmarks when the collection grows very large.

### Getting Help

- [Espial Docker setup](https://github.com/jonschoning/espial-docker)
- [Espial API documentation](https://github.com/jonschoning/espial#api)
- [Espial GitHub issues](https://github.com/jonschoning/espial/issues)

## License

Espial is licensed under the GNU Affero General Public License v3.0. The source repository includes the full license text. Operating a modified version as a network service carries the AGPL source-offer obligation for that modified version.
