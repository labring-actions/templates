# 在 Sealos 上部署和托管 Backvault

Backvault 是一个开源的自托管备份管理平台，以单个 Go 二进制和内置 React 管理面板交付。本 Sealos 模板以单个 StatefulSet 副本运行 Backvault `0.3.0`，使用 SQLite、一个 1Gi 持久卷声明和自动生成的 HTTPS 访问地址。

![Backvault 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/backvault/website-screenshot.webp)

## 关于托管 Backvault

模板会创建一个 Backvault StatefulSet、一个挂载到 `/data` 的 1Gi ReadWriteOnce 持久卷声明、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。Backvault 在同一个进程中提供管理面板、REST API、实时运行日志、Prometheus 指标、定时任务、备份驱动、校验、保留策略和恢复流程。SQLite 在卷内保存账户、任务、目标、来源、运行历史和工件元数据；`/data/work` 是进行中备份的暂存目录。

认证使用电子邮箱、密码和安全会话 Cookie。全新部署没有预设账户或固定密码：第一个访问 `/setup` 的访客创建首个管理员，之后再次提交初始化会被拒绝。模板自动生成 `BACKVAULT_BASE_URL`、随机 `BACKVAULT_METRICS_TOKEN` 和随机应用主机名。Backvault 首次启动时会生成 `/data/master.key`，并使用它加密保存的凭据、SSH 密钥、Webhook URL 和任务加密口令。

Backvault 可以备份 PostgreSQL、MySQL 与 MariaDB、MongoDB、Redis、SQLite、文件、经 SSH 执行的命令，以及接收远程脚本工件的 Push 任务。目标包括本地目录、S3 兼容存储、SFTP 和 WebDAV。容器镜像已包含受支持来源驱动所需的数据库与归档命令行工具。Docker 卷备份需要访问 Docker Socket，本 Sealos 模板未挂载该 Socket；本地文件、可通过网络访问的本地数据库、Push 任务以及常规 S3、SFTP 或 WebDAV 目标均可使用。

## 常见使用场景

- **定时应用备份**：按可预期的时间表保存数据库导出和目录归档，并在一个面板中管理保留策略、校验和运行历史。
- **私有备份控制面**：把备份元数据、连接凭据和加密主密钥保存在由持久卷支撑的自托管部署中。
- **多目标灾难恢复**：把同一份工件写入本地目录以及 S3 兼容存储、SFTP、WebDAV 或其他受支持存储。
- **恢复演练与恢复**：校验工件存在性与 SHA-256 摘要，恢复到指定主机路径，并在面板或容器 Shell 中确认恢复文件。
- **远程脚本接入**：当来源主机只能运行 Shell 脚本并上传完成的归档时，使用 Push 任务和接入令牌。

## 托管 Backvault 的依赖

- 能够调度一个 `500m / 256Mi` Backvault 副本的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上的一个 `1Gi` ReadWriteOnce 声明，用于 `/data`。
- 供安全登录 Cookie、管理面板和远程访问使用的公网 HTTPS 主机名。Sealos 提供 Ingress 主机名和通配符证书。
- 供初始化、任务创建和恢复操作使用的现代浏览器。
- 访问已配置的 S3 兼容存储、SFTP、WebDAV 或远程备份端点所需的出站网络。本地目标和容器内文件不需要出站连接。
- 可从 Backvault Pod 访问的可选数据库客户端或 SSH 目标；镜像已包含 `pg_dump`、`mysqldump`、`mongodump`、`redis-cli`、`sqlite3`、`ssh`、`age`、`zstd`、`gzip` 和 `tar`。

### 部署依赖

