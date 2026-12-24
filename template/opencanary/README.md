# Deploy and Host OpenCanary on Sealos

OpenCanary is Thinkst Canary's open-source network honeypot that presents convincing service decoys and emits structured JSON events whenever someone interacts with them. This Sealos template runs the digest-pinned `0.9.10` image as one non-root Deployment, publishes its Synology NAS HTTP decoy through a generated HTTPS endpoint, and streams every captured request to Kubernetes logs.

![OpenCanary official documentation homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opencanary/website-screenshot.webp)

## About Hosting OpenCanary

Upstream OpenCanary supports many protocols, including HTTP, HTTPS, FTP, SSH, Telnet, SMB, MySQL, MSSQL, Redis, VNC, and port scanning. A Sealos template publishes a single standard HTTP Ingress, so this template enables the HTTP module with the `nasLogin` Synology DiskStation skin on unprivileged container port `8080`. The Ingress terminates TLS and forwards public HTTPS requests to that port. All other OpenCanary protocol modules stay disabled in the template configuration.

The template packages the `linux/amd64` image `docker.io/thinkst/opencanary@sha256:3908c4eaebf12d71db222d105f3e11d1aea5fab9ee635de94960ddb7c73551e4`, built from upstream commit `dedc8e37305d0bc412edbdd9e2bcbd79788a080f` (`0.9.10`). One ConfigMap supplies `/etc/opencanaryd/opencanary.conf`; one Deployment runs the installed Twisted entry point as UID/GID `65534:65534`; one ClusterIP Service, one root TLS Ingress, and one Sealos App entry publish the decoy. The template creates no database, cache, object storage bucket, Secret, Job, or persistent volume.

Live validation on 2026-12-22 confirmed the browser-rendered NAS login page, HTTP `302` redirect from `/` to `/index.html`, HTTP `405` for unsupported methods, HTTP `404` for a missing asset, and the invalid-login message after submitting credentials. The final `2` CPU / `128Mi` rollout reached Ready in `3.45` seconds and served HTTP `200` at `3.66` seconds. A `64.53`-second cgroup window covering two rounds of actions recorded a `0.6564`-core cold-start peak (`32.82%` of the limit), `0.0411` cores maximum after Ready, `47.21Mi` peak memory, `0/206` throttled CFS periods, zero OOM kills, zero restarts, and zero readiness flaps.

Because requests pass through the Sealos Ingress proxy, OpenCanary records the proxy's internal address in `src_host`. The decoy remains useful for detecting HTTP probes and credential-submission attempts, while attribution to the original public client IP requires host networking on a separate Linux host.

## Common Use Cases

- **Internal HTTP decoy**: Publish an obscure HTTP address that mimics a NAS login page and alerts the security team when someone probes or submits credentials to it.
- **Reconnaissance detection**: Capture unsolicited `GET` requests, user agents, public Host headers, and unsupported HTTP methods aimed at a pseudo-service.
- **Credential-stuffing telemetry**: Record the usernames, passwords, and client fingerprints submitted to a controlled decoy so a SIEM or log pipeline can correlate attack waves.
- **Security training and tabletop exercises**: Give defenders a realistic, self-hosted target for practicing detection engineering, alert triage, and log onboarding without exposing real infrastructure.
- **Detection pipeline testing**: Validate log collection, parsing, retention, and alert routing for structured JSON security events generated on demand.

## Dependencies for OpenCanary Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica Deployment, one ConfigMap, one ClusterIP Service, one TLS Ingress, and one App entry. The validated profile requests `200m` CPU and `12Mi` memory, with limits of `2` CPU and `128Mi` memory.
- No persistent volume, database, Redis, KubeBlocks Cluster, ObjectStorageBucket, or Secret. Configuration lives in the template ConfigMap and events stream to stdout.
- A browser or `curl` for verification. Live validation used Chromium through ego-browser and `curl 8.7.1`.
- No mandatory deployment inputs. `app_name` and `app_host` both default to `opencanary-${{ random(8) }}`.
- Optional cluster log collection (for example Fluent Bit, Vector, or a platform log service) when events must outlive individual Pods or feed a SIEM. The template itself writes console logs only.
- Outbound network access is unnecessary for the HTTP decoy. Upstream webhook, HPFeeds, and Correlator integrations are available if you extend the ConfigMap and network policy yourself.

### Deployment Dependencies

