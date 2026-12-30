# Deploy and Host SignuDoc on Sealos

SignuDoc is an open-source electronic signature platform for preparing, sending, signing, sealing, and auditing PDF agreements. This Sealos template runs SignuDoc 0.9.9 with KubeBlocks PostgreSQL 16.4, automatic database creation and migrations, a persistent local document volume, optional SMTP or Resend email delivery, HTTPS ingress, and token-protected first-run setup.

![SignuDoc repository preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/signudoc/website-screenshot.webp)

## About Hosting SignuDoc

SignuDoc gives an organization its own e-signature service for contracts, NDAs, offer letters, and internal approvals. Senders upload a PDF, add signers in sequence or in parallel, place signature, initials, date, name, text, checkbox, number, dropdown, and radio-button fields, and save recurring documents as templates. Signers open secure links, consent to electronic records, and sign from a browser. Finished PDFs and certificates of completion are sealed with a PAdES signature, while the audit trail is hash-chained and can be checked on the public `/verify` page.

This template deploys one SignuDoc StatefulSet backed by KubeBlocks PostgreSQL 16.4 and a 1Gi ReadWriteOnce document volume mounted at `/data`. A `pg-init` Job creates the `signudoc` database, a `wait-for-database` init container waits for connectivity, and a `migrate` init container applies the 44 bundled SQL migrations before the Node.js 24 application starts. The Service, TLS-enabled Ingress, and Sealos App entry publish the generated HTTPS address automatically.

The template also exposes optional SMTP and Resend inputs. When both are left empty, SignuDoc starts normally and supports organization setup, PDF uploads, field placement, templates, drafts, and persistence; sending invitations is refused with an explicit on-screen message until an email provider is configured. The required `setup_token` input protects the one-time `/setup` page that creates the first administrator account. After setup completes, `/setup` redirects to `/login`.

## Common Use Cases

- **Private contract signing**: host an organization's own e-signature workspace and keep PDFs, account data, and audit records inside its Kubernetes namespace.
- **Repeatable agreement workflows**: save prepared PDFs with signer roles and field placement as templates, then start new drafts or bulk sends from them.
- **Auditable approvals**: collect signatures in order, generate a sealed PDF and certificate of completion, and verify document integrity at `/verify`.
- **API and embedded signing**: issue administrator API keys, automate envelope creation through `/api/v1`, receive signed webhooks, and embed signing inside approved application origins.
- **Regulated or team-based operations**: manage administrators, teams, retention, session limits, two-step sign-in, SSO, and optional FDA 21 CFR Part 11 mode from organization settings.

## Dependencies for SignuDoc Hosting

This template provisions the digest-pinned SignuDoc container, one StatefulSet, the application Service, a TLS Ingress, a Sealos App link, KubeBlocks PostgreSQL 16.4 (with KubeBlocks-managed pod RBAC), a `pg-init` Job, `wait-for-database` and `migrate` init containers, a 1Gi application volume at `/data`, and a 1Gi PostgreSQL volume. Both volumes use the `openebs-backup` storage class.

Public HTTPS is supplied by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. PostgreSQL is both the required application database and metadata store. File storage uses the attached `/data` volume; no external object-storage bucket is part of this template. Uploads are limited to PDF files up to 20 MB and 1,000 pages, and the Ingress accepts request bodies up to 32 MB.

Email delivery is optional at deployment time and requires an external provider. Configure SMTP through the template inputs or provide a Resend API key before sending invitations. Without a provider, SignuDoc runs in a fully inspectable local setup mode where drafts and templates remain available and sending is clearly refused.

### Deployment Dependencies

