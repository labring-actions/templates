# Deploy and Host StormDesk on Sealos

StormDesk is a free, open-source self-hosted weather dashboard featuring a ten-day planner, hourly forecasts, radar playback, alerts, and local SQLite observation history. This Sealos template deploys StormDesk v4.14.2 in headless mode with persistent `/data` storage, non-root execution, and pairing-protected configuration access.

![StormDesk website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/stormdesk/website-screenshot.webp)

## About Hosting StormDesk

StormDesk (formerly WeatherDesk) serves an embedded web dashboard and lightweight Rust HTTP server on port `8088` without any external database or Node.js runtime. You can start with any city or postcode for ten-day forecasts and radar maps without weather-station hardware, or connect supported personal weather stations such as WeatherFlow Tempest, Ecowitt, Ambient Weather, Davis WeatherLink Live, or WeeWX over cloud APIs and uploads.

This template runs a single-replica StatefulSet using `ghcr.io/d4vid87/stormdesk:v4.14.2` pinned by digest, executing `/usr/local/bin/stormdesk --headless` directly as non-root user `stormdesk` (`UID/GID 1000`) with `RuntimeDefault` seccomp and dropped Linux capabilities. A `1Gi` ReadWriteOnce volume mounted at `/data` stores `config.json` (paired editor hashes and station settings) and `stormdesk.db` (SQLite observation archive).

## Common Use Cases

- **Personal Weather Planner**: Track ten-day forecasts, model temperature spreads, UV, wind, and hourly conditions for any town or postcode over HTTPS.
- **Wall & Kiosk Displays**: Leave the distance-readable Wall Display or StormDesk Lite (`/lite/`) open on tablets and secondary monitors with Viewer mode.
- **Weather Station Archiving**: Sync observations from Tempest, Ecowitt, or Ambient Weather cloud APIs into a durable SQLite archive with CSV import and review tools.
- **Embedded Radar & Alerts**: Monitor HookEcho NEXRAD radar playback, official warnings, and webhook or MQTT alert rules from a single self-hosted URL.

## Dependencies for StormDesk Hosting

The template is self-contained and packages the StormDesk StatefulSet (Rust binary with embedded frontend assets and SQLite), one `1Gi` persistent volume claim template, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. No external database is required. Optional weather-station tokens (such as Tempest or Ecowitt API keys) are entered after pairing inside **Settings**.

### Deployment Dependencies

