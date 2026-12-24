# Deploy and Host Maigret on Sealos

Maigret is an open-source OSINT tool that builds a profile dossier from a username by checking thousands of websites, extracting public account data, and visualizing the connections as a graph. This Sealos template runs the official Maigret 0.6.7 web image as one StatefulSet with persistent settings and site data, HTTPS ingress, and downloadable CSV, NDJSON, PDF, and HTML reports.

![Maigret official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/maigret/website-screenshot.webp)

## About Hosting Maigret

Maigret checks a username across `10,000+` supported sites, extracts available profile identifiers, performs recursive lookups when new usernames or IDs are discovered, and presents the result as a live progress graph, a combined graph, and per-username reports. The validated release uses a database of `28,458` sites and checks the top `500` sites by default in Fast check mode. Full check mode expands the search to the complete database.

This template deploys the official `soxoj/maigret:web` image on container port `5000` behind a ClusterIP Service and a TLS-enabled root Ingress. A 1Gi ReadWriteOnce volume mounted at `/data` stores `web_settings.json`, the auto-updated site database at `/data/.maigret/data.json`, uploads, optional cookies, and the local PDF placeholder image. The generated `flask_secret_key` signs browser sessions and CSRF tokens.

Maigret has no built-in user accounts or login screen. Anyone who can reach the public URL can start scans, read history, download reports, and change Settings. Use an external authentication proxy or network restriction before sharing the URL, and store only investigation data that is appropriate for the deployment's access boundary.

## Common Use Cases

- **Username discovery**: check where a chosen username appears across a broad set of social networks, forums, developer sites, and niche communities.
- **OSINT research**: gather public profile links and extracted identifiers into one graph and export structured reports for an investigation file.
- **Security and brand monitoring**: investigate impersonation, reuse of a handle, or unintended account exposure across third-party services.
- **Analyst workspaces**: keep custom timeouts, tags, excluded tags, site lists, and proxy settings in a persistent self-hosted workspace.
- **Private proxy-routed scanning**: route requests through an HTTP/SOCKS proxy, Tor gateway, or I2P gateway configured in Settings.
- **Report handoff**: download CSV, NDJSON JSON, PDF, and HTML reports for review or archival before the Pod is replaced.

## Dependencies for Maigret Hosting

The template supplies the Maigret application image, startup ConfigMap, persistent volume, health probes, ClusterIP Service, HTTPS Ingress, generated hostname, and Sealos App entry. One namespace needs capacity for one StatefulSet Pod with declared limits of `2` CPU and `1024Mi` memory, plus `1Gi` persistent storage. No external database, Redis, object storage, message broker, or AI provider is required.

The Pod needs outbound internet access to GitHub for site-database updates and to scanned sites for username checks. A restricted egress network, DNS filtering, or site-side WAF can produce `Unknown` results for some sites; configure a reachable proxy in Settings when needed. The browser needs HTTPS access to the generated Ingress URL.

### Deployment Dependencies

