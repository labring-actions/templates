# Deploy and Host ArcReel on Sealos

ArcReel is an AI-agent-driven open-source studio for video production, covering script breakdown, character/scene/prop asset sheets, storyboarding, and multi-shot timeline editing. This Sealos template deploys the digest-pinned GHCR container as a single-replica StatefulSet with persistent project storage, explicit ephemeral storage headroom, and auto-generated admin authentication.

![ArcReel official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/arcreel/website-screenshot.webp)

## About Hosting ArcReel

The deployment creates one single-replica StatefulSet running `ghcr.io/arcreel/arcreel` (commit `cc03881`), one `1Gi` ReadWriteOnce claim mounted at `/app/projects`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. Authentication is enabled by default (`AUTH_ENABLED=true`) with username `admin`, an auto-generated 24-character `AUTH_PASSWORD`, and an auto-generated 64-character `AUTH_TOKEN_SECRET`.

Live Sealos validation caught and fixed a `100Mi` default ephemeral-storage eviction during first boot by adding explicit `ephemeral-storage` (`512Mi` request / `2Gi` limit). After redeploying, the Pod rolled out cleanly with zero restarts, `/health` returned HTTP `200` (`{"status":"ok"}`), `/` returned HTTP `200`, unknown API routes returned HTTP `404`, the official catalog synced automatically, signing in as `admin` with the generated password opened `/app/studio`, and **Projects**, **Assets**, and **Settings** loaded cleanly.

## Common Use Cases

- **Novel or script to storyboard**: Break long-form stories into episodes, shots, and structured prompts with AI agent assistance.
- **Character and scene consistency**: Maintain reusable character, scene, and prop asset sheets across shots.
- **Private self-hosted video studio**: Keep project files, SQLite state, and generated media on persistent Sealos storage.
- **Multi-provider model routing**: Configure LLM, image, video, and audio model API keys from **Settings**.

## Dependencies for ArcReel Hosting

- A Sealos workspace able to schedule one StatefulSet (`1` CPU / `1024Mi` limit, `512Mi / 2Gi` ephemeral storage) with one `1Gi` ReadWriteOnce claim on `openebs-backup`.
- API keys for your preferred image, video, audio, or LLM providers configured inside the ArcReel web UI after login.
- Outbound HTTPS access for official catalog synchronization (`raw.githubusercontent.com`).

### Deployment Dependencies

