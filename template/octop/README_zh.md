# 在 Sealos 上部署和托管 Octop

Octop 是一个开源、自托管的多用户、多智能体 AI 助手，将对话、专家工作区、消息通道、凭据与定时自动化保留在自己的控制范围内；默认使用 SQLite，也可选用带 pgvector 的 KubeBlocks PostgreSQL 16.4。

![Octop 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/octop/website-screenshot.webp)

## 关于 Octop 托管

本 Sealos 模板将固定版本的 Octop `1.0.3b12` 镜像作为加固的单副本 StatefulSet 运行，并挂载一个 `1Gi` ReadWriteOnce 卷到 `/data`，同时提供一个 ClusterIP Service、一个公网 HTTPS Ingress 和一个 Sealos App 入口。默认分支使用位于 `/data/.octop/octop.db` 的 SQLite。开启 `enable_postgresql=true` 后会额外创建带内置 pgvector 的 KubeBlocks PostgreSQL `16.4.0` Cluster、PostgreSQL RBAC、一次性 `pg-init` Job 与 `wait-for-postgresql` 初始化容器；数据库记录存入 PostgreSQL，配置、工作区、凭据和浏览器配置仍然保存在 `/data`。

必填的 `admin_password` 输入会在首次启动时通过 `OCTOP_DEFAULT_PASSWORD` 创建初始 `admin` 账户。容器会把凭据写入 `/data/.octop/credential.txt`，公网地址会跳转到 `/login`，管理员完成滑块验证后即可登录。2026-12-20 的线上验证覆盖了 SQLite 与 PostgreSQL 两个分支：管理员登录、用户管理与新建用户、创建智能体、WebSocket `ping`/`pong`、已认证 API 访问、未认证 API 返回 HTTP `401`、已认证但不存在的路由返回 HTTP `404`、替换 Pod 后数据保留以及应用日志清洁。模板不内置模型供应商凭据；在使用聊天或启动专家运行时，请先在「管理 → 模型配置」中添加 LLM 供应商。

最终资源配置为主容器请求 `200m` CPU / `51Mi` 内存，上限 `2` CPU / `512Mi` 内存。`500m` CPU 上限在冷启动时出现超过 `51%` 的 CFS 限流；`1` CPU 上限峰值达到 `1.034` 核，超过 `70%` 的 CPU 余量门槛。最终 `2` CPU / `512Mi` 配置在冷启动与功能检查中记录到 CPU 峰值 `1.053` 核、内存峰值 `296.35MiB`、CFS 限流 `2/618`（`0.32%`）、零 OOM 终止和零重启；修复后的稳定采样与 PostgreSQL 分支也实现零 OOM 终止、零重启。

## 常见使用场景

- **私有家庭或团队 AI 工作区**：在自有域名上运行一个自托管助手，为不同成员提供个人专家、共享知识库与管理员控制的消息通道。
- **多智能体专家团队**：在单个部署中为运维、研究、写作、编程、数据分析与客服等场景配置独立智能体、技能、工具权限和定时任务。
- **隐私敏感的 AI 运营**：将对话、工作区、API 凭据、浏览器配置和上传文件保存在自己控制的持久卷中，避免托管 SaaS 租户带来的数据边界问题。
- **自托管消息与自动化中心**：接入支持的消息通道、连接器、技能包和自动化任务，同时将控制面与用户数据保留在自己的 Kubernetes 命名空间中。
- **评估与企业内部 AI 门户**：为更长周期的多用户部署启用托管 PostgreSQL 选项，通过 HTTPS 验证浏览器和 WebSocket 访问，并利用 Sealos 资源控制调整规格。

## Octop 托管依赖

