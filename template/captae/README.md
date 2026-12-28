# Deploy and Host Captae on Sealos

Captae is an open-source, self-hosted media downloader and library web server powered by yt-dlp, FFmpeg, aria2, and deno. This Sealos template deploys Captae server `1.0.0` as a hardened non-root StatefulSet with persistent `/data` storage, optional private Sealos S3 object storage, and Sealos-managed HTTPS Ingress.

![Captae web library interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/captae/website-screenshot.webp)

## About Hosting Captae

Captae server packages the self-hosted web edition of Captae into a single container (`ghcr.io/sol1560/captae-server:1.0.0`) bundling the Rust server, web UI, yt-dlp, FFmpeg/ffprobe, aria2c, deno, and Noto Sans CJK fonts for subtitle burning. Downloaded media, SQLite library metadata (`library.sqlite`), thumbnails, temporary scratch data, and yt-dlp engine updates live under `/data` on a `1Gi` `ReadWriteOnce` persistent volume.

Captae is designed for a single owner with no multi-user mode. On first boot, it prints a one-time 16-character claim code (`CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX`) in the Pod log. After claiming the instance over Sealos HTTPS, browsers register a passkey and receive 8 single-use recovery codes, and `CAPTAE_ALLOW_PASSWORD=1` also enables password authentication (minimum 12 characters, argon2id-hashed) for API or browser environments without biometric passkey hardware.

## Common Use Cases

- **Centralized Media Archiving**: Paste video, audio, image, HLS/M3U8, or direct media URLs to download and index them in a searchable server-side library.
- **Subtitle Search & Format Conversion**: Browse downloaded items in the web UI, search metadata and subtitles, trim clips, and convert formats with bundled FFmpeg.
- **Browser Extension Offloading**: Pair the Captae browser extension to send videos and site sign-ins directly to your cloud server.
- **Subscriptions & Presets**: Track YouTube/Bilibili channels or podcast RSS feeds and reuse multi-step download/conversion presets.

## Dependencies for Captae Hosting

This template provisions a single-replica Captae StatefulSet (`readOnlyRootFilesystem: true`, UID/GID `10001`), a `1Gi` `openebs-backup` persistent volume at `/data`, a ClusterIP Service on port `8787`, an HTTPS Ingress, and a Sealos App entry. Enabling `enable_s3_storage` provisions a private Sealos `ObjectStorageBucket` instead of keeping downloaded media files on the local `/data` volume.

### Deployment Dependencies