- [OpenCanary official website](https://opencanary.org/) — Redirects to the maintained English documentation.
- [OpenCanary documentation](https://opencanary.readthedocs.io/en/latest/) — Installation, configuration, service profiles, and alerting guides.
- [OpenCanary GitHub repository](https://github.com/thinkst/opencanary) — Source code, releases, issues, and contributor documentation.
- [OpenCanary README at the pinned commit](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/README.md) — Configuration locations, enabling modules, alerting, and Docker notes.
- [Official Dockerfile.latest](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/Dockerfile.latest) — Python 3.10 Bookworm image with the installed Twisted virtual environment.
- [Official Docker Compose file](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/docker-compose.yml) — Upstream single-service host-network reference.
- [Default sample configuration](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/data/.opencanary.conf) — Module flags, skins, and logger structure used as the basis for the template ConfigMap.
- [Docker Hub image](https://hub.docker.com/r/thinkst/opencanary) — Published `linux/amd64` image verified at the pinned digest.
- [OpenCanary Wiki](https://github.com/thinkst/opencanary/wiki) — Docker, Samba, and operational notes maintained by upstream.
- [OpenCanary GitHub issues](https://github.com/thinkst/opencanary/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/opencanary`)**: Declares the OpenCanary title, `https://opencanary.org` website, `thinkst/opencanary` repository, author `Thinkst Canary`, bilingual descriptions and README links, PNG icon, documentation screenshot, `monitor` category, and generated `app_name` and `app_host` defaults.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the complete JSON configuration under the path-derived key `vn-etcvn-opencanarydvn-opencanaryvn-conf` and is mounted read-only at `/etc/opencanaryd/opencanary.conf`.
- **Deployment (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `terminationGracePeriodSeconds: 30`. It disables ServiceAccount token mounting and runs as non-root UID/GID `65534:65534` (`nobody:nogroup`) with `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned OpenCanary image through `/opencanary/.venv/bin/twistd -noy /opencanary/.venv/bin/opencanary.tac --pidfile /tmp/opencanaryd.pid`. It listens on named port `http` (`8080`), drops all Linux capabilities, and disallows privilege escalation.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards it to container port `http` (`8080`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, `32m` request bodies, 64k buffers, four 128k large header buffers, 300-second proxy read/send timeouts, and 30-day static caching for common image, JavaScript, and CSS assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `OpenCanary` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: One Deployment, one application container, one ConfigMap, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no StatefulSet, PVC, Secret, Job, CronJob, sidecar, database cluster, ObjectStorageBucket, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: `docker.io/thinkst/opencanary@sha256:3908c4eaebf12d71db222d105f3e11d1aea5fab9ee635de94960ddb7c73551e4` with `imagePullPolicy: IfNotPresent`. Docker Hub publishes `latest` and commit-based tags for this image; the digest pins upstream `0.9.10` at commit `dedc8e37305d0bc412edbdd9e2bcbd79788a080f`. The image is `linux/amd64` only.
- **Generated names**: `app_name` and `app_host` both default to `opencanary-${{ random(8) }}`. The ConfigMap, Deployment, Service, Ingress, and App share `${{ defaults.app_name }}`, and the Ingress host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Runtime command and user**: Upstream's `opencanaryd` wrapper runs `sudo` and writes `/var/run/opencanaryd.pid`; this template calls the installed Twisted entry point directly as UID/GID `65534`, overrides the PID file to `/tmp/opencanaryd.pid`, and binds unprivileged port `8080`. The container filesystem stays writable for that PID file, while the ConfigMap mount and all image directories remain read-only to the process.
- **OpenCanary configuration**: The ConfigMap sets `device.node_id` to `opencanary`, enables `http.enabled`, sets `http.port` to `8080`, `http.skin` to `nasLogin`, and `http.banner` to `Apache/2.2.22 (Ubuntu)`, enables `http.log_unimplemented_method_requests`, and disables `ftp.enabled`, `https.enabled`, `mongodb.enabled`, and `portscan.enabled`.
- **Logger behavior**: `logger.class` is `PyLogger` with one `logging.StreamHandler` named `console` writing to `ext://sys.stdout`, formatted as `%(message)s`. Events appear as JSON lines in container logs; the template configures no file handler, webhook, HPFeeds client, or external Correlator.
- **Event schema**: Each structured event includes `node_id`, `logtype`, `local_time`, `local_time_adjusted`, `utc_time`, `src_host`, `src_port`, `dst_host`, `dst_port`, and `logdata`. `logtype: 3000` records an HTTP `GET`; `logtype: 3001` records a submitted username and password; `logtype: 3002` records an unsupported HTTP method that returned `405`.
- **Public ports and routes**: The TLS Ingress publishes HTTPS port `443` at `/`. Verified responses are `GET /` → `302` with `location: /index.html`, `GET /index.html` → `200` (NAS login page titled `Synology RackStation`), `POST /index.html` → `200` with the invalid-account message, `PUT /index.html` → `405`, and a missing static path → `404`. Static CSS, JavaScript, images, and the Roboto font also returned `200`.
- **Health probes**: Startup, readiness, and liveness use `tcpSocket` on port `http`. Startup runs every 2 seconds with timeout 1 and failure threshold 15; readiness runs every 10 seconds with timeout 2 and threshold 3; liveness runs every 30 seconds with timeout 2 and threshold 3. TCP probes check the listener without adding synthetic `GET` events to the honeypot log.
- **Ingress behavior**: HTTP redirects to HTTPS. The Ingress accepts request bodies up to `32m`, sets 300-second proxy read/send timeouts and 64k client/proxy buffers, adds 64k header buffers with four 128k large header buffers, and caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses for 30 days.
- **Persistence and first-boot behavior**: The template has no PVC and writes no event files. Each Pod reads the ConfigMap at startup, starts the HTTP listener, and emits events to stdout. ConfigMap edits require a Deployment rollout to take effect; events survive only according to your cluster logging configuration.
- **Accounts and authentication**: OpenCanary exposes no administrative console, user account, registration flow, default password, or password recovery. The visible login form is part of the `nasLogin` decoy and records every submission without granting access.
- **Security context**: The Pod runs as non-root UID/GID `65534:65534`, uses `fsGroup: 65534` with `OnRootMismatch`, enables `RuntimeDefault` seccomp, disables ServiceAccount token mounting, drops all Linux capabilities, and sets `allowPrivilegeEscalation: false`. The mounted ConfigMap is read-only.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenCanary HTTP honeypot (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | None; configuration comes from a read-only ConfigMap and events stream to stdout |

Live tuning on 2026-12-22 used fresh Pod rollouts, two rounds of representative HTTP actions, and container cgroup sampling. The `500m` tier peaked at `0.5032` cores (`100.65%`) with `32/222` cumulative throttled CFS periods (`14.41%`). The `1` CPU tier peaked at `0.8397` cores (`83.97%`), above the `70%` headroom ceiling. The final `2` CPU / `128Mi` profile completed cold start in `3.45` seconds, served HTTP `200` at `3.66` seconds, peaked at `0.6564` cores (`32.82%`), stayed at or below `0.0411` cores (`2.06%`) after Ready, recorded `0/206` throttled CFS periods, used `47.21Mi` peak memory, and passed all 12 actions across `64.53` seconds with zero OOM kills, zero restarts, and zero readiness flaps. The `200m` CPU and `12Mi` memory requests follow the Sealos ladder for the `2` CPU / `128Mi` limits.

## Why Deploy OpenCanary on Sealos?

- **One-click HTTP decoy**: Create the Deployment, ConfigMap, Service, TLS Ingress, and App card from one reviewable template with a generated HTTPS address.
- **Structured security events**: Every page visit, submitted credential pair, and unsupported method is emitted as parseable JSON through the upstream `PyLogger` console handler.
- **Persistent-free architecture**: The decoy needs no database, cache, or PVC and can be recreated without losing configuration stored in the template.
- **Hardened runtime**: Run as non-root UID/GID `65534`, drop all capabilities, disable privilege escalation, and omit ServiceAccount tokens and Secrets.
- **Kubernetes foundation**: Inspect the Deployment, Pod, Service, Ingress, events, and logs through Canvas, `kubectl`, and the Sealos AI dialog.
- **Pay-as-you-go control**: Adjust CPU and memory resource cards in Canvas and collect logs with your existing cluster logging stack.
- **Measured baseline**: Start from the validated `200m` / `12Mi` requests and `2` CPU / `128Mi` limits that pass cold-start headroom and 60-second stability checks.
- **Open-source control**: Run the BSD-3-Clause honeypot on infrastructure you own and extend the ConfigMap for upstream file, webhook, socket, or Correlator alerting when your deployment needs it.

## Deployment Guide

1. Open the [OpenCanary template](https://sealos.io/products/app-store/opencanary) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. The template asks for no inputs, databases, or storage choices. Pulling the pinned `linux/amd64` image and passing the probes typically completes in 2-3 minutes.
3. Open Canvas and confirm the Deployment is `1/1 Ready`, the Pod is `Running` with zero restarts, and the Service, Ingress, ConfigMap, and App entry exist. No PVC or Secret is expected.
4. Inspect the generated public endpoint and container logs:

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress,configmap | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "$BASE/"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/index.html"
```

The expected results are HTTP `302` with `/index.html` as the redirect target and HTTP `200` for the NAS login page. The startup log contains `Using config file: /etc/opencanaryd/opencanary.conf`, `CanaryHttpServiceSite starting on 8080`, and `Canary running!!! (OpenCanary version 0.9.10)`.
5. Open the App card or `https://<app-host>.<Sealos domain>/` in a browser. The root URL redirects to `/index.html`, which renders the Synology DiskStation login page with English fields and a **Sign in** button.
6. Enter harmless test values such as `admin` and `not-a-real-password`, then click **Sign in**. The page returns `The account or password is invalid. Please try again.` This response confirms the decoy is working; OpenCanary never authenticates users.
7. Verify unsupported methods and missing paths:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$BASE/index.html"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/unique-missing-canary-asset.txt"
```

The expected results are HTTP `405` and HTTP `404`.
8. Inspect the structured event log:

```bash
kubectl -n <namespace> logs deployment/<app-name> --tail=200 | grep '"logtype"'
```

You should see `logtype: 3000` for the page visit, `logtype: 3001` for the submitted test credentials, and `logtype: 3002` for the `PUT` request. The submitted username and password appear in plaintext in `logdata`.
9. Connect your cluster log collector to the Pod stdout stream when events must be retained after the Pod is replaced. The template creates no PVC, so log export and retention belong to the cluster logging stack.
10. When finished, delete the Instance. The Deployment, Pod, ConfigMap, Service, Ingress, and App entry disappear together and leave no volumes behind.

## Accessing and Verifying the Honeypot

The public entry is `https://<app-host>.<Sealos domain>/`, which redirects to `/index.html` and displays a fake Synology RackStation login screen. OpenCanary provides no real administrator account, registration flow, default credentials, control panel, or password recovery. Every username and password submitted on the page is rejected and recorded as an event.

1. Open the generated URL in a browser and confirm the title reads `Synology RackStation` and the page shows **Sign in**.
2. Submit a harmless placeholder pair such as `admin` and `not-a-real-password`. The UI displays `The account or password is invalid. Please try again.` while the Pod log records `logtype: 3001` with `USERNAME`, `PASSWORD`, `USERAGENT`, `HOSTNAME`, and `PATH`.
3. Check operator evidence with `kubectl -n <namespace> logs deployment/<app-name> --tail=200`. Startup lines confirm the config path and port; subsequent JSON lines show each interaction, and Twisted access lines show the matching request summary.
4. Configure log shipping to your SIEM or log platform for durable retention and alerting. Because the template has no PVC, Pod replacement discards the former container log stream once the old Pod is removed.
5. Edit the ConfigMap only with valid JSON, then restart the Deployment to apply changes:

```bash
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

Never submit real user credentials, API keys, or reusable passwords to the decoy. Captured values are written to logs in plaintext by the upstream HTTP module.

## Logging and Event Reference

The template configures `PyLogger` with a console `StreamHandler` and a `%(message)s` formatter. Each event is a single JSON object on stdout, alongside Twisted startup and access lines. A typical captured event looks like this:

```json
{"dst_host":"10.x.x.x","dst_port":8080,"local_time":"2026-12-21 20:30:35.474812","local_time_adjusted":"2026-12-22 04:30:35.474833","logdata":{"HOSTNAME":"opencanary-<suffix>.<domain>","PASSWORD":"<submitted-value>","PATH":"/index.html","SKIN":"nasLogin","USERAGENT":"curl/8.7.1","USERNAME":"admin"},"logtype":3001,"node_id":"opencanary","src_host":"10.x.x.x","src_port":32922,"utc_time":"2026-12-21 20:30:35.474829"}
```

- **`logtype: 3000`**: A supported `GET` request to the login resource; `logdata` contains `SKIN`, `HOSTNAME`, `PATH`, and `USERAGENT`.
- **`logtype: 3001`**: A submitted logon form; `logdata` adds `USERNAME` and `PASSWORD` as received.
- **`logtype: 3002`**: An unsupported method (`PUT`, `DELETE`, `PATCH`, `HEAD`, `CONNECT`, or `TRACE`); the response is HTTP `405` and `logdata` includes `REQUEST_TYPE`.
- **Twisted access lines**: Every request also produces a format such as `"10.x.x.x" - - "GET /index.html HTTP/1.1" 200 10210`. These lines confirm HTTP status and response size but exclude the JSON event fields.
- **Static missing paths**: A request for a nonexistent asset returned HTTP `404` with a Twisted access line and no structured OpenCanary event during validation.
- **Retention and export**: Kubernetes keeps container stdout according to the cluster logging configuration. Use Fluent Bit, Vector, Promtail, or your platform collector to forward `app=<app-name>` logs to a SIEM, apply retention, and alert on `logtype` values. The template writes no local log files and provides no log rotation inside the Pod.

## HTTP Exposure and Network Limitations

This template publishes only the HTTP decoy through a Sealos Ingress. The Ingress accepts public HTTPS traffic on port `443`, terminates TLS with the platform wildcard certificate, and connects to the Pod over internal HTTP. Clients therefore see HTTPS and HTTP/2, while OpenCanary receives ordinary HTTP on port `8080`.

Upstream notes that Docker images are most accurate on Linux hosts with `network_mode: host` because the container needs host-level network visibility. In a Sealos Pod behind Ingress, the TCP peer is the internal Envoy/Ingress proxy. In live validation, `src_host` values were `10.x.x.x` cluster addresses that varied per request, `dst_host` was the Pod IP, and `HOSTNAME` retained the public host header. Additionally, the external `server` response header was `istio-envoy` because the platform gateway sets it, while the HTML, CSS, and login form still rendered the Synology decoy.

If you need real client source addresses, FTP/SSH/Telnet or other protocol listeners, raw packet capture, or exact banner headers, deploy OpenCanary on a dedicated Linux host with host networking and direct port exposure outside this HTTP-only Sealos template. Inside Sealos, treat this deployment as an HTTP canary whose telemetry provides request paths, methods, headers, submitted credentials, and timing through cluster logs.

The generated public URL is discoverable by internet scanners. It acts as a decoy target, not as an access-control boundary, and must not host real credentials, personal data, or production endpoints. Plan for background scanner noise, monitor log volume, and restrict access to the log pipeline because captured credentials are sensitive.

## Scaling

The template pins one replica through `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, and `spec.replicas: 1`. The HTTP decoy is stateless: every replica reads the same ConfigMap and serves the same login page. Multiple replicas can be enabled through Canvas or by editing the Deployment replicas, and the Service will balance HTTP connections across them. Each replica emits its own stdout stream, so Kubernetes logs from Pods sharing the `app=<app-name>` label must be aggregated to view the full event history. One replica keeps log continuity simple for personal and small-team use.

The validated resource floor is `200m` CPU and `12Mi` memory requests with `2` CPU and `128Mi` memory limits. `500m` and `1` CPU both failed cold-start CPU headroom during validation because Python and Twisted startup peaked above `70%` of those limits. To handle heavier scan bursts or more concurrent connections, raise CPU or memory one Sealos ladder step at a time, trigger a fresh rollout, repeat representative `GET`/`POST`/`405` checks, and observe at least 60 seconds with zero OOM kills, zero restarts, CPU below `70%` of the limit, and CFS throttling below `10%`. Restore the validated profile when load returns to normal.

There is no application PVC to grow. Storage growth lives in your cluster logging backend and SIEM as events accumulate; apply index retention, archival, or sampling there according to your security and compliance policy. Use separate OpenCanary deployments when teams need independent decoys, logs, or configuration sets.

## Troubleshooting

### Pod CrashLoopBackOff with a Read-Only PID File Error

**Symptoms:** The Pod restarts repeatedly and logs show `OSError: [Errno 30] Read-only file system: '/opencanary/twistd.pid'` or a permission error while creating the PID file.

**Cause and fix:** Twisted writes a PID file even in non-daemon mode. Running as UID/GID `65534` cannot write `/opencanary`, so this template passes `--pidfile /tmp/opencanaryd.pid` and keeps the container filesystem writable for `/tmp`. Verify that both arguments remain in the Deployment, and avoid enabling `readOnlyRootFilesystem: true` unless you also provide a writable `/tmp` volume. Inspect the Pod state and logs:

```bash
kubectl -n <namespace> get deployment,pod | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

### Public URL Returns 502, 503, or a Connection Error

**Symptoms:** The browser or `curl` receives `502` or `503` from the gateway, or the public URL fails to load while the Pod exists.

**Cause and fix:** Confirm the Deployment is `1/1 Ready`, the Pod is `Running`, the Service exposes port `80` with target port `http` (`8080`), and the Ingress host and TLS secret match the generated values. After replacing a Pod, wait a moment for Service endpoints to update before sending curl checks:

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

If the log shows `CanaryHttpServiceSite starting on 8080` and the Pod is Ready, the listener is up. A transient `503` immediately after a rollout usually clears once endpoint propagation completes.

### No Structured Events Appear in Logs

**Symptoms:** The browser loads the page, but `grep '"logtype"'` returns nothing or only startup lines.

**Cause and fix:** Turn on live logs with `kubectl -n <namespace> logs -f deployment/<app-name>` before visiting `/` or submitting the form. Confirm the ConfigMap contains `"http.enabled": true`, `"http.port": 8080`, and a `console` handler. Kubernetes TCP probes intentionally generate no HTTP events, so quiet logs during idle periods are expected. Requests to missing static assets also produce only Twisted access lines. If the config file is malformed JSON, startup exits early with `Failed to decode json`; fix the JSON and restart the rollout.

### ConfigMap Changes Do Not Take Effect

**Symptoms:** The ConfigMap shows new settings, but requests behave with the old configuration.

**Cause and fix:** OpenCanary reads `/etc/opencanaryd/opencanary.conf` once at process start. Restart the Deployment after every ConfigMap change and confirm the log line `Using config file: /etc/opencanaryd/opencanary.conf`:

```bash
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

Keep the ConfigMap as valid JSON, and mount it through the existing read-only subPath so the file path remains unchanged.

### `src_host` Shows a 10.x Address and `server` Shows `istio-envoy`

**Symptoms:** Captured events list `src_host: 10.x.x.x` rather than the public client address, and response headers show `server: istio-envoy` and `HTTP/2` rather than the OpenCanary banner.

**Cause and fix:** Sealos routes public traffic through its Envoy/Ingress proxy, which becomes the TCP peer and sets the external server header. OpenCanary's HTTP module records the transport peer from `transport.getPeer()` and does not read `X-Forwarded-For`. The behavior is expected in this template. Use a separate Linux host with host networking and direct port exposure when accurate source addresses, raw protocol coverage, or original banner headers are required.

### Logs Grow Quickly or Contain Sensitive Credentials

**Symptoms:** Container logs or the SIEM fill with scanner events, and submitted passwords appear in plaintext JSON lines.

**Cause and fix:** Public scan traffic reaches the decoy URL continuously, and `logtype: 3001` records submitted usernames and passwords by design. Restrict access to cluster logs and the SIEM, enable log retention and rotation in your logging platform, and forward only the fields your detection rules require. Use placeholder credentials during verification and never enter real production passwords.

### ImagePullBackOff on Non-amd64 Nodes

**Symptoms:** The Pod stays Pending or reports `ImagePullBackOff` with `exec format error` in events on an ARM node.

**Cause and fix:** The published `thinkst/opencanary` digest validated for this template is `linux/amd64` only. Schedule the template on an `amd64` node pool, or build a multi-architecture image from the upstream `Dockerfile.latest` and update the pinned digest. Confirm node architecture with `kubectl -n <namespace> get pod -l app=<app-name> -o wide` and `kubectl get nodes -o wide`.

For upstream help, see the [OpenCanary documentation](https://opencanary.readthedocs.io/en/latest/), [OpenCanary Wiki](https://github.com/thinkst/opencanary/wiki), [GitHub issues](https://github.com/thinkst/opencanary/issues), and [Sealos documentation](https://sealos.io/docs).

## License

OpenCanary is licensed under the [BSD 3-Clause License](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/LICENSE), copyright 2018 Thinkst Applied Research. The container image includes Python 3.10, Debian packages, Twisted, and other Python dependencies under their own licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
