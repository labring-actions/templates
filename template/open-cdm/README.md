# Deploy and Host CloudDM on Sealos

CloudDM is an open-source database development and management platform with a web SQL console, role-based access control, SQL auditing, data masking, approval workflows, database CI/CD, and support for 44 datasource types. This Sealos template runs the official CloudDM 4.9.0 standalone image with its embedded MySQL metadata database, four persistent volumes, HTTPS ingress, and a first-boot initialization wizard.

![CloudDM official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-cdm/website-screenshot.webp)

## About Hosting CloudDM

CloudDM gives database teams one browser workspace for querying data, reviewing SQL changes, granting scoped access, masking sensitive values, and delivering approved schema changes. The standalone image bundles the Console web application, Sidecar service, and an embedded MySQL database in one container, which is the upstream deployment mode intended for small-scale and single-instance use.

This template provisions one StatefulSet, one ClusterIP Service, one TLS-enabled Ingress, one Sealos App link, and four 1Gi ReadWriteOnce volumes. The volumes persist CloudDM configuration, logs, application data, and embedded MySQL data separately. No external database, KubeBlocks cluster, Redis cache, object storage bucket, or initialization Job is required.

The first browser visit opens the initialization wizard. The installer verifies the embedded MySQL connection, creates the administrator account, and writes its state to the persistent volumes. Later visits open the CloudDM sign-in page, and configured datasources, users, and metadata survive Pod replacement.

## Common Use Cases

- **Self-hosted SQL workspace**: connect to MySQL, PostgreSQL, Oracle, SQL Server, MariaDB, ClickHouse, MongoDB, Redis, and other supported databases from one browser console.
- **Database access governance**: organize teams with functional roles and instance, database, schema, or table-level resource permissions.
- **SQL review and change delivery**: route SQL changes through approval tickets or release workflows with pre-execution auditing and masking rules.
- **Database operations and troubleshooting**: browse metadata, run SQL queries, inspect execution plans, export results, and review audit history in a private deployment.
- **Evaluating CloudDM in Kubernetes**: run the official standalone image with persistent storage and HTTPS on Sealos before adopting multi-region Console and Sidecar deployments.

## Dependencies for CloudDM Hosting

This template supplies the digest-pinned CloudDM standalone image, StatefulSet, Service, Ingress, App entry, and four 1Gi ReadWriteOnce volumes. The container embeds MySQL, so the default metadata database is available without an external service. The node and storage class must allow the image to start as root and bind all four `openebs-backup` claims.

Public access is provided by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. Datasources that you add inside CloudDM must be reachable from the CloudDM Pod and supplied with their own network access and credentials. This template runs CloudDM standalone mode only; multi-region Console and Sidecar topology, external metadata databases, Git providers, approval integrations, and AI provider credentials are outside the shipped stack.

### Deployment Dependencies

