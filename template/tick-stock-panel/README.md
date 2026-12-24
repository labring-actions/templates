# Deploy and Host Tick Stock Panel on Sealos

Tick Stock Panel is a self-hosted A-share quantitative research workspace for market data, stock screening, factor research, strategy backtests, monitoring, paper trading, and optional AI-assisted analysis.

![Tick Stock Panel quantitative research workspace](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tick-stock-panel/website-screenshot.webp)

## About Hosting Tick Stock Panel

Tick Stock Panel combines a browser dashboard, FastAPI backend, market-data pipeline, strategy engine, Tivelo Data, and Tivelo Backtest in one container image. The workspace keeps market history, strategies, factors, preferences, and account state on a local persistent volume. The default TickFlow free channel supplies historical daily K data without an API key; real-time quotes, minute bars, order-book depth, and financial statements require a TickFlow plan or another configured source.

This template runs one StatefulSet with a 1Gi volume at `/app/data`. The Service publishes port `80` to the application on port `3018`, and the Ingress provides the generated HTTPS address plus a 32Mi request-body limit for imports and research packages. No external database, cache, or object store is needed for the core workspace.

The first boot consumes the required `auth_password` input and writes a PBKDF2 hash to `/app/data/user_data/auth.json`. After sign-in, a five-step onboarding flow introduces the research workflow, validates data-source capabilities, and helps start the first daily-K sync across the A-share market.

## Common Use Cases

- **A-share Strategy Research**: Build and import daily or minute strategies, screen a local stock universe, and compare candidates before backtesting.
- **Factor and Signal Validation**: Create factors and custom signals, review factor behavior, and inspect their influence on backtest trades.
- **Historical Backtesting**: Run configurable period, fee, slippage, position, and risk assumptions through Tivelo Backtest, then keep successful candidates for comparison.
- **Market Monitoring**: Configure price, signal, and strategy alerts for intraday monitoring and paper-trading workflows.
- **Private Quant Workspace**: Keep proprietary strategy code, research data, API keys, and preferences inside a self-hosted deployment.

## Dependencies for Tick Stock Panel Hosting

The template includes the application StatefulSet, a 1Gi ReadWriteOnce data volume, a ClusterIP Service, an HTTPS Ingress, and the Sealos App entry. A modern browser is required for the workspace, onboarding flow, and charts.

The cluster needs outbound access to GitHub Container Registry for the pinned image. Market-data requests leave the Pod only through the configured data sources. TickFlow works in a free historical-daily mode; Fuyao and TdxQuant are optional providers for additional capabilities. AI assistance is optional and becomes available after a compatible model service is configured.

### Deployment Dependencies

