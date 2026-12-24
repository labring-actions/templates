# Deploy and Host Slaanesh on Sealos

Slaanesh is a self-hosted video game tracker for managing your played games, active playthroughs, backlog, wishlist, ratings, and CSV backups with SQLite storage and optional IGDB metadata lookup. This Sealos template runs the digest-pinned `ghcr.io/h-quer/slaanesh` image as a single-replica StatefulSet with a `1Gi` ReadWriteOnce volume at `/usr/src/app/data`, exposed over HTTPS with zero external database dependency.

![Slaanesh dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/slaanesh/website-screenshot.webp)

## About Hosting Slaanesh

Slaanesh replaces spreadsheets and third-party game tracking services with a fast, single-user web app backed by an embedded SQLite database (`better-sqlite3` in WAL mode) and local cover art storage. Users organize titles across **Overview**, **Playing**, **Played**, **Backlog**, and **Wishlist**, visualize statistics across platforms and years, and export or import records as CSV backups at any time.

This template pins `ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13` (multi-file Node 22 Express + React 19 bundle) and mounts `/usr/src/app/data` onto a `1Gi` ReadWriteOnce PVC on `openebs-backup`. Optional `igdb_client_id` and `igdb_client_secret` inputs pass Twitch/IGDB API credentials for live metadata and cover art lookup. When left empty, the server still boots cleanly and renders the full dashboard with a banner noting that IGDB credentials are missing.

Live validation on 2026-12-24 in Sealos namespace `ns-pt2kqczm` confirmed clean startup logs (`Server running on http://localhost:3000`), HTTP `200` on `/`, browser rendering of **Overview**, **Playing**, **Played**, **Backlog**, **Wishlist**, **Import**, **Export**, **Settings**, and **About**, and zero CFS throttling at the tuned `2` CPU / `128Mi` profile (`48.5MiB` memory, zero OOM kills, zero restarts).

## Common Use Cases

- **Personal game backlog management**: Track titles you are currently playing, have completed, plan to play, or keep on a wishlist.
- **Playthrough and rating analytics**: View statistics by year, platform, completion status, and rating across your library.
- **Self-hosted CSV-portable archive**: Keep your entire tracking history in local SQLite with one-click CSV import and export.
- **IGDB-powered metadata lookup**: Pair dedicated Twitch/IGDB API credentials to fetch game descriptions, genres, release dates, and cover art locally.

## Dependencies for Slaanesh Hosting

