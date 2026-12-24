# 在 Sealos 上部署和托管 Dagu

Dagu 是一款可自托管的 YAML 工作流编排与调度平台，内置 Web UI、调度器、重试机制、运行历史与 MCP 服务，单二进制运行且无需外部数据库。本 Sealos 模板以非 root 单副本 StatefulSet 方式部署 Dagu `2.31.1`（独立模式），挂载 `1Gi` ReadWriteOnce 存储卷到 `/var/lib/dagu`，启用内置鉴权与首次 `/setup` 初始化流程，并通过 Sealos Ingress 自动提供公网 HTTPS。

![Dagu 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dagu/website-screenshot.webp)

## 关于 Dagu 托管

Dagu 可以把现有的 Shell 脚本、命令行工具和远程 SSH 命令编排为声明式 YAML 工作流，提供定时调度、依赖控制、失败重试、单步日志和历史查询。单进程 `dagu start-all` 即可把工作流定义、执行记录、日志、队列和账号数据全部保存在持久化目录中，免去了维护独立元数据库与消息队列的开销。

本模板使用按摘要固定的官方镜像 `ghcr.io/dagucloud/dagu:2.31.1`，以 UID/GID `1000` 非 root 身份运行，开启 `runAsNonRoot: true`、移除全部 Linux Capabilities，并应用 `RuntimeDefault` seccomp。独立模式设置 `default_execution_mode: "local"` 与 `coordinator.enabled: false`，只需单个 `ReadWriteOnce` 卷即可稳定运行，无需 PostgreSQL、Redis 或 RWX 存储。

模板默认启用内置鉴权（`auth.mode: "builtin"`）。首次访问公网 HTTPS 地址会自动跳转至 `/setup` 创建管理员账号；管理员创建后初始化接口自动锁定（返回 `HTTP 403`），未登录请求受保护 API 返回 `HTTP 401`。

## 常见使用场景

- **定时脚本与 ETL 流水线**：用依赖图、自动重试、单步日志和历史记录替代零散的 crontab 任务。
- **内部运维手册与自动化**：通过 Webhook 触发、并发队列和人工步骤执行现有脚本与 SSH 运维任务。
- **备份与巡检任务**：在统一面板集中跟踪每日数据导出、清理任务与报表生成状态。
- **MCP 协作控制**：将兼容 AI 智能体接入内置 `/mcp` 端点，查询工作流、查看运行日志并控制执行。

## Dagu 托管依赖

### 部署依赖