- 一个能够调度单副本 StatefulSet 的 Sealos 工作区，已验证资源为请求 `200m` CPU / `51Mi` 内存、上限 `2` CPU / `512Mi` 内存，并需要一个位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷。
- 必填的 `admin_password` 部署输入。密码至少 8 位且同时包含字母和数字；Octop 的密码策略会拒绝常见弱密码。
- 可选的 `enable_postgresql=true` 部署分支，会增加一个单副本 KubeBlocks PostgreSQL `16.4.0` Cluster、PostgreSQL RBAC、一个 `pg-init` Job、一个 `wait-for-postgresql` 初始化容器以及位于 `openebs-backup` 的第二个 `1Gi` ReadWriteOnce 卷。该分支启用 `KB_EMBEDDED_PGVECTOR=on`，并在应用启动前验证 PostgreSQL 的 `vector` 扩展。
- 一个启用 TLS 终止、HTTP/1.1 WebSocket 升级、最大 `32m` 请求体和较长代理超时的公网 HTTPS 主机名。根路径 Ingress 会在同一生成主机上发布 SPA、REST API 与智能体聊天 WebSocket 端点。
- 支持 JavaScript、WebSocket 和本地存储的现代浏览器。登录页面会出现滑块验证；Web UI 将界面语言偏好保存在 `localStorage` 的 `octop:ui-locale` 键中（值为 `en` 或 `zh`）。
- 用于真实聊天和智能体运行的外部 LLM 供应商连接。Octop 支持 OpenAI 兼容 API、DashScope、Ollama 等预设，均在管理界面配置；本模板不包含任何 API Key 或供应商密钥。
- 面向 `/data` 的运维备份。该卷保存 SQLite 数据库（默认）、Octop 配置、凭据、智能体工作区、上传文件以及 `/data/.octop-browser` 浏览器录制数据。启用 PostgreSQL 时，请将 PostgreSQL PVC 与应用卷作为一个恢复集一起备份。

### 部署依赖

