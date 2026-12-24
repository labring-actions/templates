# Deploy and Host Password Pusher on Sealos

Password Pusher is an open-source application for sharing passwords, text, files, and URLs through encrypted links that expire after a set number of views or a period of time. This Sealos template runs Password Pusher 2.18.2 as a single StatefulSet with SQLite, background jobs, a persistent upload volume, a generated administrator account, and a public HTTPS endpoint.

![Password Pusher secure self-destructing links](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/passwordpusher/website-screenshot.webp)

## About Hosting Password Pusher

Password Pusher encrypts sensitive payloads at rest with AES-256-GCM. A sender creates a push, chooses view and time limits, optionally adds a passphrase, and shares the resulting link. The recipient opens the link, receives the payload, and later visits see the expired page once the configured limit is reached.

This template runs the official `pglombardo/pwpush` image with the Rails application, the built-in Thruster HTTP proxy, Solid Queue background processing, and local file storage in one Pod. State lives on a 1Gi ReadWriteOnce volume at `/opt/PasswordPusher/storage`, which holds the SQLite database and uploaded files.

The deployment supports anonymous pushes, authenticated file pushes, URL pushes, QR pushes, optional passphrases, time-based and view-based expiry, an administration dashboard, and API v2 tokens. The administrator account is created during the first boot from the `admin_email` and `admin_password` inputs.

## Common Use Cases

- **Credential Handoff**: Send a database password, API key, or account credential without leaving it in chat or email history.
- **Secure File Delivery**: Share configuration files, certificates, or documents with a fixed expiry and download limit.
- **Client Onboarding**: Give a temporary link to a new employee, contractor, or customer and revoke access through automatic expiry.
- **Support Workflows**: Transfer a recovery code or temporary secret while keeping an audit trail of access.
- **Internal Team Sharing**: Run a private instance for teams that need a consistent policy for secret exchange.
- **Automated Delivery**: Create and track pushes through API v2 from CI jobs, scripts, and internal tools.

## Dependencies for Password Pusher Hosting

This deployment needs a Sealos workspace with at least 1Gi of memory, 1Gi of persistent storage, and network access to Docker Hub for the pinned image. The Ingress, TLS certificate, public hostname, Service, and App entry are created by the template.

SQLite and local file storage are included in the StatefulSet. The application is self-contained for core push, file, passphrase, expiry, administration, and API workflows. SMTP settings are optional and are configured at the upstream application level when password-reset emails or notification delivery are required.

### Deployment Dependencies

