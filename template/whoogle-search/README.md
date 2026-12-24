# Deploy and Host Whoogle Search on Sealos

Whoogle Search is a self-hosted, ad-free, privacy-respecting metasearch engine with no client-side JavaScript required and optional HTTP Basic Auth protection. This Sealos template deploys the pinned `1.2.4` GHCR container as a stateless Deployment behind managed HTTPS.

![Whoogle Search web interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/whoogle-search/website-screenshot.webp)

## About Hosting Whoogle Search

The deployment creates one single-replica Deployment running `ghcr.io/benbusby/whoogle-search:1.2.4`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. Built-in Tor startup is disabled via `WHOOGLE_TOR_SERVICE=0` so the container runs cleanly without root privileges or extra capabilities, while `HTTPS_ONLY=1` matches the managed TLS endpoint.

Live Sealos validation confirmed that the Pod rolled out cleanly in 24 seconds with zero restarts, `/healthz` returned HTTP `200`, `/` returned HTTP `200`, unknown paths returned HTTP `404`, and the English web interface and **Configuration** drawer rendered properly in the browser with HSTS and strict CSP headers enabled.

## Common Use Cases

- **Private personal search**: Keep browser search queries free from third-party cookies, trackers, ads, and AMP redirects.
- **Team intranet search portal**: Restrict access with the optional `whoogle_user` and `whoogle_pass` HTTP Basic Auth inputs.
- **Lightweight browser default**: Works cleanly in text, mobile, and privacy-hardened browsers without requiring JavaScript.
- **Configurable alternative frontends**: Configure custom country, interface language, safe search, and site-block preferences from the web UI.

## Dependencies for Whoogle Search Hosting

- A Sealos workspace able to schedule one stateless Deployment (`1` CPU / `128Mi` limit).
- Outbound HTTPS connectivity from the cluster to upstream search engines (and optional HTTP/SOCKS proxy configuration via `WHOOGLE_PROXY_TYPE` and `WHOOGLE_PROXY_LOC` in restricted networks).

### Deployment Dependencies

