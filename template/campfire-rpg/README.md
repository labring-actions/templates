# Deploy and Host Campfire RPG on Sealos

Campfire RPG (`AwsomeFox/campfire`) is a self-hosted, AI-operable tabletop RPG campaign tracker covering quests, NPCs, world locations, battle maps with fog of war, combat tracking, local authentication, optional OIDC, and a 277-tool MCP server. This Sealos template deploys the digest-pinned `ghcr.io/awsomefox/campfire` image as a single-replica non-root StatefulSet backed by SQLite on persistent storage.

![Campfire RPG official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/campfire-rpg/website-screenshot.webp)

## About Hosting Campfire RPG

The deployment creates one single-replica StatefulSet running `ghcr.io/awsomefox/campfire:0.16.2` as non-root UID/GID `1000` (`node`), one `1Gi` ReadWriteOnce volume mounted at `/data`, one ClusterIP Service mapping `80 -> 8080`, one TLS Ingress with `TRUST_PROXY=1` and `ORIGIN` aligned to the generated HTTPS hostname, and one Sealos App entry. Note that this template uses the slug `campfire-rpg` to avoid colliding with the separate `campfire` coding-agent template in the App Store.

Live Sealos validation tuned CPU upward after cold-start CFS throttling on `500m` (`66/94 = 70.2%`) and `1` CPU (`23/51 = 45.1%`). On `2` CPU / `256Mi`, cold start and a 60-second stability window recorded `2/119` (`1.68%`) throttled CFS periods, `147.5MiB` (`154693632` bytes) memory usage, zero OOM kills, and zero restarts. Browser setup created the first admin account, created the `Sealos QA Campaign`, `/readyz` returned HTTP `200`, unauthenticated `/api/v1/campaigns` returned HTTP `401`, missing API routes returned HTTP `404`, and a Pod restart preserved the admin session and campaign.

## Common Use Cases

- **Private tabletop RPG campaign hub**: Organize quests, NPCs, factions, locations, timelines, and session notes for D&D 5e, Pathfinder 2e, Open Legend, or homebrew games.
- **At-table combat and player display**: Run initiative tracking, dice rolls, tactical maps with fog of war, and a TV-ready player display view (`/c/:id/screen`).
- **AI-assisted Dungeon Master workflows**: Connect external MCP clients to the built-in 277-tool MCP server or enable the optional co-DM proposal queue.
- **Single-container SQLite self-hosting**: Keep campaign state and uploaded maps on one persistent `/data` volume with zero external database setup.

## Dependencies for Campfire RPG Hosting

- A Sealos workspace able to schedule one StatefulSet (`2` CPU / `256Mi` limit) with one `1Gi` ReadWriteOnce claim on `openebs-backup`.
- Optional OIDC/SSO provider credentials if you want to enable external single sign-on in addition to local accounts.
- Optional outbound HTTPS access if you import open rule packs from Open5e or Archives of Nethys.

### Deployment Dependencies