- [Octop 官网](https://octop.cloud) — 产品概览、功能简介、下载与自托管定位。
- [Octop 文档](https://docs.octop.cloud/) — 用户指南、配置、供应商、通道、CLI 与管理参考。
- [Octop GitHub 仓库](https://github.com/TencentCloud/Octop) — 源代码、问题追踪、示例与发布历史。
- [Octop v1.0.3b12 发布页](https://github.com/TencentCloud/Octop/releases/tag/v1.0.3b12) — 与固定容器镜像对应的发布版本。
- [官方 Docker 部署指南](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/README.md) — 首次启动管理员引导、环境变量、卷与密码策略。
- [官方 Docker Compose 文件](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/docker-compose.yml) — 上游单服务 Compose 拓扑与运行时环境。
- [官方 PostgreSQL Compose 文件](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/docker-compose.postgres.yml) — 上游 PostgreSQL 16 加 pgvector 开发拓扑。
- [官方 Dockerfile](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/Dockerfile) — 发布镜像的容器构建与入口定义。
- [官方 Helm 指南](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md) — 上游多副本与共享 PostgreSQL 部署参考。
- [Octop API 文档](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/docs/api.md) — 认证、用户、智能体、聊天与 WebSocket API 契约。

## 实现细节

**架构组件：**

- **Template CR（`Template/octop`）**：声明 `Octop` 标题、官网、GitHub 仓库、中英文描述、Logo、网站截图、README 链接、`ai` 与 `tool` 分类、生成的 `app_name` 与 `app_host` 默认值，以及 `admin_password` 和 `enable_postgresql` 输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个加固副本，设置 `revisionHistoryLimit: 1`，`serviceName` 与生成的应用名一致，Launchpad 最小与最大副本注解均固定为 `1`。Pod 禁用 ServiceAccount Token 自动挂载，设置 60 秒终止宽限期，以非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 和 `RuntimeDefault` seccomp 运行，并移除全部 Linux capabilities、禁止提权。
- **Octop 主容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/tencentcloud/octop:1.0.3b12@sha256:4d01f034cf339e0446966e616494b2cb92eca263bb0fd3586277eeb279d2f60a`，`imagePullPolicy: IfNotPresent`。容器使用镜像入口，监听 `0.0.0.0:8088`，提供仪表盘与 API，并在 `/api/agents/<agent-id>/chat/ws` 暴露聊天 WebSocket。
- **应用数据卷（`vn-data`）**：`volumeClaimTemplates` 在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，带 `annotations.path: /data` 与 `annotations.value: '1'`，挂载到 `/data`，并生成 PVC `vn-data-<app_name>-0`。该卷保存 `/data/.octop`（SQLite 数据库、配置、凭据、智能体工作区与上传文件）以及 `/data/.octop-browser`（浏览器配置与录制回放数据）。
- **可选 KubeBlocks PostgreSQL Cluster 与 RBAC（`${{ defaults.app_name }}-pg`）**：仅在 `enable_postgresql` 为 `true` 时创建。模板生成名为 `<app_name>-pg` 的 `ServiceAccount`、`Role`、`RoleBinding`，以及一个 `apps.kubeblocks.io/v1alpha1` `Cluster`，使用 `postgresql-16.4.0`、`clusterDefinitionRef: postgresql`、一个 `postgresql` 组件副本、`disableExporter: true`、`enabledLogs: [running]`、`switchPolicy.type: Noop`、`terminationPolicy: Delete`、优先 Pod 反亲和，以及注解 `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'`。
- **可选 PostgreSQL 数据卷（`data`）**：KubeBlocks Cluster 在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，并生成 PVC `data-<app_name>-pg-postgresql-0`，保存数据库记录、用户、智能体、对话、知识库元数据与扩展状态。
- **可选 `pg-init` Job（`${{ defaults.app_name }}-pg-init`）**：一个加固的一次性 `batch/v1` Job，以 UID/GID `70` 运行 `public.ecr.aws/docker/library/postgres:16.4-alpine`。它最多尝试 300 次 `pg_isready`，在不存在时创建 `octop` 数据库，并执行 `CREATE EXTENSION IF NOT EXISTS vector`。Job 设置 `backoffLimit: 8`、`activeDeadlineSeconds: 900` 和 `ttlSecondsAfterFinished: 300`。
- **可选 `wait-for-postgresql` 初始化容器**：仅在 `enable_postgresql` 为 `true` 时加入 StatefulSet。它使用相同的 PostgreSQL `16.4` Alpine 镜像轮询 `octop` 数据库，直到 `pg_extension` 中存在 `vector`，随后退出并启动 Octop 容器。
- **应用 Service（`${{ defaults.app_name }}`）**：一个 ClusterIP Service 在端口 `80` 暴露名为 `http` 的端口，并转发到容器端口 `8088`。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：使用平台证书 Secret 发布 `https://<app_host>.<Sealos domain>`，强制 TLS 跳转，使用 HTTP 后端协议，接受最大 `32m` 请求体，配置 `64k` 缓冲与 `4 128k` 大请求头，禁用代理缓冲，使用 HTTP/1.1，设置 300 秒代理读写超时，并为常见静态资源配置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：名为 `Octop` 的 `link` App，设置 `displayType: normal` 与生成的 HTTPS URL，为 Launchpad、Desktop 和 Canvas 提供入口。
- **运行时资源清单**：默认 SQLite 分支创建一个包含主容器的 StatefulSet、一个 `1Gi` PVC、一个 Service、一个 Ingress 和一个 App 入口。`enable_postgresql=true` 分支额外创建一个 KubeBlocks `Cluster`、PostgreSQL RBAC、一个 `pg-init` Job、一个 `wait-for-postgresql` 初始化容器和第二个 `1Gi` PVC。模板不创建对象存储桶、Redis、消息队列、ConfigMap 或自定义 Secret 资源。

**配置：**

- **固定镜像与监听端口**：`ghcr.io/tencentcloud/octop:1.0.3b12@sha256:4d01f034cf339e0446966e616494b2cb92eca263bb0fd3586277eeb279d2f60a`，`imagePullPolicy: IfNotPresent`，`OCTOP_BIND_HOST=0.0.0.0`，`OCTOP_PORT=8088`。Service 将端口 `80` 映射到名为 `http` 的端口（`8088`）。
- **生成名称与公网 URL**：默认值为 `app_name` 与 `app_host` 同时生成 `octop-${{ random(8) }}`。`OCTOP_CORS_ORIGINS`、Ingress 主机和 App URL 都使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **管理员引导**：必填的 `admin_password` 输入映射到 `OCTOP_DEFAULT_PASSWORD`；`OCTOP_ADMIN_USERNAME=admin` 与 `OCTOP_ADMIN_DISPLAY_NAME=Admin` 设置初始账户身份。密码至少 8 位，同时包含字母和数字，且不能是常见弱密码。合格的密码会在首次启动时运行 `octop init`，写入 `/data/.octop/credential.txt` 并创建 `/data/.octop/.initialized` 标记；后续 Pod 启动跳过初始化。若未提供或被策略拒绝，则不会创建管理员，设置向导使用 `/data/.octop/octop-login.txt` 中的口令。
- **数据库模式输入**：`enable_postgresql` 是默认 `false` 的布尔输入。为 `false` 时设置 `OCTOP_DATABASE_DRIVER=sqlite`，数据保存在 `/data/.octop/octop.db`。为 `true` 时设置 `OCTOP_DATABASE_DRIVER=postgresql` 与 `OCTOP_DATABASE_NAME=octop`，并从 KubeBlocks 管理的 Secret `<app_name>-pg-conn-credential` 的 `host`、`port`、`username`、`password` 键读取 `OCTOP_DATABASE_HOST`、`OCTOP_DATABASE_PORT`、`OCTOP_DATABASE_USER`、`OCTOP_DATABASE_PASSWORD`。
- **PostgreSQL 初始化**：KubeBlocks Cluster 通过 `KB_EMBEDDED_PGVECTOR=on` 启用内置 pgvector。`pg-init` Job 等待 PostgreSQL 就绪，创建 `octop` 数据库并安装 `vector` 扩展；`wait-for-postgresql` 初始化容器会阻塞应用启动，直到可查询 `vector` 扩展。
- **持久化路径**：`vn-data` 卷在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，挂载到 `/data`，覆盖 `HOME=/data` 与 `OCTOP_HOME=/data/.octop`。模板挂载完整 `/data` 目录，使 Octop 可以同时创建 `/data/.octop` 与 `/data/.octop-browser`；仅挂载 `/data/.octop` 会导致 `GET /api/browser/record-replay/status` 因 `/data/.octop-browser` 权限错误而失败。可选 PostgreSQL 卷在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce。
- **运行时环境与语言**：`OCTOP_LOG_LEVEL=info`、`OCTOP_DEFAULT_TIMEZONE=Asia/Shanghai`、`TZ=Asia/Shanghai` 配置日志与时区。Web UI 将所选界面语言保存在 `localStorage` 的 `octop:ui-locale` 键中，值为 `en` 或 `zh`。
- **健康探针**：启动、就绪与存活探针均通过名为 `http` 的端口调用 `GET /api/health`，超时 5 秒。启动探针每 5 秒运行一次，失败阈值 `60`（最长 300 秒）；就绪探针每 10 秒运行一次，阈值 `6`；存活探针每 30 秒运行一次，阈值 `3`。
- **运行时安全**：StatefulSet Pod 与全部容器以非 root 运行，设置 `allowPrivilegeEscalation: false`、移除全部 Linux capabilities、启用 `RuntimeDefault` seccomp，并禁用 ServiceAccount Token 自动挂载。主进程以 UID/GID `1000:1000` 运行；PostgreSQL 辅助容器以 UID/GID `70:70` 运行。
- **Ingress 行为**：根路径 Ingress 设置 `proxy-body-size: 32m`、`client_header_buffer_size 64k`、`large_client_header_buffers 4 128k`、`proxy-buffer-size: 64k`、`proxy-buffering: 'off'`、HTTP/1.1 代理以及 300 秒读写超时，同时在相同主机上承载已认证的智能体 WebSocket 流量。
- **模型供应商**：模板不注入任何供应商凭据。首次登录后，管理员在「管理 → 模型配置」中添加并启用 LLM 供应商。未启用模型时，仪表盘会提示管理员配置供应商，智能体运行会报告 `octop:agent_errors.no_models_configured`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Octop 主容器（`octop`） | 200m | 2 | 51Mi | 512Mi | 通过 `vn-data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce，挂载到 `/data` |
| `wait-for-postgresql` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL `16.4` `postgresql` 组件 | 50m | 500m | 51Mi | 512Mi | 通过 `data` 在 `openebs-backup` 上使用 `1Gi` ReadWriteOnce |

最终 `2` CPU / `512Mi` 主容器配置来自 2026-12-20 的线上调优。较早的 `500m` CPU 上限在冷启动时出现超过 `51%` 的 CFS 限流；`1` CPU 上限峰值达到 `1.034` 核，超过 `70%` 余量门槛。在 131.92 秒冷启动与功能采样（`59` 次观测）中，最终配置记录到 CPU 峰值 `1.053` 核、内存峰值 `296.35MiB`、CFS 限流 `2/618`（`0.32%`）、零 OOM 终止与零重启。修复 `/data` 挂载并替换 Pod 后，65.76 秒稳定采样（`30` 次观测）记录到 CPU `0.0227` 核、内存 `280.28MiB`、CFS 限流 `0/255`、零 OOM 终止、零重启并持续 Ready。PostgreSQL 分支中，66.55 秒应用采样记录到 CPU `0.0191` 核、内存 `295.66MiB`、CFS 限流 `0/249`、零 OOM 终止与零重启；并行 66.74 秒 `postgresql` 容器采样记录到 CPU `0.0303` 核、内存 `170.22MiB`、CFS 周期 `2/143`（`1.4%`）、零 OOM 终止与零重启。

## 为什么在 Sealos 上部署 Octop？

Sealos 将 Kubernetes 计算、持久存储、公网 HTTPS 网络与应用运维整合到一个平台，适合运行私有化多用户 AI 助手：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 StatefulSet、持久卷、Service、HTTPS Ingress、App 入口，以及可选的带 pgvector 的 KubeBlocks PostgreSQL Cluster。
- **托管 Kubernetes 基础**：在 Canvas 中检查 Pod、日志、事件、PVC、Job、Service 与 Ingress，同时让工作负载以加固的非 root Pod 运行。
- **持久化自托管存储**：将 SQLite 数据、配置、凭据、专家工作区、上传文件和浏览器配置保存在持久卷中，并可选用托管 PostgreSQL `16.4` 拓扑承载更重的多用户部署。
- **自动公网 HTTPS 与 WebSocket 路由**：获得托管 TLS 主机名、HTTPS 跳转、`32m` 上传额度、300 秒代理超时，以及智能体聊天端点的 WebSocket 连通性，无需单独维护反向代理。
- **按量付费规格**：从实测的 `200m / 51Mi` 请求和已验证的 `2 / 512Mi` 上限起步，监控 CPU、内存与 PVC 使用量，并通过 Canvas 或 `kubectl` 调整资源。
- **Canvas、AI 对话与资源卡片**：在 Sealos 桌面中查看拓扑、实时日志、资源压力并交互式调节部署。
- **开源基础**：运行 MIT 许可的 Octop `1.0.3b12` 服务端，完全掌控数据、供应商、扩展与备份策略。

## 部署指南

1. 打开 [Octop 模板](https://sealos.io/products/app-store/octop) 并点击 **Deploy Now**。
2. 输入至少 8 位且同时包含字母和数字的强 `admin_password`。保持 `enable_postgresql` 关闭可使用 SQLite 单副本默认拓扑；设为 `true` 可部署带 pgvector 的托管 KubeBlocks PostgreSQL `16.4` Cluster。确认生成的应用名与主机后提交部署。
3. 镜像和可选数据库就绪后，典型部署会在 2-3 分钟内完成。打开 Canvas 检查 Octop StatefulSet、Pod、PVC、Service、Ingress 与 App 入口；PostgreSQL 模式下还应检查 `<app_name>-pg` Cluster 与 RBAC、`<app_name>-pg-init` Job、`wait-for-postgresql` 初始化容器以及两个 PVC。
4. 等待 Octop Pod 显示 `1/1 Running` 且重启次数为零，并确认 `vn-data-<app_name>-0` 显示 `Bound`。PostgreSQL 模式下还需确认 Cluster 显示 `Running`、PostgreSQL Pod 显示 `4/4 Running`、`data-<app_name>-pg-postgresql-0` 显示 `Bound`、`pg-init` Job 显示 `1/1`。确认健康检查返回 HTTP `200`：

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/health
```

5. 在浏览器中打开 `https://<app-host>.<Sealos domain>/`，页面会跳转到 `/login`。输入用户名 `admin` 和第 2 步设置的 `admin_password`，将验证滑块拖到最右侧直至显示验证完成，然后点击 **Sign in**。登录成功后进入 `/chat`。
6. 打开「管理 → 模型配置」，添加 LLM 供应商，启用至少一个模型并测试连接。模板不包含模型 API Key；未配置供应商与模型前，聊天与专家运行不可用。
7. 创建专家或智能体，打开对话并确认界面与 WebSocket 连接保持正常。随后打开 `/admin/users` 的「管理 → 用户管理」，创建成员账户、分配角色权限并在需要时重置密码。
8. 正式使用前删除 QA 用户、智能体与对话，检查存储和沙箱设置；启用 PostgreSQL 模式时，将 `/data` 与 PostgreSQL PVC 一起纳入备份。

## 登录与首次启动

公网入口为 `https://<app-host>.<Sealos domain>/`。模板将初始用户名固定为 `admin`，并要求提供 `admin_password` 输入；该输入会作为 `OCTOP_DEFAULT_PASSWORD` 用于创建该账户。

1. 首次启动且 `admin_password` 合格时，容器入口会执行 `octop init`，创建显示名为 `Admin` 的 `admin` 账户，将凭据写入 `/data/.octop/credential.txt`，并记录 `/data/.octop/.initialized`。后续 Pod 重启复用已初始化的数据库，不会用部署输入覆盖已保存的密码。
2. 打开 `https://<app-host>.<Sealos domain>/`，会跳转到 `/login`。输入 `admin` 与配置的密码，完成滑块验证；滑块到达最右侧后登录按钮才可用。登录成功后跳转到 `/chat`。
3. 如果 `admin_password` 未通过 Octop 密码策略（少于 8 位、缺少字母或数字、或属于常见弱密码），模板不会创建管理员。请打开仪表盘并使用 `/data/.octop/octop-login.txt` 中的口令完成设置向导。
4. 仪表盘的 **Forgot password?（忘记密码？）** 链接会显示重置说明。已登录管理员可在「管理 → 用户管理」重置其他用户密码，或调用 `POST /api/users/<id>/reset-password`。运维人员也可在 Pod 内按官方命令重置本地账户：

```bash
kubectl -n <namespace> exec -it <app-name>-0 -- octop user passwd admin
```

5. 密码策略要求至少 8 位并同时包含字母和数字。首次初始化后修改部署输入不会更改现有账户密码，请改用管理界面或 CLI。

## 使用 Octop

### 仪表盘与核心流程

登录后，`/chat` 会展示主要导航区域：对话、专家、自动化、Token 统计、控制（个性化、通道、连接器、知识图谱、技能包、云端协同）、环境（工作台、远程桌面、智能体协作）以及管理（用户管理、模型配置、存储与沙箱、插件管理、安全防护、应用设置）。

- **用户与权限**：管理员可在 `/admin/users` 查看用户表格，使用用户名、显示名称、密码和角色创建本地用户，启用或禁用账户、编辑资料、重置密码、重置 MFA，并在卡片与表格视图之间切换。线上验证通过该界面创建了一个成员账户，并确认替换 Pod 后记录仍然存在。
- **智能体与专家**：可以通过 `/api/agents` 或专家界面创建智能体。每个智能体会在 SQLite 模式下将配置与工作区映射保存在 `/data/.octop/agents/<agent-id>`，元数据保存在当前数据库中。未启用模型供应商时，仪表盘会提示没有可用模型，智能体运行会报告 `octop:agent_errors.no_models_configured`；真实对话前请先配置供应商。
- **聊天 WebSocket**：已认证客户端连接 `wss://<app-host>.<Sealos domain>/api/agents/<agent-id>/chat/ws?token=<access-token>`。线上验证通过 WebSocket 发送 `{"type":"ping"}` 并收到 `{"type":"pong"}`。根路径 Ingress 禁用代理缓冲，使用 HTTP/1.1 与 300 秒读写超时。
- **API 访问**：`POST /api/auth/login` 返回用于 `Authorization: Bearer <token>` 的 `access_token`。已认证访问 `/api/auth/me`、`/api/users`、`/api/agents`、`/api/browser/record-replay/status` 返回 HTTP `200`；未认证访问 `/api/agents` 返回 `401`，已认证访问不存在路由返回 `404`。
- **浏览器录制/回放状态**：状态端点会报告录制守护进程状态。在已验证镜像中，启动浏览器录制守护进程前，该端点返回 HTTP `200`、`ok: false` 与录制守护进程未运行说明；这属于默认模板的正常行为，同时证明 `/data/.octop-browser` 目录可写。

### 持久化验证

线上验证在两个数据库分支都创建了用户 `qa_user` 与智能体记录，替换 Octop Pod 后确认 `/api/users` 与 `/api/agents` 仍返回这些记录。PostgreSQL 分支中存在 KubeBlocks PostgreSQL 的 `vector` 扩展，`users`/`agents` 表中包含新增行。修复 `/data` 挂载后，应用日志中没有 traceback 或 HTTP 500 响应。

## 存储与持久化

模板将全部应用侧状态保存在 `vn-data` 卷上；该卷是位于 `openebs-backup` 的 `1Gi` ReadWriteOnce 卷，挂载到 `/data`，对应 PVC 为 `vn-data-<app_name>-0`：

- `/data/.octop`：Octop 主目录，SQLite 模式下保存 `octop.db`，还保存 `config.json`、`credential.txt`、`.initialized`、可选的 `octop-login.txt`、`agents/` 下的智能体工作区、上传文件、检查点与备份。
- `/data/.octop-browser`：在 `HOME=/data` 下创建的浏览器配置与录制回放数据。挂载完整 `/data` 而不是仅挂载 `/data/.octop`，可确保 UID `1000` 对该目录有写权限。

启用 `enable_postgresql=true` 时，KubeBlocks Cluster 还会创建 PVC `data-<app_name>-pg-postgresql-0`（位于 `openebs-backup` 的 `1Gi` ReadWriteOnce），用于 PostgreSQL 记录、用户、智能体、对话与向量扩展数据。请将 `/data` 与 PostgreSQL 作为一个一致恢复集备份；只恢复其中一部分会导致用户元数据与工作区文件不同步。两个分支都不使用对象存储桶。

Pod 以 UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 运行。使用相同应用名替换 Pod 会复用现有 PVC；重命名应用则会创建全新卷。

## 扩缩容

模板将 Octop 固定为 `replicas: 1`，`serviceName` 与 StatefulSet 一致，Launchpad 最小与最大副本注解均设为 `1`。默认 SQLite 数据库与 ReadWriteOnce `/data` 卷要求单写入者；即使开启 PostgreSQL，智能体工作区、浏览器配置与进程内 WebSocket 状态仍位于 Pod 本地。因此横向扩展需要共享 PostgreSQL（含 pgvector）、共享工作区/存储后端或按副本隔离策略、外部 WebSocket 会话协调以及多副本入口。上游 [Helm 指南](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md) 描述了多副本架构；本模板不包含 HorizontalPodAutoscaler。

纵向调优可通过 Canvas 资源卡片或 `kubectl set resources statefulset/<app-name> -n <namespace>` 完成。起始配置为 Octop 容器请求 `200m` CPU / `51Mi` 内存、上限 `2` CPU / `512Mi` 内存；PostgreSQL 辅助容器与 `pg-init` Job 请求 `50m / 12Mi`、上限 `500m / 128Mi`；PostgreSQL 组件请求 `50m / 51Mi`、上限 `500m / 512Mi`。每次只调整一个档位，然后重新执行登录、创建用户、创建智能体、WebSocket ping、替换 Pod 与 60 秒稳定采样，并检查 OOM 事件、重启、Ready 抖动、日志与 CFS 限流。

存储从 `/data` 的 `1Gi` 和启用 PostgreSQL 时的第二个 `1Gi` 开始。清理不再使用的智能体工作区、上传文件与浏览器录制数据可释放 `/data`；清理不再使用的智能体与对话可释放 PostgreSQL。如果 `openebs-backup` StorageClass 支持卷扩展，可扩大 `vn-data-<app-name>-0` 或 `data-<app-name>-pg-postgresql-0` 并验证新容量；否则请执行一致备份、停止写入并迁移到更大卷或使用不同应用名创建新实例。

## 故障排查

### Pod 停留在 Pending 或 PVC 未绑定

确认工作区在 `openebs-backup` 上至少有 `1Gi` 可用空间（启用 PostgreSQL 时需 `2Gi`），且配额允许请求的 CPU 与内存。检查 StatefulSet、Pod 事件与 PVC：

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
```

`vn-data-<app-name>-0` 或 `data-<app-name>-pg-postgresql-0` 未绑定时 Pod 无法 Ready。解决存储或配额问题后，等待 StatefulSet 重新创建 Pod。

### `/api/browser/record-replay/status` 返回 500 与 `PermissionError`

容器入口以 UID `1000` 运行，并会在 `HOME=/data` 下创建 `/data/.octop-browser/record-replay/recordings`。如果自定义模板仅挂载 `/data/.octop` 或挂载到其他路径，浏览器目录就会落在可写持久卷之外。本模板通过将 `vn-data` 卷挂载到 `/data`，并设置 `HOME=/data` 与 `OCTOP_HOME=/data/.octop` 修复了该问题。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'PermissionError|octop-browser|record-replay'
kubectl -n <namespace> exec <app-name>-0 -- sh -c 'touch /data/.octop-browser/.write-test && rm /data/.octop-browser/.write-test'
```

保持该 PVC 挂载在 `/data`，并使用 UID/GID `1000` 与 `fsGroup: 1000`，然后重启 Pod。启动录制守护进程前，`/api/browser/record-replay/status` 返回 `200`、`ok: false` 以及录制守护进程未运行提示属于预期结果。

### PostgreSQL 模式卡在 `wait-for-postgresql` 或 `pg-init`

应用会等待 KubeBlocks PostgreSQL 就绪、`octop` 数据库存在以及 `vector` 扩展可用。请先检查 Cluster、PostgreSQL Pod、Job、Secret 与初始化容器日志：

```bash
kubectl -n <namespace> get cluster,pod,job,pvc,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c wait-for-postgresql --tail=100
kubectl -n <namespace> exec <app-name>-pg-postgresql-0 -- sh -c 'psql -U "$POSTGRES_USER" -d octop -tAc "SELECT extname FROM pg_extension WHERE extname='"'"'vector'"'"';"'
```

确认 Cluster 为 `Running`、PostgreSQL Pod 为 `4/4 Running`、`data-<app-name>-pg-postgresql-0` 为 `Bound`、`pg-init` Job 为 `1/1`，且已安装 `vector` 扩展。检查 Cluster 注解中的 `KB_EMBEDDED_PGVECTOR=on`，并确认 `<app-name>-pg-conn-credential` 包含 `host`、`port`、`username`、`password`；请勿手工编辑 KubeBlocks 管理的 Secret。

### 登录失败、跳回 `/login` 或进入设置向导

仅在首次启动且 `OCTOP_DEFAULT_PASSWORD` 满足密码策略（至少 8 位并同时包含字母和数字，排除常见弱密码）时才会创建管理员。如果初始密码被拒绝，或卷中已存在 `.initialized`，修改部署输入不会再更改账户。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'entrypoint|init|password'
kubectl -n <namespace> exec <app-name>-0 -- sh -c 'sed -E "s/(password|secret)=.*/\1=<redacted>/I" /data/.octop/credential.txt 2>/dev/null || true; ls -la /data/.octop/octop-login.txt 2>/dev/null || true'
```

使用用户名 `admin` 和原始 `admin_password`，完成滑块验证后重新提交。若出现设置向导，请在 Pod 内查看 `/data/.octop/octop-login.txt` 获取解锁口令并创建管理员。需要重置忘记的密码时，在 Pod 内执行 `kubectl -n <namespace> exec -it <app-name>-0 -- octop user passwd admin`。管理员可在「管理 → 用户管理」重置其他用户密码。

### 聊天或创建专家时提示未配置模型

模板不注入 LLM 供应商。没有可用模型时，仪表盘会显示提示，智能体状态可能报告 `octop:agent_errors.no_models_configured`。打开「管理 → 模型配置」，添加 OpenAI 兼容端点、DashScope 或 Ollama 等供应商，启用至少一个模型并测试连接。然后返回 `/chat`，创建或刷新专家并发送消息。如果配置成功但请求超时或返回认证错误，请检查 Pod 到供应商端点的网络连通性。

### 负载下 Pod 重启、OOM 或被限流

已验证配置为 Octop 容器请求 `200m` CPU / `51Mi` 内存、上限 `2` CPU / `512Mi` 内存。更低的 CPU 上限未通过验证：`500m` 在冷启动时造成超过 `51%` 的 CFS 限流，`1` CPU 峰值达到 `1.034` 核并超过 `70%` 余量门槛。检查当前用量、OOM 事件、重启原因与日志：

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
```

每次按资源梯级提高一档 CPU 或内存，然后重新执行登录、用户管理、创建智能体、WebSocket 检查、替换 Pod 与 60 秒稳定采样。如果 PostgreSQL 模式中 PostgreSQL 容器重启，请检查 `<app-name>-pg-postgresql-0` 的内存与 CPU 用量，并调整 KubeBlocks 组件资源。

### 获取帮助

- [Octop Docker 部署指南](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/README.md)
- [Octop 文档](https://docs.octop.cloud/)
- [Octop GitHub 问题追踪](https://github.com/TencentCloud/Octop/issues)
- [Octop Helm 指南](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Octop 基于 [MIT License](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/LICENSE) 发布，版权归 Octop 所有（2026）。上游 GitHub 仓库声明 `MIT` 许可证元数据。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