- [Captae GitHub repository](https://github.com/sol1560/Captae) - Source code, releases, browser extension, and desktop apps
- [Captae self-hosting guide](https://github.com/sol1560/Captae/blob/main/docs/DEPLOY.en.md) - Official Docker, Railway, Cloudflare, object storage, and security documentation
- [Captae container package](https://github.com/sol1560/Captae/pkgs/container/captae-server) - Official `default` (`1.0.0`) and `full` (`1.0.0-full`) multi-architecture images
- [yt-dlp repository](https://github.com/yt-dlp/yt-dlp) - Bundled site extractor updated automatically when GitHub egress is reachable

## Implementation Details

**Architecture Components:**

- **Captae Server (`captae`)**: Single-replica StatefulSet running `ghcr.io/sol1560/captae-server:1.0.0` as non-root UID/GID `10001` with `readOnlyRootFilesystem: true`, dropped capabilities, `RuntimeDefault` seccomp, and `automountServiceAccountToken: false`.
- **Persistent Volume (`vn-data`)**: `1Gi` `ReadWriteOnce` PVC (`openebs-backup`) mounted at `/data` (media, `library.sqlite`, settings, engine updates, cache) and via `subPath: .tmp` at `/tmp`.
- **Storage Toggle (`ObjectStorageBucket` / `-local-storage`)**: `enable_s3_storage=true` creates a private Sealos `ObjectStorageBucket` and injects `CAPTAE_S3_*` settings with `CAPTAE_S3_PATH_STYLE=1`; `enable_s3_storage=false` creates a `-local-storage` marker ConfigMap and stores all files locally under `/data`.
- **Service, Ingress & App**: ClusterIP Service exposes port `8787`; Sealos-managed HTTPS Ingress routes `/` with `proxy-body-size: 32m`, `300s` read/send timeouts, and registers a Sealos App entry.

**Configuration:**

- **Image**: `ghcr.io/sol1560/captae-server:1.0.0@sha256:25e847bca9e0a0f9a9b75fb72cfdc0bb55d3584ec0ccce264afc3b440c22d5af` (default variant without Python faster-whisper/ONNX; switch to `1.0.0-full` with at least `2048Mi` memory for speech-to-text and visual search)
- **Port**: `8787` (internal Service and container port, exposed publicly via Sealos HTTPS Ingress)
- **Public URL & proxy**: `CAPTAE_ORIGIN=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `CAPTAE_TRUST_PROXY=1`, `CAPTAE_DEPLOY=docker`
- **Authentication**: One-time `CAPTAE_CLAIM_CODE` printed to Pod logs on first boot; `CAPTAE_ALLOW_PASSWORD=1` enables optional password setup/login (`/auth/password/setup`, `/auth/password/login`, minimum 12 chars, argon2id) alongside HTTPS WebAuthn passkeys and recovery codes
- **Paths & cache**: `CAPTAE_HOME=/data`, `XDG_CACHE_HOME=/data/.cache`, `DENO_DIR=/data/.cache/deno`, `TMPDIR=/data/.tmp`, `TZ=Asia/Shanghai`, `CAPTAE_LOG=info`
- **Storage mode**: `enable_s3_storage` boolean input (default `'false'`); sets `CAPTAE_S3_BUCKET=''` for local `/data` storage when false, or wires `CAPTAE_S3_ENDPOINT`, `CAPTAE_S3_PUBLIC_ENDPOINT`, `CAPTAE_S3_BUCKET`, `CAPTAE_S3_ACCESS_KEY_ID`, `CAPTAE_S3_SECRET_ACCESS_KEY`, `CAPTAE_S3_REGION=us-east-1`, `CAPTAE_S3_PATH_STYLE=1`, and `CAPTAE_S3_PROVIDER=Sealos Object Storage` when true
- **Health probes**: Startup, readiness, and liveness probes send `GET /healthz` on port `8787` (returns HTTP `200 {"ok":true}`)
- **Upload limit**: Sealos Ingress caps browser uploads at `32m`; server-side downloads from URLs are unaffected by the Ingress request-body limit

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Captae Server (`captae`) | 100m | 1 | 12Mi | 128Mi | 1Gi (`/data`) |

Live validation on Sealos Cloud (`enable_s3_storage=false`) confirmed startup in `27ms`–`115ms`, `/healthz` HTTP `200`, unauthenticated `/` and `/api/items` HTTP `401`, missing asset `/assets/nonexistent-qa.js` HTTP `404`, first-boot claim code flow, argon2id password setup and login (`200`), English UI switching, downloading three remote media files (`httpbin.org/image/png`, `jpeg`, `webp`), FFmpeg format conversion (`jpeg` to `jpeg.webp`), custom preset creation, and persistence across Pod recreation with zero restarts; tuning raised CPU from `500m` (`72/213 = 33.8%` CFS throttled, `9.6Mi` RAM) to `1` CPU (`128Mi` RAM), achieving `4.43Mi` cold-start RAM (`0/9` throttled), `5.46Mi` RAM across 75 steady-window actions in `64.1s` (`0/101` throttled, `oom=0`), and `7.91Mi` RAM with `1/172 = 0.58%` CFS throttling after downloading and converting files (Captae automatically capped FFmpeg to 1 thread for the low-memory limit). The `enable_s3_storage=true` branch wiring matches `config.rs` and `s3.rs` upstream (`CAPTAE_S3_PATH_STYLE=1`, `us-east-1`) and was validated with `quality_gate.py`; live deployment of the `ObjectStorageBucket` branch was not executed because `sealos-cli template deploy` rejects `ObjectStorageBucket` in local preflight.

## Why Deploy Captae on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying Captae on Sealos gives you:

- **One-Click Deployment**: Launch `captae-server:1.0.0` with hardened non-root security context, bundled yt-dlp/FFmpeg/aria2/deno, and persistent `/data` storage without writing Docker Compose files.
- **Pay-As-You-Go Resources**: Start on the measured `1` CPU / `128Mi` profile (idle memory under `10Mi`) and scale up only when transcoding HD videos or running the `full` image.
- **Automatic HTTPS for Passkeys**: Sealos provisions managed TLS certificates and aligns `CAPTAE_ORIGIN` automatically so WebAuthn passkeys and `Secure` session cookies work out of the box.
- **Persistent Volume or S3 Storage**: Keep media on a `1Gi` `openebs-backup` PVC or switch `enable_s3_storage=true` to offload media to a private Sealos `ObjectStorageBucket`.
- **Canvas & AI Dialog Operations**: Read the first-boot `CAPTAE_CLAIM_CODE` from Pod logs, adjust disk size, and manage restarts directly in Sealos Canvas.

## Deployment Guide

1. Open the [Captae template](https://sealos.io/products/app-store/captae) and click **Deploy Now**.
2. Leave `enable_s3_storage` as `false` (default local `/data` storage) or toggle it to `true` to store downloaded media in a private Sealos `ObjectStorageBucket`, then start deployment.
3. Wait 2-3 minutes until the Captae StatefulSet reports Ready (`1/1`) in Sealos Canvas.
4. Open the Captae Pod logs in Sealos Canvas, copy the `CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX` value, open the public HTTPS URL, and finish first-run setup.

## Login and Access

Captae uses single-owner authentication and returns HTTP `401` on `/` (rendering the HTML claim/login SPA for browsers) and API routes until you sign in:

1. In **Sealos Canvas**, open the `captae-*` StatefulSet -> **Logs** and locate `CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX`.
2. Open `https://<app_host>.<domain>/`, enter the 16-character claim code, and click **Continue**.
3. On HTTPS domains, the setup wizard prompts you to create a **Passkey** using your device's fingerprint, face, or screen lock, then shows **8 single-use recovery codes**—save them before closing the wizard.
4. **Optional password authentication**: This template sets `CAPTAE_ALLOW_PASSWORD=1` so password login (`POST /auth/password/setup` after claiming, then `POST /auth/password/login`, minimum 12 characters) is also available in headless or non-biometric environments. Keep `CAPTAE_ALLOW_PASSWORD` disabled if you want passkey-only access.
5. **Core views**: Use **Downloads** (`/#/downloads`), **Library** (`/#/library`), **Subscriptions**, **Browser extension**, **Presets -> Manage**, and **Settings** (where you can switch among 8 UI languages, including English and Simplified Chinese).
6. **Health & unauthenticated responses**: `GET /healthz` returns `200 {"ok":true}`, `GET /auth/state` returns `200` with setup flags, unauthenticated `/api/items` returns `401`, and missing assets like `/assets/nonexistent-qa.js` return `404`.
7. **Password/passkey recovery**: Add `CAPTAE_RESET_LOGIN=all` (clears passkeys, recovery codes, password, sessions, and extension tokens while keeping library files) or `CAPTAE_RESET_LOGIN=password` to the StatefulSet env, restart to print a new `CAPTAE_CLAIM_CODE`, then **remove `CAPTAE_RESET_LOGIN` and restart again** before re-claiming.

## Scaling

Keep Captae at `1` replica because SQLite (`library.sqlite`) and downloaded files reside on a single `ReadWriteOnce` `/data` volume (`1Gi`). When downloading large videos or converting HD files, expand the `/data` PVC (the UI displays a low-space warning at `1Gi` free) or enable `enable_s3_storage=true`, and raise compute vertically in Sealos Canvas to `2` CPU / `512Mi` (or `2048Mi`+ if switching to `ghcr.io/sol1560/captae-server:1.0.0-full` for speech-to-text and visual search).

## Troubleshooting

### Pod logs show `Couldn't check for updates` for `yt-dlp`

Captae checks `api.github.com/repos/yt-dlp/yt-dlp/releases/latest` daily on startup. On clusters without outbound access to GitHub, this log entry is benign and Captae continues using the `yt-dlp` binary bundled inside the image. Configure a proxy under **Settings -> Network** if video downloads or engine updates are blocked.

### UI shows `1 GB free` low-space warning

With the template's `1Gi` default PVC, Captae flags the volume as nearly full right after deployment. Expand the `vn-data` PVC in Sealos Canvas or enable `enable_s3_storage=true` before downloading large video files; you can safely ignore the warning for lightweight testing.

### Locked out after losing passkey and recovery codes

Set `CAPTAE_RESET_LOGIN=all` on the StatefulSet and restart so a fresh `CAPTAE_CLAIM_CODE` is printed in the logs, then remove `CAPTAE_RESET_LOGIN` and restart once more before claiming again. Leaving `CAPTAE_RESET_LOGIN` set wipes credentials on every restart.

### Additional Support

- [Captae Self-Hosting Guide](https://github.com/sol1560/Captae/blob/main/docs/DEPLOY.en.md)
- [Captae GitHub Issues](https://github.com/sol1560/Captae/issues)

## License

This Sealos template is provided under the template repository license. Upstream Captae is licensed under the AGPL-3.0 License.