- [ArcReel official website](https://arc-reel.com) - Product overview and live showcase.
- [ArcReel GitHub repository](https://github.com/ArcReel/ArcReel) - Source code, documentation, and releases.
- [Official Docker Compose file](https://github.com/ArcReel/ArcReel/blob/main/deploy/docker-compose.yml) - Upstream runtime contract for port `1241`, `AUTH_ENABLED`, and `/app/projects`.
- [ArcReel GitHub issues](https://github.com/ArcReel/ArcReel/issues) - Upstream bug reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/arcreel`)**: Declares metadata, icon, screenshot, README URLs, `ai` and `tool` categories, and auto-generated `app_name`, `app_host`, `auth_password`, and `auth_token_secret`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica workload running `ghcr.io/arcreel/arcreel@sha256:f8fc3ec4b1eba8e14a0dc617e70fe4db6b323a83618409db87cfe3390428460c` on port `1241/tcp`.
- **Persistent Claim (`vn-appvn-projects`)**: One `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/app/projects`.
- **Service & Ingress**: ClusterIP Service mapping `80/tcp` to container port `1241/tcp`, and root TLS Ingress with HTTPS redirect and 300s proxy timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Port**: `ghcr.io/arcreel/arcreel@sha256:f8fc3ec4b1eba8e14a0dc617e70fe4db6b323a83618409db87cfe3390428460c`, listening on `1241/tcp`.
- **Authentication**: `AUTH_ENABLED=true`, `AUTH_USERNAME=admin`, generated 24-character `AUTH_PASSWORD`, and generated 64-character `AUTH_TOKEN_SECRET`.
- **Data & Timezone**: `ARCREEL_DATA_DIR=/app/projects`, `TZ=Asia/Shanghai`.
- **Health Probes**: Startup (`5s`, `failureThreshold: 60`), readiness (`10s`), and liveness (`30s`) call `GET /health` on port `http`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| ArcReel StatefulSet | 100m | 1 | 102Mi | 1024Mi | 1Gi RWO `/app/projects`; `512Mi / 2Gi` ephemeral |

Live Sealos cgroup sampling on `1` CPU / `1024Mi` recorded `26/642` throttled CFS periods (`837ms` total), `802.2MiB` memory usage (`841216000` bytes), zero OOM events, and zero restarts. Explicit `ephemeral-storage` (`512Mi / 2Gi`) prevents eviction under Sealos's default `100Mi` limit.

## Why Deploy ArcReel on Sealos?

- **One-click deployment**: Launch ArcReel with persistent storage, HTTPS, and generated auth secrets from one template on [Sealos](https://sealos.io).
- **Authenticated by default**: Generates a unique `AUTH_PASSWORD` and `AUTH_TOKEN_SECRET` on every install.
- **Persistent workspace**: Retains projects, assets, and generated clips across Pod replacements.
- **Pay-as-you-go scaling**: Start with `100m / 102Mi` requests and resize cleanly from Canvas as video projects grow.

## Deployment Guide

1. Open the [ArcReel template](https://sealos.io/products/app-store/arcreel) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. No manual secret inputs are required.
3. A typical deployment completes in 2-3 minutes once the image is pulled. Wait for the StatefulSet to reach `1/1 Running` with `0` restarts and confirm `vn-appvn-projects` is `Bound`.
4. Read the generated `AUTH_PASSWORD` environment variable from the StatefulSet details in Canvas.
5. Open the generated HTTPS address or App card, sign in as `admin` with `AUTH_PASSWORD`, dismiss or complete the welcome dialog, and configure your model providers under **Settings**.
6. Verify **Projects** and **Assets** open normally, then clean up unused test deployments.

## Login and Access

ArcReel enforces login on `/login` (`AUTH_ENABLED=true`, `AUTH_USERNAME=admin`, auto-generated 24-character `AUTH_PASSWORD`).

1. Open Sealos Canvas, select your ArcReel StatefulSet, and copy the generated `AUTH_PASSWORD` environment variable.
2. Open `https://<app_host>.<Sealos domain>/login`.
3. Optionally select **English** or **中文** in the language selector at the top of the login page.
4. Enter username `admin` and `AUTH_PASSWORD`, then click **Sign In** (or press Enter).
5. Rotate credentials anytime by updating `AUTH_PASSWORD` or `AUTH_TOKEN_SECRET` in Canvas and letting the StatefulSet roll out.

## Using ArcReel

### Projects, Assets, and Onboarding

After login, `/app/studio` displays the project workspace and a welcome guide explaining script, asset sheet, storyboard, and timeline export steps. Use the navigation bar to open **Projects** (`/app/studio`), **Assets** (`/app/assets`), **Agent**, **Tasks**, and **Settings** (`/app/settings`).

## Storage and Persistence

The `1Gi` ReadWriteOnce claim mounted at `/app/projects` stores project files, generated assets, and runtime metadata. Replacing the Pod preserves all project data. For heavy media production, expand `/app/projects` or raise ephemeral storage before rendering large video batches.

## Scaling

This template fixes ArcReel to `1` replica because project files and runtime state reside on a single `ReadWriteOnce` claim. Scale vertically by raising CPU and memory one Sealos tier at a time if memory usage approaches `1024Mi` during media processing or concurrent agent sessions.

## Troubleshooting

### Pod evicted for exceeding `100Mi` ephemeral storage

ArcReel writes runtime caches during startup and catalog sync. Keep `ephemeral-storage` set to at least `512Mi` request / `2Gi` limit (included in this template).

### `/api/projects` returns HTTP 404 directly

The SPA serves routes under `/app/studio` and uses internal versioned API paths. Open `/app/studio` in the browser and verify `/health` returns HTTP `200` with `{"status":"ok"}`.

### Getting Help

- [ArcReel GitHub repository](https://github.com/ArcReel/ArcReel)
- [ArcReel GitHub issues](https://github.com/ArcReel/ArcReel/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

ArcReel is licensed under the GNU Affero General Public License v3.0 (`AGPL-3.0`) in the [ArcReel GitHub repository](https://github.com/ArcReel/ArcReel). This Sealos template is distributed under the templates repository license.