- [StormDesk official website](https://mystormdesk.com/) - Product overview, live hosted preview, and compatibility guide
- [StormDesk GitHub repository](https://github.com/d4vid87/stormdesk) - Upstream source code, Dockerfile, and release notes
- [StormDesk technical reference](https://github.com/d4vid87/stormdesk/blob/main/docs/technical-reference.md) - Headless mode, archive review, alert rules, and pairing documentation
- [StormDesk provider setup](https://github.com/d4vid87/stormdesk/blob/main/docs/provider-setup.md) - Supported weather station providers and optional forecast sources

## Implementation Details

**Architecture Components:**

- **StormDesk StatefulSet**: Single replica running `ghcr.io/d4vid87/stormdesk:v4.14.2@sha256:a622a1af452e20577b0b2d6a164771a81ae8e962864c789db1c2c73e08800737` with `/usr/local/bin/stormdesk --headless` on port `8088`, serving the embedded web UI, `/lite/`, `/config-public`, pairing endpoints, and REST/SSE APIs.
- **Data volume (`vn-data`)**: `1Gi` ReadWriteOnce PVC mounted at `/data`, storing `config.json` (access hashes, paired editors, and settings) and `stormdesk.db` (plus WAL/SHM SQLite files).
- **Service**: ClusterIP Service forwarding port `8088` to container port `http` (`8088`).
- **Ingress**: Sealos-managed HTTPS host with TLS termination, `32m` request body limit, and `300`-second read/send timeouts.
- **App entry**: Opens the StormDesk dashboard directly from Sealos Desktop.

**Configuration:**

- **Image**: `ghcr.io/d4vid87/stormdesk:v4.14.2@sha256:a622a1af452e20577b0b2d6a164771a81ae8e962864c789db1c2c73e08800737` (`linux/amd64` and `linux/arm64`)
- **Container port**: `8088` (`http`; UDP `50222` is local-LAN broadcast only and omitted in Kubernetes)
- **Environment**: `TZ` (configurable via optional `timezone` input, default `UTC`), `WD_DATA_DIR=/data`
- **Persistence**: `1Gi` ReadWriteOnce volume mounted at `/data`
- **Health probes**: Startup, readiness, and liveness HTTP probes against `/` on port `http` (`8088`)
- **Access & auth behavior**: Public root `/` opens in read-only **Viewer mode** (`GET /config-public` returns redacted settings `200`; `GET /config` returns `401` without a paired editor token); editing requires pairing via a 6-digit code minted from loopback (`POST http://127.0.0.1:8088/pair/start`)
- **Runtime user**: Non-root `UID 1000` / `GID 1000` (`stormdesk`) with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, and `capabilities.drop: [ALL]`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| StormDesk | 50m | 500m | 12Mi | 128Mi | 1Gi |

Live validation on Sealos Cloud verified cold start, anonymous `401` enforcement on `/config`, missing-route `404` on `/api/does-not-exist-qa-404`, loopback pairing (`POST /pair/start` -> browser **Pair** -> **Settings** unlocked), Weather/Radar/History navigation, Pod replacement persistence of `/data/config.json` paired editor `Sealos QA`, and a 60-second stability window at `~6.0Mi` memory (`6,340,608` bytes), `1/71` (`1.41%`) cumulative CFS throttled periods, zero OOM kills, and zero restarts.

## Why Deploy StormDesk on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying StormDesk on Sealos gives you:

- **One-Click Deployment**: Launch the self-hosted dashboard without compiling Rust or configuring a reverse proxy.
- **Pay-As-You-Go Resources**: Run efficiently on the lowest `500m / 128Mi` tier with minimal idle cost.
- **Automatic HTTPS & Public Access**: Share read-only Viewer links safely over TLS-terminated HTTPS.
- **Persistent SQLite Storage**: Keep paired editors, settings, and weather observation history safe across restarts.
- **Canvas & AI Dialog Operations**: Use the Pod terminal, logs, resource cards, and storage controls directly from Sealos Canvas or the AI dialog.

## Deployment Guide

1. Open the [StormDesk template](https://sealos.io/products/app-store/stormdesk) and click **Deploy Now**.
2. Review the generated application name, public domain, optional `timezone` input (default `UTC`), and default resource tier (`500m` CPU / `128Mi` memory, `1Gi` `/data` volume), then start deployment.
3. Wait 2-3 minutes for the StatefulSet to become Ready, then inspect the running workload and public HTTPS URL in Sealos Canvas.
4. Open the public URL to browse **Weather**, **Radar**, **History**, and **Wall display** immediately in Viewer mode, or follow the pairing steps below to unlock **Settings**.

## Login and Access

StormDesk separates read-only **Viewer mode** from authenticated **Editor** access using loopback-minted 6-digit pairing codes (no default username/password or public signup form exists):

1. Open your StormDesk Pod terminal in **Sealos Canvas** (or run `exec` via `sealos-cli`) and mint a 10-minute 6-digit pairing code over loopback:
   ```bash
   bash -c "exec 3<>/dev/tcp/127.0.0.1/8088; printf 'POST /pair/start HTTP/1.0\r\nHost: 127.0.0.1:8088\r\nContent-Length: 0\r\n\r\n' >&3; cat <&3"
   ```
   The response returns `{"code":"<6-digit>","expires":<unix_ts>}`.
2. Visit `https://<app_host>.<domain>`, fill in the **Pair this device** bar:
   - **StormDesk host address**: `https://<app_host>.<domain>`
   - **Pairing code**: the 6-digit code printed above
   - **Device name**: any label (for example `My Laptop`)
3. Click **Pair**. The browser stores the editor bearer token, the **Viewer mode** banner disappears, the **Settings** button appears, and the **Welcome to StormDesk** wizard lets you pick a town/postcode or connect a weather station.
4. **Unauthenticated behavior**: `GET /config` and private API routes return HTTP `401` without a paired bearer token; `GET /config-public` returns redacted settings (`200`).
5. **Recovery / revocation**: If a device token is lost, generate a new 6-digit pairing code from inside the Pod and pair again, or remove old entries under `/_access/editors` in `/data/config.json` and restart the StatefulSet.

## Scaling

Keep StormDesk at `1` replica because SQLite (`/data/stormdesk.db`) and the `1Gi` `ReadWriteOnce` volume at `/data` support a single writer. StormDesk uses very little memory (`~6Mi` idle); if you import multi-year CSV archives or serve frequent concurrent radar/history requests, raise CPU and memory vertically (for example `1` CPU / `256Mi-512Mi`) from the Sealos Canvas resource card and expand `/data` from the storage panel as the SQLite archive grows.

## Troubleshooting

### Cannot change settings or Pair button fails with HTTP 401

The **Pair** endpoint accepts only active 6-digit codes minted within the last 10 minutes via `POST http://127.0.0.1:8088/pair/start` inside the container, and rate-limits failed attempts per source (`429`). Mint a fresh code inside the Pod terminal, verify the host field uses your full `https://<app_host>.<domain>` URL, and click **Pair** once.

### Local LAN Tempest UDP broadcasts do not reach the container

Kubernetes Ingress exposes HTTP port `8088` over HTTPS only; subnet UDP `50222` broadcasts from a local Tempest hub cannot traverse cloud networking. Open **Settings** after pairing and connect your Tempest, Ecowitt, or Ambient Weather station via its cloud API token/ID (or HTTP upload endpoint).

### Additional Support

- [StormDesk Technical Reference](https://github.com/d4vid87/stormdesk/blob/main/docs/technical-reference.md)
- [StormDesk GitHub Issues](https://github.com/d4vid87/stormdesk/issues)

## License

This Sealos template is provided under the template repository license. Upstream StormDesk is licensed under the MIT License.
