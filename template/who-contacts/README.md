# Deploy and Host Who Contacts on Sealos

Who Contacts is a stateless CardDAV (`vCard` v3 and v4) web client for browsing, editing, importing, and exporting contacts stored on Radicale, Baikal, Nextcloud, or other CardDAV servers. This Sealos template deploys the digest-pinned `ghcr.io/h-quer/who_contacts` image as a single-replica stateless Deployment behind HTTPS with zero database or volume requirements.

![Who Contacts web interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/who-contacts/website-screenshot.webp)

## About Hosting Who Contacts

Who Contacts fills the gap for a clean browser-based CardDAV interface. While CalDAV has modern web clients, many self-hosters still rely on mobile or desktop clients for contact management. Who Contacts runs purely as a stateless Express + React proxy that encrypts session credentials in memory using an ephemeral AES-256-GCM key and forwards vCard operations directly to your configured CardDAV server.

This template pins `ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20` on Node 20 and exposes port `3000` through a ClusterIP Service and Sealos TLS Ingress. An optional `carddav_url` input pre-fills the target CardDAV server address on the login form. Because the app is completely stateless, it needs no PVC or external database.

Live validation on 2026-12-24 in Sealos namespace `ns-pt2kqczm` confirmed clean startup (`Server running on http://localhost:3000`), HTTP `200` on `/`, rendering of the full web shell and **Sign In** dialog in the browser, and zero CFS throttling at the tuned `2` CPU / `128Mi` profile (`37.7MiB` memory, zero OOM kills, zero restarts). Because validation used no live external CardDAV account, post-login contact sync was not exercised.

## Common Use Cases

- **Web UI for Radicale or Baikal**: Give users a modern browser UI to inspect and edit CardDAV address books without desktop software.
- **vCard import and export**: Bulk import `.vcf` files or export backups straight from the browser.
- **Stateless multi-server portal**: Let team members sign in against their own CardDAV server URL with zero server-side contact persistence.
- **Companion to CalDAV web apps**: Pair alongside AgenDAV, Nextcloud, or Baikal for complete web-based PIM access.

## Dependencies for Who Contacts Hosting

- A Sealos namespace supporting one single-replica Deployment, one ClusterIP Service, and one TLS Ingress.
- An external CardDAV server (such as Radicale, Baikal, Nextcloud, or iCloud CardDAV) reachable over HTTPS, along with a valid CardDAV username and password.
- A modern desktop or mobile browser.

### Deployment Dependencies