- [Password Pusher official site](https://pwpush.com/) - Product overview, hosted service, and feature summary
- [Password Pusher installation guide](https://docs.pwpush.com/docs/installation/) - Official Docker and self-hosting instructions
- [Password Pusher documentation](https://docs.pwpush.com/) - Configuration, security, administration, and API guides
- [Password Pusher repository](https://github.com/pglombardo/PasswordPusher) - Source code, releases, and issue tracker
- [Password Pusher container image](https://hub.docker.com/r/pglombardo/pwpush) - Official Docker Hub image used by this template
- [Kubernetes deployment guide](https://docs.pwpush.com/docs/self-hosted-kubernetes/) - Upstream Kubernetes, Helm, and Service port guidance
- [Application encryption guide](https://docs.pwpush.com/docs/application-encryption/) - `PWPUSH_MASTER_KEY`, `SECRET_KEY_BASE`, and key rotation guidance
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **Password Pusher StatefulSet**: One replica running the pinned `pglombardo/pwpush` image with Thruster on port `5100`, Puma on port `5101`, the Rails web application, and the Solid Queue background worker.
- **`bootstrap-admin` init container**: Runs `bin/rails db:prepare`, then creates a confirmed administrator only while the user table is empty. Re-running the Pod keeps the existing account.
- **Persistent data volume**: A 1Gi ReadWriteOnce volume mounted at `/opt/PasswordPusher/storage` for the SQLite database, uploaded files, and other application state.
- **Service**: A ClusterIP Service on port `80` forwarding to the Thruster listener on container port `5100`.
- **Ingress**: A root-path HTTPS Ingress for the generated host with a `32m` request-body limit, 300-second proxy timeouts, large-header buffers, and static-asset caching.
- **App entry**: A Sealos desktop link to the generated Password Pusher URL.
- **Generated cryptographic secrets**: `SECRET_KEY_BASE` is a 64-character random value; `PWPUSH_MASTER_KEY` is a 64-character hexadecimal value generated from template defaults.
- **Input-driven administrator identity**: `admin_email` and `admin_password` initialize the first administrator account.

**Configuration:**

- **Application image**: `docker.io/pglombardo/pwpush@sha256:0d02fb48d2a7a1876b6787b16abc91440619e3de36b53f3c87fed88afdda0f3a`, running Password Pusher `2.18.2`
- **Ports**: Thruster listens on `5100`, Puma listens on `5101`, the Service publishes `80`, and the Ingress terminates HTTPS for the generated host
- **Public URL settings**: `PWP__HOST_DOMAIN`, `PWP__OVERRIDE_BASE_URL`, and `PWP__ALLOWED_HOSTS` use the generated Sealos host; `PWP__HOST_PROTOCOL=https` and `PWP__SECURE_COOKIES=true`
- **Persistence**: `PWP__FILES__STORAGE=local` stores uploaded files below `/opt/PasswordPusher/storage`; the SQLite database uses the same 1Gi volume
- **Push features**: `PWP__ALLOW_ANONYMOUS=true`, `PWP__ENABLE_URL_PUSHES=true`, `PWP__ENABLE_FILE_PUSHES=true`, and `PWP__ENABLE_QR_PUSHES=true`
- **Administrator inputs**: `admin_email` defaults to `admin@example.com`; `admin_password` is required and accepts passwords of at least 10 characters
- **First boot**: The init container prepares the database and creates the administrator when no user exists; the account is confirmed and marked as an administrator
- **Health checks**: Startup, readiness, and liveness probes call `/up` on port `5100` with the generated public host in the `Host` header so Rails host authorization accepts the request
- **Timezone and logging**: `TZ=Asia/Shanghai`, `PWP__LOG_TO_STDOUT=true`, and update checks are disabled with `PWP__CHECK_FOR_UPDATES=false`
- **Runtime security**: UID/GID `1000`, `runAsNonRoot`, `fsGroup: 1000`, `OnRootMismatch`, privilege escalation disabled, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Ingress request limit**: `nginx.ingress.kubernetes.io/proxy-body-size: 32m`; raise it when file pushes require larger request bodies

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Password Pusher | 100m | 1 | 102Mi | 1024Mi | 1Gi data |
| bootstrap-admin | 100m | 1 | 102Mi | 1024Mi | 1Gi shared |

The final instance reached Ready with zero restarts and passed anonymous text, authenticated file, passphrase, view-expiry, time-expiry, API-token, and Pod-replacement checks. A 53-second run of 48 requests at about 0.9 requests per second returned HTTP 200 for every request; memory stayed at 412-413Mi, while earlier functional bursts reached about 176m CPU.

## Why Deploy Password Pusher on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Password Pusher on Sealos gives you:

- **One-Click Private Sharing**: Create the application, SQLite storage, Service, HTTPS endpoint, and App entry from one template.
- **Automatic HTTPS**: Publish encrypted sharing links through a managed domain and TLS certificate.
- **Persistent Secrets State**: Keep user accounts, pushes, audit records, and uploaded files across Pod replacement.
- **Generated Encryption Keys**: Run with unique session and payload-encryption keys from the first boot.
- **Resource Visibility**: Inspect Pods, logs, events, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Scaling**: Adjust CPU, memory, and persistent storage as usage and file volume grow.

## Deployment Guide

1. Open the [Password Pusher template](https://sealos.io/products/app-store/passwordpusher) and click **Deploy Now**.
2. Enter the administrator email and a password of at least 10 characters, review the generated application name and public host, then deploy.
3. Wait for the StatefulSet to become ready, typically in 2-3 minutes while the image pulls and the database initializes.
4. Open the generated URL, select **Log In**, and sign in at `/users/sign_in` with the configured administrator email and password.
5. Open `/admin` to confirm that the account has the Administration Center.
6. Select **Pushes → New** or open `/p/new`, enter a secret, set view and time limits, and optionally add a passphrase.
7. Create the push, copy the generated link, and open it in a private browser window to confirm the payload and expiry behavior.
8. Sign in again and use the file push form for an authenticated file upload and download test.

### Login and Access

The administrator account is seeded from `admin_email` and `admin_password` during the first boot. The password must contain at least 10 characters. The init container applies these inputs only while the database has no users, so changing the template inputs later leaves the existing account and password intact.

Sign in at `https://<generated-host>/users/sign_in`, then open `https://<generated-host>/admin`. Access to `/admin` provides direct database administration over users, pushes, jobs, and application settings, so keep the administrator credential in a password manager and limit access to trusted operators.

Outbound SMTP remains an optional upstream configuration; the seeded administrator password provides first access. For recovery, follow the upstream Administration Dashboard console commands to create or promote an administrator, then establish a new password through your organization's console procedure. A deployment with a new persistent volume creates a new administrator from the inputs.

### Anonymous and Authenticated Pushes

Open `/p/new` to create a text or password push without an account. The form accepts the payload, expiration by views, expiration by time, and an optional passphrase. The generated link shows the payload on the first allowed access and the expired page after the configured view count is consumed.

Sign in before creating a file push when the payload includes attachments. File pushes support multiple attachments and use the persistent volume for local storage. Each download link remains valid while the push is active, and the same expiry rules remove access after the configured limit.

### API v2 and Audit Access

Create an API token from the signed-in account settings, then send it as a Bearer token. The template was verified with the version, active-push, create, and audit endpoints:

```bash
curl https://<generated-host>/api/v2/version
curl -H "Authorization: Bearer <api-token>" https://<generated-host>/api/v2/pushes/active.json
```

API-created pushes use the same time and view limits as the browser forms. Audit endpoints expose the recorded views for a push token, and the administrator dashboard provides broader database visibility.

### Storage and Backups

The 1Gi volume at `/opt/PasswordPusher/storage` contains the SQLite database and local uploads. Back up the complete volume before upgrades, key rotation, or storage changes. For a consistent backup, stop the StatefulSet while copying the volume, or use a storage snapshot that captures the database and attachments together.

`PWPUSH_MASTER_KEY` encrypts push payloads. Preserve the generated key with the data volume and keep the same value across restarts and restores. Restoring a database with a different master key leaves existing encrypted payloads unreadable.

## Scaling

Run one Password Pusher replica with this template. SQLite provides a single local writer, and uploaded files live on one ReadWriteOnce volume, so multiple replicas would create inconsistent state. The supported scaling path is vertical: raise CPU and memory limits when concurrent users, API traffic, file uploads, or background jobs increase.

Increase the persistent volume from the Sealos application resource view when attachments or database growth approach the 1Gi limit. Keep the volume bound for the deployment lifetime; deleting the instance also deletes the PVC and all users, pushes, audit history, and files.

For horizontal scaling, replace SQLite with PostgreSQL, move file storage to a shared S3-compatible backend, and use a custom multi-replica deployment with all replicas sharing the same `PWPUSH_MASTER_KEY` and `SECRET_KEY_BASE`.

## Troubleshooting

### Push creation returns HTTP 500 with a master-key error

The log shows `Lockbox::Error: Master key must be 32 bytes (64 hex digits)` when `PWPUSH_MASTER_KEY` fails the 64-hexadecimal-character contract. Keep the generated template value or supply exactly 64 hexadecimal characters. Changing the key after data exists makes earlier payloads unreadable.

### The seeded administrator cannot sign in

Use the exact `admin_email` and `admin_password` supplied at deployment time. The inputs seed an empty database only; template changes leave the existing account and password in place. Confirm the email at `/users/sign_in`, and use the [upstream Administration Dashboard guide](https://docs.pwpush.com/docs/admin-dashboard/) for console commands that create or promote an administrator.

### The Pod is unready after changing the public host

The Rails host allowlist and the HTTP probes share the generated public hostname. When changing `app_host`, update `PWP__HOST_DOMAIN`, `PWP__OVERRIDE_BASE_URL`, `PWP__ALLOWED_HOSTS`, the probe `Host` header, and the Ingress host together. A host mismatch produces a failed `/up` probe or a host-authorization response.

### A large file push fails

The Ingress accepts request bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` for larger uploads and confirm that the 1Gi volume has enough free space. Very large uploads also benefit from longer Thruster read and write timeouts.

### Automation receives HTTP 429

Password Pusher applies request-rate protection. Bursts from one automation client can receive HTTP 429 before the application handles the request. Reduce the request rate, add retries with backoff, or tune the upstream Rack::Attack configuration when the deployment has a controlled client workload.

### The Pod cannot write to the data volume

The container runs as UID/GID `1000`, and the volume uses `fsGroup: 1000` with `OnRootMismatch`. Check that the PVC is `Bound`, then remove any manual ownership or permission override that blocks writes below `/opt/PasswordPusher/storage`.

### The Pod is OOM-killed during heavy use

File uploads, background jobs, and Rails requests share the 1Gi memory limit. Raise the memory limit from the resource card and keep one replica. Persistent memory pressure with a healthy volume points to a larger vertical resource tier.

### Getting Help

- [Password Pusher installation documentation](https://docs.pwpush.com/docs/installation/)
- [Password Pusher Administration Dashboard](https://docs.pwpush.com/docs/admin-dashboard/)
- [Password Pusher API v2 documentation](https://docs.pwpush.com/docs/api-v2/)
- [Password Pusher GitHub Issues](https://github.com/pglombardo/PasswordPusher/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Password Pusher is released under the [Apache License 2.0](https://github.com/pglombardo/PasswordPusher/blob/master/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