- [Backvault GitHub 仓库](https://github.com/arthurr0/backvault) - 源代码、发行版本、问题和发布说明。
- [Backvault README](https://github.com/arthurr0/backvault/blob/v0.3.0/README.md) - 功能概览、快速开始和受支持工作流。
- [Backvault 安装指南](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/install.md) - Docker、Compose、二进制、systemd、反向代理和升级指引。
- [Backvault 配置参考](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/configuration.md) - 环境变量、路径、主密钥、管理员引导和指标令牌行为。
- [Backvault Docker Compose 示例](https://github.com/arthurr0/backvault/blob/v0.3.0/deploy/docker-compose.yml) - 官方容器部署示例。
- [Backvault Push 接入指南](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/push-and-ingest.md) - 远程上传流程、令牌和请求头。
- [Backvault GitHub 问题跟踪](https://github.com/arthurr0/backvault/issues) - 上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/backvault`）**：定义标题、官方仓库、双语描述、README 链接、图标、截图、自动生成的 `app_name`、`app_host` 和 `metrics_token`。
- **Backvault StatefulSet（`${{ defaults.app_name }}`）**：运行一个 `ghcr.io/arthurr0/backvault:0.3.0` 副本，配置启动探针、就绪探针和存活探针，使用一个容器和固定的单副本拓扑。
- **Backvault 容器（`${{ defaults.app_name }}`）**：以非 root UID/GID `1000` 运行，监听 `8080/tcp`，提供内置管理面板、API、定时任务、备份驱动、校验、恢复和指标。
- **持久卷声明（`vn-data`）**：在 `openebs-backup` 上的 `1Gi` ReadWriteOnce 声明，标注 `path: /data` 并挂载到 `/data`；保存 `/data/backvault.db`、`/data/master.key`、`/data/work` 以及任何本地备份目标目录。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到名为 `http` 的 Backvault 容器端口。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app-host>.<Sealos domain>`，配置托管 TLS、HTTPS 跳转、`32m` 请求体上限、64k 请求和代理缓冲区、关闭代理缓冲、300 秒读写超时，以及常见脚本、样式和图片资源的 30 天缓存。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开自动生成的 HTTPS 地址。
- **运行时清单**：渲染后的资源包括一个 StatefulSet、一个 Pod、一个持久卷声明、一个 Service、一个 Ingress、一个应用入口，以及提供方创建的 Secret 和 ConfigMap。模板使用 SQLite，不创建外部数据库、缓存、消息队列或对象存储桶。

**配置：**

- **镜像与端口**：`ghcr.io/arthurr0/backvault:0.3.0@sha256:bdb91e65fb311462e49a19e566099749ae9fd7aab1c5bc2b65d4c62982aa2432`，版本 `0.3.0`，使用 `imagePullPolicy: IfNotPresent`。Backvault 监听 `0.0.0.0:8080`。
- **公网来源**：`BACKVAULT_BASE_URL` 使用不带尾部斜杠的 `https://<app-host>.<Sealos domain>`。Backvault 用它生成通知链接，并在 HTTPS 访问时把会话 Cookie 标记为 `Secure`。
- **运行时路径**：`BACKVAULT_DATA_DIR=/data`、`BACKVAULT_LISTEN=:8080`、`BACKVAULT_LOG_LEVEL=info`、`BACKVAULT_LOG_FORMAT=json` 和 `TZ=Asia/Shanghai`。
- **持久化布局**：`/data/backvault.db` 保存 SQLite 状态（以及 WAL 和 SHM 附属文件），`/data/master.key` 保存自动生成的 AES-256-GCM 主密钥，`/data/work` 是进行中备份的暂存目录。持久卷声明起步为 `1Gi`，使用 `ReadWriteOnce`。
- **主密钥**：镜像首次启动时以 `0600` 权限生成 `master.key`。请在卷外安全备份该文件。丢失后，已保存的密码、SSH 密钥、Webhook URL 和任务口令将无法解密，但任务和运行历史仍然可见。
- **指标令牌**：模板生成随机 `BACKVAULT_METRICS_TOKEN`。`/metrics` 位于根路径，不带 Bearer 令牌时返回 HTTP `401`，带令牌时返回 Prometheus 文本。可使用 `Authorization: Bearer <token>` 或 `?token=<token>` 查询参数访问。
- **健康探针**：启动和存活探针调用 `GET /healthz`，就绪探针调用 `GET /readyz`。启动探针每 5 秒执行一次，失败阈值 `24`；就绪探针每 10 秒执行一次，阈值 `6`；存活探针每 30 秒执行一次，阈值 `3`。
- **运行身份**：Pod 使用 UID/GID `1000`、`runAsNonRoot: true`、`fsGroup: 1000`、`OnRootMismatch`、`RuntimeDefault` seccomp，禁用 ServiceAccount 令牌自动挂载，禁止提权，并移除全部 Linux capabilities。
- **Ingress 请求处理**：Ingress 接收最大 `32m` 的请求体，并使用 300 秒代理超时。上游 Push 接入本身没有设置应用请求体上限，因此超过 `32m` 的上传会在 Sealos Ingress 失败；请使用有界分块策略，或对大工件改用直接本地/S3 目标。
- **首次启动行为**：全新数据库会把 `/` 跳转到 `/setup`。在此创建的首个账户成为管理员，`/setup` 会拒绝后续尝试。首次启动前同时设置 `BACKVAULT_ADMIN_EMAIL` 和 `BACKVAULT_ADMIN_PASSWORD` 可创建无人值守管理员，只设置其中一项会导致启动失败。模板不提供默认管理员密码。
- **Docker 卷范围**：官方镜像包含 Docker CLI 工具，本模板为保持集群隔离没有挂载 Docker Socket。在 Pod 内运行或通过网络访问的备份驱动仍可使用；Docker 卷来源需要 Docker Socket。
- **初始化行为**：首次启动时 Backvault 创建 `/data/backvault.db`、`/data/master.key` 和 `/data/work`；启动探针为初始架构创建提供最多两分钟窗口，之后才评估就绪状态。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backvault 应用 | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

2026-12-17 的 Sealos 线上验证完成了首个管理员初始化、来源和目标创建、`100 B` zstd 备份、工件校验、恢复到 `/data/final-restore`、Pod 替换后数据保留、退出并重新登录、`/healthz`、`/readyz`、带认证的 `/metrics`，以及未认证 `/metrics` 和 API 的负向检查。`500m / 128Mi` 候选在登录时以退出码 `137` 被 OOMKilled；最终 `50m / 25Mi` 请求和 `500m / 256Mi` 上限完成 60 次、96.4 秒的稳定采样，CPU 峰值 `0.022` 核、内存峰值 `75.1Mi`、CFS 限流 `0/141`、零 OOM Kill、零重启并持续就绪。

## 为什么在 Sealos 上部署 Backvault？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Backvault 提供计算、持久存储、公网 HTTPS 和运维能力：

- **一键部署**：通过一个模板创建 Backvault、TLS Ingress、持久卷声明、Service 和应用入口。
- **托管 Kubernetes 基础**：由 Sealos 处理调度、健康探针、存储声明、发布和 Pod 恢复。
- **默认公网 HTTPS**：使用自动生成的主机名和证书保障安全会话 Cookie 和浏览器访问。
- **持久化存储**：把 SQLite 状态、主密钥和本地备份目标保存在可跨 Pod 替换保留的声明上。
- **按量使用资源**：从经过验证的 `50m / 25Mi` 请求和 `500m / 256Mi` 上限配置起步，在运行量和保留时间增长时提高 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一 Sealos 工作区中查看 Pod、日志、事件、声明和就绪状态。

## 部署指南

1. 打开 [Backvault 模板](https://sealos.io/products/app-store/backvault) 并点击 **Deploy Now**。
2. 保留自动生成的应用名、公网主机和随机指标令牌，然后提交部署。模板会创建 StatefulSet、声明、Service、TLS Ingress 和应用入口。
3. 典型部署在 2-3 分钟内完成。在 Canvas 中查看 StatefulSet、Pod、Service、Ingress 和声明状态。
4. 等待 Backvault Pod 显示 `1/1 Running`、重启次数为零，并且声明显示 `Bound`。
5. 打开应用卡片或自动生成的 HTTPS 地址。全新部署会跳转到 `/setup`。
6. 使用电子邮箱和密码创建首个管理员；该账户获得管理员角色，之后不能再次创建初始化账户。
7. 在 **Destinations** 添加目标并测试连接，在 **Sources** 添加来源，在 **Jobs** 创建任务。运行一次任务并确认 **Artifacts** 中出现成功运行和工件。
8. 打开工件的 **Restore** 操作，选择 `/data/final-restore` 等路径，开启 **Extract the archive**，并确认恢复运行以 `Success` 结束。
9. 在公网主机上检查 `/healthz` 和 `/readyz`，查看 Pod 日志，并在保存真实凭据前把 `/data/master.key` 安全复制到卷外。
10. 停用部署前，先检查持久卷声明以及备份或恢复需求。删除应用后，存储声明可能仍然保留以便检查。

## 登录与初始设置

公网入口为 `https://<app-host>.<Sealos domain>/`，全新数据库会跳转到 `/setup`，已有首个管理员后会跳转到 `/login`。本模板没有预选管理员邮箱、默认用户名或固定密码。凭据来源包括在 `/setup` 创建的账户、通过 `BACKVAULT_ADMIN_EMAIL` 和 `BACKVAULT_ADMIN_PASSWORD` 设置的可选无人值守引导，以及从旧部署恢复的现有 SQLite 数据库。

1. 打开公网地址并等待跳转到 `/setup`。
2. 输入管理员姓名、电子邮箱和强密码并提交表单。首个账户成为管理员，`/setup` 随后关闭。
3. 在 **Sign in** 页面输入同一邮箱和密码。仪表盘会显示任务、运行、工件、存储用量和即将执行的计划。
4. 使用 **Account menu → Sign out** 退出并再次登录，确认凭据和会话状态正常。
5. 若忘记密码，可从备份恢复 SQLite 卷，或在容器内使用 `backvault user password --email <email>` 命令通过交互式密码提示重置；Backvault 没有内置邮件发送服务。创建生产数据前应规划管理员恢复流程。

无人值守首次启动时，请在数据库尚无用户前同时设置 `BACKVAULT_ADMIN_EMAIL` 和 `BACKVAULT_ADMIN_PASSWORD`。Backvault 会在首次启动时创建管理员，且不会公开 `/setup`；首次成功启动后应避免把密码长期留在持久化配置中。

## 使用 Backvault

### 创建并运行备份

在 **Destinations** 添加目标，例如使用 `/data/backups` 等 `/data` 下可写路径的 **Local**，或 S3 兼容、SFTP、WebDAV 端点，然后点击 **Test connection**。在 **Sources** 添加文件或数据库来源并测试，再打开 **Jobs → New**。选择来源、一个或多个目标、cron 时间表、时区、压缩方式以及上传后是否校验。**Run now** 会排入一次手动运行，并打开包含阶段状态和日志的实时运行页面。

### 校验并恢复工件

**Artifacts** 列出文件名、任务、目标、状态、SHA-256 摘要、大小和创建时间。对工件点击 **Restore**，选择 **Restore to a path** 或 **Restore into the source**，输入 `/data/final-restore` 等绝对路径，并为 tar 工件开启 **Extract the archive**。恢复运行会以 `restore` 类型出现在 **Runs** 中，工件本身保持不变。

### 健康与运维检查

```bash
curl -fsS https://<app-host>.<Sealos domain>/healthz
curl -fsS https://<app-host>.<Sealos domain>/readyz
curl -fsS -H "Authorization: Bearer <metrics-token>" https://<app-host>.<Sealos domain>/metrics | head
```

模板把生成的指标令牌保存为 `defaults.metrics_token`，并注入 StatefulSet 环境变量。`/metrics` 是根路径 Prometheus 端点；未认证或令牌错误时返回 HTTP `401`。缺失静态文件时，内置单页应用会返回 HTML 外壳以渲染客户端路由；未认证 API 请求返回 HTTP `401`。

## 数据持久化与备份

挂载到 `/data` 的一个 `1Gi` ReadWriteOnce 声明保存持久状态。`/data/backvault.db` 保存用户、任务、来源、目标、运行历史、设置和工件元数据。`/data/master.key` 保存用于 AES-256-GCM 加密存储凭据和口令的主密钥。`/data/work` 保存活动运行的临时暂存文件。配置为本地目标的备份文件也位于 `/data` 下。

请同时备份 SQLite 数据库、`/data/master.key` 和任何本地目标目录。同名应用替换 Pod 会复用声明并保留账户、任务、工件、设置和主密钥。使用新应用名会创建新声明和空部署。丢失 `/data/master.key` 后，任务和运行历史仍然可见，但存储的凭据和加密口令无法读取；恢复时需要还原密钥或重新录入凭据。

## 扩缩容

Backvault 以单副本运行，因为它内嵌 SQLite，并由单个进程拥有后台运行循环。模板固定 `spec.replicas: 1`，并保持 Launchpad 最小和最大副本数一致；水平扩展需要外部数据库和独立的共享工作架构，本模板不提供这种拓扑。

可通过 StatefulSet 资源卡片纵向调整。经过验证的低负载配置使用 `50m` CPU 和 `25Mi` 内存请求，以及 `500m` CPU 和 `256Mi` 内存上限。每次只调整一个资源档位，并重做登录、真实备份、恢复、`/healthz`、`/readyz`、OOM 检查、CFS 限流检查和 60 秒稳定采样。工件更大、运行并发更高或本地历史更多时优先提高内存；持续压缩、加密或上传负载更高时提高 CPU。

声明起步为 `1Gi`。在 Canvas 中监控 SQLite 数据库增长、`/data/work` 暂存占用和本地目标用量，并在卷写满前通过 StorageClass 扩容。运行会先把完整工件暂存到 `/data/work` 再上传，因此卷容量需要覆盖最大预期备份、本地目标增长和数据库增长。

## 故障排查

### 首次访问没有显示初始化页面

已有用户的数据库会跳转到 `/login`，`/setup` 也会拒绝创建第二个管理员。确认当前卷属于预期部署并查看 StatefulSet 日志。若数据库为空，请清除浏览器中指向公网根路径的状态，并确认 `BACKVAULT_BASE_URL` 与生成的 HTTPS 主机名一致。如果同时设置了 `BACKVAULT_ADMIN_EMAIL` 和 `BACKVAULT_ADMIN_PASSWORD`，Backvault 会在首次启动时创建该管理员，并按设计关闭 `/setup`。

### 备份运行失败或始终未成功

打开运行页面并检查失败阶段及其日志。对于远程来源，确认能否从 Pod 访问数据库或 SSH 主机的 DNS 与网络，确认 `/data/master.key` 正确后验证来源凭据，并测试目标连接。对于大工件，检查 `/data/work` 和本地卷剩余空间，并检查 Push 接入是否触发 Ingress 的 `32m` 请求体上限。使用以下命令查看 Pod 日志：

```bash
kubectl logs -n <namespace> <backvault-pod> --tail=200
kubectl describe pod -n <namespace> <backvault-pod>
```

### Pod 重启或登录请求出现内存不足

在提高资源档位前，先检查重启次数、终止原因、内存事件和 CPU 限流：

```bash
kubectl get pod -n <namespace> -l app=<app-name>
kubectl exec -n <namespace> <backvault-pod> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <backvault-pod> -- cat /sys/fs/cgroup/cpu.stat
```

`128Mi` 内存上限在登录时以退出码 `137` 被 OOMKilled；请至少使用经过验证的 `256Mi` 上限。最终配置在验证期间保持零 OOM Kill、零重启和持续就绪。大量并发备份、更大的 SQLite 历史或同时运行多个任务时，应提高内存。

### 恢复或更换密钥后存储的凭据失效

Backvault 使用 `/data/master.key` 加密存储的密码、SSH 密钥、Webhook URL 和任务口令。如果密钥缺失或被替换，请把原始密钥与 `/data/backvault.db` 一起还原，重启 Pod 后重试连接测试。使用 age 口令加密的工件仍可通过该口令独立恢复，不依赖主密钥。

### 获取帮助

- [Backvault 安装指南](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/install.md)
- [Backvault 配置参考](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/configuration.md)
- [Backvault 监控指南](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/monitoring.md)
- [Backvault GitHub 问题跟踪](https://github.com/arthurr0/backvault/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Backvault 使用 [MIT License](https://github.com/arthurr0/backvault/blob/v0.3.0/LICENSE)。本 Sealos 模板按 templates 仓库许可证分发。
