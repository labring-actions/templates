# Deploy and Host openGym on Sealos

openGym is a self-hosted gym and body-weight tracker with a 5,600+ exercise library, guided workouts, muscle recovery maps, progress statistics, data imports, and passkey or password sign-in. This Sealos template runs openGym 1.4.6 as a two-container StatefulSet with a 1Gi persistent data volume and a public HTTPS address.

![openGym website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opengym/website-screenshot.webp)

## About Hosting openGym

openGym keeps every profile's routines, workout history, body weight, custom exercises, and settings in a data directory owned by your Sealos workspace. The web container serves the React app and proxies `/api` requests to the API container inside the same Pod, so the browser uses one public origin for the UI, sync API, passkeys, uploads, and push subscriptions.

This template runs one StatefulSet with two containers: the API on port `3000` and the nginx web container on port `8080`. A 1Gi ReadWriteOnce volume mounts at `/data`, a ClusterIP Service publishes port `80` to the web container, and a Sealos Ingress provides the generated HTTPS hostname. The deployment form uses generated defaults throughout.

The first profile created on the instance becomes its administrator. Registration is open, guest mode is disabled, password sign-in is enabled alongside passkeys, and sessions last 90 days. The admin dashboard covers user counts, active accounts, invite codes, account disabling, audit events, and optional AI Coach setup.

## Common Use Cases

- **Personal training log**: Plan a weekly routine or rotation, run guided sessions, and track sets, reps, weight, RPE, and personal records.
- **Home gym management**: Keep separate equipment profiles for plates, dumbbells, bars, and machine stacks across gyms.
- **Progress review**: Follow estimated 1RM curves, muscle recovery maps, streak badges, levels, and a 12-month activity heatmap.
- **Data migration**: Import history from FitNotes, Strong, Hevy, Liftosaur, StrongLifts, Fitbod, JEFIT, Strava, and Apple Health.
- **Household or team use**: Give each person an isolated profile with passkey or password access on one shared instance.
- **Private fitness data**: Keep workout history, body measurements, and custom exercise media inside your own workspace.

## Dependencies for openGym Hosting

This deployment needs a Sealos workspace that can schedule about 640Mi of container memory limits and 1Gi of persistent storage. The cluster pulls both images from `ghcr.io`. openGym keeps all state in local JSON files and the `/data` volume; the template creates the StatefulSet, data volume, Service, HTTPS Ingress, TLS certificate, public hostname, and Sealos App entry.

For phone apps and passkeys, keep the public host on HTTPS and retain the same hostname. Passkeys are bound to the exact `RP_ID`, so a later hostname change requires registering new passkeys.

### Deployment Dependencies

