# 在 Sealos 上部署和托管 Databasement

Databasement 是一款自托管数据库备份管理器，支持 MySQL、MariaDB、PostgreSQL、SQL Server、MongoDB、SQLite、Firebird 和 Redis/Valkey，并提供调度、保留策略、加密存储、任务监控与恢复流程。本模板运行 Databasement `1.11.0`，默认使用 `1Gi` 持久数据卷，也可以选择托管 PostgreSQL 保存应用自身数据。

![展示已完成备份与恢复任务的 Databasement 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/databasement/website-screenshot.webp)

## Databasement 托管方案

Databasement 通过一个 Web 控制台完成数据库服务器注册、备份调度、保留策略设置、快照存储和跨环境恢复。管理员可以查看任务日志、校验备份文件并追踪恢复历史。

Sealos 模板以单个 StatefulSet 运行 Databasement 一体化镜像。容器同时启动 Web 服务、Laravel 队列 Worker 和调度器，`/data` 持久卷保存内嵌 SQLite 元数据、本地备份文件和运行数据，Pod 替换后继续保留。迁移初始化容器会在应用启动前完成数据库迁移。

默认 SQLite 模式紧凑轻量，适合个人部署。开启 `enable_postgresql` 后会创建 KubeBlocks PostgreSQL `16.4.0` 集群和幂等数据库初始化 Job，将应用元数据与备份文件分开管理。

## 常见使用场景

- **统一备份控制台**：在一个仪表盘管理多种数据库引擎的备份任务。
- **生产环境定时备份**：使用每日或每周计划，并配置按天保留或 GFS 分层保留。
- **跨环境恢复**：把生产快照恢复到预发布或 QA 数据库。
- **私有备份存储**：将快照保存在持久卷，或写入 S3、SFTP、FTP、Azure Blob、SMB 和 Google Drive。
- **备份验证**：通过任务日志、快照状态、校验信息和恢复记录检查备份可用性。

## Databasement 托管依赖

模板包含 Databasement StatefulSet、迁移初始化容器、`1Gi` 持久卷、Service、HTTPS Ingress 和 Sealos App 入口。PostgreSQL 选项会额外创建 KubeBlocks RBAC、PostgreSQL 集群和数据库初始化 Job。

### 部署依赖