- [Whoogle Search GitHub repository](https://github.com/benbusby/whoogle-search) - Source code, documentation, and environment variables.
- [Whoogle Search v1.2.4 Compose file](https://github.com/benbusby/whoogle-search/blob/v1.2.4/docker-compose.yml) - Upstream container runtime contract.
- [Whoogle Search GitHub issues](https://github.com/benbusby/whoogle-search/issues) - Upstream bug reports and troubleshooting.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/whoogle-search`)**: Declares metadata, icon, screenshot, README URLs, `tool` category, generated `app_name` and `app_host`, and optional `whoogle_user` / `whoogle_pass` Basic Auth inputs.
- **Deployment (`${{ defaults.app_name }}`)**: Single-replica stateless workload running `ghcr.io/benbusby/whoogle-search:1.2.4@sha256:6ae072238642b7e5860c8fa7f68cf06be797eb4e2278fc41d17d3b5e8a051eea` with `allowPrivilegeEscalation: false` and `capabilities.drop: [ALL]`.
- **Service & Ingress**: ClusterIP Service mapping `80/tcp` to container port `5000/tcp`, and root TLS Ingress with HTTPS redirect and 300s proxy timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Port**: `ghcr.io/benbusby/whoogle-search:1.2.4@sha256:6ae072238642b7e5860c8fa7f68cf06be797eb4e2278fc41d17d3b5e8a051eea`, listening on `5000/tcp` (`EXPOSE_PORT=5000`).
- **Runtime Flags**: `WHOOGLE_TOR_SERVICE=0` (skips local Tor daemon) and `HTTPS_ONLY=1`.
- **Optional Authentication**: `whoogle_user` and `whoogle_pass` map to `WHOOGLE_USER` and `WHOOGLE_PASS`. Both default to empty string for open access.
- **Health Probes**: Startup (`5s`), readiness (`10s`), and liveness (`30s`) call `GET /healthz` on port `http`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Whoogle Search Deployment | 100m | 1 | 12Mi | 128Mi | Stateless |

Live Sealos tuning started at `500m / 256Mi`, which recorded `40/95` throttled CFS periods during startup and requests. Upgrading to `1` CPU / `128Mi` (`100m / 12Mi` request) reduced cold-start throttling to `3/34` periods (`15ms` total) with `54.8MiB` memory usage (`57421824` bytes), zero OOM events, and zero restarts.

## Why Deploy Whoogle Search on Sealos?

- **One-click deployment**: Launch Whoogle Search behind managed TLS from one template on [Sealos](https://sealos.io).
- **Hardened non-root runtime**: Runs with all Linux capabilities dropped and privilege escalation disabled.
- **Zero database overhead**: Stateless Deployment keeps footprint minimal and startup fast.
- **Built-in Basic Auth inputs**: Protect private instances during deployment without maintaining a separate auth proxy.
- **Pay-as-you-go scaling**: Start with `100m / 12Mi` requests and resize directly from Canvas when needed.

## Deployment Guide

1. Open the [Whoogle Search template](https://sealos.io/products/app-store/whoogle-search) and click **Deploy Now**.
2. Optionally enter `whoogle_user` and `whoogle_pass` to enable HTTP Basic Auth, or leave both empty for open access.
3. Confirm the generated app name and public host, then submit the deployment.
4. A typical deployment completes in 2-3 minutes (often under 30 seconds once the image is cached). Wait for the Deployment to report `1/1 Running` with `0` restarts.
5. Open the generated HTTPS address or App card from Canvas.
6. Verify `/healthz` returns HTTP `200`, open **Configuration +**, and adjust language, theme, or country preferences as needed.
7. Remove unused test deployments once verification completes.

## Login and Access

By default, Whoogle Search opens directly to the search homepage with no login screen (`whoogle_user` and `whoogle_pass` are empty).

To enable password protection, supply both `whoogle_user` and `whoogle_pass` during deployment (or update `WHOOGLE_USER` and `WHOOGLE_PASS` in Canvas). Every route then prompts for HTTP Basic Auth credentials via the browser. Rotate credentials anytime by updating the environment variables and letting the Deployment roll out.

## Using Whoogle Search

Enter a query in the search bar or click **Configuration +** to customize **Country**, **Time Period**, **Interface Language**, **Search Language**, **Near**, **Block**, **Block by Title**, safe search, and dark/light theme settings. Preferences persist per browser session cookie (`__Secure-session`, `HttpOnly`, `Secure`, `SameSite=Lax`).

## Storage and Persistence

Whoogle Search is stateless and attaches no persistent volumes. User preferences are stored in signed client cookies (`__Secure-session`). Redeploying or replacing the Pod requires no data migration.

## Scaling

This template fixes Whoogle Search at `1` replica (`minReplicas: 1`, `maxReplicas: 1`) for personal and small-team use. Increase CPU and memory vertically one Sealos tier at a time if concurrent search traffic grows. Multiple replicas can be deployed behind a shared secret (`WHOOGLE_CONFIG_DISABLE=1` and a consistent session secret) if high availability is needed.

## Troubleshooting

### `httpx.ConnectError: [Errno 101] Network unreachable` in bang generator logs

On startup, a background thread attempts to fetch DuckDuckGo bang definitions (`gen_bangs_json`). In clusters without direct egress to DuckDuckGo or upstream search engines, this background fetch logs a non-fatal `httpx.ConnectError`. The homepage and configuration UI keep running normally. Configure `WHOOGLE_PROXY_TYPE` (`http`, `https`, `socks4`, or `socks5`) and `WHOOGLE_PROXY_LOC` (`host:port`) — plus optional `WHOOGLE_PROXY_USER` and `WHOOGLE_PROXY_PASS` — in Canvas to route outbound search traffic through a reachable proxy.

### Tor is unavailable

This template disables Tor (`WHOOGLE_TOR_SERVICE=0`) so the container runs unprivileged without extra capabilities. Use an external HTTP/SOCKS proxy via `WHOOGLE_PROXY_TYPE` and `WHOOGLE_PROXY_LOC` when proxied egress is required.

### Getting Help

- [Whoogle Search GitHub repository](https://github.com/benbusby/whoogle-search)
- [Whoogle Search GitHub issues](https://github.com/benbusby/whoogle-search/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Whoogle Search is licensed under the MIT License in the [Whoogle Search GitHub repository](https://github.com/benbusby/whoogle-search). This Sealos template is distributed under the templates repository license.