- [Dagu 官方网站](https://dagu.sh)
- [Dagu 官方文档](https://docs.dagu.sh)
- [Dagu Docker 部署指南](https://docs.dagu.sh/getting-started/installation/docker)
- [Dagu 服务端配置参考](https://docs.dagu.sh/server-admin/configuration)
- [Dagu 部署模型说明](https://docs.dagu.sh/overview/deployment-models)
- [Dagu GitHub 仓库](https://github.com/dagucloud/dagu)

## 实现细节

**架构组件：**

- **StatefulSet（`${{ defaults.app_name }}`）**：单副本独立模式 Dagu 服务，运行 `dagu start-all --config /etc/dagu/dagu.yaml`，监听容器端口 `8080`，提供 Web UI、调度器、本地执行器、SSE 事件流与 `/mcp` 端点。
- **ConfigMap（`${{ defaults.app_name }}`）**：通过卷 `${{ defaults.app_name }}-cm` 挂载 `/etc/dagu/dagu.yaml`（`subPath: vn-etcvn-daguvn-daguvn-yaml`），配置 `public_url`、`allowed_hosts`、`default_execution_mode: "local"`、`coordinator.enabled: false`、`auth.mode: "builtin"` 以及 `/var/lib/dagu` 下的全部数据路径。
- **持久化存储卷（`vn-varvn-libvn-dagu`）**：在 `openebs-backup` 上申请 `1Gi` `ReadWriteOnce` PVC 并挂载至 `/var/lib/dagu`，持久化保存 DAG 定义、运行记录、日志、产物、API Key、Webhook、队列和用户数据。
- **Service（`${{ defaults.app_name }}`）**：`ClusterIP` 服务，将端口 `80` 转发至容器端口 `http`（`8080`）。
- **Ingress（`${{ defaults.app_name }}`）**：托管 TLS Nginx Ingress，为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 终止 HTTPS，请求体上限 `32m`，读写超时 `300s`。
- **App CR（`${{ defaults.app_name }}`）**：在 Sealos 工作台注册应用入口卡片，指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

**配置：**

- **镜像**：`ghcr.io/dagucloud/dagu:2.31.1@sha256:1fd2fc5805409759ec26b4a5e4edd978f511aabe5700826e1668cf2d068c1c77`，`imagePullPolicy: IfNotPresent`。
- **启动命令**：`dagu start-all --config /etc/dagu/dagu.yaml`（容器直接以 UID/GID `1000` 运行，跳过 `entrypoint.sh` 中的 root `sudo` 降权分支）。
- **端口与路由**：容器端口 `8080`（`http`），Service 端口 `80`，公网 HTTPS 入口为 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **公网地址与允许主机名**：`DAGU_PUBLIC_URL` 与 `allowed_hosts` / `DAGU_ALLOWED_HOSTS` 绑定生成的 Sealos 域名，在允许首次 `/setup` 访问的同时保持精确主机校验。
- **鉴权与密钥**：`DAGU_AUTH_MODE=builtin`，令牌有效期 `24h`，`DAGU_AUTH_TOKEN_SECRET` 由 `defaults.auth_token_secret`（`${{ random(64) }}`）自动生成；部署时无需手动填写输入项。
- **时区**：`DAGU_TZ=Etc/UTC`（可在 DAG 内单独设置调度时区，或在 StatefulSet 上调整 `DAGU_TZ`）。
- **持久化路径**：`/var/lib/dagu`（`1Gi` `ReadWriteOnce`），包含 `dags`、`dag-runs`、`logs`、`queue`、`users`、`api-keys`、`webhooks`、`suspend`、`services` 和 `base.yaml`。
- **健康探针**：`startupProbe`、`readinessProbe` 与 `livenessProbe` 均通过 HTTP GET 请求 `http` 端口上的 `/api/v1/health`，与官方 Helm Chart 保持一致。
- **首次启动行为**：在空的 `/var/lib/dagu` 卷上首次启动时，Dagu 会自动生成 6 个示例 DAG（含 `example-06-retry-on-failure`），并在日志中输出 `Builtin auth initialized setupRequired=true`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dagu 独立服务（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | `1Gi` ReadWriteOnce 挂载至 `/var/lib/dagu` |

Sealos 线上实测（2026-12-23）：初始 `500m` / `256Mi` 在执行 `example-06-retry-on-failure` 后内存约 `81.6MiB`，CFS 节流 `16/296`（`5.41%`）；下调至最小档位 `500m` / `128Mi`（请求 `50m` / `12Mi`）后，冷启动节流 `4/55`（`7.27%`），随后 60 秒稳定性采样（12 次 × 5 秒）新增节流 `0` 次（累计 `9/330`，`2.73%`），峰值内存 `68.7MiB`，5 秒窗口峰值平均 CPU 约 `9.6m`，零 OOMKilled、零重启。

## 为什么在 Sealos 上部署 Dagu？

- **一键部署**：单个模板同时创建 Dagu 服务、配置文件、持久化卷、Service、HTTPS Ingress 与应用卡片。
- **Kubernetes 底座**：运行在隔离命名空间中，默认使用非 root 安全上下文，可直接查看 Pod、PVC、日志与事件。
- **按需弹性计费**：从实测最低档位 `500m` CPU / `128Mi` 内存起步，仅在工作流负载增长时再扩容。
- **持久化存储**：通过 `1Gi` 存储卷在 Pod 重建后完整保留 DAG YAML、执行历史、日志、API Key 和用户账号。
- **公网 HTTPS**：自动签发并续期 TLS 证书，直接通过 HTTPS 提供 Web UI、SSE、Webhook 和 `/mcp` 访问。
- **Canvas 可视化运维**：在 Sealos Canvas 中直观查看工作负载、调整环境变量、重启实例并监控实时状态。
- **Sealos AI 对话**：排查故障时可直接调用内置助手查看事件、日志与资源指标。
- **资源卡片**：在控制台直接调整 CPU、内存与存储规格，并持续查看资源使用趋势。

## 部署指南

1. 打开 [Dagu 模板页面](https://sealos.io/products/app-store/dagu)，点击 **Deploy Now**（立即部署）。
2. 保留或自定义默认参数（本模板无需额外必填输入项）。镜像拉取与启动探针通常在 2-3 分钟内完成。
3. 打开 Sealos Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且零重启、PVC `vn-varvn-libvn-dagu-<app-name>-0` 为 `Bound`，且 Service、Ingress 与应用卡片均已就绪。
4. 点击 **Dagu** 应用卡片（或访问 `https://<app-host>.<Sealos domain>`），可先验证健康检查接口再进入 `/setup`：

```bash
curl -sS "https://<app-host>.<Sealos domain>/api/v1/health"
```

健康实例将返回 `{"status":"healthy",...,"version":"2.31.1"}`。

## 首次设置与登录

- **登录入口**：`https://<app-host>.<Sealos domain>`（全新部署会自动跳转到 `/setup`，管理员创建完成后跳转至 `/login`）。
- **凭据来源**：镜像未内置默认账号或密码，首次访问者在 `/setup` 页面自行创建管理员账号。
- **首登步骤**：
  1. 打开公网地址进入 `/setup`（**Create your admin account to get started**）。
  2. 填写 **Username**、**Password**（至少 8 位）与 **Confirm Password**，点击 **Create account**。
  3. 创建完成后自动登录并进入 Overview 仪表盘；前往 **Workflows**（`/dags`）可运行 `example-06-retry-on-failure` 验证调度执行与自动重试。
- **修改密码与找回**：登录后可在左下角用户菜单选择 **Change Password**，或在 **Administration** 中管理用户。内置模式未集成邮件重置流程；若遗忘密码，可进入 Pod 备份并清理 `/var/lib/dagu/users` 后重启 StatefulSet，以重新开启 `/setup`。
- **预期未鉴权响应**：未登录访问 `GET /api/v1/dags` 与 `GET /api/v1/dag-runs` 返回 `HTTP 401`；管理员存在后再次调用 `POST /api/v1/auth/setup` 返回 `HTTP 403`；`GET /api/v1/health` 对外公开返回 `HTTP 200`。

## 扩缩容

Dagu 独立模式将 DAG 定义、调度器锁、执行日志与用户状态写入挂载在 `/var/lib/dagu` 的单个 `ReadWriteOnce` 卷中，因此副本数需保持为 **1**。多副本横向扩展需切换到 Dagu 分布式模式（拆分为 coordinator、scheduler 与 worker 池）并提供 `ReadWriteMany` 共享存储，超出本独立模式模板范围。

若工作流需要运行高耗资源子进程，可在 Sealos Canvas 中直接上调 StatefulSet 的 CPU 与内存限额（DAG 启动的子进程共享同一容器 cgroup 配额）。若需保留更长时间的执行记录与日志，可在存储管理中在线扩容 `vn-varvn-libvn-dagu-<app-name>-0` PVC，扩容操作仅增加可用空间并保留既有 DAG 与运行数据。

## 故障排查

### `/setup` 拒绝访问或返回主机受限错误

- **现象**：通过自定义域名访问 `/setup` 时被拒绝或提示主机不允许。
- **处理**：Dagu 仅允许 `allowed_hosts` 中声明的主机访问首次管理员初始化接口。模板已自动把 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 写入 ConfigMap 的 `allowed_hosts` 和环境变量 `DAGU_ALLOWED_HOSTS`；绑定自定义域名后，请同步追加新域名到 ConfigMap `${{ defaults.app_name }}`、`DAGU_ALLOWED_HOSTS` 与 `DAGU_PUBLIC_URL`，然后重启 StatefulSet。

### 工作流步骤发生 `OOMKilled` 或执行缓慢

- **现象**：运行 Python、Node 或大体积数据处理脚本的 DAG 步骤以退出码 `137` 终止或耗时明显偏长。
- **处理**：默认的 `500m` CPU / `128Mi` 内存档位适用于 Dagu 服务本身和轻量 Shell 工作流。请在 Sealos Canvas 中按并发子进程峰值上调 StatefulSet 的 CPU 与内存限制。

### 官方支持

- [Dagu 官方文档](https://docs.dagu.sh)
- [Dagu GitHub Issues](https://github.com/dagucloud/dagu/issues)

## 许可证

Dagu 基于 [GNU General Public License v3.0 (GPL-3.0-or-later)](https://github.com/dagucloud/dagu/blob/v2.31.1/LICENSE) 开源发布。
