# Deploy and Host xMailman on Sealos

xMailman is a self-hosted, single-binary mailing list manager with a passwordless web console, SQLite storage, SMTP outbound delivery, LMTP or pipe-mode inbound mail, double opt-in subscriptions, moderation, archives, digests, and bounce handling.

![xMailman official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/xmailman/website-screenshot.webp)

## About Hosting xMailman

This Sealos template deploys the pinned `ghcr.io/barats/xmailman:0.4.0@sha256:d20460f2c2531fc5136fb763f3863f734816350866a38132cb20ae9375a032f4` image as one hardened single-replica StatefulSet. The image contains the Go daemon, the embedded SvelteKit web UI, a SQLite database layer, and the outbound mail queue. A `1Gi` ReadWriteOnce volume mounted at `/data` stores the SQLite database, the pipe-mode Unix socket, temporary files, queued mail, sessions, audit events, subscriptions, and archives.

The template includes an `admin-init` init container that calls `xmailman admin add` with the required `admin_email` input. This creates the administrator subscriber before the daemon starts, so the deployer can immediately request a passwordless magic link at `/auth`. Outbound authentication, confirmation, digest, notification, and list messages use the supplied SMTP relay; inbound messages and subscription replies arrive through the cluster-internal LMTP Service on port `8024` or the pipe-mode Unix socket under `/data`.

Live validation on 2026-12-21 covered the full passwordless browser flow through `/auth`, server administration in `/server`, creation of domain `lists.example.com` and discussion list `announce@lists.example.com`, member subscription at `/l/announce@lists.example.com`, reply-based double opt-in through LMTP, the members-only archive route, and clean application and init-container logs. A temporary in-cluster Mailpit relay carried the outbound messages during validation. The template ships without an SMTP server.

## Common Use Cases

- **Community discussion lists**: Host project, neighborhood, or user-group discussions with moderated posting, member self-service, and searchable archives.
- **Internal announcement and newsletter lists**: Publish moderated or allowlisted announcements with regular, digest, or nomail delivery preferences.
- **Self-hosted Mailman replacement**: Consolidate mailing-list management, archives, moderation, bounce tracking, and passwordless sign-in into one static binary and SQLite database.
- **Privacy-conscious team communication**: Keep member records, message archives, roles, and audit history on infrastructure you control.
- **Low-footprint mailing services**: Start with a measured `50m / 12Mi` request profile on one replica and grow CPU, memory, and storage as list traffic increases.

## Dependencies for xMailman Hosting

- A Sealos namespace with capacity for one StatefulSet, one init container, one application container, and one `1Gi` ReadWriteOnce volume.
- One generated public HTTPS hostname with TLS termination. The Ingress forwards HTTP traffic and browser routes on port `80` to xMailman's HTTP listener on port `8080`.
- An accessible SMTP relay for magic-link sign-in messages, confirmation emails, welcome and goodbye notices, digests, and list delivery. Configure the relay host, port, TLS mode, and optional credentials through the template inputs.
- An MTA that routes list-domain recipients to the cluster-internal xMailman Service at `<app-name>.<namespace>.svc.cluster.local:8024` over LMTP, or writes messages to the pipe-mode Unix socket at `/data/xmailman.sock`. The template exposes LMTP through a ClusterIP Service only.
- DNS, MX records, and inbound mail routing for each domain configured in `/server`. A public web hostname does not automatically publish MX records or expose LMTP to the internet.
- Operator backups of the `/data` persistent volume, including the SQLite database and the init-container input values required to reconstruct administrator access.

### Deployment Dependencies

