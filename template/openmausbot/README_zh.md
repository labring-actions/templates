# 在 Sealos 上部署和托管 OpenMausBot

OpenMausBot 是一款开源 AI 机器人团队对话工作台，内置持久记忆、Chromium 浏览器引擎、Webhook 与配对式远程访问。本 Sealos 模板以单副本 StatefulSet 部署摘要固定的 `ghcr.io/milind-soni/openmausbot` 主服务与 Caddy Unix Socket 反向代理边车容器，并挂载三块 `1Gi` 持久化卷。

![OpenMausBot 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openmausbot/website-screenshot.webp)

## 关于 OpenMausBot 托管

部署会创建一个双容器 StatefulSet，包含 OpenMausBot 主服务（`v0.1.216`，运行用户 `maus` UID/GID `1001`）和轻量 `caddy:2.10.2-alpine` 边车容器，两者通过共享 Unix Socket（`/run/openmausbot/http.sock` 与 `/run/openmausbot/hooks.sock`）通信。主服务仅监听 `127.0.0.1` 回环地址，所有通过公网 Ingress 进入的浏览器或桌面端连接都必须先完成一次性配对码授权。ConfigMap 提供 Caddyfile（拦截内部平台管理路由并关闭流式响应缓冲），ClusterIP Service 暴露 `80` 端口，HTTPS Ingress 发布工作台与 `/hooks/*` 接口，App 卡片用于一键打开公网地址。

Sealos 线上实测完成两项容器适配：配置 `fsGroup: 1001`（`fsGroupChangePolicy: OnRootMismatch`）确保 `maus` 用户对 `/data` 具备写权限，同时使用 `exec` 探针请求 `http://127.0.0.1:8799/api/health` 匹配回环监听。移除边车 Caddyfile 中的 `encode zstd gzip` 后，消除了初期压测中出现的 `zstd` 字典内存挤压（此前在 `200m/128Mi` 限额下 Caddy 达到 `127.9MiB/128MiB` 与 `98.7%` CFS 限流）。最终将主容器调优为 `2` CPU / `1024Mi`、Caddy 调优为 `500m` CPU / `256Mi` 后，冷启动与 60 秒稳定性窗口均通过验证（限流比例分别为 `1.58%` 与 `2.59%`），Pod 重建后零 OOM、零重启。

## 常见使用场景

- **7×24 小时在线 AI 机器人工作台**：在 Kubernetes 上持续运行机器人对话、房间协作与定时任务。
- **内置无头浏览器自动化**：直接使用镜像内置的 Chromium 159 引擎，每个机器人拥有独立隔离的浏览会话。
- **Webhook 事件驱动自动化**：通过 `https://<app_host>.<Sealos domain>/hooks/*` 接收外部回调，同时隔离内部控制 API 与回环管理端口。
- **桌面端与手机远程配对**：生成一次性配对码，让浏览器、桌面应用或手机接入同一个持久化工作台。

## OpenMausBot 托管依赖

- 一个可调度双容器 StatefulSet（合计限额 `2.5` CPU、`1280Mi` 内存，主容器临时存储限额 `2Gi`）以及三块 `1Gi` `openebs-backup` ReadWriteOnce 卷的 Sealos 工作空间。
- 集群需具备访问外部 AI 提供商 API、MCP 服务或 CLI 登录端点的出站 HTTPS 网络。
- 若多人共享并启用邮箱登录，可在部署后于设置页配置 SMTP 或补充 `OMB_*` 环境变量。

### 部署依赖

