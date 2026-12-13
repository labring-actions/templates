# Deploy and Host Crucix on Sealos

Crucix is a self-hosted intelligence terminal that queries 29 open-source feeds in parallel and presents satellite fire detections, conflict events, markets, maritime chokepoints, radiation readings, orbital activity, news, and OSINT posts on one live dashboard. This Sealos template runs the official Crucix 2.0 image with persistent sweep history, a public HTTPS endpoint, SSE updates, and a measured resource profile.

![Crucix intelligence dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crucix/website-screenshot.webp)

## About Hosting Crucix

Crucix combines a Node.js Express server, an in-process intelligence sweep, a browser dashboard with a WebGL globe, and a local memory store. The server queries all configured sources in parallel, saves the raw result to `/app/runs/latest.json`, synthesizes the dashboard model, computes deltas against previous sweeps, and pushes updates to every connected browser through Server-Sent Events.

This template creates one Crucix StatefulSet, a 1Gi ReadWriteOnce volume at `/app/runs`, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The volume preserves sweep results, hot and cold memory files, and alert history across Pod replacement. The service listens on port `3117`, and the Ingress publishes it on a generated `*.sealoshzh.site` hostname with TLS.

The upstream dashboard has no account system. Anyone who can reach the public URL can view intelligence data, switch regions, change visual modes, and open the signal guide. Keep the route private when the data is sensitive, add an access-control layer in front of the Ingress, or remove the deployment after the analysis session.

## Common Use Cases

- **OSINT monitoring**: follow conflict events, military activity, thermal anomalies, maritime chokepoints, and nuclear-site readings in one workspace.
- **Market and macro research**: combine equity, crypto, energy, metals, rates, inflation, and employment indicators with geopolitical signals.
- **Newsroom and research support**: review geolocated news, RSS headlines, and social intelligence feeds with timestamps and deltas.
- **Emergency awareness**: track satellite fire detections, radiation readings, health alerts, and Internet outage signals.
- **Personal intelligence archive**: retain sweep history and hot/cold memory on persistent Sealos storage for later comparison.

## Dependencies for Crucix Hosting

The template supplies the Crucix StatefulSet, one persistent volume, Service, HTTPS Ingress, App entry, health probes, and restricted security context. You provide a Sealos namespace with quota for one Pod, `500m` CPU, `1024Mi` memory, and `1Gi` of persistent storage.

Crucix needs outbound HTTPS access to public data providers. Core sources include market data, satellite tracking, radiation monitoring, weather, conflict data, and news feeds. Several optional sources need free API keys, and the optional LLM layer needs a provider credential.

### Deployment Dependencies