- [xMailman official website](https://www.xmailman.com) — Product overview and official entry point.
- [xMailman GitHub repository](https://github.com/barats/xmailman) — Source code, releases, issues, and documentation.
- [xMailman v0.4.0 release tree](https://github.com/barats/xmailman/tree/v0.4.0) — Pinned upstream source used for the validated image.
- [Official Dockerfile](https://github.com/barats/xmailman/blob/v0.4.0/Dockerfile) — Multi-stage Go and SvelteKit build that produces the `scratch` runtime image.
- [Upstream configuration guide](https://github.com/barats/xmailman/blob/v0.4.0/README.md#configuration) — YAML, environment overrides, SMTP, HTTP, LMTP, and storage settings.
- [Default configuration file](https://github.com/barats/xmailman/blob/v0.4.0/config.default.yaml) — Baked-in defaults for HTTP `8080`, LMTP `8024`, SQLite, SMTP TLS, rate limits, and the outbound queue.
- [SMTP TLS design](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0027-smtp-tls.md) — `none`, `starttls`, `starttls-required`, and `implicit` modes, certificate verification, and credential protection.
- [Postfix LMTP validation](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0021-mta-integration-validated-postfix.md) — Validated inbound LMTP, outbound SMTP, VERP bounce, and null-sender handling.
- [Exim LMTP validation](https://github.com/barats/xmailman/blob/v0.4.0/docs/adr/0022-mta-integration-validated-exim.md) — Independent LMTP and bounce validation against Exim.
- [xMailman container images](https://github.com/barats/xmailman/pkgs/container/xmailman) — Published GHCR image and release tags.
- [xMailman GitHub Releases](https://github.com/barats/xmailman/releases) — Versioned release notes and binaries.
- [xMailman GitHub Issues](https://github.com/barats/xmailman/issues) — Upstream support and bug reports.
- [xMailman MIT license](https://github.com/barats/xmailman/blob/v0.4.0/LICENSE) — Upstream license text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/xmailman`)**: Declares the `xMailman` title, official website `https://www.xmailman.com`, GitHub repository, author `Barat Semet`, bilingual descriptions, logo, website screenshot, bilingual README links, the `tool` category, and generated `app_name` and `app_host` defaults. It exposes required `admin_email` and `smtp_host` inputs plus optional `smtp_port`, `smtp_tls`, `smtp_username`, and `smtp_password` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. It mounts the `vn-data` claim at `/data`, runs the `admin-init` init container before the main container, and uses UID/GID `65532:65532` with `fsGroup: 65532`.
- **Administrator bootstrap init container (`admin-init`)**: Uses the same pinned xMailman image and runs `/xmailman admin add ${{ inputs.admin_email }}` against `/data/xmailman.db`. The upstream CLI is idempotent and either creates the subscriber or reuses the existing subscriber record, then grants the instance-wide Administrator role. It exits before the daemon starts.
- **xMailman application container (`${{ defaults.app_name }}`)**: Runs `/xmailman serve` with HTTP on `:8080`, LMTP on `:8024`, the pipe-mode socket at `/data/xmailman.sock`, SQLite at `/data/xmailman.db`, and SMTP relay mode. It embeds the web UI and serves the passwordless login, public list pages, member self-service, archives, list consoles, server administration, health endpoint, and JSON API.
- **Persistent volume claim (`vn-data-${{ defaults.app_name }}-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/data`. It stores SQLite data, sessions, magic-link records, outbound queue items, archives, audit events, the Unix socket, and `TMPDIR` files.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes port `80` and forwards it to the named `http` container port (`8080`), and exposes port `8024` to the named `lmtp` container port (`8024`). The LMTP port remains reachable inside the cluster for an MTA deployment.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to Service port `80`, redirects HTTP to HTTPS, uses `${{ SEALOS_CERT_SECRET_NAME }}`, accepts `32m` request bodies, sets `64k` header and proxy buffers, uses 300-second proxy read and send timeouts, and caches JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `xMailman` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One StatefulSet, one `admin-init` init container, one application container, one `1Gi` ReadWriteOnce volume, one ClusterIP Service with HTTP and LMTP ports, one TLS Ingress, one App entry, and one public HTTPS URL. The template includes a local SQLite database and no separate database, cache, object-storage bucket, or SMTP service.

**Configuration:**

- **Pinned image**: The main container and `admin-init` both use `ghcr.io/barats/xmailman:0.4.0@sha256:d20460f2c2531fc5136fb763f3863f734816350866a38132cb20ae9375a032f4`. The upstream `v0.4.0` Dockerfile builds the Go daemon and embedded SvelteKit UI, copies CA certificates for outbound TLS verification, and produces a `scratch` runtime image.
- **Generated names and public origin**: `app_name` and `app_host` default to `xmailman-${{ random(8) }}`. `XMAILMAN_WEB_BASE_URL`, the Ingress host, the TLS host, and the App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`. This public origin is embedded in magic links and confirmation emails, so keep it aligned with the address users open in the browser.
- **Administrator input**: `admin_email` is required. The `admin-init` init container turns this address into an Administrator subscriber on first start. Administrators can enter `/server` to manage domains, lists, other administrators, and the server audit trail.
- **SMTP relay inputs**: `smtp_host` is required. `smtp_port` defaults to `587`; `smtp_tls` defaults to `starttls`; `smtp_username` and `smtp_password` default to empty. The environment variables `XMAILMAN_SMTP_HOST`, `XMAILMAN_SMTP_PORT`, `XMAILMAN_SMTP_TLS`, `XMAILMAN_SMTP_USERNAME`, and `XMAILMAN_SMTP_PASSWORD` receive these values, and `XMAILMAN_SMTP_MODE` is fixed to `smtp`.
- **SMTP TLS behavior**: Accepted values are `none`, `starttls`, `starttls-required`, and `implicit`. Use `starttls` or `starttls-required` on port `587`, `implicit` on port `465`, and `none` for an unauthenticated local relay. When `smtp_tls=none`, leave `smtp_username` and `smtp_password` empty; xMailman rejects that combination at startup because credentials are allowed only after encryption. When a username is configured, xMailman sends credentials only after STARTTLS or implicit TLS succeeds, and certificate verification stays enabled against the CA bundle in the image.
- **HTTP and LMTP listeners**: `XMAILMAN_HTTP_LISTEN=:8080` serves the web UI and API, and `XMAILMAN_LMTP_LISTEN=:8024` accepts LMTP mail from an MTA. The Service maps external-in-namespace port `80` to HTTP and port `8024` to LMTP. The Ingress exposes only HTTP routes.
- **Pipe-mode socket and temporary files**: `XMAILMAN_SOCKET_PATH=/data/xmailman.sock` places the inbound Unix socket on the persistent volume, and `TMPDIR=/data` keeps temporary files on the writable claim because the root filesystem is read-only.
- **SQLite persistence**: `XMAILMAN_DATABASE_PATH=/data/xmailman.db` stores subscribers, subscriptions, list settings, roles, held messages, archives, magic links, sessions, audit events, and the outbound queue on the `1Gi` `/data` claim. Restarting or replacing the Pod preserves these records.
- **Health probes and public route**: Startup probes call `GET /health` every 5 seconds with failure threshold 60, readiness probes every 10 seconds with threshold 6, and liveness probes every 30 seconds with threshold 3. The public endpoint returns JSON such as `{"queue_depth":0,"status":"ok"}` and reports the pending outbound queue depth.
- **Browser routes**: `/` shows the public list index, `/l/<list-address>` shows list information and the subscribe form, `/l/<list-address>/archives` provides members-only archive browsing and full-text search, `/auth` requests one-time login links, `/me` manages the signed-in subscriber's subscriptions and delivery preferences, `/admin` lists per-list consoles for Owners and Moderators, and `/server` provides instance-wide administration for Administrators.
- **Per-list administration routes**: `/admin/l/<list-address>` provides Overview and Moderation tabs for Owners and Moderators. Owners also receive Members, Settings, Bounces, and Audit tabs; Newsletter lists add the Allowlist tab. The API paths live under `/api/console/admin/*`.
- **Runtime security**: The pod runs as non-root UID/GID `65532:65532` with `fsGroup: 65532`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, all capabilities dropped, `readOnlyRootFilesystem: true`, and `automountServiceAccountToken: false`. The `/data` claim uses `fsGroupChangePolicy: OnRootMismatch`.
- **First-boot behavior**: `admin-init` creates the configured administrator subscriber, records an audit event, and exits with code `0`. The main container then opens SQLite, starts the HTTP server, LMTP server, pipe socket listener, queue worker, digest worker, and expiry sweeper, and reports healthy on `/health`. The template creates no domains, lists, passwords, sample data, or pre-seeded messages.
- **Timezone**: The template sets no custom timezone override; the container follows UTC and emits UTC timestamps in logs.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| xMailman container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | One `1Gi` ReadWriteOnce claim on `openebs-backup`, mounted at `/data` |
| `admin-init` init container | 50m | 500m | 12Mi | 128Mi | Shares the `/data` claim |

Live tuning on 2026-12-21 used the `metrics.k8s.io/v1beta1` PodMetrics endpoint because the `scratch` image contains no shell and the test service account could not read cAdvisor proxy metrics. The final `500m / 128Mi` profile recorded 94 samples over a 118.86-second Ready span, representing two unique 60-second metrics windows. CPU peaked at `0.0019` cores (`0.39%` of the `500m` limit) and memory peaked at `8.81MiB` (`6.88%` of the `128Mi` limit). The Pod recorded zero OOM kills, zero restarts, and zero readiness flaps; `admin-init` exited with code `0` and zero restarts. CFS throttling counters and container-level cgroup files were unavailable under the current image and RBAC constraints, so CPU and memory evidence comes from PodMetrics.

## Why Deploy xMailman on Sealos?

- **One-click deployment**: Provision the StatefulSet, init container, persistent volume, Service, TLS Ingress, and App entry from one Sealos template.
- **Manages the full mailing-list lifecycle**: Use one interface for domains, lists, members, roles, moderation, archives, digests, bounce handling, and audit history.
- **Passwordless access**: Create the administrator from the deployment input and sign in through one-time email links stored in SQLite.
- **Kubernetes-native operations**: Inspect the StatefulSet, init container, Pod, Service, Ingress, and PVC in Canvas with native Kubernetes visibility.
- **Persistent private data**: Store subscribers, sessions, queues, archives, and configuration on a persistent volume that survives Pod replacement.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirects, `32m` upload bodies, and long proxy timeouts for browser workflows.
- **Measured low-load baseline**: Start from tested requests and limits; the final profile handled the validated workflows with zero OOM kills and zero restarts.
- **Pay-as-you-go scaling**: Adjust CPU, memory, and storage through Canvas resource cards as list volume and archive size grow.
- **Canvas, AI dialog, and resource cards**: Review topology, logs, events, and resource health in one workspace and make targeted changes from the same interface.
- **Open-source control**: Run an MIT-licensed mailing list manager on infrastructure you control while connecting it to your SMTP relay and MTA.

## Deployment Guide

1. Open the [xMailman template](https://sealos.io/products/app-store/xmailman) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. Enter a reachable `admin_email`, the required `smtp_host`, and the matching `smtp_port`, `smtp_tls`, `smtp_username`, and `smtp_password` values. Use empty SMTP credentials when the relay accepts unauthenticated mail. Pulling the pinned image, creating the volume, running `admin-init`, and passing all probes typically takes 2-3 minutes.
3. Open Canvas after deployment and confirm the StatefulSet is `1/1 Ready`, `admin-init` completed with exit code `0`, the xMailman Pod is `Running` with zero restarts, the `vn-data-<app-name>-0` PVC is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect startup logs and the public health endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c admin-init --tail=40
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos domain>/health
```

The health endpoint returns `{"queue_depth":0,"status":"ok"}` after the outbound queue drains. Startup logs report `xMailman daemon started` with `http=:8080`, `lmtp=:8024`, `socket=/data/xmailman.sock`, and `smtp_mode=smtp`. The init container log reports `Designated <admin_email> as Administrator`.

5. Open `https://<app-host>.<Sealos domain>/auth`, enter `admin_email`, and click **Send login link**. Open the one-time link delivered through the configured SMTP relay. The browser session lands in the application, where **Server** opens `/server` and **My lists** opens `/admin`.
6. In `/server/domains`, create the list domain, for example `lists.example.com`. In `/server/lists`, create a list such as `announce@lists.example.com`, choose `discussion` or `newsletter`, and keep the creating Administrator as the first Owner or select another known subscriber.
7. Open `https://<app-host>.<Sealos domain>/l/<list-address>` in a browser, enter a member email address, and click **Subscribe**. The member receives a confirmation email whose `Reply-To` address routes back to xMailman. Reply to that message through an MTA connected to the cluster-internal LMTP Service; the subscription becomes `Active` after the reply is processed.
8. Configure the MTA to deliver list-domain mail to the Service. For Postfix:

```text
virtual_mailbox_domains = lists.example.com
virtual_transport = lmtp:[<app-name>.<namespace>.svc.cluster.local]:8024
```

For Exim:

```text
driver = smtp
protocol = lmtp
hosts = <app-name>.<namespace>.svc.cluster.local
port = 8024
```

Use the Service DNS name when the MTA runs inside the same Kubernetes cluster. For an external MTA, establish private network access to the Service or publish a separately controlled LMTP endpoint; the template Ingress carries HTTP only.

9. Confirm the member appears as `Active` in **My lists -> `<list-address>` -> Members**, reply to a post or use the MTA path, and open `/l/<list-address>/archives` while signed in as an active subscriber. The archive view supports threaded browsing, full-text search, sanitized HTML rendering, and attachment downloads.
10. Before removing the Instance, back up the `/data` PVC and retain the `admin_email` and SMTP settings needed for a restore. Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App, and derived PVC.

## Using xMailman

### Login and First Sign-In

xMailman uses passwordless authentication. It stores no user passwords and generates no preset password. The `admin-init` init container creates the configured `admin_email` subscriber and marks it as an Administrator before the service starts.

1. Open `https://<app-host>.<Sealos domain>/auth`, or open `/` and navigate to **Sign in**.
2. Enter the email address that was configured in `admin_email` and click **Send login link**. xMailman queues a one-time magic link through the configured SMTP relay.
3. Open the link from that mailbox. The link verifies the session and signs the browser in without a password.
4. Use **Server** (`/server`) to create domains and lists, manage administrators, and inspect the server audit trail. Use **My lists** (`/admin`) to manage lists where the account holds an Owner or Moderator role.

Only known subscriber addresses receive a login link. Unknown addresses receive the same generic response so the endpoint does not reveal subscriber membership. To recover administrator access when the configured mailbox is unavailable, designate another reachable subscriber as an Administrator through the upstream CLI or change `admin_email` and restart the StatefulSet so `admin-init` runs again:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  /xmailman admin add <new-admin@example.com>
```

The upstream image contains the `/xmailman` binary and runs as UID `65532`; the `kubectl exec` command calls it directly without requiring a shell. Password recovery is unnecessary because no passwords are used. If the SMTP relay cannot deliver mail, repair the relay or SMTP inputs first so the new administrator can receive a magic link.

### Server Administration and Lists

`/server` is available to instance-wide Administrators. It contains Overview, Domains, Lists, Administrators, and Audit tabs.

- **Domains**: Add and remove virtual domains that xMailman hosts. Each domain must also have DNS and MTA routing if it receives external mail.
- **Lists**: Create, inspect, delete, and change the type of mailing lists. Choose `discussion` for member posting or `newsletter` for announcement workflows. New lists receive the creating Administrator as their first Owner by default, with an option to select another known subscriber.
- **Administrators**: Grant or revoke the instance-wide Administrator role for known subscribers. This role controls the `/server` console and is separate from per-list Owner and Moderator roles.
- **Audit**: Review the reverse-chronological, append-only record of privileged actions across the server, including domain, list, administrator, settings, moderation, membership, role, and allowlist changes.

### Per-List Administration and Moderation

`/admin` lists every list where the signed-in subscriber holds an Owner or Moderator role. Selecting a list opens `/admin/l/<list-address>`.

- **Overview**: Summarizes the list, its type, and the signed-in subscriber's roles.
- **Members**: Owner-only. Shows email addresses, subscription statuses, delivery modes, bounce counts, and role badges. Owners can add members authoritatively, remove members, approve or reject held subscriptions, and grant or revoke Owner and Moderator roles while preserving at least one Owner.
- **Settings**: Owner-only. Manages list description, subscription policy, moderation, digest frequency, subject prefix, footer, reply-to behavior, maximum message size, attachment policy, archive retention, and welcome, goodbye, and notice email behavior.
- **Bounces**: Owner-only. Lists members with bounce activity or disabled delivery and offers **Re-enable** and **Reset count** actions. Re-enabling starts a fresh bounce count.
- **Moderation**: Available to Owners and Moderators. Shows held messages and provides Approve, Reject, and Discard actions. Approve delivers the message and archives it; Reject notifies the original sender; Discard removes the message silently.
- **Allowlist**: Owner-only for Newsletter lists. Adds or removes Designated Senders who may post to the newsletter. Designated Sender grants posting access while archive access stays restricted to subscribers.
- **Audit**: Owner-only. Shows list-scoped privileged actions and supports action filtering.

### Subscribers, Double Opt-In, and Archives

The public list page at `/l/<list-address>` shows the list description, type, subscription policy, moderation state, digest frequency, and the subscribe form. It also links to the list archive route.

1. Enter an email address and click **Subscribe**. xMailman creates a Pending subscription and queues a confirmation message.
2. Replying to that confirmation message exercises double opt-in. The message carries a `Reply-To` address in the list domain, so the MTA must route that domain to xMailman over LMTP on port `8024` or through the pipe socket.
3. After xMailman processes the reply, the subscription becomes `Active`. Lists with a moderated subscription policy keep the request in a Held state until an Owner approves it in **Members**.
4. After subscribing, visit `/auth` and request a magic link for the member address. Signed-in active subscribers can open `/me` to switch delivery between `regular`, `digest`, and `nomail`, re-enable delivery after bounces, review posts awaiting moderation, and unsubscribe.
5. Open `/l/<list-address>/archives` while signed in as a subscriber to browse threads, search with SQLite FTS5 full-text search, read MIME-aware messages, and download attachments. Anonymous visitors and non-members receive an access prompt.

Posting happens over email. Members send messages to the list address, and the MTA delivers them to xMailman through LMTP or the pipe socket. The web console reads archives and manages subscriptions, lists, roles, and moderation.

### SMTP Relay and LMTP Inbound

xMailman separates outbound and inbound mail paths:

- **Outbound SMTP**: The daemon sends magic links, subscription confirmations, welcome and goodbye notices, moderation notifications, digests, and list deliveries to `smtp_host:smtp_port`. It uses the configured TLS mode and optional username/password. Messages queued during a relay outage stay in SQLite and retry with exponential backoff; `/health` exposes the current `queue_depth`.
- **Inbound LMTP**: An MTA delivers list-domain messages to `<app-name>.<namespace>.svc.cluster.local:8024`. xMailman handles subscribe, confirm, post, unsubscribe, bounce DSNs, moderation replies, owner forwarding, and `-request` commands through list-address variants such as `listname-confirm+token@domain` and `listname-bounces+recipient@domain`.
- **Pipe-mode socket**: For an MTA or local agent that can mount the volume, `/data/xmailman.sock` provides the pipe-mode inbound Unix socket. The template keeps this socket on the persistent `/data` claim.
- **No public LMTP route**: The Ingress terminates TLS and forwards HTTP paths to Service port `80`. LMTP stays on ClusterIP port `8024`, so an external MTA needs cluster network reachability or a separately managed ingress/network path.

Live validation used an in-cluster Mailpit SMTP relay to capture magic-link and confirmation messages, then delivered the confirmation reply to LMTP port `8024`. The browser completed sign-in through the emailed link, domain and list creation, member subscription, and reply-based activation. The public health endpoint returned HTTP `200`, and application logs contained only the normal startup message.

### Persistence and Storage

The StatefulSet mounts `vn-data-${{ defaults.app_name }}-0` at `/data`. The `1Gi` ReadWriteOnce claim stores:

- SQLite database `/data/xmailman.db`, including subscribers, subscriptions, domains, lists, list settings, roles, held subscriptions, held messages, archive rows, magic links, sessions, audit events, and the outbound queue.
- The pipe-mode socket `/data/xmailman.sock`.
- Temporary files through `TMPDIR=/data`, including working data for outbound messages and archives.

Back up the `/data` volume for durable recovery. For a consistent SQLite copy, stop or quiesce writes before copying the database file, or use a SQLite-aware backup process. Preserve `admin_email` and the SMTP settings alongside the volume so a restored database can continue sending login links.

## Scaling

The template pins the StatefulSet to one replica through `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"` and includes no HorizontalPodAutoscaler. SQLite on a `1Gi` ReadWriteOnce claim and in-memory web rate limiting make vertical scaling the supported resource path. For higher availability or horizontal scaling, introduce a shared database, shared session and rate-limit storage, and shared storage while preserving SQLite-compatible schema semantics; the template keeps the single-node topology.

Adjust resources through Canvas resource cards or by patching the StatefulSet, changing one dimension at a time and allowing a new Pod to roll out. The validated initial allocation is:

- xMailman container: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- `admin-init`: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.

After each change, verify startup, `/health`, magic-link sign-in, list browsing, member subscribe, confirmation through LMTP, archive access, and at least a 60-second `kubectl top pod --containers` sample. Check for OOM kills, restarts, readiness flaps, and queue growth. Increase memory when archives, digests, attachment metadata, or concurrent web sessions grow. Increase CPU when moderation, archive search, or bulk delivery activity grows.

The default `1Gi` `/data` claim holds small to medium deployments. Expand the PVC when the storage class supports online expansion. If `openebs-backup` cannot expand in place, stop the workload during a maintenance window, restore `/data` into a larger replacement claim, and point the StatefulSet at the new claim. Track database size, archive retention, and queue depth together before choosing a larger tier.

## Troubleshooting

### Pod Stays in Init or `admin-init` Fails

`admin-init` opens `/data/xmailman.db`, creates the configured subscriber, and grants Administrator access. A malformed or empty `admin_email`, an unwritable volume, or a missing claim stops the Pod before the application starts.

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c admin-init --tail=100
```

Confirm the `vn-data-<app-name>-0` claim is `Bound`, the Pod uses UID/GID `65532:65532` with `fsGroup: 65532`, and `admin_email` contains a valid address. Fix the input and restart or redeploy the Instance. The upstream `admin add` command is idempotent, so rerunning the init container keeps an existing administrator record intact.

### Magic-Link Email Does Not Arrive or Sign-In Fails

The deployer must supply a reachable SMTP relay. Common causes include an unreachable `smtp_host`, the wrong TLS mode, missing SMTP credentials, port `465` paired with `starttls`, or port `587` paired with `none` on a relay that requires authentication.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 \
  | grep -i -E 'smtp|auth|magic|queue|error'
curl -fsS https://<app-host>.<Sealos domain>/health
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{range .spec.template.spec.containers[0].env[?(@.name=~"XMAILMAN_(SMTP|WEB).*")]}{.name}={.value}{"\n"}{end}'
```

Use `starttls` or `starttls-required` with port `587`, `implicit` with port `465`, and `none` only with an unauthenticated relay. When `smtp_tls=none`, leave both SMTP credential fields empty; the configuration validator rejects `none` with a username. Confirm `XMAILMAN_WEB_BASE_URL` matches the public HTTPS hostname, because magic-link URLs are generated from that origin. Check that the recipient is a known subscriber; `admin_email` is created by `admin-init`, and other addresses become known after subscription or explicit member addition. A growing `queue_depth` indicates the relay is refusing or timing out deliveries.

### Subscription Stays Pending After Replying

Double opt-in finishes only when the confirmation reply reaches xMailman. The reply is addressed to a list-domain confirm address, so the MTA must route that domain to the cluster-internal LMTP Service or write to `/data/xmailman.sock`.

```bash
kubectl -n <namespace> get svc <app-name> -o yaml
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 \
  | grep -i -E 'lmtp|confirm|subscribe|pending|error'
```

Verify the Service exposes port `8024`, the MTA resolves `<app-name>.<namespace>.svc.cluster.local`, and the MTA delivers with LMTP. A public browser hostname serves HTTP only; configure DNS MX records and an MTA transport for the list domain separately. After confirming routing, reply again to the original confirmation message or ask an Owner to approve the pending request from **My lists -> `<list-address>` -> Members**.

### LMTP Is Reachable Only Inside the Cluster

The Ingress forwards HTTP routes to Service port `80`. LMTP listens on Service port `8024`, and the template creates no public TCP LoadBalancer. Test LMTP from a workload inside the cluster:

```bash
kubectl -n <namespace> run xmailman-lmtp-check --rm -it --restart=Never \
  --image=public.ecr.aws/docker/library/postgres:16.4-alpine -- \
  sh -c 'nc -vz <app-name>.<namespace>.svc.cluster.local 8024'
```

Place the MTA in the same cluster, connect it through private cluster networking, or publish a separately managed TCP route with appropriate access controls. Keep port `8024` reachable only by trusted mail infrastructure because the upstream LMTP listener accepts inbound mail without SMTP authentication.

### Pod Restarts, OOMs, or the Database Reaches Capacity

The validated `128Mi` memory limit handled the low-load test with a peak of `8.81MiB` and zero restarts. Larger archives, long digests, big attachments, or heavy concurrent use can raise memory and CPU consumption. The `scratch` image contains no shell, so inspect status, logs, events, and metrics from outside the container.

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pod <app-name>-0 \
  -o jsonpath='{range .status.containerStatuses[*]}{.name} restarts={.restartCount} last={.lastState}{"\n"}{end}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
kubectl -n <namespace> get pvc vn-data-<app-name>-0
```

Raise CPU or memory one tier at a time, restart the Pod, and repeat login, subscription, confirmation, archive search, and a 60-second sample. When `/data` approaches `1Gi`, reduce archive retention or expand the PVC. SQLite write errors, failed queue retries, or an increasing database size point to storage pressure; preserve the old claim until the expanded volume passes read and write checks.

### Get Help

- [xMailman GitHub Issues](https://github.com/barats/xmailman/issues)
- [xMailman official website](https://www.xmailman.com)
- [xMailman configuration reference](https://github.com/barats/xmailman/blob/v0.4.0/README.md#configuration)
- [xMailman architecture decisions](https://github.com/barats/xmailman/tree/v0.4.0/docs/adr)
- [Sealos documentation](https://sealos.io/docs)

## License

xMailman is licensed under the [MIT License](https://github.com/barats/xmailman/blob/v0.4.0/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