- A Sealos namespace supporting one single-replica StatefulSet, one `1Gi` ReadWriteOnce PVC on `openebs-backup`, one ClusterIP Service, and one TLS Ingress.
- Optional Twitch/IGDB API credentials (`IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`) if you want automatic IGDB metadata and cover art fetching. Follow the [IGDB API account creation guide](https://api-docs.igdb.com/#account-creation) to generate dedicated credentials.
- A modern desktop or mobile browser.

### Deployment Dependencies

- [Slaanesh GitHub repository](https://github.com/h-quer/Slaanesh) — Source code, Docker Compose guide, screenshots, and issue tracker.
- [Official docker-compose.yml](https://github.com/h-quer/Slaanesh/blob/main/docker-compose.yml) — Upstream port (`3000`), environment variables, and `/usr/src/app/data` volume contract.
- [IGDB API documentation](https://api-docs.igdb.com/#account-creation) — Setup instructions for optional `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` credentials.
- [GPL-3.0 license](https://github.com/h-quer/Slaanesh/blob/main/LICENSE) — Upstream open-source license.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, storage, and networking guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/slaanesh`)**: Declares title, repository URL, author `h-quer`, bilingual descriptions and README links, `512x512` PNG icon, dashboard screenshot, `game` and `tool` categories, generated `app_name` and `app_host`, and optional `igdb_client_id` and `igdb_client_secret` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single fixed replica (`minReplicas: "1"`, `maxReplicas: "1"`, `revisionHistoryLimit: 1`), `automountServiceAccountToken: false`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13` on port `3000`, serving the React SPA and Express REST API.
- **Persistent volume (`vn-usrvn-srcvn-appvn-data`)**: `1Gi` ReadWriteOnce PVC on `openebs-backup` mounted at `/usr/src/app/data` for `slaanesh.db` (SQLite WAL) and downloaded cover images under `covers/`.
- **ClusterIP Service & TLS Ingress (`${{ defaults.app_name }}`)**: Maps Service port `80` to container port `3000` and publishes `https://<app-host>.<Sealos domain>` with managed TLS and `32m` request-body limits.

**Configuration:**

- **Image and tag**: `ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13` (revision `c5f13cd1a5f78cdde17b446f66668b5fe0a468bc`) with `imagePullPolicy: IfNotPresent`.
- **Ports and routes**: Container port `3000` mapped to Service port `80` and TLS Ingress `/`. HTTP `GET /` returns `200`; SPA fallback serves client routes.
- **Optional inputs**: `igdb_client_id` (`IGDB_CLIENT_ID`, default `''`) and `igdb_client_secret` (`IGDB_CLIENT_SECRET`, default `''`). Leave empty to boot immediately, or supply Twitch/IGDB credentials to enable metadata search.
- **Environment variables**: `NODE_ENV=production` and `PORT=3000`.
- **Persistence and probes**: `/usr/src/app/data` (`1Gi` ReadWriteOnce) stores `slaanesh.db` and `covers/`. Startup, readiness, and liveness probes target `GET /` on port `http` (`3000`).
- **First-boot behavior**: On an empty `/usr/src/app/data` volume, Slaanesh initializes `slaanesh.db` in WAL mode and creates `/usr/src/app/data/covers`. Missing IGDB credentials show a non-fatal warning banner rather than blocking startup.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | --- |
| Slaanesh main container (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | `1Gi` ReadWriteOnce at `/usr/src/app/data` |

Live tuning on 2026-12-24 in `ns-pt2kqczm` showed `200m / 256Mi` throttled `60/84` periods (`71.4%`), `500m / 128Mi` throttled `14/66` (`21.2%`), and `1 / 128Mi` throttled `9/40` (`22.5%`). Raising CPU to `2` with `128Mi` memory (`200m / 12Mi` requests) delivered `0/32` throttled periods, `48.5MiB` memory usage, zero OOM kills, and zero restarts.

## Why Deploy Slaanesh on Sealos?

- **One-click deployment**: Launch the StatefulSet, `1Gi` persistent volume, Service, and HTTPS Ingress from one template.
- **Kubernetes foundation**: Inspect Pods, PVCs, logs, and events directly in Canvas or via `kubectl`.
- **Pay-as-you-go resources**: Sized to the measured `2` CPU / `128Mi` profile with `200m / 12Mi` requests.
- **Persistent storage**: SQLite database and cover art remain intact across Pod restarts.
- **Public HTTPS**: Automatic TLS termination managed by Sealos Ingress.
- **Canvas operations**: Update `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` or restart the workload visually.
- **Sealos AI dialog**: Troubleshoot container logs, events, and storage usage from the built-in assistant.
- **Resource cards**: Adjust CPU, memory, and volume capacity directly in the console.

## Deployment Guide

1. Open the [Slaanesh template](https://sealos.io/products/app-store/slaanesh) and click **Deploy Now**.
2. Keep or customize `app_name` and `app_host`. Optionally enter `igdb_client_id` and `igdb_client_secret` for IGDB search, or leave them empty to add later in Canvas. Deployment typically completes in 2-3 minutes.
3. Open Canvas and verify the StatefulSet is `1/1 Ready`, `vn-usrvn-srcvn-appvn-data-<app-name>-0` is `Bound`, and the Pod has zero restarts.
4. Confirm the public endpoint returns HTTP `200`:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "https://<app-host>.<Sealos domain>/"
```

5. Open `https://<app-host>.<Sealos domain>/` in your browser to browse **Overview**, **Playing**, **Played**, **Backlog**, **Wishlist**, or import a CSV archive.
6. Delete the test Instance and retained PVC when finished.

## Access and Authentication

Slaanesh ships with no built-in user login, signup form, default administrator account, or password recovery flow. Opening `https://<app-host>.<Sealos domain>/` enters the tracker directly. Protect the Ingress or place an external authentication proxy in front of it if exposing sensitive personal data on a shared network.

## Using Slaanesh

- **Overview**: Inspect game totals, playthrough counts, platform distributions, and yearly arrivals.
- **Library views**: Switch between **Playing**, **Played**, **Backlog**, and **Wishlist**.
- **IGDB search & cover art**: Click **Indulge** once `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` are configured to search and add titles.
- **CSV import & export**: Use **Import** and **Export** in the top bar for regular backups outside the PVC.

## Scaling

Keep Slaanesh at exactly `1` replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). It uses local SQLite (`better-sqlite3` in WAL mode) on a `1Gi` `ReadWriteOnce` volume, so horizontal replicas cannot share the database safely.

Scale vertically in Canvas using the StatefulSet resource card. The validated baseline is `200m / 12Mi` requests and `2` CPU / `128Mi` limits. If importing large libraries or storing many downloaded cover images, expand memory to `256Mi` and grow the `vn-usrvn-srcvn-appvn-data` PVC in Canvas.

## Troubleshooting

### Warning Banner: "IGDB API credentials missing"

**Symptoms:** The top banner displays `Warning: IGDB API credentials missing. Indulgence is restricted.`

**Cause and fix:** Slaanesh requires Twitch/IGDB credentials for game metadata search. Create a dedicated Twitch application per the [IGDB docs](https://api-docs.igdb.com/#account-creation), set `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET` in Canvas, and restart the Pod.

### SQLite Permission Errors or Corrupt Database Warnings

**Symptoms:** Startup logs report read-only or permission errors on `/usr/src/app/data/slaanesh.db`.

**Cause and fix:** Confirm the PVC is `Bound` and `fsGroup: 1000` is set on the StatefulSet Pod spec. Restore from your latest CSV export if a database file was corrupted outside a clean shutdown.

For upstream bug reports, open an issue in [h-quer/Slaanesh](https://github.com/h-quer/Slaanesh/issues). For platform issues, see [Sealos documentation](https://sealos.io/docs).

## License

Slaanesh is licensed under [GPL-3.0](https://github.com/h-quer/Slaanesh/blob/main/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