- [openGym official site](https://opengym.ch) - Product overview, live demo, feature tour, and download links
- [Self-hosting guide](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING.md) - Docker Compose, HTTPS, passkeys, users, backups, and operations
- [Kubernetes guide](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING_KUBERNETES.md) - Container topology, health checks, and cluster deployment notes
- [Environment reference](https://github.com/DuarteSantos8/openGym/blob/main/.env.example) - Runtime variables for WebAuthn, users, language, audit, and optional integrations
- [Data import guide](https://github.com/DuarteSantos8/openGym/blob/main/docs/DATA_IMPORTS.md) - Supported exports from FitNotes, Strong, Hevy, Liftosaur, Strava, Apple Health, and other apps
- [AI Coach guide](https://github.com/DuarteSantos8/openGym/blob/main/docs/AI_COACH.md) - Optional provider setup and the MCP route
- [FAQ](https://github.com/DuarteSantos8/openGym/blob/main/docs/FAQ.md) - Common passkey, sync, and hosting questions
- [GitHub repository](https://github.com/DuarteSantos8/openGym) - Source code, releases, issue tracker, and changelog
- [API image](https://github.com/DuarteSantos8/openGym/pkgs/container/opengym-api) - Published `ghcr.io/duartesantos8/opengym-api` images
- [Web image](https://github.com/DuarteSantos8/openGym/pkgs/container/opengym-web) - Published `ghcr.io/duartesantos8/opengym-web` images
- [Sealos App Store](https://sealos.io/products/app-store/opengym) - One-click deployment entry

## Implementation Details

**Architecture Components:**

- **openGym API container**: `ghcr.io/duartesantos8/opengym-api:1.4.6` listens on port `3000` and handles profiles, passkeys, sessions, sync, uploads, push subscriptions, admin operations, and optional Coach jobs.
- **openGym web container**: `ghcr.io/duartesantos8/opengym-web:1.4.6` runs nginx on port `8080`, serves the built React app and bundled exercise media, and proxies `/api` to `127.0.0.1:3000`.
- **Persistent data volume**: A 1Gi ReadWriteOnce volume at `/data` stores `db.json`, `db.json.bak`, `secret`, per-profile `state-<uid>.json` files, `vapid.json`, `audit.log`, `uploads/`, and `shared/` when those features are used.
- **Service**: A ClusterIP Service on port `80` forwards to the web container's named `web` port `8080`.
- **Ingress**: A root-path HTTPS Ingress for the generated Sealos host with a `32m` request-body limit, 64KiB request and proxy buffers, 300-second read and send timeouts, and 30-day caching for static images, scripts, and styles.
- **App entry**: A Sealos desktop link to the generated openGym sign-in page.
- **Account model**: The first profile on an empty instance receives administrator access; each profile keeps isolated workout data, and the admin dashboard exposes user counts, active users, invite codes, and audit events.
- **Authentication**: Passkeys use the generated hostname as `RP_ID`; password sign-in serves browsers without WebAuthn and supports account recovery through an admin-issued one-time code.
- **Optional AI Coach**: Admins can enable the Coach with an Anthropic, OpenAI, Gemini, or compatible API key, or a local Ollama model.

**Configuration:**

- **Images**: `ghcr.io/duartesantos8/opengym-api:1.4.6` and `ghcr.io/duartesantos8/opengym-web:1.4.6`
- **Ports**: API `3000`, web `8080`, Service `80`, and a public HTTPS Ingress on port `443`
- **Public URL and WebAuthn**: `RP_ID` and `ORIGIN` are generated from the deployment hostname; `RP_NAME=openGym`
- **Registration**: `FIRST_USER_ADMIN=1`, `INVITE_ONLY=0`, and `ALLOW_GUEST=0`; the first profile becomes admin and later profiles use the public sign-up page
- **Password login**: `PASSWORD_LOGIN=1` adds name-and-password sign-in and the Password row under Settings → Account
- **Sessions and audit**: `SESSION_DAYS=90`, `AUDIT_LOG=1`, and `AUDIT_IP=off`, so the log records events without client IP addresses
- **Language**: `DEFAULT_LANG=en` sets the sign-in screen and unset profiles to English; each profile can choose another language
- **Persistence**: A 1Gi ReadWriteOnce volume at `/data`; keep the whole directory together because `secret` protects encrypted settings and signs sessions
- **Uploads**: The Ingress accepts bodies up to `32m`; nginx allows `5m` for JSON sync calls and `32m` for `/api/media/` photo, GIF, and video uploads
- **Health checks**: API startup, readiness, and liveness probes call `/api/health`; web probes call `/`
- **Runtime security**: API UID/GID `1000`, web UID/GID `101`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, dropped capabilities, disabled privilege escalation, no service-account token, and the `RuntimeDefault` seccomp profile
- **Deployment inputs**: The template supplies generated defaults for the application name and host, so the deployment form requires no hand-entered values

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| openGym API | 50m | 500m | 51Mi | 512Mi | 1Gi shared data |
| openGym web | 50m | 200m | 12Mi | 128Mi | Shared data volume |

A fresh instance reached `2/2 Ready` with zero restarts, created the first administrator, loaded the `No equipment` starter plan, completed a three-set Push-Up workout, and showed one workout in Stats. After a Pod replacement, `/api/health` returned `{"ok":true,"users":1,"writable":true}` and the workout count remained `1`. The replaced Pod measured about `1m` CPU and `37Mi` memory in the API container, and about `1m` CPU and `24Mi` memory in the web container.

## Why Deploy openGym on Sealos?

Sealos turns the openGym containers, volume, Service, Ingress, TLS certificate, and public hostname into a single deployable application. The workspace provides Kubernetes scheduling, Pod replacement, resource visibility in Canvas, pay-as-you-go CPU and memory, and persistent storage that survives Pod and node changes. The App Store entry delivers the template in one click, and the generated HTTPS address satisfies the WebAuthn requirement for passkeys and phone app pairing.

## Deployment Guide

1. Open the [openGym template](https://sealos.io/products/app-store/opengym) and click **Deploy Now**.
2. Keep the generated application name and public host, or replace them with your own values. The template supplies defaults for every field.
3. Review the resource quota and submit the deployment. Wait for the StatefulSet to become ready, typically in 2-3 minutes.
4. Open the generated HTTPS URL and create your profile before sharing the address. This first profile becomes the administrator.
5. Create the profile with a passkey for the default WebAuthn flow, or choose the password option in **Create new profile** when the browser cannot use passkeys.
6. Open **Plan**, load a starter plan such as `No equipment`, or create a weekly routine or rotation.
7. Open **Start**, run a session, and enter the weight, reps, RPE, or time for each set.
8. Open **Stats** to confirm the workout count, activity heatmap, streak, and level progress.

### Signing In and User Management

The public URL opens the openGym sign-in screen. The first profile created on a new instance receives the administrator role automatically. Registration is open, so create your own account before sharing the link; later visitors can create isolated profiles with a passkey or a password.

The administrator opens **Settings → Account → Admin dashboard** to review users, active sessions, invite codes, disabled accounts, and the activity log. The dashboard also hosts the optional AI Coach setup and one-time password reset codes. A user who forgets a password can redeem an admin-issued reset code on the sign-in screen.

Passkeys are bound to the generated hostname and require HTTPS. Use the same public host for the lifetime of the instance; a hostname change requires every user to register a new passkey.

### Using openGym

- **Plan**: load a starter plan, build routines by weekday, or switch to a rotation that advances through sessions in order.
- **Start**: run a guided workout with prefilled weights, rest timers, set notes, supersets, warm-ups, drop sets, and per-side reps.
- **Exercises**: browse more than 5,600 exercises with animations, filter by muscle or available equipment, and add custom exercises with your own media.
- **Stats**: review workout totals, streak badges, level progress, estimated 1RM curves, structural balance, recovery maps, and the 12-month heatmap.
- **Settings → Data & backup**: import history from another app, import from Hevy with an API key, export a full backup, or share an individual plan file.
- **Admin dashboard**: manage users, disable accounts, create invite codes, inspect audit events, and configure the Coach.

### Data, Backup, and Restore

All server state lives under `/data`. A complete backup copies the whole directory: `db.json` holds users, passkeys, invites, and push subscriptions; `state-<uid>.json` holds each profile's routines, workouts, and settings; `uploads/` holds custom exercise media; `secret` protects encrypted settings and signs sessions; `vapid.json` holds the generated push keys; and `audit.log` holds the activity log.

Keep `secret` together with the JSON files. A restore that replaces `db.json` and `state-*.json` with their original `secret` preserves sessions, encrypted Coach or integration settings, and passkey records. Restoring the data into a fresh volume and restarting the Pod is the supported recovery path.

## Scaling

Run one openGym replica with this template. The application keeps state in JSON files on a ReadWriteOnce volume, and additional replicas would serve separate copies of that state. Vertical scaling is the supported path: raise the API container CPU or memory limit in the Instance or the Sealos application resource view when concurrent users, imports, or Coach jobs increase load, and raise the web container limit when static asset traffic or uploads grow.

The default 1Gi volume fits a household or small team with workout history and typical custom media. Increase the volume request when `uploads/` grows, and back up `/data` before expanding storage or moving the instance. For a larger multi-user deployment, keep one API writer and scale CPU, memory, and storage around that single StatefulSet.

## Troubleshooting

### Passkey registration or sign-in fails

Confirm that the browser address is the exact HTTPS hostname stored in `RP_ID` and `ORIGIN`. Passkeys are bound to that hostname, so opening the instance through another domain, a Pod IP, or plain HTTP prevents the WebAuthn prompt. Sign in with the profile password, then add a new passkey from **Settings → Account → Passkeys**.

### The page returns 502 or the web container restarts

The web image runs as UID `101` and uses `NGINX_PORT=8080` because a non-root process cannot bind port `80`. Keep the Service `targetPort` on the named `web` port and check `kubectl logs <pod> -c web` for nginx errors. A custom image that changes the listen port needs matching container, probe, and Service ports.

### The first account has no Admin dashboard

`FIRST_USER_ADMIN=1` applies only when the instance has zero profiles at registration time. If another profile registered first, copy the intended account ID from **Settings → Account → Account ID**, add it to `ADMIN_UIDS`, and restart the Pod so the new environment takes effect. The flag is also stored as `"admin": true` in `/data/db.json`.

### Uploads return 413

The Ingress accepts `32m` bodies, and nginx applies `32m` to `/api/media/` while JSON sync calls stay at `5m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` and `MEDIA_UPLOAD_MAX` together, and confirm that the API Pod can write to `/data/uploads`. Large video attachments also need enough free space on the 1Gi volume.

### The Pod reports a writable-data error

Check that the PVC is bound and that `fsGroup: 1000` can write `/data`. The API runs as UID/GID `1000` and creates `db.json`, `state-*.json`, `secret`, and `vapid.json` on first boot. A volume prepared for another UID can require an ownership reset before the health check reports `"writable":true`.

### Login sessions disappear after a restore

Restore the original `secret` file with `db.json` and the per-profile state files. A different `secret` invalidates signed sessions and makes encrypted Coach or integration settings unreadable. Restart the Pod after the restore and sign in again with a passkey or password.

### Getting Help

- [openGym self-hosting guide](https://github.com/DuarteSantos8/openGym/blob/main/docs/SELF_HOSTING.md)
- [openGym FAQ](https://github.com/DuarteSantos8/openGym/blob/main/docs/FAQ.md)
- [openGym GitHub issues](https://github.com/DuarteSantos8/openGym/issues)

## License

openGym's own code is licensed under the [GNU Affero General Public License v3.0](https://github.com/DuarteSantos8/openGym/blob/main/LICENSE). The bundled exercise stills and animations come from Gym visual under a separate license and are excluded from the AGPL; see the [NOTICE](https://github.com/DuarteSantos8/openGym/blob/main/NOTICE.md) for details.