- [Tick Stock Panel official site](https://tsp.shy313.com/) - Product overview, downloads, user manual, and project documentation
- [Tick Stock Panel manual](https://tsp.shy313.com/manual) - Workspace, data, strategy, backtest, and monitoring guidance
- [GitHub repository](https://github.com/shy3130/tick-stock-panel) - Source code, releases, and issue tracker
- [Deployment guide](https://github.com/shy3130/tick-stock-panel/blob/main/docs/deployment.md) - Docker, Compose, development, upgrade, and low-resource guidance
- [Container package](https://github.com/shy3130/tick-stock-panel/pkgs/container/tick-stock-panel) - Published Tick Stock Panel images used by the template
- [TickFlow pricing](https://tickflow.org/pricing/) - Optional API plans and capability tiers for the default market-data provider
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **Tick Stock Panel StatefulSet**: One replica running `ghcr.io/shy3130/tick-stock-panel:v0.4.3` with the web frontend, FastAPI API, scheduler, data pipeline, strategy services, Tivelo Data, and Tivelo Backtest on port `3018`.
- **Persistent research volume**: A 1Gi ReadWriteOnce volume mounted at `/app/data` for daily and enriched Parquet data, local metadata, authentication, preferences, strategies, factors, signal definitions, monitor rules, installed extensions, API keys, and research artifacts.
- **Service**: ClusterIP Service on port `80` forwarding to the container's named `http` port `3018`.
- **Ingress**: Root-path HTTPS Ingress for the generated Sealos host, with a `32m` request-body limit, 300-second proxy timeouts, larger request buffers, and static-asset caching.
- **App entry**: A Sealos desktop link to the generated Tick Stock Panel URL.
- **Password input**: The required `auth_password` value initializes the single workspace password on the first boot.
- **Internal compute services**: The data pipeline, indicator cache, strategy runner, backtest engine, optimizer, screener, monitor loop, and paper-trading services run inside the same Pod and share the mounted workspace.

**Configuration:**

- **Image**: `ghcr.io/shy3130/tick-stock-panel:v0.4.3`
- **Ports**: Application port `3018`, Service port `80`, HTTPS Ingress on the generated host
- **Public route**: `https://<generated-host>/`, with `/login`, `/onboarding`, `/data`, `/screener`, `/factors`, `/backtest`, and the remaining workspace routes served by the same application
- **Server settings**: `HOST=0.0.0.0`, `PORT=3018`, `DATA_DIR=/app/data`, `TZ=Asia/Shanghai`, and `LOG_LEVEL=INFO`
- **Access password**: `auth_password` is required and must contain at least 6 characters; the first boot hashes it to `/app/data/user_data/auth.json`
- **Persistence**: `/app/data` on a 1Gi volume; one year of all-market daily K, enriched data, and index data occupied about 97MB during validation
- **Data sources**: TickFlow free mode provides historical daily K without a key; optional TickFlow, Fuyao, and TdxQuant credentials unlock additional capabilities, and custom HTTP or plugin data sources can be added from Settings
- **AI settings**: Optional OpenAI-compatible, Ollama, or supported CLI configuration adds the in-app assistant, stock analysis, and strategy generation
- **Health checks**: HTTP startup, readiness, and liveness probes call `/health` on port `3018`
- **Runtime security**: `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and the `RuntimeDefault` seccomp profile; the upstream image's default user remains unchanged
- **Ingress limits**: `nginx.ingress.kubernetes.io/proxy-body-size: 32m`, 300-second proxy read and send timeouts, and 30-day caching for static assets
- **First boot**: The container creates the application state, hashes `AUTH_PASSWORD` when no password exists, starts the web service and schedulers, and opens the login and onboarding flow

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tick Stock Panel | 100m | 1 | 204Mi | 2048Mi | 1Gi data |

On a fresh Sealos instance, the Pod completed startup, password login, onboarding, a 5,897-symbol one-year daily-K sync, dashboard loading, and Pod replacement with zero restarts. The sync produced 242 trading-day partitions and about 97MB of data; post-sync cgroup memory reached roughly 1.13GiB with zero OOM events, leaving headroom for all-market matrix and backtest work under the 2GiB limit.

## Why Deploy Tick Stock Panel on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Tick Stock Panel on Sealos gives you:

- **One-Click Private Research**: Create the workspace, persistent data volume, Service, HTTPS endpoint, and App entry from one template.
- **Automatic HTTPS**: Reach the dashboard and API through a managed public hostname with a valid certificate.
- **Persistent Market History**: Keep downloaded daily K, enriched indicators, indices, strategies, factors, and preferences across Pod replacement.
- **Local Credential Control**: Store data-source keys, AI credentials, and API tokens inside the persistent workspace.
- **Validated Resource Profile**: Start with a measured 1 CPU and 2GiB memory ceiling for a one-year all-market research dataset.
- **Operational Visibility**: Inspect the Pod, logs, events, storage, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Growth**: Adjust CPU, memory, and storage from the application resource view as research history and compute demand increase.

## Deployment Guide

1. Open the [Tick Stock Panel template](https://sealos.io/products/app-store/tick-stock-panel) and click **Deploy Now**.
2. Enter an access password with at least 6 characters, review the generated application name and public host, and submit the deployment.
3. Wait for the StatefulSet to become ready, typically in 2-3 minutes while the image pulls and the application initializes. Use Canvas to follow the Pod and volume.
4. Open the generated URL and sign in at `/login` with the `auth_password` supplied during deployment.
5. Complete the onboarding screens for usage notes, feature overview, data sources, capability routing, and the final confirmation.
6. Open **Data** and start the guided historical daily-K sync. The tested one-year, 5,897-symbol sync completed in several minutes and populated the dashboard automatically.

### Login and Access

Tick Stock Panel uses one workspace password for its self-hosted, single-user model. The password comes from the required `auth_password` input. A deployment with an empty persistent workspace initializes `/app/data/user_data/auth.json` from that value during the first boot.

Sign in at `https://<generated-host>/login`. The password remains valid across Pod replacement because both the hash and session state live under `/app/data/user_data`. The environment value is consumed during initialization; later deployments with the existing volume retain the stored password.

For a forgotten password, update the StatefulSet's `AUTH_PASSWORD` environment value to the new password, remove `/app/data/user_data/auth.json` from the stopped application's volume, and start the Pod again. The next boot initializes a new hash from the environment. Treat this as an administrative reset and keep a secure copy of the new password.

### First Data Sync

The onboarding capability check shows which datasets the configured providers can supply. TickFlow free mode exposes historical daily K only, so the initial state normally shows one of seven datasets available. Select **Next**, confirm the capability routing, and finish onboarding.

Open **Data → Sync now**. The default one-year sync fetches the A-share instrument list, historical daily K, local enriched indicators, and index history. During validation, it wrote 242 daily partitions for 5,897 instruments and 599 indices. Market-data providers enforce rate limits, so the first run can take several minutes.

### Configuring Optional Data Sources

Open **Settings → Data Sources** to add or update providers. A TickFlow key unlocks capabilities according to the subscription tier; Fuyao can provide real-time quotes, daily K, adjustment factors, and financial data; TdxQuant can provide real-time snapshots, order-book depth, daily K, adjustment factors, and minute bars. Detection runs before a key is saved, and the capability-routing section decides which provider serves each dataset.

The same page supports custom HTTP data sources and plugin packages. Review provider authorization and market-data terms before connecting a third-party service. Data-source credentials are stored under the persistent workspace.

### Strategies, Backtests, and Monitoring

The strategy library starts empty by design. Create a strategy with the editor or AI workflow, import a supported strategy package, or add custom signals and factors first. The **Strategies** page screens the local universe through SQL over enriched data, while **Backtests** configures the date range, price basis, position limits, trading fees, slippage, and risk assumptions.

Backtest output includes equity curves, drawdowns, trades, candidate comparisons, and evidence checks. Use the **Monitor** and **Paper Trading** pages to attach verified rules to alerts or simulated execution. Market-data quality and backtest assumptions remain research inputs; review the evidence before relying on a result.

### AI and Open Interfaces

AI features are optional. Configure a supported model provider in **Settings → AI Settings** and test the connection before saving. Without model credentials, data sync, screening, backtesting, monitoring, and paper trading remain available.

Open **Settings → Open API** to create scoped tokens for scripts, MCP clients, or other automation. The upstream default API-token network gate accepts local and private-network clients; applications that must call the token API from the public internet need the upstream `API_TOKEN_LOCAL_ONLY=0` setting or a private network path.

## Scaling

Run one Tick Stock Panel replica with this template. The research workspace uses local Parquet and DuckDB-style state on a ReadWriteOnce volume, and the scheduler, data pipeline, and backtest worker coordinate through one writer. Multiple replicas would create independent copies of the workspace.

The supported path is vertical scaling: raise CPU and memory limits from the Sealos application resource view when sync jobs, screening, factor mining, optimization, or long-period backtests increase load. Keep one replica attached to the volume, expand the 1Gi persistent volume as market history and research artifacts grow, and archive or remove old data when storage becomes the constraint. Separate research teams can run separate instances with independent credentials and volumes.

## Troubleshooting

### The login page rejects access or asks for a password from a loopback address

Confirm that the deployment received a non-empty `auth_password` of at least 6 characters. When `auth.json` exists, use the stored workspace password at `/login`. If the hash was lost or the password is unknown, perform the reset procedure in **Login and Access** with a new `AUTH_PASSWORD` value.

### Only daily K is available in the capability matrix

TickFlow free mode supplies historical daily K and does not include real-time quotes, adjustment factors, minute K, depth, financial statements, or full-market minute data. Add a paid TickFlow key or configure Fuyao or TdxQuant in **Settings → Data Sources**, run detection, then route the required datasets from the capability section.

### The first data sync is slow, stops, or returns a provider error

The all-market initial sync makes many paginated provider requests and can take several minutes under rate limits. Open **Data** to inspect the active stage and recent job log, wait for the provider limit window, and retry from the same workspace. Existing partitions are reused, so a retry continues incrementally.

### A long backtest is terminated or the Pod runs out of memory

All-market matrices, optimization, factor mining, and long historical ranges share the 2GiB container limit. Shorten the test period, run one heavy job at a time, or raise the memory limit to 4GiB or more from the Sealos resource card. Keep one replica and monitor the resource card while the task runs.

### The Pod stays Pending or data sync fills the volume

Confirm that the workspace has at least 1Gi of available storage and that the `vn-appvn-data` PVC is bound. A one-year all-market dataset used about 97MB during validation, while multiple years and minute data grow substantially. Expand the volume from the application resource view or remove unneeded history before retrying.

### The API token works from one client and returns 403 from another

The upstream token gate distinguishes private and public network origins. Use a local or private-network path, configure an allowed network path to the Pod, or apply the documented `API_TOKEN_LOCAL_ONLY=0` setting when public token access is required and the deployment is protected appropriately.

### Getting Help

- [Tick Stock Panel user manual](https://tsp.shy313.com/manual)
- [Tick Stock Panel deployment guide](https://github.com/shy3130/tick-stock-panel/blob/main/docs/deployment.md)
- [Tick Stock Panel data-source configuration](https://github.com/shy3130/tick-stock-panel/blob/main/docs/configuration.md)
- [Tick Stock Panel GitHub Issues](https://github.com/shy3130/tick-stock-panel/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

The Tick Stock Panel workbench is released under the [MIT License](https://github.com/shy3130/tick-stock-panel/blob/main/LICENSE). The Tivelo packages `tivelo-data`, `tivelo-backtest`, `tivelo-contracts`, `tivelo-market-cn`, and `tivelo-extensions` use the PolyForm Noncommercial License 1.0.0 for the implementation that Tivelo is entitled to license; commercial use outside that license requires separate written authorization. Previously granted MIT rights remain in effect, and third-party data sources and extensions retain their own terms. This Sealos template is an independent deployment definition distributed under the templates repository license.
