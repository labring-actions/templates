# 在 Sealos 上部署和托管 Toonflow

Toonflow 是一款开源 AI 短剧、漫剧与视频创作平台，集成无限画布、3D 白模预演、AI Agent 与插件扩展。本 Sealos 模板以多租户服务端模式运行 Toonflow v2.1.0，采用加固的单副本 StatefulSet 与 `1Gi` ReadWriteOnce 持久卷，默认使用内嵌 SQLite 与本地文件存储，并可选独立 KubeBlocks MySQL 8.0 数据库与私有 Sealos ObjectStorageBucket（S3 兼容）对象存储。

![Toonflow 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/toonflow/website-screenshot.webp)

## 关于 Toonflow 托管

Toonflow 将剧本创作、分镜设计、角色与场景资产管理、3D 白模预演以及 AI 图片/视频生成整合在同一张无限画布上。创作者可通过连线与 `@` 引用串联剧本、参考图与镜头视频，使用插件、MCP 与 A2A 扩展工作流，并自由接入自有模型 API、本地大模型或 ComfyUI。上游产品官网位于 [toonflow.net](https://toonflow.net)，源码维护在 [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app)，采用 MIT 开源协议。

上游单机模式固定监听 `3000` 端口且无登录鉴权，因此本公网模板默认以**多租户模式**（`TOONFLOW_MODE=multiTenant`）监听 `10888` 端口运行。成员通过根 HTTPS 地址注册登录并使用各自隔离的工作区；管理员通过保存在 `/app/data/startup.json` 中 `adminPath` 字段的随机路径登录后台，统一管理账号、模型、定价、积分、数据库、文件存储与插件。容器镜像 `ghcr.io/yangchuansheng/toonflow:v2.1.0@sha256:3d1087cff0dd48235054249ce568b5e981c982e04c8c434ec0056a1e14a78b41` 基于官方 `v2.1.0` Linux 服务端发布包（`linux/amd64` 与 `linux/arm64`）经 SHA-256 校验后重新打包于 `debian:trixie-slim`，内置 Bun `1.4.5`、FFmpeg `7.1.6`、`whisper-cli` 与 Noto CJK 字体。

由于 Toonflow 内置的 `s3` 驱动仅支持 AWS S3 区域域名，本模板利用官方外部存储驱动机制将纯标准库 TypeScript 驱动（`sealosS3.storage.ts`）挂载至 `/app/data/storageDrivers/sealosS3.storage.ts`。开启 `enable_s3_storage=true` 时，模板创建私有 Sealos `ObjectStorageBucket`，并通过 path-style 的 AWS Signature Version 4 请求接入 `TOONFLOW_STORAGE=sealosS3`。2026-12-22 在 Sealos 命名空间 `ns-pt2kqczm` 的实测验证确认：SQLite 冷启动耗时 `2.45` 秒（迁移 `56` 张表并创建 `admin` 账号），Pod 替换后配置与账号保留（热启动 `1.27` 秒），日志干净无报错；`sealosS3` 驱动在私有桶上完成内置插件自动同步与读写/Range/流式/`EEXIST`/匿名 `403` 全套验证；`2` CPU / `512Mi` 规格下总 CFS 节流仅 `0.63%`，内存峰值 `210.93Mi`。

## 常见使用场景

- **AI 短剧与漫剧制作工作台**：在同一张无限画布中完成剧本、角色设定、场景资产、3D 白模预演与分镜出片，借助 `@` 引用保持跨镜头一致性。
- **团队多人协作创作站点**：对外提供统一 HTTPS 地址，成员各自注册隔离账号与项目，管理员在后台集中管理模型、插件与配额。
- **自有模型自托管部署**：接入第三方 AI API、OpenAI 兼容网关、本地大模型或 ComfyUI，将项目与密钥保留在自己的命名空间内。
- **数据库与对象存储按需解耦**：先用零外部依赖的 SQLite 与 `1Gi` 持久卷启动，需要分离存储时一键开启 KubeBlocks MySQL 8.0 与私有 Sealos ObjectStorageBucket。
- **MCP 与 Agent 自动化生产**：通过 MCP 或 A2A 接入智能体客户端，在已登录账号权限范围内读写画布与编排分镜。

## Toonflow 托管依赖

- 位于 `linux/amd64` 或 `linux/arm64` 节点的 Sealos 命名空间，可容纳一个单副本 StatefulSet、一个 `1Gi` ReadWriteOnce PVC、一个 ConfigMap、一个 ClusterIP Service、一条 TLS Ingress 与一个 App 入口。已验证主容器请求 `200m` CPU 与 `51Mi` 内存，限制为 `2` CPU 与 `512Mi` 内存。
- 命名空间中的 `openebs-backup` StorageClass 或兼容存储类，用于挂载至 `/app/data` 的 PVC `vn-appvn-data-<app-name>-0`。
- 当 `enable_mysql=true` 时，需额外预留单副本 KubeBlocks `ac-mysql-8.0.30-1` 集群（请求 `50m` / `51Mi`，限制 `500m` / `512Mi`）、`1Gi` 数据库卷、`<app-name>-mysql-init` Job、`wait-for-mysql` init 容器以及 ServiceAccount、Role、RoleBinding 配额。
- 当 `enable_s3_storage=true` 时，依赖 Sealos ObjectStorageBucket API 以及自动生成的 `object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret。
- 到后续自行配置的第三方 AI 模型接口、插件市场或 Whisper 模型下载源的出站 HTTPS 网络。核心服务启动、账号管理与画布访问无需外部 API Key。
- 启用 JavaScript 的现代浏览器，用于成员注册登录、管理后台与无限画布。免认证健康检查路径为 `GET /api/multiTenant/ready`。

### 部署依赖

- [Toonflow 官方网站](https://toonflow.net) — 产品概览、客户端下载与功能演示（官网仅提供中文页，应用界面支持含英文在内的 22 种语言）。
- [Toonflow GitHub 仓库](https://github.com/HBAI-Ltd/Toonflow-app) — 官方源代码、发行版本、多租户文档与问题反馈。
- [Toonflow v2.1.0 发布页](https://github.com/HBAI-Ltd/Toonflow-app/releases/tag/v2.1.0) — 本镜像打包使用的官方 Linux `site` 压缩包与 SHA-256 校验文件。
- [官方 Dockerfile](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/Dockerfile) — 上游 Bun 运行时结构、FFmpeg、`whisper-cli` 与 Noto CJK 字体依赖。
- [官方 Compose 文件](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/compose.yaml) — 上游单容器单机 Compose 参考。
- [toonflow-docker 镜像构建仓库](https://github.com/yangchuansheng/toonflow-docker) — 构建固定摘要 GHCR 多架构镜像的 Dockerfile 与 GitHub Actions 工作流。
- [MIT 许可证](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/LICENSE) — 上游开源许可证。
- [Toonflow GitHub Issues](https://github.com/HBAI-Ltd/Toonflow-app/issues) — 上游缺陷报告与社区支持。
- [Sealos 文档](https://sealos.cn/docs) — App Store、Canvas、Kubernetes、存储、数据库与故障排查指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/toonflow`）**：声明标题 `Toonflow`、官网地址、Git 仓库、作者 `HBAI-Ltd`、双语描述与 README 链接、方形 PNG 图标、官网截图、`ai` 与 `tool` 分类、自动生成的 `app_name`/`app_host`/`multi_tenant_secret`、必填的 `admin_user`/`admin_password` 输入，以及可选的 `enable_mysql` 与 `enable_s3_storage` 布尔输入。
- **ConfigMap（`${{ defaults.app_name }}`）**：保存单文件外部 S3 兼容存储驱动 `sealosS3.storage.ts`（键名 `vn-appvn-datavn-storagedriversvn-sealoss3vn-storagevn-ts`），挂载到 `/app/data/storageDrivers/sealosS3.storage.ts`。驱动仅依赖 `node:crypto` 与 `fetch`，实现 AWS Signature Version 4 与 path-style 寻址。
- **存储模式标记 ConfigMap（`${{ defaults.app_name }}-storage-mode`）**：仅在 `enable_s3_storage=false` 时生成，记录 `storageMode: local`。
- **可选 Sealos ObjectStorageBucket（`${{ defaults.app_name }}`）**：在 `enable_s3_storage=true` 时创建 `policy: private` 私有桶，用于保存多租户项目文件与同步插件。
- **可选 MySQL RBAC（`${{ defaults.app_name }}-mysql`）**：在 `enable_mysql=true` 时为 KubeBlocks 集群创建 ServiceAccount、Role 与 RoleBinding。
- **可选 KubeBlocks MySQL 集群（`${{ defaults.app_name }}-mysql`）**：采用 `apecloud-mysql` / `ac-mysql-8.0.30-1`，单副本，`terminationPolicy: Delete`，`openebs-backup` 上 `1Gi` ReadWriteOnce 存储，请求 `50m` / `51Mi`，限制 `500m` / `512Mi`。
- **可选 MySQL 初始化 Job（`${{ defaults.app_name }}-mysql-init`）**：使用固定摘要的 `public.ecr.aws/docker/library/mysql:8.0.46` 以 UID/GID `999:999` 运行，等待 MySQL 就绪并幂等创建 `utf8mb4_unicode_ci` 字符集的 `toonflow` 数据库。
- **可选等待 init 容器（`wait-for-mysql`）**：在 `enable_mysql=true` 时随 StatefulSet 运行，等待 `toonflow` 数据库通过 `SELECT 1` 检查后再启动应用主容器，沿用与 Job 相同的镜像与资源档位。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}`、30 秒终止宽限期、`automountServiceAccountToken: false`、非 root UID/GID `1000:1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `bun build/server/index.js`，监听命名端口 `http`（`10888`），提供成员界面、`<adminPath>` 下的管理后台、REST/SSE API、`/mcp` 与 `/a2a`，挂载 `/app/data` 与 `sealosS3.storage.ts`。
- **持久卷（`vn-appvn-data`）**：在 `openebs-backup` 上申请 `1Gi` ReadWriteOnce 存储，生成 `vn-appvn-data-<app-name>-0` 并挂载到 `/app/data`，保存 `startup.json`、设置、内置插件同步记录、`multiTenant/multiTenant.sqlite`（关闭 MySQL 时）及 `multiTenant/projects`（关闭 S3 时）。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP 端口 `80`，转发到容器端口 `http`（`10888`）。
- **TLS Ingress（`${{ defaults.app_name }}`）**：通过 `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app-host>.<Sealos domain>`，启用 HTTP 跳转 HTTPS、`32m` 请求体上限、`64k` 请求体与代理缓冲、`64k`/`4x128k` 请求头缓冲、300 秒读写超时以及静态图片、JS、CSS 的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Toonflow` 的 `link` 应用卡片，指向生成的 HTTPS 根地址。

**配置：**

- **镜像与运行时**：`ghcr.io/yangchuansheng/toonflow:v2.1.0@sha256:3d1087cff0dd48235054249ce568b5e981c982e04c8c434ec0056a1e14a78b41`（`imagePullPolicy: IfNotPresent`），支持 `linux/amd64` 与 `linux/arm64`，基于官方 `v2.1.0` 服务端发布包打包于 `debian:trixie-slim`，含 Bun `1.4.5`、FFmpeg `7.1.6`、`whisper-cli` 与 Noto CJK 字体。
- **默认生成值与必填输入**：`app_name` 与 `app_host` 默认为 `toonflow-${{ random(8) }}`。`multi_tenant_secret` 使用 `${{ base64(random(32)) }}` 满足 Toonflow 的 32 字节 Base64 AES-256-GCM 主密钥要求，并确定性派生 `adminPath`。`admin_user`（`1-64` 个非空白字符）与 `admin_password`（`8-128` 个字符）为无默认值的必填项。`enable_mysql` 与 `enable_s3_storage` 默认 `'false'`。
- **运行模式、端口与公网地址**：设置 `TOONFLOW_MODE=multiTenant`、`TOONFLOW_SERVER_PORT=10888`、`TOONFLOW_DATA_DIR=/app/data`、`NODE_ENV=production`、`HOME=/tmp`、`XDG_CACHE_HOME=/tmp/.cache`、`XDG_CONFIG_HOME=/tmp/.config`。Service `80` 端口转发到容器 `10888` 端口，经 Ingress 暴露 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **数据库分支**：`enable_mysql=false` 时将多租户表保存在 `/app/data/multiTenant/multiTenant.sqlite`（首次启动迁移 `56` 张表）。`enable_mysql=true` 时注入 `TOONFLOW_DATABASE=mysql`、`TOONFLOW_DATABASE_DATABASE=toonflow`、`TOONFLOW_DATABASE_TLS=false`，并从 `${{ defaults.app_name }}-mysql-conn-credential` 读取 `HOST`、`PORT`、`USER`、`PASSWORD`。
- **对象存储分支**：`enable_s3_storage=false` 时设置 `TOONFLOW_STORAGE=local`，项目文件存放在 `/app/data/multiTenant/projects`。`enable_s3_storage=true` 时从 Sealos 对象存储 Secret 注入 `S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` 与 `S3_BUCKET`，并设置 `TOONFLOW_STORAGE=sealosS3`、`TOONFLOW_STORAGE_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`、`TOONFLOW_STORAGE_BUCKET=$(S3_BUCKET)`、`TOONFLOW_STORAGE_REGION=us-east-1`、`TOONFLOW_STORAGE_PATH_STYLE=true`。
- **健康探针**：启动、就绪、存活探针均请求命名端口 `http`（`10888`）上的 `GET /api/multiTenant/ready`，同时探测数据库与存储后端（正常返回 `200 {"code":200,"data":null,"message":"Success"}`，异常返回 `503`）。启动探针每 5s（超时 5s，阈值 60），就绪探针每 10s（阈值 6），存活探针每 30s（阈值 3）。
- **安全与时区**：以非 root UID/GID `1000:1000` 及 `fsGroup: 1000` 运行，丢弃全部 Linux 能力，禁用提权与 ServiceAccount Token 挂载，采用 `RuntimeDefault` seccomp。未设置 `TZ`，容器系统时间默认为 UTC。会话采用 `HttpOnly`、`SameSite=Strict` 与 HTTPS `Secure` Cookie（成员入口 `/` 使用 `toonflowWebSession`，后台 `<adminPath>/api` 使用 `toonflowAdminSession`），写接口校验同源 `Origin`/`Referer`。
- **首次启动与后台路径行为**：首次启动执行 Kysely 迁移，按 `TOONFLOW_ADMIN_USER`/`TOONFLOW_ADMIN_PASSWORD` 创建管理员并在监听前从 JS 环境变量清除这两个字段，向 `/app/data/startup.json`（权限 `0600`）写入确定性的 32 位十六进制 `adminPath`，同时默认开启成员自助注册。环境变量留在模板中期间，每次重启都会将管理员密码重置为 `admin_password`。日志默认不输出 `adminPath`。
- **已验证公网响应**：`/api/multiTenant/ready` → `200`；带匹配 `Origin` 的 `/api/multiTenant/session` → `200`（`registrationEnabled: true`，本地模式 `cloudStorage: false`，S3 模式 `cloudStorage: true`）；无 `Origin` 的 `/api/multiTenant/session` → `403`；未登录 `/api/*` → `401`；不存在静态资源 → `404`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Toonflow 主容器（`${{ defaults.app_name }}`） | 200m | 2 | 51Mi | 512Mi | `1Gi` ReadWriteOnce 挂载至 `/app/data` |
| 可选 init 容器 `wait-for-mysql`（`enable_mysql=true`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 可选 Job `${{ defaults.app_name }}-mysql-init`（`enable_mysql=true`） | 50m | 500m | 12Mi | 128Mi | 无 |
| 可选 KubeBlocks MySQL 8.0（`${{ defaults.app_name }}-mysql`） | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce（`openebs-backup`） |

2026-12-22 实测显示，`1` CPU / `1024Mi` 在冷启动期间发生 CFS 节流：SQLite 本地分支 `25/213`（`11.74%`），Sealos S3 分支 `25/232`（`10.78%`），均超过 `10%` 阈值，内存自然占用约 `248-249Mi`。升至 `2` CPU / `512Mi` 后，SQLite 本地分支冷启动节流降至 `2/80`（`2.50%`），累计 `2/318`（`0.63%`），60 秒活跃窗口 `0/238`（`0.00%`），内存峰值 `210.93Mi`，稳态 CPU 峰值 `0.0165` 核，零 OOM Kill、零重启。Sealos S3 分支在 `2` CPU / `256Mi` 下同样通过免认证低负载测试（累计节流 `9/481`，即 `1.87%`，峰值 `214.28Mi`，`max=0`，`oom_kill=0`）；模板保留 `512Mi` 以在 `249.21Mi` 无约束基线上方留足余量。

## 为什么在 Sealos 上部署 Toonflow？

- **一键部署多租户服务端**：一份模板同时创建加固 StatefulSet、持久存储、外部 S3 驱动 ConfigMap、Service、TLS Ingress 与应用入口卡片。
- **Kubernetes 底座**：在自有命名空间内通过 `kubectl` 或 Canvas 管理 Pod、PVC、ConfigMap、Ingress、可选 Job 与 KubeBlocks 集群。
- **按量弹性计费**：按团队画布与媒体负载调整 CPU、内存与存储规格。
- **持久化存储**：`1Gi` ReadWriteOnce 卷在 Pod 重启或更新时完整保留 SQLite 数据库、本地项目文件、`startup.json` 与插件状态。
- **公网 HTTPS 访问**：自动分配托管 TLS 域名，支持 HTTP 跳转 HTTPS 与 `32m` 上传上限。
- **Canvas 可视化运维**：在一张画布上查看与操作工作负载、存储及可选 MySQL / 对象存储。
- **Sealos AI 对话**：用自然语言查询日志、事件、PVC 占用与健康状态。
- **资源监控卡片**：实时查看 CPU/内存曲线，无需手写 YAML 即可纵向扩容。
- **灵活数据面**：两个布尔开关即可按需开启 KubeBlocks MySQL 8.0 与私有 Sealos ObjectStorageBucket。

## 部署指南

1. 打开 [Toonflow 模板](https://sealos.cn/products/app-store/toonflow) 并点击 **Deploy Now**（立即部署）。
2. 填写必填项 `admin_user`（`1-64` 个字符，不含空白）与 `admin_password`（`8-128` 个字符），保留或修改 `app_name` 与 `app_host`。使用 SQLite 与本地存储时保持 `enable_mysql`、`enable_s3_storage` 关闭；需要独立数据库或私有对象存储时打开对应开关。部署通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零、`vn-appvn-data-<app-name>-0` 为 `Bound`，且 Service、Ingress、ConfigMap 与 App 卡片均已就绪。若开启 `enable_mysql=true`，确认 `<app-name>-mysql` 为 `Running` 且 `<app-name>-mysql-init` 为 `Completed`；若开启 `enable_s3_storage=true`，确认私有存储桶已创建。
4. 检查状态、启动日志与健康检查接口：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=50
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/api/multiTenant/ready"
```

就绪接口返回 `{"code":200,"data":null,"message":"Success"}`，启动日志输出 `[多租户] 已创建管理员账号` 与 `[服务启动成功]: http://localhost:10888（多租户模式）`。

5. 从 `/app/data/startup.json` 获取管理后台路径 `adminPath`（为防泄漏，日志默认不打印该路径）：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

6. 打开 `$BASE/` 注册或登录成员账号，或打开 `$BASE<adminPath>` 登录管理后台。
7. 测试完毕后删除 Sealos Instance，并按需删除保留的 PVC 或可选数据库与存储桶资源：

```bash
kubectl -n <namespace> delete pvc vn-appvn-data-<app-name>-0
```

## 登录、注册与访问说明

Toonflow 以**多租户模式**运行，区分成员入口与管理后台入口，两个登录页以及注册页均包含 4 位字母图形验证码：

- **成员创作入口（`https://<app-host>.<Sealos domain>/`）**：页面同时提供**登录**与**注册**切换。系统默认允许自助注册（`registrationEnabled: true`）。访问根地址后输入账号（`1-64` 个非空白字符）、密码（`8-128` 个字符）与 4 位字母图形验证码，即可注册并进入个人隔离工作区。
- **管理员后台入口（`https://<app-host>.<Sealos domain><adminPath>`）**：仅显示**登录管理后台**表单（后台路径关闭注册，成员账号会被拒绝并返回 `401`）。通过 `kubectl exec` 或 Sealos Pod 终端读取 `/app/data/startup.json` 获取 `<adminPath>`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

- **管理员账号与密码**：由部署时填写的 `admin_user` 与 `admin_password` 决定，模板不含硬编码默认密码。
- **修改与找回管理员密码**：`TOONFLOW_ADMIN_USER` 与 `TOONFLOW_ADMIN_PASSWORD` 留在 Pod 环境变量期间，每次重启都会将对应管理员密码重置为 `admin_password`。忘记密码时，修改 StatefulSet 上的 `admin_password` 并重启 Pod 即可重置；希望在后台修改的密码在重启后长期生效，可在首次启动后移除这两个环境变量。
- **关闭自助注册**：使用管理员账号登录 `<adminPath>`，在账号/注册策略设置中关闭自助注册。关闭后仅管理员可新增成员账号。
- **界面语言**：Toonflow 支持 22 种界面语言，首次访问跟随浏览器语言设置，登录后可在设置中自由切换。

> **验证说明：** 线上验证已完成 SQLite 与 Sealos S3 后端链路测试、管理员账号入库校验、成员登录/注册页与管理员登录页渲染检查及图形验证码加载检查。由于登录与注册提交需人工输入 4 位图形验证码，登录后的后台点选操作需在可见浏览器内完成；KubeBlocks MySQL 8.0 分支的线上建库验证因测试命名空间已达 `800Gi/800Gi` 存储配额而受阻。

## 数据、备份与恢复

默认部署将全部可变状态保存在 `vn-appvn-data-<app-name>-0` 的 `/app/data` 目录下：

- `/app/data/startup.json`（权限 `0600`）保存确定性生成的 `adminPath`。
- `/app/data/multiTenant/multiTenant.sqlite`（权限 `0600`）在 `enable_mysql=false` 时保存账号、会话、计费、路由、项目元数据与模块迁移记录。
- `/app/data/multiTenant/projects` 在 `enable_s3_storage=false` 时保存用户项目文件与素材。
- `/app/data/storageDrivers/sealosS3.storage.ts` 从 ConfigMap `${{ defaults.app_name }}` 只读挂载。
- `/app/data/tools`、`/app/data/nodes`、`/app/data/ext` 与 `/app/data/skills` 保存内置插件同步内容。

请妥善备份 `TOONFLOW_MULTI_TENANT_SECRET`（用于 AES-256-GCM 加密凭据及派生 `adminPath` 的 32 字节 Base64 主密钥）。SQLite 在线一致性备份可直接在运行中的 Pod 内执行 `VACUUM INTO`，拷贝出来后删除临时文件，并同步备份 `/app/data/multiTenant/projects`：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  bun -e 'import { Database } from "bun:sqlite"; const db = new Database("/app/data/multiTenant/multiTenant.sqlite", { readonly: true }); db.exec("VACUUM INTO \"/tmp/toonflow-backup.sqlite\""); db.close();'
kubectl -n <namespace> cp <app-name>-0:/tmp/toonflow-backup.sqlite ./toonflow-backup.sqlite
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- rm -f /tmp/toonflow-backup.sqlite
```

开启 `enable_mysql=true` 时，可通过 KubeBlocks 备份或使用 `${{ defaults.app_name }}-mysql-conn-credential` 中的凭据运行 `mysqldump` 备份 `toonflow` 库。开启 `enable_s3_storage=true` 时，请将私有 `ObjectStorageBucket` 与数据库一并备份，确保项目记录与对象文件保持一致。

## 扩缩容

本模板固定为单副本 StatefulSet（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）。默认 SQLite 仅允许单写入者，`/app/data` 卷为 `ReadWriteOnce`，多租户协作在线状态与运行时事件流驻留在进程内（官方仅在配置共享 MySQL、共享对象存储与双实例 HAProxy 后才支持多实例）。本模板保持单副本并采用纵向扩容。

通过 Canvas 中的 StatefulSet 资源卡片或修改 `spec.template.spec.containers[0].resources` 调整 CPU 与内存。已验证档位为请求 `200m` / `51Mi`、限制 `2` CPU / `512Mi`。如处理大型素材、`100mb` API 上传或高频 FFmpeg / Whisper 任务，请按需调高内存。

当本地项目文件或 SQLite 数据接近 `1Gi` 时，可在 Canvas 中扩容 `vn-appvn-data-<app-name>-0`，或在新建部署时开启 `enable_s3_storage=true` / `enable_mysql=true` 将项目文件与数据表分离出去。启用 MySQL 时可通过 KubeBlocks 资源卡片独立扩缩容数据库。扩容或变更配置前请先备份 `/app/data`（及已启用的 MySQL）。

## 故障排查

### 找不到管理后台地址

**症状：** 打开 `/#/multiTenant` 或 `/admin` 仅显示成员页面或返回 `404`。

**原因与修复：** Toonflow v2.1.0 使用保存在 `/app/data/startup.json` 中的 32 位十六进制随机 `adminPath` 保护后台，且日志默认不输出该路径。进入运行中的 Pod 读取并拼接到公网域名后访问：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

### Pod 重启后管理员密码被改回

**症状：** 在后台修改了管理员密码，重启 Pod 后新密码失效，部署时填写的旧密码重新生效。

**原因与修复：** 上游 `ensureAdmin()` 会在每次启动时将 `TOONFLOW_ADMIN_USER` 与 `TOONFLOW_ADMIN_PASSWORD` 作为密码重置凭据。若希望后台修改永久保留，请在首次启动后从 StatefulSet 移除这两个环境变量；需要主动轮换或找回密码时再更新 `TOONFLOW_ADMIN_PASSWORD` 并重启。

### `/api/multiTenant/session` 返回 HTTP 403

**症状：** 直接用 `curl` 请求 `/api/multiTenant/session` 或登录接口时收到 `403 Only Toonflow pages can access account APIs.`

**原因与修复：** 多租户 CSRF 校验要求请求头携带与 Ingress `Host` 一致的 `Origin` 或 `Referer`。请在浏览器通过生成的 HTTPS 地址访问，或在 `curl` 调试时加上 `-H "Origin: https://<app-host>.<Sealos domain>"`。

### S3 或 MySQL 分支就绪探针失败

**症状：** `/api/multiTenant/ready` 返回 `503`，或 `wait-for-mysql` 停留在 `Init:0/1`。

**原因与修复：** S3 分支请核对私有存储桶、`object-storage-key` 与 `object-storage-key-<service-account>-<app-name>` Secret，以及 `/app/data/storageDrivers/sealosS3.storage.ts` 挂载状态。MySQL 分支请检查 KubeBlocks 集群状态、初始化 Job 日志及命名空间存储配额（应用 `1Gi` 加 MySQL `1Gi`）：

```bash
kubectl -n <namespace> get cluster,job,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-mysql-init --tail=50
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=100
```

上游问题可前往 [HBAI-Ltd/Toonflow-app Issues](https://github.com/HBAI-Ltd/Toonflow-app/issues)，Sealos 平台问题请查阅 [Sealos 文档](https://sealos.cn/docs)。

## 许可证

Toonflow 采用 [MIT 许可证](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/LICENSE)。镜像内置组件（Bun、FFmpeg、`whisper-cli`、Noto CJK 字体及运行时依赖）遵循各自协议。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
