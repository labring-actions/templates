# Deploy and Host Dagu on Sealos

Dagu is a self-hostable YAML workflow orchestrator with a built-in Web UI, scheduler, retries, run history, and MCP server that runs as a single binary with no external database. This Sealos template deploys Dagu `2.31.1` in standalone mode as a non-root single-replica StatefulSet with a `1Gi` ReadWriteOnce volume at `/var/lib/dagu`, built-in authentication with first-user `/setup`, and automatic HTTPS through Sealos Ingress.

![Dagu official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dagu/website-screenshot.webp)

## About Hosting Dagu

Dagu turns existing shell scripts, CLI tools, and remote SSH commands into scheduled and observable workflows defined in declarative YAML files. Instead of rewriting jobs into Python DAG SDKs or operating a separate metadata database and message broker, Dagu keeps workflow definitions, execution history, logs, queues, and user records on disk inside one process (`dagu start-all`).

The template runs the official `ghcr.io/dagucloud/dagu:2.31.1` image pinned by digest as UID/GID `1000` with `runAsNonRoot: true`, dropped Linux capabilities, and `RuntimeDefault` seccomp. Standalone mode uses `default_execution_mode: "local"` with `coordinator.enabled: false`, which works cleanly on a single `ReadWriteOnce` volume without Redis, PostgreSQL, or RWX storage.

Built-in authentication (`auth.mode: "builtin"`) is enabled by default. The first visitor to the public HTTPS URL is redirected to `/setup` to create the initial administrator account, after which public setup closes (`HTTP 403`) and all protected API routes require login (`HTTP 401` when unauthenticated).

## Common Use Cases

- **Scheduled shell and ETL pipelines**: Replace scattered cron entries with dependency graphs, automatic retries, per-step logs, and execution history.
- **Internal runbooks and operations automation**: Run existing scripts or SSH commands with webhook triggers, concurrency queues, and manual approval steps.
- **Backup and maintenance jobs**: Track nightly data exports, cleanup tasks, and report generation from one dashboard with failure visibility.
- **MCP-assisted workflow control**: Connect compatible AI agents to the built-in `/mcp` endpoint to inspect DAGs, check run logs, and manage executions.

## Dependencies for Dagu Hosting

### Deployment Dependencies