- [Databasement 官网](https://david-crty.github.io/databasement/) - 产品文档
- [Docker 安装指南](https://david-crty.github.io/databasement/self-hosting/docker) - 官方单容器部署指南
- [Kubernetes Helm 指南](https://david-crty.github.io/databasement/self-hosting/kubernetes-helm) - 官方 Kubernetes 部署参考
- [Databasement GitHub 仓库](https://github.com/David-Crty/databasement) - 源代码与问题跟踪
- [Docker Hub 镜像](https://hub.docker.com/r/davidcrty/databasement) - 已发布容器镜像

## 实现细节

**架构组件：**

- **Databasement 应用**：运行 `davidcrty/databasement:1.11.0`，监听 `2226` 端口，Web 服务、队列 Worker 和调度器位于同一容器。
- **持久数据卷**：`1Gi` ReadWriteOnce 卷挂载到 `/data`，保存 SQLite 元数据、本地备份和运行文件。
- **迁移初始化容器**：在主容器启动前执行 `php artisan db:wait --allow-missing-db` 和 `php artisan migrate --force`。
- **应用 Service**：将容器端口 `2226` 映射到 Service 端口 `80`。
- **公网入口**：HTTPS Ingress 和 Sealos App 入口提供生成的访问地址。
- **可选 PostgreSQL**：启用 `enable_postgresql=true` 后，KubeBlocks PostgreSQL `16.4.0` 保存应用元数据。
- **PostgreSQL 初始化**：PostgreSQL 模式包含等待初始化容器和一次性 Job，用于创建 `databasement` 数据库。
- **备份卷**：存储卷在 Databasement 界面配置，Local Storage 可以直接使用现有 `/data` 挂载。

**配置：**

- **镜像与端口**：使用 `davidcrty/databasement:1.11.0`；FrankenPHP 监听 `2226`，Service 监听 `80`。
- **应用密钥**：`APP_KEY` 使用 `base64:${{ base64(random(32)) }}` 生成，由迁移容器和应用容器共同使用。
- **公网地址**：`APP_URL` 使用生成的 `https://<app_host>.<cluster-domain>` 地址。
- **数据库模式**：`enable_postgresql=false` 使用 `/data/database.sqlite` 中的 SQLite；设为 `true` 后使用 PostgreSQL 数据库 `databasement`。
- **Worker 与调度器**：`ENABLE_QUEUE_WORKER=true` 负责备份和恢复任务；镜像内置调度器默认运行周期任务。
- **迁移控制**：`ENABLE_DATABASE_MIGRATION=false` 避免重复迁移，表结构更新由独立初始化容器完成。
- **时区与代理**：`APP_DISPLAY_TIMEZONE=Asia/Shanghai` 和 `TRUSTED_PROXIES=*` 对齐计划时间与 Sealos HTTPS 识别。
- **文件权限**：`PUID=1000`、`PGID=1000`、`runAsUser=1000`、`runAsGroup=1000` 和 `fsGroup=1000` 提供持久卷写权限。
- **健康检查**：启动、就绪和存活探针均访问 `GET /health`；Ingress 支持最大 `32m` 请求体。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 持久存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Databasement | `300m` | `3` | `102Mi` | `1024Mi` | `1Gi` |
| 迁移初始化容器 | `50m` | `500m` | `51Mi` | `512Mi` | 共享 `/data` 卷 |
| PostgreSQL 等待初始化容器 | `50m` | `500m` | `12Mi` | `128Mi` | 无 |
| PostgreSQL 初始化 Job | `50m` | `500m` | `12Mi` | `128Mi` | 无 |
| KubeBlocks PostgreSQL | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` |

线上冷启动测试中，`1 CPU` 的 CFS 节流率为 `31.91%`，`2 CPU` 为 `14.68%`，`3 CPU` 降至 `1.89%`。60 秒认证页面导航平均每个页面耗时 `312ms`，CPU 平均 `67m`，内存平均 `361Mi`、峰值 `365Mi`，重启次数为零。

## 为什么在 Sealos 上部署 Databasement？

- **一键部署**：通过一个表单创建应用、存储、网络和可选 PostgreSQL。
- **托管 PostgreSQL 选项**：需要独立应用数据库时可以直接选择 KubeBlocks。
- **持久备份卷**：SQLite 元数据和本地备份文件在 Pod 替换后继续保留。
- **公网 HTTPS 访问**：自动获得托管域名与 TLS 证书。
- **按量使用资源**：从实测资源档位起步，并通过 StatefulSet 资源卡片调整。
- **Canvas 运维**：在 Sealos Canvas 中检查 StatefulSet、Service、Ingress、Job 和数据库。
- **AI 对话运维**：通过 Sealos AI 对话描述资源变更和诊断需求。

## 部署指南

1. 打开 [Databasement 模板](https://sealos.io/products/app-store/databasement)，点击 **Deploy Now**。
2. 选择数据库模式：
   - 保持 `enable_postgresql` 关闭，使用持久卷中的 SQLite。
   - 开启 `enable_postgresql`，创建独立 KubeBlocks PostgreSQL 集群。
3. 保留生成的应用名称和域名，或替换为适合当前工作区的值。
4. 点击 **Deploy** 并等待应用就绪，SQLite 模式通常需要 2-3 分钟。
5. 从 Sealos App 入口打开生成的应用地址。
6. 在注册页创建首位管理员账号。
7. 可以在注册时启用演示备份，自动添加 Databasement 数据库和本地备份卷。

### 部署参数

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `app_name` | 自动生成 | StatefulSet、Service、Ingress 和 App 资源名称 |
| `app_host` | 自动生成 | 公网域名前缀 |
| `app_key` | 自动生成 | Laravel 加密密钥，用于存储凭据和应用加密 |
| `enable_postgresql` | `false` | 设为 `true` 创建 KubeBlocks PostgreSQL；设为 `false` 使用 SQLite |

## 首次登录与管理配置

1. 打开生成的应用地址，选择 **注册**。
2. 填写显示名称、邮箱地址和高强度密码。
3. 提交注册表单，首个账号会成为组织管理员。
4. 打开 **数据库服务器**，填写源数据库的主机、端口、凭据和数据库名。
5. 保存前使用 **测试连接** 验证网络和权限。
6. 打开 **卷**，至少创建一个存储目标。
7. 为服务器备份配置绑定计划、保留策略和存储卷。
8. 运行一次立即备份，并确认 Snapshot 状态为 **已完成**。

注册页可以为 Databasement 自身 SQLite 或 PostgreSQL 数据库创建演示备份。正式部署可以在注册完成后为业务数据库创建独立服务器条目和存储卷。

邮件服务不可用时，可以从 Pod 内重置管理员密码：

```bash
php artisan user:reset-password user@example.com
```

请在 Databasement 容器中执行该命令，按提示输入新密码，命令会应用应用的密码规则。

## 备份与恢复流程

Databasement 镜像内置数据库 dump 工具。支持的备份源包括 MySQL、MariaDB、PostgreSQL、SQL Server、MongoDB、SQLite、Firebird 和 Redis/Valkey。上述引擎均支持恢复，Redis/Valkey 目前提供 RDB 备份。

备份和恢复任务通过队列 Worker 异步执行。应用容器需要保留 `ENABLE_QUEUE_WORKER=true`。调度器默认启用，每日和每周备份配置会按计划运行。

Snapshot 可以下载为 gzip 文件。PostgreSQL 下载包是标准 SQL dump，可以使用常规客户端检查或恢复；SQLite 下载包是独立数据库文件，可以直接打开。

当源数据库是 Databasement 自身的元数据库时，请选择独立的目标数据库或文件路径。原地恢复会用 Snapshot 中的状态替换当前用户、会话和应用元数据。变更线上应用数据库前先保存一份最新备份，恢复完成后确认管理员密码。

## 存储方案

### 本地持久化存储

Local Storage 路径填写 `/data` 时，快照会写入 StatefulSet 持久卷。需要独立子目录时，在运行中的容器内创建 `/data/backups`，并确认 UID `1000` 具备写权限。本地快照在 Pod 替换后继续保留，PVC 存在期间可以随时下载。

### S3 兼容与远程卷

Databasement 支持 AWS S3 和 S3 兼容端点、SFTP、FTP/FTPS、Azure Blob Storage、Samba/SMB 和 Google Drive。这些卷在 Databasement 界面配置，凭据使用 `APP_KEY` 加密后保存到应用数据库。

模板不会创建 Sealos `ObjectStorageBucket`。使用 Sealos 对象存储时，在 Databasement 卷表单中填写兼容端点、桶名、区域、访问密钥、私有密钥和路径样式设置。

## 数据库模式

### 内嵌 SQLite

默认模式把 Databasement 元数据保存到 `/data/database.sqlite`。该模式部署紧凑，一个持久卷同时保存应用状态和本地快照。

### 托管 PostgreSQL

启用 `enable_postgresql=true` 后，模板会创建：

- KubeBlocks PostgreSQL `16.4.0` 和 `1Gi` 数据卷。
- 数据库 `databasement`。
- 通过 `databasement-<suffix>-pg-conn-credential` Secret 提供的连接凭据。
- PostgreSQL 等待初始化容器和数据库初始化 Job。

应用迁移在主容器启动前由独立初始化容器执行。

## 持久化

| 路径或服务 | 用途 | 创建条件 |
| --- | --- | --- |
| `/data/database.sqlite` | Databasement 元数据 | `enable_postgresql=false` |
| `/data` | 本地备份快照与运行文件 | 始终创建 |
| PostgreSQL 数据卷 | 用户、服务器、备份定义、快照与恢复记录 | `enable_postgresql=true` |
| Databasement 界面卷 | S3、SFTP、FTP、Azure Blob、SMB 或 Google Drive 目标 | 在界面中配置后创建 |

## 扩缩容

模板使用单副本 StatefulSet，因为应用卷为 ReadWriteOnce，调度器、队列 Worker 和 Web 进程共享同一容器。模板内保持一个副本，并发备份、大体积 dump 或页面响应需要更多余量时，通过 StatefulSet 资源卡片提高 CPU 或内存。

更大规模的部署可以选择托管 PostgreSQL 和 S3 兼容备份卷，并参考官方 Helm Chart 的独立 Worker 部署选项。存储类支持扩容时可以调整 PVC 容量，也可以把快照迁移到对象存储，让本地卷专注保存应用元数据。

## 故障排查

### 备份长期处于待处理或运行中

检查应用容器日志中的 `queue-work` 和 `schedule-run`。确认 `ENABLE_QUEUE_WORKER=true` 且 Pod 已就绪。StatefulSet 重启后，数据库中的排队任务会继续保留，Worker 恢复后继续处理。

### PostgreSQL 部署尚未就绪

在 Sealos Canvas 中检查 KubeBlocks PostgreSQL 集群、`<app-name>-pg-init` Job 和 `wait-for-postgres` 初始化容器。PostgreSQL 可访问且 `databasement` 数据库创建成功后，应用才会启动。

### 本地快照下载报错

确认 Local Storage 路径在容器内存在，并且 UID `1000` 具备写权限。直接使用现有 `/data` 挂载，或创建可写的子目录。检查 PVC 状态为 Bound，并确认应用容器和 Worker 使用同一挂载路径。

### 恢复后管理员登录失败

原地恢复 Databasement 自身数据库会带回 Snapshot 中的账号状态。使用 `php artisan user:reset-password user@example.com` 重置密码，或者把应用数据库恢复到独立数据库，检查用户记录后再切换生产流量。

### 获取帮助

- [Databasement 文档](https://david-crty.github.io/databasement/)
- [Databasement GitHub Issues](https://github.com/David-Crty/databasement/issues)
- [Sealos Discord](https://discord.gg/wdUn538zVP)

## 许可证

此 Sealos 模板遵循仓库许可证。Databasement 使用 [MIT License](https://github.com/David-Crty/databasement/blob/v1.11.0/LICENSE)。
