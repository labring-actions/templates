# 在 Sealos 上部署和托管 LiteComics

LiteComics 是一款轻量级自托管网页图库应用，可在浏览器中阅读漫画与图片型电子书，并播放视频和音频文件。本 Sealos 模板将固定摘要的 Go 服务作为加固的单副本 StatefulSet 运行，通过公网 HTTPS Ingress 发布，并将配置、媒体文件和缩略图缓存保存在 `/data` 下的 `1Gi` ReadWriteOnce 卷中。

![LiteComics 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/litecomics/website-screenshot.webp)

## 关于 LiteComics 托管

LiteComics 是一款紧凑的 Go Web 应用，内置响应式前端界面，无需数据库、外部工作进程或配套服务。它可以浏览存放漫画压缩包的目录（`CBZ`、`ZIP`、`CBR`、`RAR`、`CB7`、`7Z` 与仅图片型 `EPUB`），生成页面缩略图，在阅读器中展示压缩包内的单页图片，并播放浏览器支持的常见音频和视频文件。缩略图会缓存到磁盘，后续访问图库时无需反复解开每个压缩包来获取封面。

上游产品介绍位于 `https://asaday.github.io/LiteComics/`。模板镜像基于提交 `fba89051521690d6da6ef88179040870dbc82c38` 的官方 `Dockerfile` 流程构建，并固定为 `ghcr.io/yangchuansheng/litecomics:fba8905@sha256:6d86e44395fb02881fd08fc6f0cfc0a319e27c8ffc9e7bda9d83fff2bb374990`。运行时镜像使用 Alpine 3.20，以非 root UID/GID `65532:65532` 启动 `/app/litecomics`，监听端口 `8539`。

2026-12-22 的线上验证在 Sealos `ns-pt2kqczm` 中使用最终模板完成部署。公网图库返回 HTTP `200`，`/api/dir` 展示位于 `/data` 的 `Home` 根目录，`/api/settings/config` 返回默认的 `allowFileOperations=false` 与 `allowUpload=false`。在浏览器中，Settings 成功启用这两个开关，保存 `/data/config.json`，并原地重启服务。将四个本地文件（`CBZ`、`EPUB`、`WAV` 和文本）拖入图库后，上传界面成功完成写入。`CBZ` 压缩包列出两页并在阅读器中渲染，`EPUB` 压缩包列出其图片页，首次缩略图请求返回 `X-Cache: MISS`，第二次返回 `X-Cache: HIT`，文件下载返回与源文件一致的文本内容，音频页面成功加载时长一秒的 `WAV` 文件。创建目录、重命名和删除操作均成功。替换 Pod 后，配置、全部已上传文件以及三个缩略图缓存文件均保留，随后再次请求缩略图仍返回 `X-Cache: HIT`。Pod 日志仅包含启动与配置消息，没有错误或 traceback。

## 常见使用场景

- **个人漫画与日漫图库**：把 `CBZ`、`CBR`、`CB7`、`ZIP`、`RAR` 与 `7Z` 收藏整理到一个目录树，并通过桌面、平板或手机浏览器阅读。
- **图片型电子书架**：将图片型 `EPUB` 文件与漫画压缩包放在同一图库，共享缩略图网格和页面阅读器。
- **小型媒体库**：通过同一个文件浏览器播放浏览器支持的视频和音频文件，无需额外部署媒体服务器。
- **家庭或实验室阅读中心**：在持久存储上运行一个小型 StatefulSet，通过一个 HTTPS 地址从任意网络访问。
- **整理导出的压缩包**：上传或挂载一批压缩包，比较封面缩略图，并在启用文件操作后通过网页界面重命名、移动、归档或清理目录。

## LiteComics 托管依赖

- 位于 `linux/amd64` 节点上的 Sealos 命名空间，可容纳一个单副本 StatefulSet、一个 ClusterIP Service、一条 TLS Ingress、一个 App 入口和一个 `1Gi` ReadWriteOnce PVC。已验证规格为请求 `50m` CPU 与 `25Mi` 内存，限制为 `500m` CPU 与 `256Mi` 内存。
- 命名空间中的 `openebs-backup` StorageClass 或兼容替代存储类。StatefulSet 卷声明名为 `vn-data`，生成 PVC `vn-data-<app-name>-0`，挂载到 `/data`。
- 用于访问图库、阅读器、音视频播放器和 Settings 页面的现代浏览器。模板无需用户账号、API Key、外部数据库、缓存服务或对象存储桶。
- 通过 Sealos Ingress 提供的公网 HTTPS 访问。应用本身不包含认证机制，当图库存放私密内容时，请限制生成的 URL 或在其前方增加访问控制层。
- 足以容纳图库文件和缩略图缓存的 PVC 容量。模板从 Sealos 最小的 `1Gi` 起步；上游建议在处理较大压缩包集合时为缓存预留数百兆字节空间。