- [Maigret official website](https://maigret.app/) - Project overview, documentation entry points, and reporting examples
- [Maigret documentation](https://maigret.readthedocs.io/) - User guides, features, settings, and command reference
- [Quick start guide](https://maigret.readthedocs.io/en/latest/quick-start.html) - Getting started with username searches
- [Installation guide](https://maigret.readthedocs.io/en/latest/installation.html) - Python, Docker, and optional PDF dependency setup
- [Settings documentation](https://maigret.readthedocs.io/en/latest/settings.html) - Timeouts, site selection, proxy options, and database auto-update
- [Docker and web interface guide](https://github.com/soxoj/maigret/blob/aad74efc0a18bbd42374bc66f0e2e3f2e7ea6cd2/README.md#docker) - Official `soxoj/maigret:web` launch commands and web UI notes
- [Dockerfile source](https://github.com/soxoj/maigret/blob/aad74efc0a18bbd42374bc66f0e2e3f2e7ea6cd2/Dockerfile) - Web image entrypoint, port `5000`, and runtime dependencies
- [Maigret GitHub repository](https://github.com/soxoj/maigret) - Source code, releases, issues, and contribution guides
- [Maigret troubleshooting guide](https://github.com/soxoj/maigret/blob/main/TROUBLESHOOTING.md) - Upstream diagnostics for blocked sites, proxies, and timeouts
- [Maigret GitHub issues](https://github.com/soxoj/maigret/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Maigret StatefulSet**: one replica running the official `soxoj/maigret:web` image on container port `5000/tcp`. The container runs as the primary business workload and starts the web interface through the mounted startup script.
- **Startup ConfigMap**: named `${{ defaults.app_name }}` with the single key `vn-optvn-maigretvn-startvn-sh`, mounted at `/opt/maigret/start.sh` through `subPath`. The script configures log filtering, prepares the local PDF placeholder, and calls the official `maigret.maigret:run` web entrypoint with `--web 5000`.
- **Persistent data volume**: one 1Gi ReadWriteOnce claim named `vn-data` mounted at `/data`. It stores `/data/web_settings.json`, the site database at `/data/.maigret/data.json`, `/data/.maigret/blank.png`, uploads under `/data/uploads`, and optional cookies at `/data/cookies.txt`.
- **Application Service**: a ClusterIP Service exposes port `80/tcp` and forwards it to the container's `http` port `5000/tcp` for the Ingress and health probes.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/` with TLS, a `32m` request-body limit, 64k header and proxy buffers, 300-second proxy read and send timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Security context**: the Pod runs as UID and GID `1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all Linux capabilities dropped, and the service-account token unmounted.

**Configuration:**

- **Application image**: `soxoj/maigret@sha256:0fbae2f3b9b16ff781a6dca5364aa9d9b2a98585856c6247419df587753854ce`, the official Maigret 0.6.7 web image.
- **Generated defaults**: `app_name` and `app_host` use `maigret-<random>`; `flask_secret_key` generates a random 64-character value. The template has no required deployment inputs.
- **Ports and routes**: Maigret listens on `5000/tcp`; Service port `80/tcp` reaches it through the root Ingress. The web UI uses `/`, `/api/sites`, `/api/scan`, `/live/<job-id>`, `/results/<session>`, `/history`, and `/reports/<path>`.
- **Public URL and access mode**: the Ingress host and App entry use `https://<app_host>.<Sealos domain>`. The official web UI provides no built-in authentication, so the public URL is open to any visitor who can reach it unless an external gateway restricts access.
- **Persistence**: `/data` is a 1Gi ReadWriteOnce volume. Settings and the auto-updated site database survive Pod replacement; generated reports under `/tmp/maigret_reports` and in-memory job history do not. Copy reports before replacing the Pod.
- **Database updates**: startup checks the auto-updated site database and stores the result in `/data/.maigret/data.json`. The validated first start downloaded `28,458` sites; when the update source is unreachable, Maigret falls back to its bundled database.
- **Search defaults**: Fast check uses the top `500` sites; Full check uses the complete `28,458`-site database. Settings defaults include a `10`-second request timeout, `500` top sites, tag and country filters, an explicit site list, HTTP/SOCKS proxy fields, Tor and I2P proxy fields, permutation, recursive-search, extraction, and domain-check switches.
- **Environment**: `TZ=Asia/Shanghai`, `HOME=/data`, `FLASK_HOST=0.0.0.0`, `PORT=5000`, `FLASK_SECRET_KEY` from the generated default, and `PYTHONUNBUFFERED=1`. The container working directory is `/data`, so relative settings and cookie files stay on the persistent volume.
- **Health probes**: startup, readiness, and liveness send HTTP `GET /` to port `5000`. The startup probe allows five minutes with a five-second period; readiness runs every `10` seconds; liveness runs every `30` seconds.
- **Runtime log hygiene**: the startup wrapper quiets Werkzeug access logs, recurring site-override messages from `maigret.sites`, and per-site `403` or timeout warnings that are already represented as `Unknown` rows in scan results. Application errors remain visible for diagnosis.
- **PDF image handling**: the wrapper copies the upstream blank PNG to `/data/.maigret/blank.png` and directs PDF report image resolution to that local placeholder. PDF reports keep complete text and result tables without outbound avatar fetches; CSV, NDJSON JSON, and HTML reports remain available.
- **Ingress limits**: request bodies are capped at `32m`, TLS redirect is enabled, proxy buffering is disabled for streaming scan progress, and read and send timeouts are 300 seconds for long scans.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maigret container | 200m | 2 | 102Mi | 1024Mi | 1Gi at `/data` |

Live Sealos validation showed `500m` CPU throttling in `129/190` CFS periods (`67.9%`) and `1` CPU throttling in `85/304` periods (`28.0%`). The final `2` CPU and `1024Mi` tier completed a default Fast check, graph and profile review, four report downloads, and a 70-second stability window with zero throttled CFS periods, `1.02`-core peak CPU usage (`51%` of the limit), `486.9Mi` peak memory, `464.3Mi` to `464.8Mi` steady memory, and zero restarts. A `512Mi` trial was OOMKilled while rendering the PDF report for `65` claimed profiles, so `1024Mi` is the tested memory minimum.

## Why Deploy Maigret on Sealos?

- **One-click web deployment**: create the ConfigMap, StatefulSet, persistent volume, Service, HTTPS Ingress, and App entry from a single template.
- **Managed public HTTPS**: receive a Sealos domain and certificate without operating a separate reverse proxy.
- **Persistent database and settings**: keep site-database downloads and web preferences on `/data` across Pod replacements.
- **Measured resource profile**: start from tested CPU and memory tiers with recorded throttling, memory, and OOM evidence.
- **Kubernetes observability**: inspect the Pod, StatefulSet, Service, Ingress, ConfigMap, PVC, events, and logs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: scale CPU, memory, and storage from resource cards as concurrency or dataset size grows.
- **Flexible egress**: add an HTTP/SOCKS, Tor, or I2P proxy from Settings when target sites block datacenter addresses.
- **Private infrastructure**: keep investigation settings, cookies, and reports in a namespace that you control.
- **Fast upgrades**: replace the image or restart the Pod while retaining `/data` and the existing site database.

## Deployment Guide

1. Open the [Maigret template](https://sealos.io/products/app-store/maigret) and click **Deploy Now**.
2. Keep the generated application name and public host, or choose your own valid names, then submit the deployment. No credentials or API keys are required at deploy time.
3. A typical deployment completes in 2-3 minutes; the first start also downloads the site database and can take longer while the image is pulled. Open Canvas to watch the ConfigMap, StatefulSet, Pod, Service, Ingress, and PVC.
4. Wait for the Maigret Pod to report `1/1 Running`.
5. Open `https://<app-host>` in a browser. The Maigret Web Interface opens directly; there is no login form.
6. Enter a username such as `octocat`, keep **Fast check (500 sites)**, and click **Start Search**.
7. Watch checked and found counts on the Live Results graph. When the status reads `Completed`, click **Analyze** to open the result page.
8. Open the individual report section to download CSV, JSON, PDF, and HTML reports, then open **History** to confirm the completed session is listed.
9. Open **Settings** to adjust timeout, top-site count, tags, site list, or proxy settings before running heavier scans.
10. Restrict access through an external authentication proxy or network policy before sharing the URL with a wider audience.

## Access and First Login

The public entry is `https://<app-host>`. Maigret provides no built-in account system, username, password, or first-user setup. Every visitor who can reach the URL can open the search page, view `/history`, download files from `/reports/<path>`, and save changes through Settings.

First use:

1. Open `https://<app-host>`.
2. Confirm the **Maigret Web Interface** heading and the search form appear.
3. Enter a username and click **Start Search**.
4. Wait for the Live Results page to reach `Completed`, then click **Analyze**.
5. Open **Settings** to configure a proxy, timeout, tags, or site list for your network.

There is no password recovery flow because the application stores no user credentials. Access control belongs at the platform or network layer: use an authenticated reverse proxy, IP allowlist, private network route, or namespace-level policy. The template generates `FLASK_SECRET_KEY` for session and CSRF protection, and changing it invalidates existing browser sessions.

## Using Maigret

- **Fast check**: scans the top `500` sites by default and completes quickly for routine username lookups.
- **Full check**: scans the complete site database (`28,458` sites in the validated database) and can take substantially longer.
- **Live results**: shows checked progress, found count, and an interactive graph while the scan runs.
- **Search results**: lists claimed profiles and provides per-username CSV, JSON, PDF, and HTML report downloads plus a combined graph.
- **History**: lists completed jobs stored in Pod memory for the current Pod lifetime.
- **Settings**: saves timeout, top sites, tags, excluded tags, site list, HTTP/SOCKS proxy, Tor proxy, I2P proxy, permutation, recursive search, extraction, and domain checks to `/data/web_settings.json`.
- **Report formats**: CSV provides a row per checked site; JSON is newline-delimited JSON; PDF includes the complete result text with a local placeholder image; HTML provides a rich browser report with original profile links.

The validated flow searched `octocat` with the default Fast check. The UI queued `510` sites, completed `424` checks, and reported `65` claimed profiles including `GitHub` at `https://github.com/octocat`. Clicking **Analyze** loaded the combined graph and individual report; CSV, JSON, PDF, and HTML downloads all returned HTTP `200`, the PDF started with `%PDF-`, the NDJSON file parsed into `80` objects, and `/history` listed the session. A missing static asset returned HTTP `404`.

## Scaling

The template runs one StatefulSet replica. Search jobs, live progress streams, and `/history` entries live in Pod memory, reports are written to `/tmp/maigret_reports`, and the site database and settings live on a ReadWriteOnce `/data` volume. Keep `replicas` at `1` unless you first add shared job state, shared report storage, and coordinating infrastructure outside this template.

Adjust CPU and memory from the Maigret StatefulSet resource card. The tested profile uses a `200m` CPU request, a `2` CPU limit, a `102Mi` memory request, and a `1024Mi` memory limit. Higher concurrency, Full check across the complete database, multiple simultaneous users, or very large reports can justify moving to `3` or `4` CPUs and `2048Mi` memory. Keep requests aligned with the Sealos resource ladder when raising limits.

The `/data` volume starts at 1Gi and stores settings, cookies, uploads, the PDF placeholder, and the auto-updated site database (about 9.9MB in the validated run). Expand the claim when storing larger cookie jars, uploads, or additional datasets. Back up `/data` before replacing or resizing the volume; reports and in-memory history need separate export because they live outside `/data`.

## Troubleshooting

### The Pod is OOMKilled during Full check or PDF report generation

The validated `512Mi` memory limit was OOMKilled while generating a PDF report for `65` claimed profiles. The `1024Mi` tier completed the same flow without restarts and settled near `464Mi`. Raise the memory limit to at least `1024Mi`, lower the top-site count in Settings, or use Fast check for routine scans before running Full check.

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-name>-0 --tail=120
```

### Many sites return Unknown or the scan takes several minutes

Maigret records remote `403`, `429`, timeout, and challenge responses as `Unknown` in CSV and NDJSON output. Fast check can complete hundreds of checks while some blocked sites wait for their timeouts. Open **Settings**, set a working HTTP/SOCKS proxy under **Proxy**, or adjust timeout and site filters; Tor and I2P gateways must also be reachable from the Pod. Check egress connectivity from the container and review the upstream troubleshooting guide.

```bash
kubectl exec -n <namespace> <app-name>-0 -- python -c "import requests; print(requests.get('https://github.com/octocat', timeout=10).status_code)"
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'warning|error|timeout|403|proxy'
```

### Reports or History disappear after a Pod replacement

Maigret writes generated reports to `/tmp/maigret_reports` and keeps the `/history` index in Python memory. A Pod restart clears both. Download the CSV, JSON, PDF, or HTML files before deleting or recreating the Pod. Settings at `/data/web_settings.json` and the site database at `/data/.maigret/data.json` stay on the persistent volume.

```bash
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /data/web_settings.json /data/.maigret/data.json
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /tmp/maigret_reports 2>/dev/null || true
```

### The Settings site picker is slow or `/api/sites` takes several seconds

The site picker loads names and main URLs from the full `28,458`-site database on demand. In live validation, `/api/sites` returned HTTP `200` with `56,501` entries after about `9` seconds. This delay is expected; wait for the request to finish and avoid repeated concurrent reloads. Confirm the Pod is Ready and has CPU headroom before treating the delay as a failure.

```bash
curl -sS -o /dev/null -w '%{http_code} %{time_total}s\n' "https://<app-host>/api/sites"
kubectl get pod -n <namespace> <app-name>-0 -o wide
```

### The public URL opens without a password

This is the upstream Maigret web interface behavior. The template does not add an account system or bundled credentials. Put an authenticated reverse proxy, network allowlist, or private network boundary in front of the Ingress before sharing the deployment, and change the generated `flask_secret_key` only through the template defaults or workload environment when rotating sessions.

```bash
kubectl get ingress,svc,pod -n <namespace> | grep <app-name>
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A20 'env:'
```

### Getting Help

- [Maigret documentation](https://maigret.readthedocs.io/)
- [Settings documentation](https://maigret.readthedocs.io/en/latest/settings.html)
- [Maigret troubleshooting guide](https://github.com/soxoj/maigret/blob/main/TROUBLESHOOTING.md)
- [Maigret GitHub issues](https://github.com/soxoj/maigret/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Maigret is licensed under the [MIT License](https://github.com/soxoj/maigret/blob/main/LICENSE). Use the tool for lawful and authorized research, and follow applicable privacy and data-protection rules in your jurisdiction.