- [SignuDoc GitHub repository](https://github.com/NYLLON-SOFTWARE/SignuDoc) - Official source code, feature documentation, releases, and issue tracker
- [SignuDoc self-hosting guide](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/self-hosting.md) - Official Node.js 24, PostgreSQL, migration, local storage, and SMTP/Resend deployment instructions for version 0.9.9
- [SignuDoc API guide](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/api.md) - Envelope API, embedded signing, webhooks, and signing-link documentation
- [SignuDoc releases](https://github.com/NYLLON-SOFTWARE/SignuDoc/releases) - Upstream version history and release notes
- [SignuDoc MIT license](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/LICENSE) - Upstream open-source license text
- [SignuDoc GitHub issues](https://github.com/NYLLON-SOFTWARE/SignuDoc/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, persistent storage, Canvas, and Kubernetes operations guides

## Implementation Details

**Architecture Components:**

- **SignuDoc StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad replica bounds set to `1`. The main container listens on `3000/tcp` and runs as UID/GID `1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all Linux capabilities dropped, and the ServiceAccount token unmounted.
- **`wait-for-database` init container**: runs the official PostgreSQL 16.4 Alpine image as UID/GID `70`, reads the generated KubeBlocks credential Secret, and polls database `signudoc` with `psql` for up to 180 attempts before starting the migration container.
- **`migrate` init container**: runs `node db/migrate.mjs` from the pinned SignuDoc image against `DATABASE_URL`, applying all bundled migrations idempotently before the application container starts.
- **KubeBlocks PostgreSQL 16.4 cluster (`${{ defaults.app_name }}-pg`)**: one `postgresql` component with a 1Gi ReadWriteOnce data volume on `openebs-backup`, exporter disabled, running logs enabled, and connection values stored in the generated `${{ defaults.app_name }}-pg-conn-credential` Secret. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: waits for PostgreSQL readiness, creates database `signudoc` when absent, verifies a connection to it, allows up to 10 retries, and removes the completed Job object after 600 seconds.
- **Document volume (`vn-data-<app-name>-0`)**: a 1Gi ReadWriteOnce claim created by the `vn-data` volumeClaimTemplate on `openebs-backup` and mounted at `/data`. SignuDoc stores uploaded and generated files under paths such as `/data/users/<user-id>/envelopes/...` and `/data/users/<user-id>/templates/...`.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` and forwarding traffic to the SignuDoc container's `http` port (`3000/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and routes `/` to port `80` of the application Service. It enables HTTPS redirect, HTTP/1.1 upstream proxying, disabled proxy buffering, 64k client and proxy buffers, a `32m` request-body limit, 300-second read and send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop with the SignuDoc icon.
- **Generated and user-supplied configuration**: `better_auth_secret` generates a random 64-character session, seal, and audit-encryption secret. The required `setup_token` input gates first-run setup. Optional email inputs configure SMTP or Resend without storing fixed credentials in the template.

**Configuration:**

- **Image**: `ghcr.io/yangchuansheng/signudoc:0.9.9@sha256:04827a00b33eab30a99937b9766b32b76351c88be5390ebe3690f37dad682e0c`, a non-root Node.js 24 runtime image built from upstream commit `0a5a508942494474f2541c979c8d3f83061779e5` and pinned by digest. Upstream self-hosting documents the Node.js 24, `npm run db:migrate`, `npm run build`, and `npm run start` workflow.
- **Generated defaults**: `app_name` and `app_host` use the `signudoc-<random>` pattern; `better_auth_secret` generates a random 64-character value used for session signing, PDF seal encryption, and audit or webhook protection.
- **Database wiring**: `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`; `DATABASE_URL` composes `postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/signudoc`. The `pg-init` Job creates that database, and the `migrate` init container applies the SQL migrations on every rollout.
- **Application runtime**: `NODE_ENV=production`, `HOSTNAME=0.0.0.0`, `PORT=3000`, `APP_URL=https://<app-host>.<Sealos domain>`, `BETTER_AUTH_SECRET` from the generated default, `SETUP_TOKEN` from `setup_token`, `CLIENT_IP_HEADER=x-real-ip`, and `TZ=Asia/Shanghai`.
- **Local file storage**: `STORAGE_DRIVER=local` and `STORAGE_LOCAL_DIR=/data` persist uploaded PDFs, thumbnails, completed files, certificates, and template files on the attached 1Gi ReadWriteOnce volume.
- **Email inputs**: `smtp_host` (optional, default empty), `smtp_port` (default `'587'`), `smtp_username` (optional, default empty), `smtp_password` (optional, default empty), `smtp_secure` (optional boolean, default `'false'`; use port `465` for implicit TLS), `email_from` (optional sender address), and `resend_api_key` (optional Resend key). Supplying `smtp_host` selects SMTP; supplying `resend_api_key` selects Resend. When both are present, Resend remains the driver unless `EMAIL_DRIVER=smtp` is added to the StatefulSet environment.
- **Template inputs**:

  | Input | Required | Default | Purpose |
  | --- | --- | --- | --- |
  | `setup_token` | Yes | None | One-time token required at `/setup` to create the first administrator and claim the installation |
  | `smtp_host` | No | Empty | SMTP server hostname for invitations, reminders, and account email |
  | `smtp_port` | No | `587` | SMTP server port; use `465` with `smtp_secure=true` |
  | `smtp_username` | No | Empty | Optional SMTP authentication username |
  | `smtp_password` | No | Empty | Optional SMTP authentication password |
  | `smtp_secure` | No | `false` | Use implicit TLS for SMTP; otherwise STARTTLS is required |
  | `email_from` | No | Empty | Sender address accepted by the SMTP server; can be set in Organization settings when empty |
  | `resend_api_key` | No | Empty | Resend API key for transactional email; Resend takes precedence when both providers are supplied |

- **Ports and routes**: SignuDoc listens on `3000/tcp`; the Service exposes `80/tcp`; the Ingress publishes `https://<app-host>.<Sealos domain>` on `/` and redirects HTTP to HTTPS. Before setup, `/` leads to `/setup`; after setup, `/` redirects to `/login`, and `/setup` returns HTTP `307` to `/login`.
- **Health probes**: startup, readiness, and liveness probes request `GET /` on port `http` and accept the application's normal setup or login redirect. Startup checks run every 5 seconds with a 60-failure allowance; readiness checks run every 10 seconds with a 6-failure allowance; liveness checks run every 30 seconds with a 3-failure allowance.
- **First-boot behavior**: KubeBlocks PostgreSQL becomes Ready, `pg-init` creates `signudoc`, `wait-for-database` waits for connectivity, `migrate` applies 44 migrations, and the SignuDoc container becomes Ready. The first browser visit opens `/setup`, validates `setup_token`, creates the organization and first administrator, and redirects to `/settings#organization`.
- **Email behavior**: Resend or SMTP delivers signing invitations, one-time codes, reminders, and completed copies. Until a provider is configured, the navigation banner reads `Email is not set up yet`, and sending a draft shows an explicit configuration message while retaining the draft.
- **Runtime permissions and uploads**: the application runs as the non-root `node` user (`1000:1000`) with a writable `/data` volume. PDF uploads are limited by upstream to 20 MB and 1,000 pages, while the Ingress permits request bodies up to `32m` and allows 300-second upstream operations.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SignuDoc application container | 200m | 2 | 25Mi | 256Mi | 1Gi ReadWriteOnce at `/data` |
| `wait-for-database` init container | 50m | 500m | 12Mi | 128Mi | None |
| `migrate` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi database volume |

Live Sealos validation established the minimum passing resource tiers. A `128Mi` memory limit OOMKilled the application container after 7 seconds; `256Mi` passed with zero OOM kills and zero restarts. A `1` CPU limit throttled `23/37` (`62.2%`) CFS periods during cold start; `2` CPU passed cold start, sign-in, dashboard, templates, and settings actions plus a 60-second stability window with zero throttling. On a fresh deployment from the final template, cold start recorded `0/38` throttled periods and `161Mi` memory, and a complete setup, PDF upload, signature and date field placement, template save, and restart-persistence run finished with `5/203` (`2.5%`) cumulative throttling, no new throttled periods during the 60-second window, `227Mi` peak `kubectl top` memory, and zero restarts. The `wait-for-database` and `migrate` init containers and a cold `pg-init` Job all completed at `500m` CPU and `128Mi` memory. KubeBlocks PostgreSQL uses the standard Sealos database profile.

## Why Deploy SignuDoc on Sealos?

- **One-click complete stack**: create the SignuDoc StatefulSet, Service, TLS Ingress, persistent document volume, KubeBlocks PostgreSQL cluster, database-init Job, and migration containers from one template.
- **Managed public HTTPS**: receive a Sealos domain and TLS certificate with body-size, header-buffer, timeout, and static-cache settings prepared for PDF signing workflows.
- **Persistent documents and metadata**: keep uploaded PDFs on the attached `/data` volume and users, envelopes, signatures, templates, and audit records in KubeBlocks PostgreSQL across Pod replacement.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVCs, Service, Ingress, Job, and KubeBlocks cluster from Sealos Canvas.
- **Pay-as-you-go capacity**: adjust CPU, memory, and persistent volumes through Sealos resource cards as document volume and signing traffic grow.
- **Security defaults**: run the application as a non-root user with dropped capabilities, protected first-run setup, generated session and seal secrets, and optional email delivery.
- **API, webhook, and embedded automation**: create administrator API keys from Settings to automate envelopes, receive signed webhooks, and embed signing pages in approved applications.
- **Canvas and AI operations**: use Sealos Canvas and the AI dialog to inspect resources, logs, storage, and database health from one workspace.

## Deployment Guide

1. Open the [SignuDoc template](https://sealos.io/products/app-store/signudoc) and click **Deploy Now**.
2. Enter a strong one-time `setup_token`. Optionally provide `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, `smtp_secure`, and `email_from`, or a `resend_api_key`; leave email inputs empty to complete deployment without email delivery. Keep the generated `app_name` and `app_host` values or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first image pull and KubeBlocks initialization can take longer. Open Canvas to monitor the StatefulSet, Pod, two PersistentVolumeClaims, Service, Ingress, KubeBlocks Cluster, `pg-init` Job, and `wait-for-database` and `migrate` init containers.
4. Wait for the SignuDoc Pod to report `1/1 Running` with zero restarts, the KubeBlocks PostgreSQL cluster to report `Running`, the `pg-init` Job to report `Completed`, and both claims to report `Bound`.
5. Open `https://<app-host>.<Sealos domain>` in a browser. A new installation redirects to `/setup`.
6. Enter the `setup_token`, an organization name, a support email address, the administrator name, email, and a password of 15 to 128 characters. Submit **Finish setup**.
7. If email delivery is required, configure SMTP or Resend and verify a sender address before sending envelopes. See **Access and First Login** for provider-specific checks.
8. Create a new envelope, upload a PDF, add signers, place signature and date fields, review the signing order, and save the draft or send it once email is configured.
9. Open **Documents** (`/dashboard`) to track drafts and sent envelopes, and **Templates** (`/templates`) to reuse saved field layouts.
10. Review resource usage, PVC consumption, PostgreSQL health, and Pod logs in Canvas before adding production users or large documents.

## Access and First Login

The public entry is `https://<app-host>.<Sealos domain>`. SignuDoc has no built-in default administrator password. The first account created at `/setup` becomes the administrator, and the page requires the `setup_token` value supplied at deployment time.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>`. The first visit redirects to `/setup`.
2. Enter `setup_token` in **Setup token**.
3. Enter an organization name, a support email address, the administrator's full name and email address, and a password containing 15 to 128 characters. The setup form also offers optional Resend sender-domain fields when a Resend key is available.
4. Click **Finish setup**. SignuDoc creates the organization and administrator, signs the administrator in, and opens `/settings#organization`.
5. Confirm the organization profile and email configuration status. If email is unset, the organization page reports `Email is not connected`.
6. After signing out, return to `/login` to sign in with the administrator email and password. After setup, `/setup` returns HTTP `307` to `/login`.

To enable email delivery:

- **SMTP**: supply `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, `smtp_secure`, and `email_from` in the deployment inputs, or add the corresponding `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_SECURE`, and `EMAIL_FROM` variables to the StatefulSet and restart the Pod. Port `587` uses STARTTLS; port `465` with `smtp_secure=true` uses implicit TLS. The sender domain must pass your mail provider's SPF, DKIM, and DMARC checks.
- **Resend**: set `resend_api_key` or add `RESEND_API_KEY` to the StatefulSet and restart the Pod. Configure and verify the sending domain in Resend, then set or confirm the sender address under **Settings > Organization**. When both Resend and SMTP are configured, Resend remains the active driver unless `EMAIL_DRIVER=smtp` is also set.

Live validation confirmed first-run setup with `setup_token`, automatic sign-in to `/settings#organization`, administrator sign-in at `/login`, organization and session persistence across Pod replacement, and an explicit send refusal when email was unconfigured.

To change the administrator password while signed in, open **Settings** and use the **Password** form. Password-reset email requires a working email provider and a verified sender address. If email is unavailable, keep the administrator credentials in a secure password manager and restore from a database backup when credentials are lost.

## Using SignuDoc

- **Prepare a draft**: open **New envelope** (`/envelopes/new`), enter a title, and upload a PDF up to 20 MB and 1,000 pages. Live validation uploaded a sample PDF and confirmed that the file was stored under `/data`.
- **Configure recipients**: add up to 25 signers in signing order, optionally place signers in the same step, add copy recipients, choose a signing deadline, and enable optional reminders. Individual signers can use no extra check, an emailed one-time code, or an access code that the sender supplies.
- **Place fields**: use the document editor to add signature, initials, date, name, text, checkbox, number, dropdown, radio-button, and Yes/No fields for each signer. Live validation placed signature and date fields for a signer and saved the draft.
- **Save and reuse templates**: from an envelope page, choose **Save as template** to keep the PDF, roles, fields, and signing order. Live validation saved a template, confirmed it on `/templates`, and verified that both the template and draft survived a Pod restart.
- **Send and sign**: after email is configured, send the envelope from the review page. SignuDoc emails the current signer, records consent, accepts typed or drawn signatures, and notifies the next signer when their turn begins. Once everyone signs, SignuDoc generates the sealed PDF and certificate of completion.
- **Dashboard and audit**: use `/dashboard` to filter drafts, sent, completed, declined, and voided envelopes. Each envelope keeps a timeline and audit trail, and administrators can export site audit history.
- **Verify finished files**: open `/verify` and drop a finished PDF or certificate to compare its fingerprint with the installation's records.
- **API and automation**: administrators create API keys under **Settings > API keys** for `/api/v1`, webhooks, and embedded signing. `GET /api/v1/openapi.json` publishes the endpoint schema, and `GET /api/v1/me` returns HTTP `401` without a valid key.
- **Security and governance**: configure two-step sign-in, session limits, SSO, allowed signup domains, retention, custom terms and privacy links, signer disclosure text, and optional Part 11 mode from **Settings**.

Live validation on the final template confirmed `/` redirecting to `/setup` on a fresh install and to `/login` after setup, `/verify` and `/api/v1/openapi.json` returning HTTP `200`, unauthenticated `/api/v1/me` returning HTTP `401`, a missing static asset returning HTTP `404`, 44 applied migrations, persisted files under `/data`, and clean application logs without repeated errors. Email delivery itself requires external SMTP or Resend credentials and a verified sender domain.

## Scaling

Keep the SignuDoc StatefulSet at one replica. The template uses local file storage on a single ReadWriteOnce volume at `/data` and single-instance database migrations, so additional application replicas would require shared document storage and coordinated migration behavior outside this template. Scale vertically by raising the container's CPU and memory limits from the StatefulSet resource card while keeping requests aligned with Sealos resource ladder values.

The tested profile is `200m/25Mi` requests and `2` CPU / `256Mi` limits. Lowering memory to `128Mi` caused an OOMKill during cold start, and lowering CPU to `1` caused `62.2%` cold-start CFS throttling. Monitor `kubectl top`, CFS throttling, memory events, and restart counts after increasing concurrent signers or PDF sizes.

Grow the `/data` claim when document volume exceeds 1Gi. The `openebs-backup` storage class must support the requested expansion or a new larger claim must be provisioned. Increase the KubeBlocks PostgreSQL data volume when users, envelopes, audit events, or signed copies grow. Back up both `/data` and PostgreSQL before resizing, upgrading, or restoring the application.

## Troubleshooting

### The Pod stays in Init, restarts, or reports OOMKilled

A `128Mi` memory limit caused an OOMKill after 7 seconds during cold start, and a `1` CPU limit produced high CFS throttling. Confirm the current usage, throttling, termination reason, and init-container status:

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> \
  -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
```

Set the main container to at least `2` CPU and `256Mi` memory using the tested Sealos ladder profile. `wait-for-database`, `migrate`, and `pg-init` each completed successfully at `500m` CPU and `128Mi` memory.

### `wait-for-database` or `migrate` does not finish

Check the KubeBlocks cluster phase, PostgreSQL Pod readiness, `pg-init` logs, and the generated credential Secret:

```bash
kubectl get cluster,pod,job,pvc -n <namespace> | grep <app-name>
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=200
kubectl get secret -n <namespace> <app-name>-pg-conn-credential
```

`pg-init` waits up to 180 two-second intervals for `pg_isready` and creates database `signudoc` idempotently. Once PostgreSQL reports `Running`, restart the StatefulSet Pod if the wait container has already exhausted its retry window. The `migrate` container is safe to rerun because `signudoc_migrations` records applied SQL files.

### Sending an envelope says email is not set up

The template starts successfully without an email provider. To enable invitations, configure either SMTP inputs or `RESEND_API_KEY`, restart the Pod, and reload **Settings > Organization**. For SMTP, confirm host, port, credentials, STARTTLS on port `587`, or implicit TLS on port `465` with `smtp_secure=true`. For Resend, verify the sending domain first and ensure the sender address is accepted. When both providers are set, add `EMAIL_DRIVER=smtp` to select SMTP.

```bash
kubectl get statefulset -n <namespace> <app-name> \
  -o jsonpath='{range .spec.template.spec.containers[0].env[*]}{.name}={.value}{"\n"}{end}' | grep -E 'SMTP|RESEND|EMAIL'
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'smtp|resend|email'
```

### `/setup` redirects to `/login`

The installation has already been claimed. SignuDoc intentionally limits `/setup` to the first administrator creation, and changing `setup_token` does not reopen it. Use `/login` with the administrator account created during setup. If the administrator credentials are lost, restore the PostgreSQL and `/data` volumes from backup or deploy a fresh instance with a new `setup_token`.

### A PDF upload fails or returns HTTP 413

SignuDoc accepts PDF files up to 20 MB and 1,000 pages, while the Ingress allows request bodies up to `32m` and allows 300 seconds for upstream operations. Confirm the Pod is Ready and the Service endpoints are populated:

```bash
kubectl get pod,svc,endpoints,ingress -n <namespace> | grep <app-name>
kubectl describe ingress -n <namespace> <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'pdf|upload|413|error'
```

Reduce or split oversized PDFs before changing proxy limits. Raise the Ingress `proxy-body-size` annotation only when memory and upload requirements have been reviewed.

### Drafts, templates, or uploaded files disappear after redeployment

Confirm that the `vn-data` claim and KubeBlocks PostgreSQL data claim remain Bound and attached to the new Pod:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data
```

Deleting the Instance or namespace removes the claims. Back up `/data` and PostgreSQL before upgrades or namespace changes, and restore both together to keep database metadata aligned with stored PDFs.

### Application logs or database connectivity need review

Inspect recent logs from every container and query the migration table to confirm database state:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c migrate --tail=100
kubectl logs -n <namespace> <app-name>-pg-postgresql-0 -c postgresql --tail=100
```

The application emits structured JSON audit events for setup, sign-ins, and envelope actions. Check for `error`, `fatal`, connection failures, and repeated restart events alongside the audit entries.

### Getting Help

- [SignuDoc self-hosting guide](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/self-hosting.md)
- [SignuDoc API documentation](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/docs/api.md)
- [SignuDoc GitHub issues](https://github.com/NYLLON-SOFTWARE/SignuDoc/issues)
- [SignuDoc releases](https://github.com/NYLLON-SOFTWARE/SignuDoc/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

SignuDoc is licensed under the [MIT License](https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/0a5a508942494474f2541c979c8d3f83061779e5/LICENSE). Review the upstream license, notices, and compliance documentation before modifying or redistributing the application.