- [OpenMausBot 官方网站](https://mausbot.com) - 产品介绍与文档入口。
- [OpenMausBot GitHub 仓库](https://github.com/milind-soni/OpenMausBot) - 源码、发行版本与容器构建定义。
- [OpenMausBot 自托管指南](https://github.com/milind-soni/OpenMausBot/blob/v0.1.216/docs/self-hosting.md) - 配对流程、反代要求与资源估算说明。
- [OpenMausBot Docker Compose 参考](https://github.com/milind-soni/OpenMausBot/blob/v0.1.216/deploy/docker-compose.yml) - 上游双容器 Unix Socket 架构定义。

## 实现细节

### 架构组件

- **StatefulSet（`${{ defaults.app_name }}` 主容器）**：运行 `ghcr.io/milind-soni/openmausbot:v0.1.216`，自带 `tini` init 进程，监听 `127.0.0.1:8799`（HTTP）、`127.0.0.1:8800`（Webhook）、两个共享 Unix Socket 以及内置 Chromium 159。
- **StatefulSet 边车（`caddy`）**：运行 `public.ecr.aws/docker/library/caddy:2.10.2-alpine` 并监听 `:80`，将 `/hooks/*` 转发到 `unix//run/openmausbot/hooks.sock`，对 `/api/bots/*/bot-api/platform` 返回 `404`，其余流量转发至 `unix//run/openmausbot/http.sock` 并设置 `X-Forwarded-Proto: https`、移除 `Accept-Encoding` 及 `flush_interval -1`。
- **ConfigMap（`${{ defaults.app_name }}`）**：以键名 `vn-etcvn-caddyvn-caddyfile` 保存 Caddyfile，挂载至 `/etc/caddy/Caddyfile`。
- **持久化卷（`openebs-backup`，`ReadWriteOnce`）**：三块 `1Gi` 存储卷分别挂载至 `/data`（工作台数据、SQLite 数据库、引擎登录态与浏览器档案）、`/run/openmausbot`（主容器与 Caddy 共享的 Unix Socket）和 `/dev/shm`（Chromium 共享内存，容器日志实测可用 `973 MB`）。
- **Service（`${{ defaults.app_name }}`）**：ClusterIP 服务将 `80` 端口转发至 Caddy 容器 `80` 端口（`http`）。
- **Ingress（`${{ defaults.app_name }}`）**：绑定 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 并自动启用 HTTPS，配置 `32m` 请求体上限及 `300s` 读写超时以保障流式对话。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面快捷卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **主镜像**：`ghcr.io/milind-soni/openmausbot:v0.1.216@sha256:c918ac06f6c30a683afbdbf3b221f7e86b51640642199a49bca27322507eb1aa`。
- **代理镜像**：`public.ecr.aws/docker/library/caddy:2.10.2-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d`。
- **端口与 Socket**：Caddy 监听 TCP `80`；主容器配置 `OMB_PORT=8799`、`OMB_WEBHOOK_PORT=8800`、`OMB_TUNNEL_SOCKET=/run/openmausbot/http.sock` 与 `OMB_WEBHOOK_SOCKET=/run/openmausbot/hooks.sock`。
- **公网地址与时区**：`OMB_PUBLIC_URL` 与 `OMB_WEBHOOK_PUBLIC_URL` 指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`；`OMB_SERVER_NAME` 设为 `${{ defaults.app_name }}`；`TZ` 默认 `Asia/Shanghai`；`HOME` 设为 `/data`。
- **边车环境变量**：`XDG_DATA_HOME=/tmp/caddy-data` 与 `XDG_CONFIG_HOME=/tmp/caddy-config` 确保 Caddy 运行状态可写。
- **运行用户与安全上下文**：主容器以 `maus`（`UID/GID 1001`）运行，Pod 设置 `fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch`、`automountServiceAccountToken: false`、`enableServiceLinks: false` 与 `terminationGracePeriodSeconds: 30`。
- **健康探针**：主容器使用 `exec` 执行 `curl -sf http://127.0.0.1:8799/api/health`（启动探针 `5s/5s/36`，就绪探针 `10s/5s/3`，存活探针 `30s/5s/3`）；Caddy 使用 `http` 端口 `tcpSocket` 探针。
- **持久化与首次启动**：运行状态初始化在 `/data/.openmausbot`（`config.json`、`bots.json`、`bursts.db`、附件及浏览器数据）。标准无特权 Kubernetes 容器内日志会输出 `bot box: off (userns-refused)`，因为集群运行时关闭了嵌套用户命名空间。开源版无需许可证密钥即可运行。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| OpenMausBot（`${{ defaults.app_name }}`） | `200m` | `2` | `102Mi` | `1024Mi` | `1Gi` `/data`、`1Gi` `/run/openmausbot`、`1Gi` `/dev/shm`（`openebs-backup`），临时存储 `512Mi/2Gi` |
| Caddy 边车（`caddy`） | `50m` | `500m` | `25Mi` | `256Mi` | 共享 `1Gi` `/run/openmausbot` 及 ConfigMap `/etc/caddy/Caddyfile` |

Sealos 线上实测主容器冷启动内存 `252.7MiB`、CFS 限流 `7/176`（`3.98%`），稳定运行 60 秒后为 `267.7MiB`、限流 `8/507`（`1.58%`，累计限流 `253.2ms`）；Caddy 冷启动内存 `64.3MiB`、限流 `2/34`（`5.88%`），60 秒后为 `69.0MiB`、限流 `3/116`（`2.59%`，累计限流 `28.9ms`），Pod 重建后零 OOM、零重启。

## 为什么在 Sealos 上部署 OpenMausBot？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板即可拉起双容器 OpenMausBot 与 Caddy Unix Socket 架构并自动配置 HTTPS。
- **Kubernetes 底座**：基于 StatefulSet 配置明确的 `fsGroup` 权限、回环 `exec` 健康探针与隔离的 Unix Socket 代理路由。
- **按需计费资源**：双容器合计请求仅 `250m` CPU 与 `127Mi` 内存，同时为 Node.js、Chromium 和 Caddy 预留最高 `2.5` CPU / `1280Mi` 内存的弹性上限。
- **持久化存储**：对话记录、机器人定义、引擎登录态与 SQLite 数据库均落在 `/data`，Pod 重启或重建后数据完整保留。

## 部署指南

1. 打开 [OpenMausBot 模板页](https://sealos.io/products/app-store/openmausbot) 并点击 **Deploy Now**（立即部署）。
2. 确认自动生成的应用名称与公网域名并提交部署。模板无需手动填写任何密钥。
3. 两个容器镜像拉取完成后，通常 2-3 分钟即可完成部署。等待 StatefulSet 变为 `1/1 Running`（双容器就绪、`0` 次重启），并确认三块 `openebs-backup` PVC 均为 `Bound`。
4. 在 Sealos 画布中打开 OpenMausBot 主容器终端，运行 `openmausbot pair` 生成一次性配对链接（`https://<app_host>.<Sealos domain>/pair#code=XXXX-XXXX-XXXX`）。
5. 在浏览器中打开该配对链接（或粘贴至桌面端 **＋ → Connect to another computer**），完成配对即可进入对话工作台。
6. 若出现欢迎弹窗可先关闭，随后在 **Settings** 中配置 AI 提供商或引擎 CLI 并创建机器人或连接应用。

## 登录与访问

OpenMausBot 使用一次性配对码保护远程浏览器与桌面端接入，未预置默认账号或密码。未认证 API 请求（实测 `/api/nonexistent-qa`）返回 HTTP `403`，`/api/health` 返回 `{"app":"openmausbot"}`（`200`）。

1. 在主容器终端执行 `openmausbot pair`（手机端仅聊天和审批权限可加 `--phone`，设备备注可加 `--label "<device>"`）。
2. 在 10 分钟有效期内打开输出链接 `https://<app_host>.<Sealos domain>/pair#code=XXXX-XXXX-XXXX`，每个配对码仅可用一次。
3. 查看或吊销已配对设备，可在容器内执行 `openmausbot devices`，或在界面 **Settings → Devices** 中操作。
4. 浏览器会话失效或丢失时，重新在 Sealos 容器终端执行 `openmausbot pair` 即可重新配对。

## 使用 OpenMausBot

### 配对、模型与 Webhook

配对完成后即可在主界面连接 AI 引擎与应用、管理例行任务和机器人。由于 `OMB_WEBHOOK_PUBLIC_URL` 已与 Ingress 域名对齐，界面新建的 Webhook 地址会自动指向 `https://<app_host>.<Sealos domain>/hooks/...`，Caddy 会将该路径直接转发至独立 Webhook Socket。

## 存储与持久化

全部持久状态保存在挂载于 `/data` 的 `1Gi` `vn-data` 存储卷中，涵盖 `/data/.openmausbot/config.json`、`bots.json`、`bursts.db`（WAL 模式）、附件与 Chromium 用户目录。实测执行 Pod 重建后，`openmausbot-yqfczwrm-0` 恢复 `Running`（`0` 次重启），`/api/health` 与 `/` 均返回 `200`，`/data/.openmausbot` 文件完好保留。

## 扩缩容

OpenMausBot 的 SQLite 数据库（`bursts.db`）、机器人配置与 Unix Socket 依赖 `ReadWriteOnce` 存储卷，因此本模板固定为单副本（`minReplicas: 1`、`maxReplicas: 1`），请保持单副本运行。

如需支持更多并发机器人引擎或浏览器标签页：

- 在 Sealos 画布中沿资源阶梯上调 CPU 与内存上限（上游文档估算：主服务约 `1 GB`，每个活跃机器人引擎约 `700 MB`，每个打开的浏览器约 `400 MB`）。
- 需要显式限制并发回合数时，可设置环境变量 `OMB_TURNS_MAX_RUNNING`。
- 若需要保存较多附件、浏览器档案或安装引擎 CLI，可将 `/data` 容量扩展至 `1Gi` 以上。

## 故障排查

### 公网访问超时但 `127.0.0.1:8799/api/health` 返回 `200`

早期测试中在 Caddyfile 开启 `encode zstd gzip` 且限制为 `200m/128Mi` 时，Caddy 内存达到 `127.9MiB/128MiB`、CFS 限流达到 `98.7%`，导致反代请求阻塞。请保持 Caddyfile 中关闭压缩（上游配置已移除后端方向的 `Accept-Encoding`），并保留 Caddy 限额不低于 `500m/256Mi`。

### Pod 启动报 `EACCES: mkdir '/data/.openmausbot'` 或探针连接被拒

请确认 PodSpec 保留 `securityContext.fsGroup: 1001`（`maus` UID/GID）以保证 `/data` 挂载卷可写；同时保持启动、就绪与存活探针使用 `exec` 请求 `http://127.0.0.1:8799/api/health`，因为服务仅监听回环地址与 Unix Socket。

### 启动日志出现 `bot box: off (userns-refused)`

标准无特权 Kubernetes 容器运行时禁止嵌套用户命名空间（bubblewrap 沙箱依赖），因此机器人进程与服务运行在同一容器边界内。请仅运行可信机器人，对不可信负载采用独立集群或工作空间隔离。

### 获取帮助

- [OpenMausBot 官方文档](https://docs.openmausbot.com)
- [OpenMausBot GitHub Issues](https://github.com/milind-soni/OpenMausBot/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

OpenMausBot 基于 [Apache-2.0 许可证](https://github.com/milind-soni/OpenMausBot/blob/main/LICENSE) 发布。
