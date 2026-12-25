# Deploy and Host AutoClip on Sealos

AutoClip is an open-source AI video clipper that turns long videos, podcasts, interviews, and livestreams into ready-to-post short clips with captions, covers, and publishing copy. This Sealos template deploys AutoClip v1.8.2 with SQLite persistence, token-protected public HTTPS access, and automatic origin allowlisting.

![AutoClip website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/autoclip/website-screenshot.webp)

## About Hosting AutoClip

AutoClip serves a unified Web UI and FastAPI backend on port `8000`, combining video ingestion, AI highlight selection, subtitle styling, cover generation, and an SQLite-backed durable batch queue in a single container without external Redis or Celery services.

This template runs a single-replica StatefulSet using the multi-arch `ghcr.io/yangchuansheng/autoclip:v1.8.2` image built automatically from upstream tag `v1.8.2`. Three 1Gi ReadWriteOnce volumes persist `/app/data` (SQLite database, projects, outputs, and local runtime caches), `/app/logs`, and `/app/uploads`. The container runs as non-root user `autoclip` (`UID/GID 999`) with `RuntimeDefault` seccomp and dropped Linux capabilities, and configures `AUTOCLIP_API_TOKEN`, `AUTOCLIP_ALLOWED_ORIGINS`, and `AUTOCLIP_ALLOWED_HOSTS` automatically for safe public HTTPS access.

## Common Use Cases

- **Podcast & Interview Repurposing**: Slice hour-long episodes into vertical short clips for TikTok, Reels, YouTube Shorts, Douyin, and Xiaohongshu.
- **Course & Lecture Highlights**: Extract topic-focused knowledge snippets with synchronized captions and cover cards.
- **Livestream VOD Editing**: Queue replay links or uploaded videos in the durable batch pipeline and export multiple aspect ratios.
- **Self-Hosted Team Clipping Studio**: Share a token-protected web instance with custom LLM API keys (DashScope, DeepSeek, OpenAI, Gemini, or OpenAI-compatible endpoints) and zero per-seat subscription fees.

## Dependencies for AutoClip Hosting

The template is self-contained and packages the AutoClip StatefulSet (with bundled `ffmpeg`, `yt-dlp`, FastAPI, and embedded SQLite), three persistent volume claim templates, Service, HTTPS Ingress, and Sealos App entry. An LLM API key (such as DashScope, DeepSeek, OpenAI, or Gemini) is configured in Web Settings after deployment to run AI highlight analysis.

### Deployment Dependencies

