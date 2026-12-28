# 在 Sealos 上部署和托管 Captae

Captae 是开源的自托管媒体下载与素材库服务端，内置 yt-dlp、FFmpeg、aria2 与 deno。此 Sealos 模板以加固的非 root StatefulSet 部署 Captae 服务端 `1.0.0`，挂载持久化 `/data` 卷，并支持可选的私有 Sealos S3 对象存储与托管 HTTPS Ingress。

![Captae 网页端素材库界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/captae/website-screenshot.webp)

## 关于托管 Captae

本模板将 Captae 网页版打包为单容器（`ghcr.io/sol1560/captae-server:1.0.0`），内置 Rust 服务端、Web 界面、yt-dlp、FFmpeg/ffprobe、aria2c、deno 以及用于字幕烧录的 Noto Sans CJK 字体。下载的媒体文件、SQLite 素材库（`library.sqlite`）、缩略图、临时目录与 yt-dlp 更新均保存在 `/data` 对应的 `1Gi` `ReadWriteOnce` 持久卷中。

Captae 采用单主人模式，不包含多用户体系。首次启动时，Pod 日志会打印一次性 16 位认领码（`CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX`）。在 Sealos HTTPS 地址完成认领后，浏览器默认引导创建通行密钥（Passkey）并生成 8 个一次性恢复码；同时模板设置 `CAPTAE_ALLOW_PASSWORD=1`，在无生物识别硬件的浏览器或接口场景下也可使用至少 12 位的访问密码（argon2id 哈希）登录。

## 常见使用场景

- **集中式媒体归档**：粘贴视频、音频、图片、HLS/M3U8 或直链地址，由云端服务器下载并自动入库检索。
- **字幕检索与格式转换**：在网页端预览素材、检索元数据与字幕，使用内置 FFmpeg 剪辑并转换媒体格式。
- **浏览器插件协同下载**：连接 Captae 浏览器插件，一键将网页视频或站点登录态同步到云端服务器下载。
- **订阅与预设工作流**：订阅 YouTube/B 站频道或播客 RSS，并复用多步骤下载与转码预设。

## Captae 托管依赖

本模板自动部署单副本 Captae StatefulSet（`readOnlyRootFilesystem: true`，UID/GID `10001`）、`1Gi` `openebs-backup` 持久卷（挂载至 `/data`）、`8787` 端口 ClusterIP Service、HTTPS Ingress 与 Sealos App 入口。启用 `enable_s3_storage` 时将创建私有 Sealos `ObjectStorageBucket`，替代本地 `/data` 卷存放下载媒体文件。

### 部署依赖