- [Dagu official website](https://dagu.sh)
- [Dagu documentation](https://docs.dagu.sh)
- [Dagu Docker deployment guide](https://docs.dagu.sh/getting-started/installation/docker)
- [Dagu server configuration reference](https://docs.dagu.sh/server-admin/configuration)
- [Dagu deployment models](https://docs.dagu.sh/overview/deployment-models)
- [Dagu GitHub repository](https://github.com/dagucloud/dagu)

## Implementation Details

**Architecture Components:**

- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica standalone Dagu server running `dagu start-all --config /etc/dagu/dagu.yaml` on container port `8080`, combining the Web UI, scheduler, local executor, SSE stream routes, and `/mcp` endpoint.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores `/etc/dagu/dagu.yaml` mounted via volume `${{ defaults.app_name }}-cm` (`subPath: vn-etcvn-daguvn-daguvn-yaml`), setting `public_url`, `allowed_hosts`, `default_execution_mode: "local"`, `coordinator.enabled: false`, `auth.mode: "builtin"`, and all paths under `/var/lib/dagu`.
- **Persistent Volume (`vn-varvn-libvn-dagu`)**: `1Gi` `ReadWriteOnce` PVC on `openebs-backup` mounted at `/var/lib/dagu` to persist DAG definitions, run history, logs, artifacts, API keys, webhooks, queues, and user records.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service forwarding port `80` to container port `http` (`8080`).
- **Ingress (`${{ defaults.app_name }}`)**: Managed TLS Nginx Ingress terminating HTTPS for `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `32m` body size limit and `300s` read/send timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the launch card in Sealos pointing directly to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Image**: `ghcr.io/dagucloud/dagu:2.31.1@sha256:1fd2fc5805409759ec26b4a5e4edd978f511aabe5700826e1668cf2d068c1c77` with `imagePullPolicy: IfNotPresent`.
- **Command / Args**: `dagu start-all --config /etc/dagu/dagu.yaml` (runs directly as UID/GID `1000`, bypassing root `sudo` privilege drop in `entrypoint.sh`).
- **Ports and Routing**: Container port `8080` (`http`), Service port `80`, public root HTTPS Ingress at `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Public URL and Allowed Hosts**: `DAGU_PUBLIC_URL` and `allowed_hosts` / `DAGU_ALLOWED_HOSTS` are bound to the generated Sealos hostname so first-admin `/setup` accepts public HTTPS requests safely without allowing `*`.
- **Authentication and Secrets**: `DAGU_AUTH_MODE=builtin`, token TTL `24h`, and `DAGU_AUTH_TOKEN_SECRET` generated from `defaults.auth_token_secret` (`${{ random(64) }}`). No user-supplied deployment inputs are required.
- **Timezone**: `DAGU_TZ=Etc/UTC` (adjust schedule timezones per DAG or update `DAGU_TZ` on the StatefulSet).
- **Persistence**: `/var/lib/dagu` (`1Gi` `ReadWriteOnce`), covering `dags`, `dag-runs`, `logs`, `queue`, `users`, `api-keys`, `webhooks`, `suspend`, `services`, and `base.yaml`.
- **Health Probes**: `startupProbe`, `readinessProbe`, and `livenessProbe` all issue HTTP GET requests to `/api/v1/health` on port `http`, matching the official Helm chart.
- **First-boot Behavior**: On an empty `/var/lib/dagu` volume, Dagu creates six example DAGs (including `example-06-retry-on-failure`) and logs `Builtin auth initialized setupRequired=true`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dagu standalone (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | `1Gi` ReadWriteOnce at `/var/lib/dagu` |

Live validation on Sealos (2026-12-23) showed `500m` / `256Mi` reaching `81.6MiB` memory with `16/296` (`5.41%`) CFS throttled periods after running `example-06-retry-on-failure`; downsizing to `500m` / `128Mi` (`50m` / `12Mi` requests) recorded `4/55` (`7.27%`) cold-start throttled periods, `0` new throttled periods over a 60-second stability window (`9/330` cumulative, `2.73%`), `68.7MiB` peak memory, `~9.6m` peak 5-second CPU average, zero OOM kills, and zero restarts.

## Why Deploy Dagu on Sealos?

- **One-click deployment**: Launch Dagu, its configuration, persistent volume, Service, HTTPS Ingress, and App card from one template.
- **Kubernetes foundation**: Run inside an isolated namespace with non-root security context and direct access to Pods, PVCs, logs, and events.
- **Pay-as-you-go resources**: Start at the live-validated `500m` CPU / `128Mi` memory floor and scale up only when your workflows need more capacity.
- **Persistent storage**: Keep DAG YAML files, execution history, logs, API keys, and users across Pod replacements on a `1Gi` volume.
- **Public HTTPS**: Serve the Web UI, SSE updates, webhooks, and `/mcp` endpoint over TLS automatically.
- **Canvas operations**: Inspect workloads, edit environment variables, restart Pods, and view live status in Sealos Canvas.
- **Sealos AI dialog**: Ask the built-in assistant to check events, logs, and resource metrics when troubleshooting workflows.
- **Resource cards**: Resize CPU, memory, and volume requests directly in the console and track utilization trends.

## Deployment Guide

1. Open the [Dagu template](https://sealos.io/products/app-store/dagu) and click **Deploy Now**.
2. Keep or customize the generated defaults (no extra input parameters are required). Image pull and startup typically complete in 2-3 minutes.
3. Open Sealos Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, PVC `vn-varvn-libvn-dagu-<app-name>-0` is `Bound`, and the Service, Ingress, and App card are active.
4. Click the **Dagu** App card (or open `https://<app-host>.<Sealos domain>`) to verify the health endpoint and reach `/setup`:

```bash
curl -sS "https://<app-host>.<Sealos domain>/api/v1/health"
```

A healthy instance returns `{"status":"healthy",...,"version":"2.31.1"}`.

## First-Time Setup and Login

- **Entry URL**: `https://<app-host>.<Sealos domain>` (redirects to `/setup` on a fresh deployment, and to `/login` once an administrator exists).
- **Credential source**: No default username or password is shipped. The first visitor creates the administrator account on `/setup`.
- **First-login steps**:
  1. Open the public URL and land on `/setup` (**Create your admin account to get started**).
  2. Enter your **Username**, a **Password** (minimum 8 characters), and **Confirm Password**, then click **Create account**.
  3. You are signed in immediately and redirected to the Overview dashboard. Open **Workflows** (`/dags`) and run `example-06-retry-on-failure` to verify execution and automatic retry.
- **Password change and recovery**: Change your password from the user menu (**Change Password**) or manage accounts under **Administration**. Built-in mode has no email password-reset flow; if locked out, back up `/var/lib/dagu/users` inside the Pod, remove the user records, and restart the StatefulSet to re-open `/setup`.
- **Expected unauthenticated responses**: `GET /api/v1/dags` and `GET /api/v1/dag-runs` return `HTTP 401` without credentials; `POST /api/v1/auth/setup` returns `HTTP 403` after the first admin exists; `GET /api/v1/health` returns `HTTP 200` publicly.

## Scaling

Dagu standalone mode stores DAG definitions, scheduler locks, execution logs, and user state on one `ReadWriteOnce` filesystem volume mounted at `/var/lib/dagu`, so it must remain at **1 replica**. Multi-replica horizontal scaling requires Dagu's distributed mode (separate coordinator, scheduler, and worker pools) backed by `ReadWriteMany` shared storage, which is outside this standalone template.

To run heavier workflow commands inside the container, increase CPU and memory limits on the StatefulSet in Sealos Canvas (remember that subprocesses launched by your DAGs share the container's CPU and memory cgroup). To retain longer execution histories and logs, expand the `vn-varvn-libvn-dagu-<app-name>-0` PVC size from Sealos storage management; volume expansion only increases capacity and preserves existing DAG files and run records.

## Troubleshooting

### `/setup` rejects the host or fails with a forbidden error

- **Symptom**: Accessing `/setup` through a custom domain returns a host restriction or forbidden response.
- **Fix**: Dagu restricts first-admin setup to hosts listed in `allowed_hosts`. The template configures `allowed_hosts` and `DAGU_ALLOWED_HOSTS` with `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. When binding a custom domain, add that hostname to `allowed_hosts` in ConfigMap `${{ defaults.app_name }}` (and `DAGU_ALLOWED_HOSTS` / `DAGU_PUBLIC_URL`), then restart the StatefulSet.

### Workflow executions fail with `OOMKilled` or slow steps

- **Symptom**: A DAG step that runs Python, Node, or large data scripts terminates with exit code `137` or runs noticeably slower than expected.
- **Fix**: The default `500m` CPU / `128Mi` memory tier covers the Dagu server and lightweight shell workflows. Increase CPU and memory limits on the StatefulSet in Sealos Canvas to match the heaviest concurrent subprocess your DAGs launch.

### Official Support

- [Dagu documentation](https://docs.dagu.sh)
- [Dagu GitHub Issues](https://github.com/dagucloud/dagu/issues)

## License

Dagu is distributed under the [GNU General Public License v3.0 (GPL-3.0-or-later)](https://github.com/dagucloud/dagu/blob/v2.31.1/LICENSE).