- [CloudDM official website](https://www.cdmgr.com/) - Product overview, editions, and feature information
- [CloudDM documentation](https://www.cdmgr.com/docs/intro/product_intro) - Product introduction, guides, and reference documentation
- [CloudDM deployment guide](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/guides/deployment.en.md) - Official standalone, Docker, Compose, Kubernetes, and cluster deployment instructions
- [CloudDM Docker quick start](https://github.com/ClouGence/open-cdm/blob/v4.9.0/README.md#quick-start) - Official image, port, and persistent-volume examples
- [CloudDM Kubernetes manifest](https://github.com/ClouGence/open-cdm/blob/v4.9.0/package/docker/k8s-alone.yml) - Upstream standalone Kubernetes reference used for this template
- [CloudDM FAQ](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) - Deployment modes, supported databases, and administrator recovery guidance
- [CloudDM GitHub repository](https://github.com/ClouGence/open-cdm) - Source code, releases, issues, and contribution guides
- [CloudDM 4.9.0 release](https://github.com/ClouGence/open-cdm/releases/tag/v4.9.0) - Upstream release pinned by this template
- [CloudDM container image](https://hub.docker.com/r/bladepipe/cgdm-alone) - Published standalone image tags
- [CloudDM GitHub issues](https://github.com/ClouGence/open-cdm/issues) - Upstream defect reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and Kubernetes operations guides

## Implementation Details

**Architecture Components:**

- **CloudDM StatefulSet (`${{ defaults.app_name }}`)**: one replica running the digest-pinned standalone image. The single container runs the CloudDM Console, Sidecar service, and embedded MySQL process. It exposes the Web UI on `8222/tcp` and the internal Sidecar service on `8008/tcp`.
- **Runtime environment ConfigMap (`${{ defaults.app_name }}-env`)**: stores `MYSQL_EMBEDDED=true` and the generated `MYSQL_ROOT_PASSWORD`, injected into the CloudDM container through `envFrom`. The ConfigMap is app-scoped and carries matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Configuration volume (`vn-rootvn-cgdmvn-alonevn-conf`)**: a 1Gi ReadWriteOnce volume on `openebs-backup` mounted at `/root/cgdm/alone/conf`. When the directory is empty, CloudDM initializes it with default configuration files. The StatefulSet creates a claim named `<volume-template>-<app-name>-0`.
- **Log volume (`vn-rootvn-cgdmvn-alonevn-logs`)**: a 1Gi ReadWriteOnce volume on `openebs-backup` mounted at `/root/cgdm/alone/logs` for application logs.
- **Application data volume (`vn-rootvn-cgdmvn-alonevn-data`)**: a 1Gi ReadWriteOnce volume on `openebs-backup` mounted at `/root/cgdm/alone/data` for installation state, temporary files, query results, and runtime data.
- **MySQL data volume (`vn-varvn-libvn-mysql`)**: a 1Gi ReadWriteOnce volume on `openebs-backup` mounted at `/var/lib/mysql` for the embedded MySQL metadata database used by CloudDM.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` and forwarding traffic to the CloudDM container's `http` port (`8222/tcp`). The Sidecar port `8008/tcp` remains internal to the Pod.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app-host>.<Sealos domain>` with TLS and routes `/` to the Service on port `80`. It enables HTTPS redirect, HTTP/1.1 upstream proxying, disabled proxy buffering, 64k client and proxy buffers, a `32m` request-body limit, 300-second read and send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS URL from Launchpad and Desktop using the CloudDM logo.
- **Embedded metadata database**: MySQL runs inside the same container on `127.0.0.1:3306` with database `cdmgr`, username `root`, and the generated `MYSQL_ROOT_PASSWORD`. The image's initialization script defaults `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` to those embedded values, with `DB_PASSWORD` falling back to `MYSQL_ROOT_PASSWORD`, then writes `/root/cgdm/alone/conf/alone.properties`. No external database or KubeBlocks cluster is created.

**Configuration:**

- **Image**: `docker.io/bladepipe/cgdm-alone:4.9.0@sha256:14e8fa4c42962674337c3492132fe0defd71e305085e3578075be15b84ae315c`.
- **Generated defaults**: `app_name` and `app_host` use the `open-cdm-<random>` pattern; `mysql_root_password` generates a random 32-character value.
- **Server settings**: `APP_WEB_PORT=8222`, `APP_SERVE_NAME=127.0.0.1`, and `APP_SERVE_PORT=8008`. The Web UI listens on `8222/tcp`; the Sidecar listener binds locally on `8008/tcp` inside the Pod.
- **Embedded database settings**: the app-scoped ConfigMap injects `MYSQL_EMBEDDED=true` and `MYSQL_ROOT_PASSWORD` from `defaults.mysql_root_password`. The upstream initialization script keeps its built-in defaults for `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=cdmgr`, and `DB_USERNAME=root`, and derives `DB_PASSWORD` from `MYSQL_ROOT_PASSWORD`. On first boot it renders these values into `/root/cgdm/alone/conf/alone.properties`; on later boots it reconciles the account from that persisted file.
- **Public URL and timezone**: the Ingress and App target `https://<app-host>.<Sealos domain>`. The template does not set `TZ`; the image runs with its default UTC clock, as shown in the container log timestamps.
- **Persistence**: four independent 1Gi ReadWriteOnce claims from `volumeClaimTemplates` retain `/root/cgdm/alone/conf`, `/root/cgdm/alone/logs`, `/root/cgdm/alone/data`, and `/var/lib/mysql`. Back up at least the application data and MySQL data volumes before upgrades.
- **Health probes**: startup, readiness, and liveness probes request `GET /` on port `http` (`8222/tcp`). Startup checks run every 5 seconds with a 60-failure allowance; readiness checks run every 10 seconds with a 6-failure allowance; liveness checks run every 30 seconds with a 3-failure allowance.
- **Runtime permissions**: the container runs as UID `0` and GID `0` using the image's default root user. The Pod uses `RuntimeDefault` seccomp and unmounts the ServiceAccount token (`automountServiceAccountToken: false`).
- **Reverse-proxy limits**: the Ingress accepts request bodies up to `32m`, disables upstream response buffering, allows 300-second read and send operations, and enlarges header and proxy buffers for CloudDM requests. Long-running queries or uploads above these limits can be rejected by the proxy.
- **First-boot behavior**: a fresh install redirects the browser to the initialization wizard. The wizard checks the embedded MySQL connection, collects the administrator account and password, and writes initialization state. Once initialization completes, later visits show the sign-in page.
- **Logging**: CloudDM writes heartbeats, session cleanup, Web requests, and errors to `/root/cgdm/alone/logs` and the container log. The repeated upstream message `DsObject - close ignored, the 'close' interface was not set.` appears during idle session cleanup; live validation confirmed it did not cause restarts or failed health checks.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| CloudDM standalone container (Console, Sidecar, embedded MySQL) | 300m | 3 | 204Mi | 2048Mi | 4 × 1Gi ReadWriteOnce at `/root/cgdm/alone/conf`, `/root/cgdm/alone/logs`, `/root/cgdm/alone/data`, and `/var/lib/mysql` |

Live Sealos validation showed that a `1024Mi` memory limit was OOMKilled during cold start. At `2 CPU / 2048Mi`, cold start recorded `175/225` (`77.8%`) throttled CFS periods and lifecycle cumulative throttling reached `213/1064` (`20.0%`), leaving insufficient CPU headroom. At the final `3 CPU / 2048Mi` limits, the container process reached Ready in about 12 seconds, the first stable cold-start sample recorded `16/180` (`8.9%`) throttled periods, a 60-second traffic window recorded `8/1001` (`0.8%`), and lifecycle cumulative throttling was `24/1464` (`1.6%`) with a `1551Mi` working set, zero OOM kills, and zero restarts. Live checks covered initialization-wizard completion, embedded MySQL connection testing, administrator creation, sign-in, MySQL datasource creation and connection testing, SQL queries (`SELECT 1` and `information_schema.tables`), logout and re-login, and datasource persistence after a Pod restart.

## Why Deploy CloudDM on Sealos?

- **One-click application stack**: create the CloudDM StatefulSet, Service, Ingress, App link, and four persistent volumes from one template.
- **Managed public HTTPS**: receive a Sealos domain and TLS certificate with HTTP-to-HTTPS redirect, buffering, and timeout settings prepared for the Web console.
- **Persistent standalone database**: keep configuration, logs, application state, and embedded MySQL data across Pod restarts and upgrades.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVCs, Service, and Ingress from Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent volumes through Sealos resource cards as query volume and metadata grow.
- **Fast self-hosting**: use the official standalone image with no external database or orchestration dependency to evaluate CloudDM governance and SQL workflows.
- **Canvas and AI operations**: use Sealos Canvas and the AI dialog to inspect and operate the application stack.
- **China-friendly image access**: the deployed image is pinned to the official `bladepipe/cgdm-alone` repository with digest verification, and the same release is also published from the upstream China registry.

## Deployment Guide

1. Open the [CloudDM template](https://sealos.io/products/app-store/open-cdm) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or provide valid alternatives. No external database configuration is required; the template deploys embedded MySQL, the Service, the root Ingress, and the four volumes.
3. A typical deployment completes in 2-3 minutes; the first image pull can take longer. Open Canvas after submission to monitor the StatefulSet, Pod, and four PersistentVolumeClaims.
4. Wait for the Pod to report `1/1 Running` with zero restarts and confirm that all four 1Gi PVCs are Bound.
5. Read the generated embedded MySQL password from `MYSQL_ROOT_PASSWORD` before opening the initialization wizard. In Canvas, open the StatefulSet's environment variables and copy the value. From a terminal, run:

   ```bash
   kubectl -n <namespace> get statefulset <app-name> \
     -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="MYSQL_ROOT_PASSWORD")].value}{"\n"}'
   ```

6. Open `https://<app-host>.<Sealos domain>` in a browser. A fresh deployment opens the CloudDM initialization wizard.
7. In the database step, keep MySQL selected and enter host `127.0.0.1`, port `3306`, database `cdmgr`, username `root`, and the password copied from `MYSQL_ROOT_PASSWORD`. Click **Test Connection** and proceed after it succeeds.
8. In the security step, use the default administrator email `admin@cdmgr.com` and set a strong administrator password. Review the confirmation step and run the initialization.
9. After initialization completes, sign in with `admin@cdmgr.com` and the administrator password that you set.
10. Add a datasource, test its connection, and run a query from the SQL console. Review resource usage, PVC usage, and logs in Canvas before adding production datasources.

## Access and First Login

The public entry is `https://<app-host>.<Sealos domain>`. The template creates no shared default administrator password. CloudDM uses `admin@cdmgr.com` as the default administrator account, and the password is chosen by you in the initialization wizard.

The wizard also requires the password for the embedded MySQL metadata database. That value is generated by `defaults.mysql_root_password` as a random 32-character string and injected into the Pod as `MYSQL_ROOT_PASSWORD`; the image's initialization script uses the same value for `DB_PASSWORD` when rendering `alone.properties`. Read it from the StatefulSet environment in Canvas or with `kubectl`; it is not printed in the README or stored as a fixed template value.

First-login steps:

1. Retrieve `MYSQL_ROOT_PASSWORD` from the StatefulSet environment.
2. Open `https://<app-host>.<Sealos domain>`. A new instance enters the initialization wizard.
3. On the database step, keep MySQL selected, enter `127.0.0.1`, `3306`, `cdmgr`, `root`, and the copied `MYSQL_ROOT_PASSWORD`, then click **Test Connection**.
4. On the security step, use `admin@cdmgr.com` and enter a strong administrator password.
5. Confirm the configuration and wait for the initialization task to complete.
6. Sign in at the CloudDM login page with `admin@cdmgr.com` and the administrator password you set.
7. Verify access by opening the SQL console or datasource page. Subsequent visits after initialization go directly to the sign-in page.

To change the administrator password later, use the account menu inside CloudDM after sign-in. CloudDM does not configure an outbound mail service in this template, so email-based self-service reset is unavailable. The [upstream FAQ](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) documents administrator recovery by removing the runtime MySQL driver directory (`drivers/cgdm-runtime-mysql`) and restarting so the initialization flow runs again. Treat that procedure as destructive recovery: back up the `/root/cgdm/alone/data` and `/var/lib/mysql` volumes first and verify the exact directory in your running image before deleting anything.

## Using CloudDM

- **Initialize the metadata store**: the wizard connects to the embedded MySQL at `127.0.0.1:3306` using database `cdmgr` and user `root`. Live validation confirmed the connection test and completion of initialization.
- **Add and test datasources**: open the datasource area, create a MySQL connection, and test connectivity before saving. Live validation added the embedded MySQL metadata database as a datasource, confirmed a successful connection test, and retained the datasource across a Pod restart.
- **Run SQL queries**: open a query console for the datasource and execute SQL. Live validation ran `SELECT 1` and queried `information_schema.tables` successfully.
- **Manage access and workflows**: CloudDM supports functional roles, resource permissions, permission tickets, SQL review workflows, database CI/CD triggers, and audit logs. Configure any Git provider, approval integration, mail service, or AI provider credential separately if you enable those optional capabilities.
- **Review data protection**: configure operation rules, SQL audit warnings or blockers, and data masking policies for the connected databases.
- **Restart persistence**: after a Pod restart, sign out and sign back in to confirm the administrator account, embedded database, and saved datasources remain available. Live validation verified datasource persistence across Pod replacement with zero restarts.
- **Health check**: `GET /` on port `8222` backs all three Pod probes and returns the Web application entry page once ready.

## Scaling

Keep the StatefulSet at one replica. This template runs CloudDM standalone mode, where Console, Sidecar, and embedded MySQL share one Pod and four ReadWriteOnce volumes. Scaling the same StatefulSet to multiple replicas would create separate pods with conflicting embedded databases and independent volume claims. Upstream multi-instance deployments use Cluster mode with Console and Sidecar services; migrate to that topology separately when multi-region or high-availability access is required.

Adjust CPU and memory from the StatefulSet resource card in Canvas. The tested minimum is `2048Mi` memory with `3` CPU as the limit; a `1024Mi` limit was OOMKilled during cold start, and `2` CPU exceeded the allowed cold-start throttling threshold. Keep requests at `300m` CPU and `204Mi` memory when using the tested profile, or select consistent Sealos resource ladder values when raising limits. Monitor CFS throttling, working set, and restarts after adding concurrent users or large queries.

Grow storage by expanding or recreating the four bound claims when the `openebs-backup` storage class supports expansion. Increase `/var/lib/mysql` for metadata growth, `/root/cgdm/alone/data` for query results and runtime data, `/root/cgdm/alone/logs` for retention, and `/root/cgdm/alone/conf` only when configuration needs more space. Back up application data and MySQL data together before resizing or upgrading.

## Troubleshooting

### The initialization wizard reports a database connection error

The wizard must connect to the embedded MySQL using the same password injected into the Pod. Confirm that host is `127.0.0.1`, port is `3306`, database is `cdmgr`, username is `root`, and the password exactly matches `MYSQL_ROOT_PASSWORD`. Check the StatefulSet environment and Pod logs:

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="MYSQL_ROOT_PASSWORD")].value}{"\n"}'
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'mysql|database|init|error'
```

If `MYSQL_ROOT_PASSWORD` was changed after MySQL initialized, restore the original value or rotate the MySQL root password inside the database together with the persisted `spring.datasource.password` value before restarting.

### The Pod is OOMKilled, restarts, or starts slowly

A `1024Mi` limit was OOMKilled during cold start. The tested minimum is `2048Mi`; `2` CPU also produced `77.8%` cold-start CFS throttling, while `3` CPU kept cold-start throttling below the threshold. Check current usage, throttling, and termination details:

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> \
  -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-pod> --tail=200
```

Raise memory to `2048Mi` and CPU to `3` from the StatefulSet resource card. If initialization or queries still trigger throttling after adding concurrency, raise the limits in consistent Sealos resource steps and recheck usage.

### A PersistentVolumeClaim stays Pending or the Pod cannot write data

All four volumes require a 1Gi ReadWriteOnce claim on `openebs-backup`. Inspect claim status, storage events, and Pod scheduling:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl describe pvc -n <namespace> <pvc-name>
kubectl describe pod -n <namespace> <app-pod>
```

Confirm that `openebs-backup` exists, has available capacity on a schedulable node, and supports the requested access mode. Delete and redeploy the Instance if its claims were created under an unavailable storage class.

### The browser returns 502, 504, or 413 through the Ingress

The Service forwards port `80` to `8222`, and the Ingress allows request bodies up to `32m` with 300-second read and send timeouts. Confirm the Pod is Ready and the Service endpoints are populated:

```bash
kubectl get pod,svc,endpoints,ingress -n <namespace> | grep <app-name>
kubectl describe ingress -n <namespace> <app-name>
```

For uploads larger than `32m` or queries expected to run longer than 300 seconds, raise the Ingress body-size and timeout annotations in the template and redeploy. Shorten or split oversized requests before changing proxy limits.

### Logs repeatedly show `DsObject - close ignored`

The message `com.clougence.drivers.DsObject - close ignored, the 'close' interface was not set.` appears during CloudDM's idle-session cleanup. Live validation confirmed normal readiness, heartbeats, login, and queries while this message appeared, with zero restarts. Treat it as harmless noise when it is the only error. For actual failures, filter logs for the failing component:

```bash
kubectl logs -n <namespace> <app-pod> --tail=300 | grep -i -E 'fatal|exception|timeout|refused|oom|mysql'
```

### The administrator password is lost

No SMTP server is configured, so email-based password reset is unavailable. Back up the `/root/cgdm/alone/data` and `/var/lib/mysql` volumes and follow the [CloudDM FAQ](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) recovery procedure for v4.9.0. The FAQ describes deleting the runtime MySQL driver directory and restarting so the initialization flow can reset the administrator account.

### Getting Help

- [CloudDM deployment guide](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/guides/deployment.en.md)
- [CloudDM FAQ](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md)
- [CloudDM GitHub issues](https://github.com/ClouGence/open-cdm/issues)
- [CloudDM releases](https://github.com/ClouGence/open-cdm/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

CloudDM is licensed under the [Apache License 2.0](https://github.com/ClouGence/open-cdm/blob/v4.9.0/LICENSE.txt). Review the upstream license and notices before modifying or redistributing the application.