- [AutoClip official website](https://autoclip.tv/) - Product overview, showcase, and style templates
- [AutoClip GitHub repository](https://github.com/zhouxiaoka/autoclip) - Upstream source code and release notes
- [AutoClip Docker deployment guide](https://github.com/zhouxiaoka/autoclip/blob/v1.8.2/docs/DOCKER.en.md) - Self-hosted environment variables, security model, and volumes
- [AutoClip multi-arch image builder](https://github.com/yangchuansheng/autoclip-docker) - Automated GHCR image repository synced with upstream releases

## Implementation Details

**Architecture Components:**

- **AutoClip StatefulSet**: Single replica running `ghcr.io/yangchuansheng/autoclip:v1.8.2@sha256:233f7d26290c8bc91a6504690379e592cd340cbd6dbd30810490d0cd8fe828a2` on port `8000` (`./docker-entrypoint.sh` -> `python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000`), serving both the built Vite Web UI and `/api/v1/*` backend API.
- **Data volume (`vn-appvn-data`)**: 1Gi ReadWriteOnce PVC mounted at `/app/data` for `autoclip.db` SQLite storage, project metadata, exported clips, and runtime caches.
- **Logs volume (`vn-appvn-logs`)**: 1Gi ReadWriteOnce PVC mounted at `/app/logs` for backend logs.
- **Uploads volume (`vn-appvn-uploads`)**: 1Gi ReadWriteOnce PVC mounted at `/app/uploads` for uploaded source videos.
- **Service**: ClusterIP Service forwarding port `8000` to container port `http` (`8000`).
- **Ingress**: Sealos-managed HTTPS host with unlimited request body size (`proxy-body-size: '0'`) for full-file video uploads and `600`-second read/send timeouts.
- **App entry**: Opens AutoClip directly from Sealos Desktop.

**Configuration:**

- **Image**: `ghcr.io/yangchuansheng/autoclip:v1.8.2@sha256:233f7d26290c8bc91a6504690379e592cd340cbd6dbd30810490d0cd8fe828a2` (`linux/amd64` and `linux/arm64`)
- **Container port**: `8000` (`http`)
- **Environment**: `ENVIRONMENT=production`, `DEBUG=false`, `LOG_LEVEL=INFO`, `TZ=Asia/Shanghai`, `AUTOCLIP_DATA_DIR=/app/data`
- **Origin & Host protection**: `AUTOCLIP_ALLOWED_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` and `AUTOCLIP_ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **API authentication**: `AUTOCLIP_API_TOKEN` auto-generated as a 24-character random secret (`defaults.api_token`)
- **Persistence**: Three 1Gi ReadWriteOnce volumes mounted at `/app/data`, `/app/logs`, and `/app/uploads`
- **Health probes**: Startup, readiness, and liveness HTTP probes against `/api/v1/health/` with the public `Host` header to satisfy AutoClip's DNS-rebinding guard
- **Runtime user**: Non-root `UID 999` / `GID 999` (`autoclip`) with `fsGroup: 999` and `fsGroupChangePolicy: OnRootMismatch`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AutoClip | 200m | 2 | 204Mi | 2048Mi | 3 x 1Gi |

Live validation on Sealos Cloud verified cold start, unauthenticated `401` enforcement, browser token unlock via `#autoclip_api_token`, Settings and Projects navigation, authenticated API probes (`200`), a real 1080p-to-9:16 vertical FFmpeg transcode (`exit 0` in 20s with `memory.events max=0, oom=0`), and a 60-second stability window with zero restarts; steady-state idle memory sits at ~132Mi, whereas `512Mi` and `1024Mi` both OOM-killed (`exit 137`) during 1080p `libx264` transcoding.

## Why Deploy AutoClip on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying AutoClip on Sealos gives you:

- **One-Click Deployment**: Launch the full Web UI and video clipping backend without cloning repositories or building Docker images locally.
- **Pay-As-You-Go Resources**: Scale CPU and memory up during heavy FFmpeg rendering batches and keep baseline costs low when idle.
- **Automatic HTTPS & Origin Guarding**: Provision TLS certificates and pre-wired `AUTOCLIP_ALLOWED_ORIGINS` / `AUTOCLIP_ALLOWED_HOSTS` automatically.
- **Persistent Media Storage**: Keep SQLite project state, uploads, and outputs on dedicated persistent volumes.
- **Canvas & AI Dialog Operations**: Inspect the `AUTOCLIP_API_TOKEN` secret, pod logs, resource cards, and volume sizing directly in Sealos Canvas or the AI dialog.

## Deployment Guide

1. Open the [AutoClip template](https://sealos.io/products/app-store/autoclip) and click **Deploy Now**.
2. Confirm the generated application name, public domain, and default resource specification (`2` CPU / `2048Mi` memory, three `1Gi` volumes), then start deployment. If you plan to upload multi-hundred-MB or multi-GB source recordings, expand the `/app/uploads` and `/app/data` PVCs (for example to `10Gi-20Gi`) in Sealos Canvas right after deployment.
3. Wait 2-3 minutes for the StatefulSet to become Ready, then inspect the running workload and environment variables in Sealos Canvas.
4. Retrieve the auto-generated `AUTOCLIP_API_TOKEN` from the workload's Environment Variables panel in Sealos Canvas and open the public HTTPS URL.

## Login and Access

AutoClip protects all non-health `/api/*` endpoints on public hosts with `AUTOCLIP_API_TOKEN` (no separate username or account registration is required):

1. Open your AutoClip workload in **Sealos Canvas** -> **Environment Variables** and copy the generated `AUTOCLIP_API_TOKEN` value.
2. Unlock the Web UI using either method:
   - **Prompt dialog**: Visit `https://<app_host>.<domain>`, and paste `AUTOCLIP_API_TOKEN` into the browser prompt (`Enter AUTOCLIP_API_TOKEN to unlock Settings:`).
   - **One-click hash link**: Open `https://<app_host>.<domain>/#autoclip_api_token=<AUTOCLIP_API_TOKEN>`. The frontend stores the token in `sessionStorage` and removes it from the address bar automatically.
3. For programmatic API calls, pass `X-AutoClip-Token: <AUTOCLIP_API_TOKEN>` or `Authorization: Bearer <AUTOCLIP_API_TOKEN>`.
4. Open **Settings** -> **Providers & Models** in the Web UI to configure your preferred LLM API key (DashScope, DeepSeek, OpenAI, Gemini, or compatible endpoints).
5. **Token rotation / recovery**: To rotate or reset access, update `AUTOCLIP_API_TOKEN` in Sealos Canvas and restart the StatefulSet.

## Scaling

Keep AutoClip at `1` replica because SQLite (`/app/data/autoclip.db`) and the three `ReadWriteOnce` volumes (`/app/data`, `/app/logs`, `/app/uploads`) are single-writer local resources. For concurrent FFmpeg transcoding, long 1080p/4K videos, or local Whisper speech transcription, scale CPU and memory vertically (for example `2-4` CPU and `2048Mi-4096Mi` memory) from the Sealos Canvas resource card, and expand the `/app/data` and `/app/uploads` PVC sizes from the storage panel as media files grow.

## Troubleshooting

### Browser prompts repeatedly or API returns HTTP 401 / 403

Verify the exact `AUTOCLIP_API_TOKEN` value in Sealos Canvas and confirm you opened the HTTPS address matching `AUTOCLIP_ALLOWED_ORIGINS` and `AUTOCLIP_ALLOWED_HOSTS`. Clear browser `sessionStorage` or revisit with `#autoclip_api_token=<token>` after rotating the token.

### Custom domain returns HTTP 400 / 403 after binding in Sealos

AutoClip enforces strict Host and Origin allowlists (`AUTOCLIP_ALLOWED_HOSTS` and `AUTOCLIP_ALLOWED_ORIGINS`) pinned to the default Sealos domain. When binding a custom domain in Sealos Canvas, append the custom hostname to `AUTOCLIP_ALLOWED_HOSTS` (comma-separated) and `https://<custom-domain>` to `AUTOCLIP_ALLOWED_ORIGINS`, then restart the StatefulSet.

### Video upload fails due to disk space or slow connection

The Ingress allows unlimited upload body size (`proxy-body-size: '0'`) with `600`-second timeouts, while each initial PVC starts at `1Gi` per Sealos template defaults. Before uploading long recordings, expand `/app/uploads` and `/app/data` (e.g., `10Gi-20Gi`) in Sealos Canvas, or raise the Ingress timeouts for very slow links.

### Highlight generation fails before clipping starts

Open **Settings** in the Web UI and verify an active LLM provider API key and model name are saved and pass the connection test.

### Additional Support

- [AutoClip FAQ](https://github.com/zhouxiaoka/autoclip/blob/v1.8.2/docs/FAQ.en.md)
- [AutoClip GitHub Issues](https://github.com/zhouxiaoka/autoclip/issues)

## License

This Sealos template is provided under the template repository license. Upstream AutoClip is licensed under the MIT License.