- [Captae GitHub 仓库](https://github.com/sol1560/Captae) - 源代码、发行版本、浏览器插件与桌面端安装包
- [Captae 自托管部署文档](https://github.com/sol1560/Captae/blob/main/docs/DEPLOY.md) - 官方 Docker、Railway、Cloudflare、对象存储与安全说明
- [Captae 容器镜像包](https://github.com/sol1560/Captae/pkgs/container/captae-server) - 官方 `default`（`1.0.0`）与 `full`（`1.0.0-full`）多架构镜像
- [yt-dlp 仓库](https://github.com/yt-dlp/yt-dlp) - 内置站点解析引擎，在可访问 GitHub 时支持每日自动更新

## 实现细节

**架构组件：**

- **Captae 服务端（`captae`）**：单副本 StatefulSet，以非 root UID/GID `10001` 运行 `ghcr.io/sol1560/captae-server:1.0.0`，启用 `readOnlyRootFilesystem: true`、丢弃全部 Linux Capabilities、`RuntimeDefault` seccomp 与 `automountServiceAccountToken: false`。
- **持久卷（`vn-data`）**：`1Gi` `ReadWriteOnce` PVC（`openebs-backup`），主路径挂载至 `/data`（媒体、`library.sqlite`、设置、引擎更新与缓存），并以 `subPath: .tmp` 挂载至 `/tmp`。
- **存储开关（`ObjectStorageBucket` / `-local-storage`）**：`enable_s3_storage=true` 时创建私有 Sealos `ObjectStorageBucket` 并注入 `CAPTAE_S3_*`（`CAPTAE_S3_PATH_STYLE=1`）；`enable_s3_storage=false` 时创建 `-local-storage` 标记 ConfigMap，全部文件存放在本地 `/data`。
- **Service、Ingress 与 App**：ClusterIP Service 暴露 `8787` 端口；Sealos 托管 HTTPS Ingress 将 `/` 路由至 `8787`，设置 `proxy-body-size: 32m` 与 `300s` 读写超时，并注册 Sealos App 入口。

**配置：**

- **镜像**：`ghcr.io/sol1560/captae-server:1.0.0@sha256:25e847bca9e0a0f9a9b75fb72cfdc0bb55d3584ec0ccce264afc3b440c22d5af`（默认精简版，不含 Python faster-whisper/ONNX；如需语音转文字与画面搜索，请切换为 `1.0.0-full` 并调大内存至至少 `2048Mi`）
- **端口**：`8787`（容器与 Service 端口，经 Sealos HTTPS Ingress 对外提供访问）
- **公网地址与代理**：`CAPTAE_ORIGIN=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`CAPTAE_TRUST_PROXY=1`、`CAPTAE_DEPLOY=docker`
- **认证**：首次启动在 Pod 日志输出一次性 `CAPTAE_CLAIM_CODE`；模板开启 `CAPTAE_ALLOW_PASSWORD=1`，在 HTTPS 通行密钥与 8 个恢复码之外额外允许访问密码设置与登录（`/auth/password/setup`、`/auth/password/login`，至少 12 位，argon2id 哈希）
- **路径与缓存**：`CAPTAE_HOME=/data`、`XDG_CACHE_HOME=/data/.cache`、`DENO_DIR=/data/.cache/deno`、`TMPDIR=/data/.tmp`、`TZ=Asia/Shanghai`、`CAPTAE_LOG=info`
- **存储模式**：布尔输入 `enable_s3_storage`（默认 `'false'`）；关闭时设置 `CAPTAE_S3_BUCKET=''` 使用本地 `/data`，开启时注入 `CAPTAE_S3_ENDPOINT`、`CAPTAE_S3_PUBLIC_ENDPOINT`、`CAPTAE_S3_BUCKET`、`CAPTAE_S3_ACCESS_KEY_ID`、`CAPTAE_S3_SECRET_ACCESS_KEY`、`CAPTAE_S3_REGION=us-east-1`、`CAPTAE_S3_PATH_STYLE=1` 与 `CAPTAE_S3_PROVIDER=Sealos Object Storage`
- **健康探针**：启动、就绪与存活探针请求 `GET /healthz`（端口 `8787`，返回 HTTP `200 {"ok":true}`）
- **上传限制**：Sealos Ingress 限制浏览器上传请求体为 `32m`；服务端按链接直接下载文件不受此 Ingress 大小限制

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Captae 服务端（`captae`） | 100m | 1 | 12Mi | 128Mi | 1Gi（`/data`） |

在 Sealos Cloud（`enable_s3_storage=false`）实测确认服务启动耗时 `27ms`–`115ms`，`/healthz` 返回 `200`，未授权 `/` 与 `/api/items` 返回 `401`，缺失静态资源 `/assets/nonexistent-qa.js` 返回 `404`，认领码流程、argon2id 密码设置与登录（`200`）、英文界面切换、3 份远程媒体下载（`httpbin.org/image/png`、`jpeg`、`webp`）、FFmpeg 格式转换（`jpeg` 转 `jpeg.webp`）、自定义预设创建以及 Pod 重建持久化均通过且 0 次重启；调优时将 CPU 从 `500m`（CFS 限流 `72/213 = 33.8%`，内存 `9.6Mi`）升至 `1` 核（内存 `128Mi`），冷启动内存 `4.43Mi`（限流 `0/9`），64.1 秒 75 次稳态操作内存 `5.46Mi`（限流 `0/101`、`oom=0`），完成下载与转码后内存 `7.91Mi`、CFS 限流 `1/172 = 0.58%`（低内存下 Captae 自动将 FFmpeg 线程限制为 1）。`enable_s3_storage=true` 分支已按上游 `config.rs` 与 `s3.rs` 对齐并通过 `quality_gate.py` 校验；由于 `sealos-cli template deploy` 预检暂不支持 `ObjectStorageBucket`，本轮仅完成 `local` 分支线上部署实测。

## 为什么在 Sealos 上部署 Captae？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 Captae 可获得：

- **一键部署**：免写 Docker Compose，直接拉起非 root 加固的 `captae-server:1.0.0` 及内置 yt-dlp/FFmpeg/aria2/deno。
- **按量计费**：默认运行在实测 `1` 核 / `128Mi` 档位（待机内存低于 `10Mi`），仅在高清转码或切换 `full` 镜像时按需升配。
- **自动 HTTPS 适配通行密钥**：Sealos 自动签发 TLS 证书并对齐 `CAPTAE_ORIGIN`，确保 WebAuthn 通行密钥与 `Secure` 会话 Cookie 开箱可用。
- **持久卷与 S3 双存储**：默认存放在 `1Gi` `openebs-backup` 持久卷，或开启 `enable_s3_storage=true` 接入私有 Sealos `ObjectStorageBucket`。
- **Canvas 与 AI 对话运维**：可在 Sealos Canvas 直接查看首启 `CAPTAE_CLAIM_CODE` 日志、扩容磁盘并管理重启。

## 部署指南

1. 打开 [Captae 模板](https://sealos.cn/products/app-store/captae)，点击 **立即部署**（Deploy Now）。
2. 保持 `enable_s3_storage` 为 `false`（默认本地 `/data` 存储），或开启为 `true` 使用私有 Sealos `ObjectStorageBucket`，随后开始部署。
3. 等待 2-3 分钟，直至 Sealos Canvas 中 Captae StatefulSet 状态为就绪（`1/1`）。
4. 打开 Pod 日志复制 `CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX`，访问生成的公网 HTTPS 地址完成首次认领。

## 登录与访问

Captae 使用单主人认证，未登录时 API 与 `/` 均返回 HTTP `401`（浏览器请求 `/` 会渲染认领/登录单页应用）：

1. 在 **Sealos Canvas** 打开 `captae-*` StatefulSet -> **日志**，找到 `CAPTAE_CLAIM_CODE=XXXX-XXXX-XXXX-XXXX`。
2. 访问 `https://<app_host>.<domain>/`，输入 16 位认领码并点击继续。
3. 在 HTTPS 域名下，向导默认引导创建设备**通行密钥（Passkey）**，随后显示 **8 个一次性恢复码**，请务必提前保存。
4. **可选密码认证**：本模板设置 `CAPTAE_ALLOW_PASSWORD=1`，在无生物识别硬件或自动化场景下也支持认领后调用 `POST /auth/password/setup` 设置至少 12 位的访问密码并使用 `POST /auth/password/login` 登录。若仅需通行密钥，请移除 `CAPTAE_ALLOW_PASSWORD`。
5. **核心页面**：包括 **Downloads**（`/#/downloads`）、**Library**（`/#/library`）、**Subscriptions**、**Browser extension**、**Presets -> Manage** 以及 **Settings**（支持包括中文、英文在内的 8 种界面语言）。
6. **探针与未授权响应**：`GET /healthz` 返回 `200 {"ok":true}`，`GET /auth/state` 返回 `200` 及初始化状态，未登录访问 `/api/items` 返回 `401`，缺失静态资源 `/assets/nonexistent-qa.js` 返回 `404`。
7. **密码与通行密钥找回**：向 StatefulSet 添加 `CAPTAE_RESET_LOGIN=all`（清空通行密钥、恢复码、密码、会话与插件令牌，保留素材）或 `CAPTAE_RESET_LOGIN=password` 并重启，日志会重新输出 `CAPTAE_CLAIM_CODE`；**随后务必移除 `CAPTAE_RESET_LOGIN` 并再次重启**后再认领。

## 扩缩容

请将 Captae 保持为 `1` 副本，因为 SQLite（`library.sqlite`）与下载文件位于单个 `ReadWriteOnce` `/data` 持久卷（`1Gi`）上。需要下载大体积视频或进行高清转码时，请在 Sealos Canvas 扩容 `/data` 持久卷（`1Gi` 可用时界面会提示剩余空间偏小），或启用 `enable_s3_storage=true`，并按需纵向调升至 `2` 核 / `512Mi`（切换 `ghcr.io/sol1560/captae-server:1.0.0-full` 使用语音转文字与画面搜索时建议 `2048Mi` 以上）。

## 故障排查

### Pod 日志提示 `yt-dlp` `Couldn't check for updates`

Captae 启动时每天尝试访问 `api.github.com/repos/yt-dlp/yt-dlp/releases/latest` 检查更新。在无法直连 GitHub 的集群内该提示属于正常信息，程序会继续使用镜像内置的 `yt-dlp`；如需更新或访问受限站点，可在 **Settings -> Network** 配置代理。

### 界面提示 `1 GB free` 空间快满

在默认 `1Gi` 持久卷下，Captae 首次部署后即会提示剩余空间偏低。下载大型视频前请在 Sealos Canvas 扩容 `vn-data` 卷或开启 `enable_s3_storage=true`；轻量测试可忽略此提示。

### 丢失通行密钥与恢复码导致无法登录

在 StatefulSet 中添加 `CAPTAE_RESET_LOGIN=all` 并重启以重新打印 `CAPTAE_CLAIM_CODE`，然后立即移除该环境变量并再次重启再进行认领。长期保留 `CAPTAE_RESET_LOGIN` 会在每次重启时清空登录凭据。

### 获取帮助

- [Captae 自托管部署文档](https://github.com/sol1560/Captae/blob/main/docs/DEPLOY.md)
- [Captae GitHub Issues](https://github.com/sol1560/Captae/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 Captae 采用 AGPL-3.0 许可证开源。