- [Campfire RPG official website](https://playcampfire.net) - Product overview and documentation portal.
- [Campfire RPG GitHub repository](https://github.com/AwsomeFox/campfire) - Source code, releases, and container build files.
- [Server authentication guide](https://github.com/AwsomeFox/campfire/blob/main/apps/server/README.md) - Documentation for SQLite storage, local auth, sessions, PATs, and API routes.
- [Campfire RPG GitHub issues](https://github.com/AwsomeFox/campfire/issues) - Upstream bug reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/campfire-rpg`)**: Declares metadata, icon, screenshot, README URLs, `game` and `tool` categories, and auto-generated `app_name` and `app_host`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica non-root workload (`runAsUser: 1000`, `runAsGroup: 1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`) running `ghcr.io/awsomefox/campfire:0.16.2@sha256:516da3f17567b28b93c2bcd641170220f59f4af549e32ec1ebb2758133c2e533`.
- **Persistent Claim (`vn-data`)**: One `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/data` (SQLite WAL database, uploads, and audit archives).
- **Service & Ingress**: ClusterIP Service mapping `80/tcp` to container port `8080/tcp`, and root TLS Ingress with HTTPS redirect, `32m` body size, and `300s` proxy timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Port**: `ghcr.io/awsomefox/campfire:0.16.2@sha256:516da3f17567b28b93c2bcd641170220f59f4af549e32ec1ebb2758133c2e533`, listening on `8080/tcp` (`PORT=8080`).
- **Runtime Mode & Proxy**: `NODE_ENV=production`, `TRUST_PROXY=1`, `ORIGIN=https://<app_host>.<Sealos domain>`, and `TZ=Asia/Shanghai`.
- **Persistence**: `DATA_DIR=/data` backed by the `1Gi` ReadWriteOnce claim `vn-data`.
- **Health Probes**: Startup (`5s`, `failureThreshold: 30`) and readiness (`10s`) call `GET /readyz`; liveness (`30s`) calls `GET /healthz` on port `http`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Campfire RPG StatefulSet | 200m | 2 | 25Mi | 256Mi | 1Gi RWO `/data` |

Live Sealos cgroup sampling on `2` CPU / `256Mi` recorded `2/37` (`5.4%`) throttled CFS periods on cold start (`130.6MiB` memory) and `2/119` (`1.68%`) after admin setup, campaign creation, and a 60-second stability window (`147.5MiB`, `132ms` cumulative throttle time), with zero OOM kills and zero restarts.

## Why Deploy Campfire RPG on Sealos?

- **One-click deployment**: Launch Campfire RPG with persistent SQLite storage, HTTPS, and proxy-aware CORS/cookie settings from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Runs as a restricted non-root StatefulSet (`UID 1000`, `RuntimeDefault` seccomp, dropped capabilities) backed by `/readyz` and `/healthz` probes.
- **Pay-as-you-go resources**: Requests only `200m` CPU and `25Mi` memory while providing `2` CPU / `256Mi` headroom during NestJS cold starts.
- **Persistent storage**: Keeps SQLite WAL databases, battle maps, and campaign exports intact across Pod replacements.

## Deployment Guide

1. Open the [Campfire RPG template](https://sealos.io/products/app-store/campfire-rpg) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. No manual secret inputs are required.
3. A typical deployment completes in 2-3 minutes once the image is pulled. Wait for the StatefulSet to reach `1/1 Running` with `0` restarts and confirm `vn-data` is `Bound`.
4. Open the generated HTTPS address or App card; on first boot, Campfire shows **Light the fire — set up the first admin account**.
5. Enter your username, optional display name, and password, then click **Light the fire** to create the administrator account.
6. Click **New campaign**, pick a rule system (or **None / homebrew**), and click **Create campaign** to open the campaign workspace.

## Login and Access

Campfire RPG uses first-user local setup with no preseeded password. `GET /api/v1/auth/status` returns `{"setupRequired":true,"localLoginEnabled":true,"signupEnabled":false,"oidcEnabled":false}`.

1. Open `https://<app_host>.<Sealos domain>/`.
2. Fill **Username**, optional **Display name**, **Password**, and **Confirm password**, then click **Light the fire**.
3. Subsequent visits authenticate with the `campfire_session` httpOnly cookie (`scrypt`-hashed credentials, 30-day sliding window capped at 90 days).
4. Create scoped Personal Access Tokens (`cf_pat_...`) under **API tokens** (`/tokens`) for REST or MCP clients. Unauthenticated requests to `/api/v1/campaigns` return HTTP `401`.
5. No built-in email password recovery is enabled by default; server admins manage additional users and resets under **Admin** (`/admin`).

## Using Campfire RPG

### Campaigns, Rules, and MCP

After creating a campaign, the left sidebar provides **Dashboard**, **Party**, **Inventory**, **Encounters**, **Cast**, **My Notes**, **Quests**, **Session Zero**, **Storylines**, **Compendium**, **Library**, **World**, **NPCs**, **Factions**, **Sessions**, and **Timeline**. Install open rule packs from **Admin -> Rule systems** (`/admin/rules`) or operate with **None / homebrew**.

## Storage and Persistence

All persistent state lives under `/data` on the `1Gi` ReadWriteOnce volume `vn-data`, including the SQLite WAL database, uploaded portraits/maps under `/data/uploads`, and audit archives under `/data/audit-archives`. Live Pod replacement confirmed that the created `Sealos QA Final` campaign and authenticated session remained available with `/readyz` returning HTTP `200`.

## Scaling

Campfire RPG uses embedded SQLite (`better-sqlite3` in WAL mode) on a single `ReadWriteOnce` volume, so this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`). Do not scale horizontally across multiple Pods.

To handle larger map libraries or heavier campaign activity:

- Raise CPU and memory limits from Canvas along the Sealos resource ladder (for example `256Mi -> 512Mi` memory if large imports or rule packs increase RAM use).
- Expand the `/data` volume beyond `1Gi` if you store large battle maps or want to clear the `DISK_SPACE_LOW` readiness warning.

## Troubleshooting

### `/readyz` reports `degraded: true` with `disk: DISK_SPACE_LOW`

On the default `1Gi` volume, Campfire still returns HTTP `200` with `DATABASE_OK`, `WRITE_OK`, `SCHEMA_OK`, `WAL_OK`, and `QUICK_CHECK_OK`, while flagging `DISK_SPACE_LOW` as an advisory warning. Expand `/data` to `2Gi` or larger in Sealos if you upload many maps or want to clear the warning.

### Session cookies or API requests fail behind reverse proxy

Confirm `TRUST_PROXY=1` and `ORIGIN` matches the exact `https://<app_host>.<Sealos domain>` origin configured on the Ingress. Changing domains without updating `ORIGIN` triggers CORS rejections on browser requests.

### Getting Help

- [Campfire RPG Documentation](https://playcampfire.net)
- [Campfire RPG GitHub Issues](https://github.com/AwsomeFox/campfire/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

Campfire RPG is licensed under the MIT License (`MIT`), see the [Campfire RPG GitHub repository](https://github.com/AwsomeFox/campfire). This Sealos template follows the license of the `templates` repository.