- [Who Contacts GitHub repository](https://github.com/h-quer/Who_Contacts) — Source code, screenshots, CardDAV compatibility notes, and issue tracker.
- [Official docker-compose.yml](https://github.com/h-quer/Who_Contacts/blob/main/docker-compose.yml) — Upstream port (`3000`), `CARDDAV_URL`, `COLOR_SCHEME`, and stateless contract.
- [GPL-3.0 license](https://github.com/h-quer/Who_Contacts/blob/main/LICENSE) — Upstream open-source license.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, storage, and networking guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/who-contacts`)**: Declares title, repository URL, author `h-quer`, bilingual descriptions and README links, `512x512` PNG icon, UI screenshot, `tool` category, generated `app_name` and `app_host`, and optional `carddav_url` input.
- **Deployment (`${{ defaults.app_name }}`)**: Single stateless replica (`minReplicas: "1"`, `maxReplicas: "1"`, `revisionHistoryLimit: 1`, `automountServiceAccountToken: false`).
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20` on port `3000`.
- **ClusterIP Service & TLS Ingress (`${{ defaults.app_name }}`)**: Maps Service port `80` to container port `3000` and publishes `https://<app-host>.<Sealos domain>` with managed TLS and `32m` body limits.
- **App entry (`${{ defaults.app_name }}`)**: Opens `https://<app-host>.<Sealos domain>` from the Sealos desktop.

**Configuration:**

- **Image and tag**: `ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20` with `imagePullPolicy: IfNotPresent`.
- **Ports and routes**: Container port `3000` forwarded from Service port `80` and TLS Ingress `/`. HTTP `GET /` returns `200`.
- **Optional input**: `carddav_url` (`CARDDAV_URL`, default `''`). Sets the default CardDAV server endpoint shown on the sign-in flow.
- **Environment variables**: `NODE_ENV=production`, `PORT=3000`, `COLOR_SCHEME=system`.
- **Persistence and probes**: Fully stateless (no PVC). Startup, readiness, and liveness probes call `GET /` on port `http` (`3000`).
- **First-boot behavior**: Generates an ephemeral in-memory AES-256-GCM key for encrypting session cookies and immediately serves the web UI and sign-in modal.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | --- |
| Who Contacts main container (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | Stateless (no PVC) |

Live tuning on 2026-12-24 in `ns-pt2kqczm` showed `200m / 256Mi` throttled `62/110` periods (`56.4%`). Raising CPU to `2` with `128Mi` memory (`200m / 12Mi` requests) delivered `0/39` throttled periods, `37.7MiB` memory usage, zero OOM kills, and zero restarts.

## Why Deploy Who Contacts on Sealos?

- **One-click deployment**: Launch the stateless Deployment, Service, TLS Ingress, and App card in one click.
- **Kubernetes foundation**: Inspect Pods, Deployments, logs, and events natively in Canvas or via `kubectl`.
- **Pay-as-you-go resources**: Minimal `200m / 12Mi` requests with verified `2` CPU / `128Mi` limits.
- **Zero-persistence privacy**: Contact data remains strictly on your external CardDAV server.
- **Public HTTPS**: Sealos manages TLS certificates automatically for safe credential entry.
- **Canvas operations**: Update `CARDDAV_URL` or restart the Deployment visually.
- **Sealos AI dialog**: Troubleshoot logs, events, and connectivity from the built-in assistant.
- **Resource cards**: Adjust CPU and memory limits directly in the console.

## Deployment Guide

1. Open the [Who Contacts template](https://sealos.io/products/app-store/who-contacts) and click **Deploy Now**.
2. Keep or customize `app_name` and `app_host`. Optionally enter `carddav_url` (for example `https://dav.example.com`). Deployment typically completes in 2-3 minutes.
3. Open Canvas and verify the Deployment is `1/1 Ready` with zero restarts and the Ingress is active.
4. Confirm the public endpoint returns HTTP `200`:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "https://<app-host>.<Sealos domain>/"
```

5. Open `https://<app-host>.<Sealos domain>/` and sign in with your CardDAV server username and password.
6. Remove the test Instance when finished.

## Login and Access

- **Entry URL**: `https://<app-host>.<Sealos domain>/`.
- **Credential source**: Who Contacts stores zero local accounts and ships no default password. Authenticate with your existing CardDAV server username and password against `CARDDAV_URL`.
- **First-login steps**: Open the URL, enter your CardDAV username and password (plus optional 90-day remember toggle), and click **Sign In**.
- **Password recovery**: Reset credentials directly on your upstream CardDAV server (Radicale, Baikal, Nextcloud, etc.). Restarting the Pod regenerates the in-memory session key and signs out active browser sessions.

## Scaling

Who Contacts is completely stateless and defaults to `1` replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). Keep `1` replica because session cookies are encrypted with a per-process random in-memory key (`crypto.randomBytes(32)`), so multiple replicas without sticky sessions invalidate logins across Pods.

Adjust CPU and memory in Canvas on the Deployment resource card. The validated baseline is `200m / 12Mi` requests and `2` CPU / `128Mi` limits. Raise memory to `256Mi` if users import or export very large `.vcf` files (Express accepts up to `50mb` payloads).

## Troubleshooting

### Sign-In Fails or Cannot Reach CardDAV Server

**Symptoms:** Submitting credentials returns an authentication or connection error.

**Cause and fix:** Confirm `CARDDAV_URL` points to the exact HTTPS CardDAV endpoint reachable from the cluster, and verify username/password directly against the upstream server. Some servers require app-specific passwords when 2FA is enabled.

### Logged Out After Pod Restart

**Symptoms:** Users are prompted to sign in again even when "Remember me (90 days)" was checked.

**Cause and fix:** Who Contacts generates a new in-memory `SESSION_SECRET` on each process start. This is expected stateless behavior; sign in again with your CardDAV credentials.

For upstream issues, visit [h-quer/Who_Contacts](https://github.com/h-quer/Who_Contacts/issues). For platform help, see [Sealos documentation](https://sealos.io/docs).

## License

Who Contacts is licensed under [GPL-3.0](https://github.com/h-quer/Who_Contacts/blob/main/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