### 部署依赖

- [LiteComics 官方网站](https://asaday.github.io/LiteComics/) — 功能概览、截图和在线演示链接。
- [LiteComics GitHub 仓库](https://github.com/asaday/LiteComics) — 官方 Go 源代码、发布版本、文档和 Issue。
- [LiteComics README](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/README.md) — 安装方式、支持格式、系统要求和操作说明。
- [官方 Dockerfile](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/Dockerfile) — Go 1.25 Alpine 构建、内置前端资源、端口 `8539` 和运行目录布局。
- [官方 Docker Compose 文件](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docker-compose.yml) — 使用 `/data`、`CONFIG_PATH` 与 `CACHE_DIR` 的参考部署。
- [配置参考](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docs/CONFIG.md) — `port`、`roots`、`disableGUI`、TLS、外部播放器处理器与配置行为。
- [ISC 许可证](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/LICENSE) — LiteComics 的上游许可证。
- [LiteComics GitHub Issues](https://github.com/asaday/LiteComics/issues) — 上游缺陷报告与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络、存储与资源操作。

## 实现细节

**架构组件：**

- **Template CR（`Template/litecomics`）**：声明 LiteComics 标题、官方网站与 Git 仓库、作者 `asaday`、双语描述与 README 链接、PNG 图标、网站截图、`tool` 分类，以及生成的 `app_name` 和 `app_host`。模板不需要部署输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1`、`serviceName: ${{ defaults.app_name }}` 以及 30 秒终止宽限期。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 LiteComics 镜像，从 `/app` 启动 `/app/litecomics`，监听命名端口 `http`（`8539`），提供内置网页界面、压缩包阅读器、媒体播放器、设置页面和 JSON API。
- **持久卷声明模板（`vn-data`）**：在 `openebs-backup` 上请求 `1Gi` `ReadWriteOnce` 存储，挂载到 `/data`，生成 `vn-data-<app-name>-0`。卷中保存 `/data/config.json`、上传或预置的漫画与媒体文件，以及 `/data/cache/thumbnail` 中的缩略图缓存。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP 端口 `80`，并转发到容器端口 `http`（`8539`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、300 秒代理读写超时、64k 代理与客户端缓冲、更大的请求头缓冲，以及 JavaScript、CSS、GIF、JPEG 和 PNG 响应的 30 天客户端缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `LiteComics` 的 `link` 类型 App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **运行时清单**：一个 StatefulSet、一个应用容器、一个 `volumeClaimTemplates` 条目、一个 PVC、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。模板不创建 ConfigMap、Secret、Job、CronJob、边车容器、数据库集群、Redis、ObjectStorageBucket 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/litecomics:fba8905@sha256:6d86e44395fb02881fd08fc6f0cfc0a319e27c8ffc9e7bda9d83fff2bb374990`，`imagePullPolicy: IfNotPresent`。镜像遵循提交 `fba89051521690d6da6ef88179040870dbc82c38` 的官方 Dockerfile 构建流程：Go 静态构建、压缩内置前端资源、以固定摘要的 Alpine 3.20 作为运行时，并以 UID/GID `65532:65532` 运行。
- **生成名称**：`app_name` 与 `app_host` 均默认为 `litecomics-${{ random(8) }}`。StatefulSet、Service、Ingress、App 和 PVC 前缀均跟随 `${{ defaults.app_name }}`；公网主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **运行时环境**：`HOME=/data`、`CONFIG_PATH=/data/config.json` 和 `CACHE_DIR=/data/cache` 把所有可变路径保留在 PVC 内。模板未设置 `TZ`，因此 Alpine 进程日志使用 UTC。应用没有认证模式，模板也不设置凭据变量。
- **首次启动配置**：空 PVC 中不存在 `/data/config.json`。LiteComics 使用内置默认值启动：端口 `8539`、一个位于 `/data` 且名为 `Home` 的根目录、`allowFileOperations=false`、`allowUpload=false` 和 `disableGUI=false`。保存 Settings 会写入 `/data/config.json`；线上测试在启用两个写入开关后生成 `{"port":8539,"roots":[{"path":"/data","name":"Home"}],"allowFileOperations":true,"allowUpload":true}`。
- **设置与重启行为**：浏览器中的 `/settings/` 页面通过 `/api/settings/config` 读取和保存配置。**Save Settings** 写入 JSON 文件，**Save & Restart Server** 通过 `/api/settings/restart` 原地重启 HTTP 服务，无需替换 Pod。手动修改 `/data/config.json` 后需要重启服务或 Pod。设置 `disableGUI: true` 会移除设置与重启 API，并阻止访问 `/settings.html`；恢复时需要编辑 JSON 文件并替换 Pod。
- **存储与文件操作**：PVC 保存 `config.json`、图库文件和 `/data/cache/thumbnail`。在启用 `allowFileOperations` 之前，复制、移动、重命名、删除、新建目录、归档和传输操作返回 HTTP `403`。在启用 `allowUpload` 之前，本地拖拽上传同样返回 HTTP `403`。启用任一开关后，任何能够访问公网 URL 的访客都能写入 `/data`。
- **缓存行为**：缩略图缓存在 `/data/cache/thumbnail`，最多保存 4096 个条目；压缩包图片列表使用最多 256 个条目的内存缓存。服务启动时会加载已有缩略图元数据。新压缩包的首次缩略图请求返回 `X-Cache: MISS`，后续请求返回 `X-Cache: HIT`，Pod 替换后仍然命中。
- **支持的图库格式**：压缩包：`CBZ`、`ZIP`、`CBR`、`RAR`、`CB7`、`7Z` 和仅图片型 `EPUB`。视频：`MP4`、`MKV`、`WebM`、`AVI`、`MOV`、`M2TS`、`TS`、`WMV`、`FLV`、`MPG` 和 `MPEG`。音频：`MP3`、`FLAC`、`WAV`、`OGG`、`M4A`、`AAC`、`WMA` 和 `OPUS`。压缩包内部和图库中的图片：`JPG`、`JPEG`、`PNG`、`GIF`、`WEBP`、`BMP` 和 `AVIF`。
- **公网路由与 API**：已验证路由包括 `GET /` → `200`、`GET /api/dir` → `200`、`GET /api/dir/Home` → `200`、`GET /api/settings/config` → `200`、`GET /api/book/Home/<archive>/list` → `200`、`GET /api/book/Home/<archive>/image/0` → `200`、`GET /api/book/Home/<archive>/thumbnail` → `200`、`GET /api/file/Home/<file>` → `200`，以及缺失静态资源 → `404`。文件变更操作通过 `/api/command/mkdir`、`/api/command/rename`、`/api/command/remove`、`/api/command/upload`、`/api/command/transfer` 和 `/api/command/archive` 提交。
- **健康探针**：启动、就绪和存活探针均在命名端口 `http` 上调用 `GET /api/dir`。启动探针每 2 秒检查，超时 2 秒，失败阈值 30（最长 60 秒）；就绪探针每 10 秒检查，超时 3 秒，阈值 3；存活探针每 30 秒检查，超时 3 秒，阈值 3。
- **Ingress 行为**：HTTP 请求重定向到 HTTPS。Ingress 允许最高 `32m` 请求体，设置 300 秒代理读写超时和 64k 客户端请求体与代理缓冲，配置 64k 请求头缓冲加四个 128k 大请求头缓冲，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 响应应用 30 天 `expires` 缓存。
- **安全上下文**：Pod 设置 `runAsNonRoot: true`、UID/GID `65532:65532`、`fsGroup: 65532` 与 `fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`、`readOnlyRootFilesystem: true`，并丢弃全部 Linux 能力。唯一可写挂载为 `/data`。
- **持久化与首次启动**：空卷启动时展示空 `Home` 图库。配置修改、上传文件和缩略图缓存条目在 Pod 替换后保留。删除 Instance 不一定会移除 StatefulSet 创建的 PVC，因此放弃数据时请显式删除 `vn-data-<app-name>-0`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| LiteComics StatefulSet（`${{ defaults.app_name }}`） | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce，挂载到 `/data`（`vn-data-<app-name>-0`） |

2026-12-22 的资源调优使用全新 Pod 滚动更新与容器 cgroup 采样，覆盖 `82.56` 秒的就绪窗口。`500m` / `256Mi` 规格在 `0.93` 秒内完成冷启动；首个启动采样平均占用 `0.0562` 核（CPU 上限的 `11.24%`），稳定阶段采样峰值 `0.0229` 核（`4.58%`），CFS 节流记录为 `0/152` 个周期（`0%`），内存峰值 `4.50Mi`，全部 48 项 API 与文件操作检查通过，零 OOM Kill、零重启和零就绪抖动。上游文档规定至少 `256MB` 内存，Sealos 主容器 CPU 最低档为 `500m`，因此 `500m` CPU / `256Mi` 内存搭配 `50m` / `25Mi` 请求是满足阶梯的最低档位。

## 为什么在 Sealos 上部署 LiteComics？

- **一键自托管图库**：通过一份经审核的模板创建 StatefulSet、PVC、Service、TLS Ingress 和 App 卡片，自动生成 HTTPS 名称。
- **本地数据持久化**：将配置、漫画、媒体文件和缩略图缓存保存在独立 PVC 中，Pod 替换后继续保留。
- **紧凑运行时**：一个内置前端资源的 Go 容器即可运行，无需数据库、Redis、对象存储桶、初始化任务或边车容器。
- **加固容器**：以非 root UID/GID `65532` 运行，丢弃全部 Linux 能力，禁止提权，关闭 ServiceAccount Token，并保持根文件系统只读。
- **公网 HTTPS 访问**：由 Sealos Ingress 终止 TLS，通过一个浏览器友好的地址服务桌面、平板和手机客户端。
- **Kubernetes 运维**：通过 Canvas、`kubectl` 和 Sealos AI 对话检查 StatefulSet、Pod、PVC、Ingress、事件和日志。
- **按量付费控制**：在自有资源中调整 CPU、内存和存储，并通过图表和资源卡片观察实际用量。
- **实测基准**：从已验证的 `50m` / `25Mi` 请求和 `500m` / `256Mi` 限制起步，满足冷启动余量与 60 秒稳定性检查。
- **开源可控**：在自有基础设施上运行 ISC 许可应用，并随图库增长扩展配置或存储。

## 部署指南

1. 打开 [LiteComics 模板](https://sealos.io/products/app-store/litecomics) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。模板不要求输入、数据库或存储选项。拉取固定镜像、创建 `1Gi` 卷并通过启动探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零、PVC `vn-data-<app-name>-0` 为 `Bound`，并确认 Service、Ingress 与 App 入口均已创建。
4. 检查生成的公网入口与容器日志：

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

启动日志显示 `Using embedded public files` 和 `LiteComics Server started (HTTP) on port 8539`。确认公网图库与 API：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -sS "$BASE/api/dir"
```

两个响应均应返回 HTTP `200`；新部署的 `/api/dir` 列出 `Home` 根目录，并报告 `allowFileOperations: false` 与 `allowUpload: false`。
5. 在浏览器打开 App 卡片或 `$BASE/`。图库直接显示，没有登录页面。点击 `Home` 浏览 `/data`。
6. 如需通过浏览器添加文件，打开菜单（☰）→ **Settings**，启用 **Allow File Operations** 和 **Allow Local File/Folder Uploads**，然后点击 **Save Settings** 或 **Save & Restart Server**。返回图库，将电脑中的文件或文件夹拖入文件列表，确认上传对话框，并等待列表刷新。
7. 点击 `CBZ`、`ZIP`、`EPUB` 或其他支持的压缩包打开页面阅读器。使用屏幕按钮或键盘快捷键（`←`/`→`、`↑`/`↓`、`S` 切换单双页、`D` 切换阅读方向）。点击音频或视频文件打开媒体播放器。
8. 可选检查持久化配置并执行替换测试：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

替换后的 Pod 达到 Ready 后，重新加载图库，确认相同文件和 Settings 仍然可用。
9. 使用结束后删除 Sealos Instance。如果不再需要图库数据，再显式删除保留的 PVC：

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

## 访问 LiteComics 与首次使用

公网入口为 `https://<app-host>.<Sealos domain>/`。LiteComics 不提供用户账号、登录页、注册流程、默认凭据、API Token 或密码找回机制。任何获得公网 URL 的访客都可以直接访问已配置的图库根目录。

1. 打开 App 卡片或生成的 HTTPS URL。文件列表显示 `Home` 根目录，点击即可浏览 `/data`。目录中可能出现 `cache` 目录以及文件系统自带的 `lost+found`。
2. 打开菜单（☰）→ **Settings**，查看当前配置路径 `/data/config.json`、根目录、端口 `8539` 和写入功能开关。**Allow File Operations** 与 **Allow Local File/Folder Uploads** 默认关闭。
3. 如需通过浏览器管理文件，启用对应开关并点击 **Save Settings** 保存配置，或点击 **Save & Restart Server** 立即重新加载服务。配置会持久化到 PVC 内的 `/data/config.json`。
4. 返回图库，将压缩包或媒体文件拖入文件列表完成上传。压缩包在阅读器中打开，媒体文件在播放器中打开。
5. 由于公网路由没有认证，请谨慎使用 Settings 开关。面向公网或不可信访客时保持 `allowFileOperations` 与 `allowUpload` 关闭，或在 Ingress 前增加外部认证代理。启用后，任何访客都可以在 `/data` 中创建、重命名、移动、归档、上传或删除文件。
6. 如果启用了 `disableGUI`，Settings API 将不可用。编辑 `/data/config.json` 删除 `"disableGUI": true`（省略时默认 `false`），然后重启 LiteComics 或替换 Pod 以恢复 Settings 访问。

## 数据、备份与恢复

所有可变数据都保存在 `vn-data-<app-name>-0` PVC 的 `/data` 目录中：

- `/data/config.json` 保存端口、根目录定义、写入功能开关、TLS 选项和其他 LiteComics 设置。
- Settings 中列出的根目录（默认名为 `Home`）保存漫画、电子书、视频、音频及其他文件。
- `/data/cache/thumbnail` 保存最多 4096 个缩略图文件，使用压缩包路径哈希作为键。压缩包图片列表使用内存缓存，重启后重建。

如需备份运行中的实例，可通过存储平台对 PVC 创建快照，或在暂停写入期间复制文件。可以在 Pod 内快速查看配置与内容清单：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -c \
  'cat /data/config.json; echo; find /data -maxdepth 2 -type f | head -50'
```

需要一致的文件级副本时，将 StatefulSet 缩容到零或停止写入，对 `/data` 创建快照或复制文件，恢复时把文件所有者设置为 UID/GID `65532:65532`。缓存目录可以丢弃：删除 `/data/cache/thumbnail` 并重启 Pod 后，服务会从每个压缩包的第一张图片重新生成缩略图。删除 PVC 会永久移除配置、图库文件和缓存，操作前请先确认备份。

## 扩缩容

模板通过 `spec.replicas: 1`、`deploy.cloud.sealos.io/minReplicas: "1"` 和 `deploy.cloud.sealos.io/maxReplicas: "1"` 固定运行一个副本。LiteComics 将配置、图库与缓存保存在一个 `ReadWriteOnce` 卷上，每个实例读取本地文件系统根目录。多个副本使用独立卷会造成图库与设置分裂，因此水平扩容和 HorizontalPodAutoscaler 扇出不适合这种单图库部署模型。需要独立图库时，请创建多个 LiteComics 实例。

图库负载增加时采用垂直扩容。打开 Canvas，选择 LiteComics StatefulSet 资源卡片，并按 Sealos 阶梯逐档提高 CPU 或内存。保持请求值与阶梯表一致。已验证下限为 `50m` CPU 与 `25Mi` 内存请求、`500m` CPU 与 `256Mi` 内存限制；上游规定最低 `256MB` 内存，`500m` 是最低主容器 CPU 档位。降低或提高规格前，先触发全新 Pod 滚动更新，重复图库、压缩包、缩略图、上传和媒体检查，并观察至少 60 秒，确认零 OOM Kill、零重启、CPU 低于上限的 `70%` 且 CFS 节流低于 `10%`。

存储随图库规模和缩略图缓存增长。模板从 Sealos 最小的 `1Gi` 卷起步。对于大型漫画压缩包或媒体文件，请在大量上传前扩展 PVC 或准备更大卷，并检查 Kubernetes 事件与 `/data` 可用空间。为缩略图缓存和上传暂存预留至少数百兆字节空间；压缩包解压和上传过程都需要在 `/data` 内使用临时空间。

## 故障排查

### 文件操作或上传返回 HTTP 403

**症状：** 图库可以加载，但创建目录、重命名、删除或拖拽本地文件时提示错误或返回 HTTP `403`。

**原因与修复：** LiteComics 默认关闭文件变更与上传。打开 **Settings**，启用 **Allow File Operations** 和/或 **Allow Local File/Folder Uploads**，然后点击 **Save Settings** 或 **Save & Restart Server**。在 Pod 内确认保存的开关：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> get ingress <app-name> -o yaml
```

保存后，设置 API 会返回 `"allowFileOperations": true` 和 `"allowUpload": true`。启用这些开关后，任何访问公网 URL 的访客都可以修改 `/data`；图库包含私密数据时请限制访问。

### 上传返回 HTTP 413 或连接重置

**症状：** 小文件可以上传，较大压缩包或视频失败，出现 `413 Request Entity Too Large`、请求截断或网关超时。

**原因与修复：** 模板 Ingress 设置了 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`，即请求上限为 32 MB，而应用自身单次上传上限为 20 GiB。请同时提高 Ingress 的 `proxy-body-size` 与应用上传限制，或将文件拆分为小于 32 MB 的批次上传。同时检查模板设置为 300 秒的 `proxy-read-timeout` 和 `proxy-send-timeout`，并在 Ingress 或网关日志中查看 `413` 与 `504` 响应。

### Settings 页面可以打开但无法保存

**症状：** Settings 页面正常加载，但保存时提示错误，或设置 API 不可用。

**原因与修复：** 检查 `/data/config.json` 中是否设置了 `disableGUI: true`，或 PVC 是否已满、只读。检查文件与 Pod 事件：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

如果 `disableGUI` 为 `true`，请通过辅助 Pod 编辑 `/data/config.json`，或恢复已将其设为 `false` 的备份，然后替换 Pod。如果 PVC 已满，请释放空间或扩展卷后重试。

### 缩略图或图库视图为空

**症状：** 图库可以打开，但复制文件后仍看不到压缩包或媒体。

**原因与修复：** 确认文件位于 `/data` 或 `roots` 中的其他路径，路径可被 UID/GID `65532` 读取，且扩展名受支持。直接检查目录 API：

```bash
curl -sS "$BASE/api/dir"
curl -sS "$BASE/api/dir/Home"
kubectl -n <namespace> exec statefulset/<app-name> -- ls -la /data
```

如果 `/api/dir` 列出 `Home`，而 `/api/dir/Home` 缺少文件，请检查所有者与权限。其他用户复制进来的文件应保持全局可读（例如 `644`），或由 `65532:65532` 拥有。

### 缩略图一直不更新，或 EPUB 没有文字

**症状：** 使用相同路径替换压缩包后仍显示旧封面，或 `EPUB` 只打开图片页而没有书籍正文。

**原因与修复：** 缩略图缓存键来自压缩包路径，直接用相同路径替换文件可能复用旧封面。删除 `/data/cache/thumbnail` 并重启 Pod 以重建缩略图。上游 `EPUB` 支持从压缩包中提取图片页，不渲染 XHTML 文本。以文字为主的书需要转换为图片页，或使用图片型 `EPUB`/`CBZ`。

### 部署后公网 URL 返回 502、503 或 504

**症状：** 浏览器或 `curl` 返回网关错误，或者刚刚替换的 Pod 已存在但无法访问。

**原因与修复：** 确认 Pod 为 `1/1 Running`、Service 具有 Endpoints、Ingress 主机与生成的 `app_host` 一致，且 TLS Secret 存在。替换 Pod 后，稍等 Service Endpoints 与网关收敛：

```bash
kubectl -n <namespace> get pod,endpoints,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

如果内存被降到已验证的 `256Mi` 以下，请恢复该限制，并在 `describe pod` 中检查 `OOMKilled`。确认启动日志包含 `LiteComics Server started (HTTP) on port 8539`。

### 镜像更新后仍显示旧界面或旧资源

**症状：** StatefulSet 已更新，但浏览器仍加载旧的 JavaScript 或 CSS 文件。

**原因与修复：** Ingress 对 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 响应应用 30 天 `expires` 策略。更新镜像后请强制刷新浏览器或清除站点缓存。如果通过手动编辑配置而不是点击 **Save & Restart Server**，请重启 Pod 使进程重新加载 `/data/config.json`。

如需更多上游帮助，请查看 [LiteComics GitHub Issues](https://github.com/asaday/LiteComics/issues) 和 [配置参考](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docs/CONFIG.md)。平台操作请参考 [Sealos 文档](https://sealos.io/docs)。

## 许可证

LiteComics 采用 [ISC 许可证](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/LICENSE)。容器镜像包含 Go 运行时产物和内置 Web 资源，各自遵循相应许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