- [Crucix GitHub repository](https://github.com/calesthio/Crucix) - Source code, architecture notes, data-source catalog, and operating guide
- [Crucix official website](https://www.crucix.live/) - Public product site and live demo reference
- [Crucix Dockerfile](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/Dockerfile) - Node.js 22 image build used by the published container
- [Crucix Docker Compose file](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/docker-compose.yml) - Port, environment file, and `/app/runs` volume definition
- [Crucix environment template](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/.env.example) - Supported data-source, LLM, Telegram, and Discord variables
- [Crucix container package](https://github.com/users/calesthio/packages/container/package/crucix) - GHCR image published by the project
- [Crucix API-key guide](https://github.com/calesthio/Crucix#api-keys-setup) - Registration links for optional data providers
- [Crucix GitHub issues](https://github.com/calesthio/Crucix/issues) - Upstream support and known issues
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Crucix StatefulSet**: one replica with one application container and one ReadWriteOnce volume.
- **Express application container**: runs `node server.mjs`, serves the dashboard, exposes the JSON and locale APIs, and streams live updates through `/events`.
- **Intelligence sweep engine**: queries 29 sources in parallel with `Promise.allSettled`, tolerates individual source failures, and records source success counts in `meta`.
- **Synthesis and delta engine**: converts raw source responses into the dashboard model, compares the current run with hot memory, and exposes new, escalating, and de-escalating signals.
- **`vn-appvn-runs` volume**: a 1Gi volume mounted at `/app/runs`; stores `latest.json`, `memory/hot.json`, cold snapshots, alert state, and the local cache used after restart.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `3117`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, disabled proxy buffering for event streams, and a 30-day cache rule for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated URL from Sealos Desktop and Launchpad.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, runs as UID/GID `1000` with `fsGroup: 1000`, disables privilege escalation, drops all capabilities, and mounts no service account token.

**Configuration:**

- **Image**: `ghcr.io/calesthio/crucix@sha256:67c5244b6acf216708882b93581038356e99adf76b6d98f0de4b13cfee201a17`
- **Startup command**: the image default `node server.mjs`; no shell wrapper or migration step is required.
- **Ports**: container `3117`, Service `80/tcp`, and public HTTPS through the root Ingress.
- **Public URL**: `https://<app_host>.<Sealos domain>`; `PUBLIC_URL` is optional and only affects the dashboard link printed by some notification commands.
- **Template inputs**: none. The template starts with core keyless sources enabled and no LLM, Telegram, or Discord integration.
- **Refresh interval**: `REFRESH_INTERVAL_MINUTES=15`; the first sweep starts immediately after the server binds and subsequent sweeps run every 15 minutes.
- **Timezone**: `TZ=Asia/Shanghai`.
- **Persistence**: `/app/runs` uses one 1Gi ReadWriteOnce claim on `openebs-backup`; sweep history survives Pod replacement.
- **Optional data keys**: add `FRED_API_KEY`, `FIRMS_MAP_KEY`, `EIA_API_KEY`, `AISSTREAM_API_KEY`, `ACLED_EMAIL`, `ACLED_PASSWORD`, or `CLOUDFLARE_API_TOKEN` as environment variables in the Sealos workload and restart the Pod.
- **Optional LLM layer**: set `LLM_PROVIDER` and `LLM_API_KEY`; supported providers include Anthropic, OpenAI, Gemini, OpenRouter, MiniMax, Mistral, Grok, and Ollama.
- **Optional notifications**: set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`, or the Discord bot or webhook variables, to enable alert delivery.
- **Health checks**: startup, readiness, and liveness probes request `/api/health` on port `3117`; the endpoint answers before the first sweep completes.
- **Authentication**: the upstream dashboard has no login, setup wizard, default account, or password recovery flow.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Crucix container | 50m | 500m | 102Mi | 1024Mi | 1Gi at `/app/runs` |
| `vn-appvn-runs` PVC | - | - | - | - | 1Gi |

Live Sealos validation covered a fresh 29-source sweep, a restart with an existing `latest.json`, dashboard interactions, and a 60-second representative window. A cold sweep completed in about 30 seconds. The later sweep returned 28 of 29 sources and 50 news items. Memory limits of `128Mi`, `256Mi`, and `512Mi` were OOMKilled during cold or restart sweeps; `1024Mi` completed with zero restarts. The passing sample peaked at `412.5Mi`, averaged `4.9m` CPU, and recorded `1.28%` CFS-throttled periods under the `500m` limit.

## Why Deploy Crucix on Sealos?

- **One-click intelligence stack**: create the dashboard, sweep engine, persistent memory, HTTPS route, and App entry from one template.
- **Persistent local history**: keep sweep snapshots and delta memory across Pod replacement on a managed volume.
- **Public HTTPS access**: use the generated Sealos certificate and domain from a desktop or mobile browser.
- **Measured resources**: start with a tested profile that covers the restart path and a full parallel sweep.
- **Kubernetes operations**: inspect Pods, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: raise CPU or memory from the StatefulSet resource card and expand storage from the volume controls.
- **Namespace isolation**: keep intelligence history and credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [Crucix template](https://sealos.io/products/app-store/crucix) and click **Deploy Now**.
2. Keep the generated application name and public host. The template needs no additional inputs.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas after deployment to watch the StatefulSet, volume claim, Service, Ingress, and Pod.
4. Wait until the Crucix Pod reports `1/1 Running` and the `vn-appvn-runs` claim reports `Bound`.
5. Open `https://<app-host>`.
6. Wait 30-60 seconds for the first intelligence sweep. The loading page changes to the dashboard when data is ready.
7. Confirm `https://<app-host>/api/health` returns `status: ok` and a non-empty `lastSweep`.
8. Add optional API keys or LLM settings as environment variables in the workload, then restart the Pod.

## Access and First Login

The entry is `https://<app-host>`. Crucix has no username, password, default administrator account, or sign-up flow. Every visitor who can reach the URL sees the dashboard directly.

First use:

1. Open the public URL and wait for the loading screen to finish.
2. Confirm the top bar reports a sweep duration and a source count.
3. Select a region such as **EUROPE** or **ASIA PACIFIC** to move the globe or map.
4. Toggle **VISUALS FULL** to **VISUALS LITE** when the client GPU is limited.
5. Use **GLOBE MODE** to switch between the 3D globe and the flat map.
6. Open **What Signals Mean** for the plain-language signal glossary.
7. Review the sensor grid, cross-source signals, risk gauges, nuclear watch, space watch, news ticker, and OSINT stream.

Treat the public URL as sensitive. The application has no built-in access control during validation; the tested route was reachable without credentials.

## Using Crucix

- **Sensor grid**: review air activity, thermal spikes, SDR coverage, maritime chokepoints, nuclear sites, conflict events, health alerts, world news, OSINT posts, and space activity.
- **Region filters**: focus the map and summary counts on the world, Americas, Europe, Middle East, Asia Pacific, or Africa.
- **Cross-source signals**: read correlated findings with severity and source context.
- **Risk gauges**: inspect VIX, high-yield spread, dollar index, jobless claims, mortgage rates, M2 supply, and national debt.
- **Nuclear watch**: compare radiation readings from Safecast and EPA RadNet.
- **Space watch**: review recent orbital objects, military satellites, Starlink, OneWeb, and ISS tracking.
- **Live updates**: the browser consumes `/events` and receives new dashboard data after each sweep.
- **JSON access**: query `/api/data` for the latest synthesized model, `/api/health` for sweep status, and `/api/locales` for the active and supported languages.

The validated instance returned `{"current":"en","supported":[{"code":"en","name":"English"},{"code":"fr","name":"French"}]}` from `/api/locales`. The dashboard showed English content and completed region, visual-mode, glossary, and projection interactions in the browser.

## Scaling

The template runs one Crucix replica. The in-process sweep state, hot/cold memory files, and one ReadWriteOnce volume assume one active writer. Multiple replicas would duplicate outbound sweeps, compete for the same memory files, and increase provider rate-limit pressure. Horizontal scaling needs an external scheduler, shared coordination, and a shared database; that topology is outside this tested template.

Vertical scaling is available from the StatefulSet resource card. The validated profile uses a `50m` CPU request, a `500m` CPU limit, a `102Mi` memory request, and a `1024Mi` memory limit. Keep at least `1024Mi` for the restart path, and raise the memory limit before enabling many optional feeds or a large local history.

The `/app/runs` volume starts at 1Gi. Expand it from the StatefulSet volume controls as sweep history, cold memory, and alert records grow. Back up `/app/runs` before major version upgrades or namespace migrations.

## Troubleshooting

### The Pod restarts with exit code 137

The sweep exceeded the container memory limit. Raise the memory limit to `1024Mi` or higher and restart the Pod. In validation, `128Mi`, `256Mi`, and `512Mi` were OOMKilled; `1024Mi` completed a restart with `latest.json` present.

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'
```

### The page stays on the loading screen

The first sweep normally takes 30-60 seconds. Check sweep progress and source counts:

```bash
curl https://<app-host>/api/health
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

Wait for `sweepInProgress: false` and a non-empty `lastSweep`. A `503` response during a Pod restart is expected until the new container binds port `3117`.

### Several news or OSINT sources are missing

Crucix degrades gracefully when a provider is unreachable. In the HZH validation cluster, RSS endpoints timed out while 28 of 29 sources still returned data. Confirm outbound HTTPS access from the namespace, then review the source-specific timeout or rate-limit message in the log.

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -E 'RSS fetch failed|Sweep complete'
```

### Optional API keys have no effect

Crucix reads environment variables at process start. Add the key to the StatefulSet environment, restart the Pod, and confirm the next sweep log reports the expected source. The `.env.example` reference lists the exact variable names.

### The log contains an `xdg-open` warning

The container tries to open a local browser after binding. The image has no desktop session, so it logs `xdg-open: not found` once and continues serving the dashboard. Treat this message as informational.

### Getting Help

- [Crucix usage guide](https://github.com/calesthio/Crucix#readme)
- [Crucix API-key setup](https://github.com/calesthio/Crucix#api-keys-setup)
- [Crucix GitHub issues](https://github.com/calesthio/Crucix/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Crucix is licensed under the [GNU Affero General Public License v3.0](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
