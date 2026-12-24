# 在 Sealos 上部署和托管 Tzeentch

Tzeentch 是一款自托管图书与有声书追踪应用，用于记录阅读状态、评分、日期、标签和笔记，不包含社交功能。本 Sealos 模板以固定摘要的官方 GHCR 镜像运行一个 StatefulSet 副本，挂载 `1Gi` 持久卷，提供公网 HTTPS Ingress，并且没有必填部署输入。

![Tzeentch 官方 GitHub 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tzeentch/website-screenshot.webp)

## 关于 Tzeentch 托管

该部署会创建一个 Tzeentch StatefulSet、一个挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。Node.js 与 Express 服务在端口 `3000` 提供 React 界面和 REST API。界面包含 Overview 图表、Reading、Read、Backlog、Wishlist、Dropped 书架、卡片与列表视图、全局搜索、书目详情编辑、主题和字段设置、Goodreads CSV 导入、CSV 导出以及可选的 Audiobookshelf 同步。

全部运行时状态都保存在持久卷上。应用在 `/app/data/library.sqlite` 使用启用 WAL 的 SQLite，将下载的封面保存到 `/app/data/covers`，在更改设置时把界面偏好保存到 `/app/data/ui-config.json`。上游项目没有账号系统、权限控制或登录页，因此公网 URL 会直接打开书库，任何访问者都可以新增、编辑、删除、导入或导出图书。在保存真实个人书库前，应部署外部认证代理或保持端点私有。由于项目没有独立产品官网，预览图采用官方 GitHub 仓库页面。

Tzeentch 支持通过 Open Library、Audible 和 Goodreads 查询元数据，这要求 Pod 能够发起出站 HTTPS 连接。2026-12-18 在 Sealos 上的线上验证覆盖了 Pod 就绪、首页显示、Add Tome 面板打开、Overview 图表渲染、书架与视图切换、阅读状态和日期修改、跨滚动更新验证 SQLite 持久化、通过 REST API 创建和搜索图书，以及 CSV 导入导出。验证期间集群无法访问 Open Library，因此元数据搜索返回 HTTP `500`，而本地增删改查、CSV 导入导出和持久化仍然正常。

## 常见使用场景

- **无社交功能的私人阅读账本**：在简洁的 Web 界面中记录正在读、已读、待读、已弃读和想购买的图书。
- **纸质书、电子书和有声书混合书库**：统一管理三种格式的评分、旁白、系列、页数、阅读日期、标签和个人笔记。
- **从 Goodreads 迁移**：导入 Goodreads CSV 导出文件，把书架保留为状态和标签，并随时将书库导出回 CSV。
- **Audiobookshelf 配套使用**：启用可选同步操作，将 Audiobookshelf 的图书库、阅读进度和元数据同步到 Tzeentch。
- **位于认证代理后的个人实验书库**：以低资源单副本 StatefulSet 运行，并通过 Keycloak、Authentik、Authelia、Caddy Basic Auth 或 VPN 保护公网地址。

## Tzeentch 托管依赖

- 能够调度一个 `1` CPU、`128Mi` 内存上限 StatefulSet 副本的 Sealos 工作区。
- 一个来自 `openebs-backup` StorageClass 的 `1Gi` ReadWriteOnce 卷，挂载到 `/app/data`。
- Sealos 提供的公网 HTTPS 主机名和通配符证书，用于 TLS 终止。
- 支持 JavaScript 的现代浏览器，用于 React 界面。
- 通过元数据搜索添加图书或下载封面时，Pod 需要出站访问 `openlibrary.org`、`covers.openlibrary.org`、Audible 元数据端点和 `www.goodreads.com`；启用可选集成时还需要访问你的 Audiobookshelf 服务器。
- 当书库包含个人数据且部署可从互联网访问时，需要外部认证代理或受限网络路径。

### 部署依赖

- [Tzeentch GitHub 仓库](https://github.com/h-quer/Tzeentch) - 官方源码、问题跟踪、截图和项目文档。
- [Tzeentch 上游 README](https://github.com/h-quer/Tzeentch/blob/main/README.md) - 功能概览、Docker 安装、安全建议和 Audiobookshelf 说明。
- [官方 Dockerfile](https://github.com/h-quer/Tzeentch/blob/main/Dockerfile) - Node.js 22 运行时、`better-sqlite3`、端口 `3000` 和 `/app/data` 卷声明。
- [官方 Docker Compose 文件](https://github.com/h-quer/Tzeentch/blob/main/docker-compose.yml) - 上游单容器部署、`ABS_INTEGRATION=False` 和 `/app/data` 挂载。
- [GNU 通用公共许可证 v3](https://github.com/h-quer/Tzeentch/blob/main/LICENSE) - 上游许可证条款。
- [Tzeentch GitHub Issues](https://github.com/h-quer/Tzeentch/issues) - 上游缺陷报告与支持请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/tzeentch`）**：定义中英文元数据、GitHub 仓库、图标、截图、`tool` 分类、生成的 `app_name` 与 `app_host`，以及 Sealos App URL。模板未声明必填用户输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `revisionHistoryLimit: 1`、Launchpad 最小与最大副本注解均为 `1`，保持稳定的 StatefulSet 身份，并包含一个以生成应用名命名的主容器。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/h-quer/tzeentch@sha256:0e25cc3166894e7b49e38cce7a90c81628715b08637b3a7e5427280163ff0887`，在 `3000/tcp` 上监听命名端口 `http`，提供 React UI 与 `/api/*` 路由，并将数据卷挂载到 `/app/data`。
- **持久卷声明（`vn-appvn-data-${{ defaults.app_name }}-0`）**：`volumeClaimTemplates` 中名为 `vn-appvn-data` 的条目向 `openebs-backup` 请求 `1Gi` ReadWriteOnce，带有标准应用与 Launchpad 标签，保存 SQLite、封面、自定义 CSS 和已保存的 UI 配置。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到容器端口 `3000` 上的命名 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过受管 TLS Secret 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、`64k` Header 与代理缓冲、300 秒读写超时，以及对脚本、样式、GIF、JPEG 和 PNG 的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：将生成的 HTTPS 地址和 GitHub 托管的 `logo.png` 链接到 Launchpad、Sealos Desktop 和 Canvas 应用卡片。
- **运行时资源清单**：一个 StatefulSet、一个 Pod、一个 `1Gi` PVC、一个 Service、一个 Ingress 和一个 App 入口。模板不创建初始化容器、Job、KubeBlocks 集群、Redis、ObjectStorageBucket、ConfigMap 或 Secret。

**配置：**

- **镜像与运行变量**：固定 `ghcr.io/h-quer/tzeentch@sha256:0e25cc3166894e7b49e38cce7a90c81628715b08637b3a7e5427280163ff0887`，设置 `imagePullPolicy: IfNotPresent`。注入 `ABS_INTEGRATION=False` 和 `DATABASE_PATH=/app/data/library.sqlite`。上游服务监听端口 `3000`。
- **生成地址与副本**：`app_name` 和 `app_host` 默认为 `tzeentch-${{ random(8) }}`。App URL 与 Ingress 主机基于 `app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成；StatefulSet 最小与最大副本均固定为 `1`。
- **持久化布局**：`/app/data/library.sqlite` 以 SQLite WAL 模式保存图书和规范化标签，并伴随 `library.sqlite-wal` 与 `library.sqlite-shm`。启动时服务会创建 `data/covers` 和默认 `data/custom.css`，初始化或迁移数据库 Schema，规范化出版日期，修复标签引用并重新同步标签行。旧版 `library.csv` 仅会迁移一次并重命名为 `library.csv.bak`；后续 CSV 导出由 `GET /api/export` 直接从 SQLite 生成。
- **UI 配置**：在界面保存设置时，`/app/data/ui-config.json` 会保存主题、卡片与列表字段、各书架视图模式、排序和可选 Audiobookshelf 凭据。该文件位于同一 PVC 上，Pod 替换后会保留。
- **认证边界**：上游有意不提供登录、用户角色、API Token 或注册流程。`/`、`/api/books`、`/api/stats`、`/api/export`、`/api/import/goodreads` 以及所有写操作端点都接受未认证请求。模板不生成凭据，也未定义密码找回流程。保存个人数据前，应使用外部认证代理保护 Ingress 或限制网络访问。
- **Audiobookshelf 集成**：默认通过 `ABS_INTEGRATION=False` 关闭。将 StatefulSet 环境变量设置为大小写完全匹配的 `True` 并重启 Pod 后，顶部栏会显示同步操作；随后在对话框中配置 Audiobookshelf URL、API Key 和可选书库名称。上游会把 API Key 以明文保存在 `/app/data/ui-config.json` 中。模板验证期间没有可用的 Audiobookshelf 服务器，因此未实测外部同步。
- **元数据查询与时区**：Add Tome 支持 Open Library（`openlibrary.org`）、Audible（`api.audible.com`，ASIN 查询还会访问区域 Audible 域名）和 Goodreads（`www.goodreads.com`）。容器未设置 `TZ`。阅读日期以 `YYYY-MM-DD` 文本存储，界面的 Today 快捷按钮使用浏览器本地日期。
- **健康探针**：启动、就绪和存活探针都通过命名 `http` 端口调用 `GET /api/stats`。启动探针每 5 秒执行一次，失败阈值为 `60`；就绪探针每 10 秒执行一次，阈值为 `6`；存活探针每 30 秒执行一次，阈值为 `3`。
- **安全上下文**：Pod 以非 root UID/GID/fsGroup `1000` 运行，配置 `fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`allowPrivilegeEscalation: false`，丢弃全部 Linux Capabilities，并设置 `automountServiceAccountToken: false`。
- **Ingress 限制**：根 Ingress 允许最大 `32m` 的请求体，并将上游读写超时设置为 300 秒。常规个人书库使用下，CSV 导入和封面下载都远低于该限制。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tzeentch StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

2026-12-18 在 Sealos 上的线上调优中，`500m / 256Mi` 因 `0.5365` 核峰值超过 70% CPU 余量上限，并在稳定窗记录 `6.74%` CFS 节流而被淘汰；`1 / 256Mi` 通过后，最终选择带 `100m / 12Mi` 请求的 `1 / 128Mi`，最终冷启动完成了 `/`、`/api/stats`、`/api/books`、全局搜索、CSV 导出、图书创建、更新、筛选列表、标签和 68 秒稳定窗，记录到 `0.349` 核采样峰值（上限的 `34.9%`）、`0.73%` CFS 节流、`100.85Mi` 内存峰值、零 OOM Kill 和零重启。

## 为什么在 Sealos 上部署 Tzeentch？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为个人图书追踪应用提供计算、存储、HTTPS 和运维层：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的单个模板创建 StatefulSet、`1Gi` 持久卷声明、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础能力**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 访问**：获得带证书的主机名，无需自行维护独立 Ingress 控制器或证书流程。
- **持久化存储**：保持应用名不变时，SQLite 数据、封面、自定义 CSS 和界面偏好可保存在受管卷上并在 Pod 替换后保留。
- **按量使用资源**：从实测的 `100m / 12Mi` 请求和 `1 / 128Mi` 上限起步，随着书库增长提升 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一个工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点与 Ingress 健康状态。

## 部署指南

1. 打开 [Tzeentch 模板](https://sealos.io/products/app-store/tzeentch) 并点击 **Deploy Now**。
2. 保留自动生成的应用名与公网主机名，然后提交部署。模板没有必填输入，也没有部署时凭据。
3. 典型部署耗时 2-3 分钟。部署完成后打开 Canvas，在镜像拉取和卷绑定期间跟踪 StatefulSet、Pod、PVC、Service、Ingress 和 App 资源。
4. 等待 StatefulSet Pod 显示 `1/1 Running` 且重启次数为零，`1Gi` 声明显示 `Bound`。
5. 打开应用卡片或自动生成的 `https://<app-host>.<Sealos 域名>` 地址。由于应用没有登录页，Tzeentch 会直接显示 Overview。
6. 确认 Overview 图表加载正常，在 **Reading**、**Read**、**Backlog**、**Wishlist** 和 **Dropped** 之间切换，点击 **Add Tome** 查看搜索对话框，并打开 **Settings** 查看视图、字段、Goodreads 导入和 CSV 导出。
7. 在保存生产书库前检查 Pod 日志是否存在持续错误，并为 `/app/data` 建立备份流程。如果地址可从公网访问，请添加认证代理。

## 访问与安全

公网入口为 `https://<app-host>.<Sealos 域名>/`。Tzeentch 没有内置认证，没有用户账号、默认用户名或密码、注册页面、角色或密码找回流程。上游明确将其作为设计选择，并建议在开放网络部署时使用认证代理。本模板复现该上游行为，不生成任何凭据。

1. 在浏览器中打开 `https://<app-host>.<Sealos 域名>/`。
2. 无论数据库为空还是有数据，书库都会直接打开到 **Overview**，不会出现登录提示或首用户设置。
3. 任何能够访问该 URL 的人都可以查看书库、创建、编辑或删除图书、修改设置、导入 CSV、调用 `/api/export`，并读取或修改所有 API 路由。
4. 请将生成的 URL 视为私密访问链接。对于真实个人数据，应在端点前部署经过验证的认证代理，例如 Keycloak、Authentik、Authelia 或 Caddy Basic Auth，或者通过 VPN 与私有网络访问。
5. 由于应用没有账号，密码重置与找回都在外部认证层完成。轮换代理凭据不会影响保存在 SQLite 中的图书数据。

如果 URL 曾被公开，请先保护端点，再检查书库，因为此前的访问者拥有完整的写入与导出权限。单独删除 Pod 或更改主机名不会清空 PVC。

## 使用 Tzeentch

### 书架、概览与书目详情

顶部导航提供 **Overview**、**Reading**、**Read**、**Backlog**、**Wishlist** 和 **Dropped**。Overview 基于 `/api/stats` 展示分类、格式、评分与阅读完成情况图表。每个书架可切换卡片或列表视图，全局搜索通过 `/api/search/global` 查询本地书库。打开一本书会显示其详情、日期、评分、标签、封面和笔记；现有图书可在详情对话框中编辑并保存。

线上验证覆盖了首页、概览图表、Add Tome 对话框、书架视图、书目详情对话框、将图书从 Wishlist 改为 Reading 并清除日期、关闭对话框，以及在 Pod 滚动更新后确认记录保留。SQLite 记录和 CSV 导出在所有资源调优重启后都保持可用。

### 添加图书与元数据查询

**Add Tome** 提供 **Open Library**、**Audible** 和 **Goodreads** 搜索来源。Pod 必须能够解析并通过 HTTPS 访问这些公共服务。在 Sealos 验证期间，Pod 访问 Open Library 超时，搜索 `Dune` 返回 HTTP `500`，日志中出现网络超时。这是上游元数据搜索的出站网络依赖。

外部查询可用时，可按书名、作者、ISBN 或 ASIN 搜索，选择结果，设置书架、格式、日期、评分和标签，然后保存图书。外部查询不可用时，可以使用 Goodreads CSV 导入，或者通过公开 API 创建一条最小书目，再在图书对话框中补全详情：

```bash
curl -X POST https://<app-host>.<Sealos 域名>/api/books \
  -H 'Content-Type: application/json' \
  -d '{"title":"The Left Hand of Darkness","author":"Ursula K. Le Guin","status":"Backlog","format":"Print"}'
```

API 会返回包含数字 `id` 的新记录。随后在界面中打开该书，填写日期、评分、系列、标签和笔记。已有记录更新使用 `PATCH /api/books/<id>`，删除使用 `DELETE /api/books/<id>`。

### CSV 导入与导出

打开 **Settings → Data** 可导入 Goodreads CSV 导出文件或提取当前书库。导入器接受标准 Goodreads 列（`Book Id`、`Title`、`Author`、`ISBN`、`ISBN13`、`My Rating`、`Publisher`、`Binding`、`Number of Pages`、`Year Published`、`Date Read`、`Date Added`、`Bookshelves`、`Exclusive Shelf` 和 `My Review`）。它将 `currently-reading` 映射为 Reading，`read` 映射为 Read，`to-read` 映射为 Wishlist，把个人书架保留为标签，并解析 `(Hainish Cycle, #5)` 这类系列后缀。可选的格式选择器可将所有导入行强制设为 Print、Ebook 或 Audiobook。

线上验证导入了一行使用正确引号的 Goodreads CSV，返回 HTTP `200`，并在生成记录中确认状态 Read、评分 `5`、系列 `Hainish Cycle` 第 `5` 册、ISBN `9780061054884`、出版社、页数、日期、标签和书评笔记。标题含逗号却未加引号会使列错位，因此包含逗号的字段必须加双引号。外网元数据不可用时，后台封面下载可能失败，导入的图书记录仍会持久化。

可在 Settings 中点击 **EXTRACT ARCHIVE** 导出，或直接访问 `GET /api/export`。线上验证返回了带完整表头和图书行的 `text/csv` 文件。请在删除 PVC 前将导出文件保存到 Pod 外部。

### 可选 Audiobookshelf 同步

模板默认配置 `ABS_INTEGRATION=False`，与官方 Compose 一致。要启用同步操作，将 StatefulSet 环境变量设置为精确值 `True` 并重启 Pod：

```bash
kubectl -n <namespace> set env statefulset/<app-name> ABS_INTEGRATION=True
kubectl -n <namespace> rollout restart statefulset/<app-name>
```

Pod 就绪后，打开顶部栏的同步图标，输入 Audiobookshelf 服务器 URL、API Key 和可选书库名称。可以选择全部条目或按日期同步更新条目，并选择覆盖模式：仅填充空字段、保留现有阅读日期或覆盖全部元数据。保存凭据会写入 `/app/data/ui-config.json`，其中 API Key 以明文存储。请相应保护 PVC 及其备份。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/api/stats
curl -fsS https://<app-host>.<Sealos 域名>/api/books
curl -sS -o /tmp/tzeentch-library.csv -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/export
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

健康状态下 `/api/stats`、`/api/books` 和 `/api/export` 都返回 HTTP `200`。导出端点返回名为 `library_export.csv` 的 CSV 附件。正常启动日志包含 `Resyncing tags across all books on startup`、`Retroactively normalizing published dates` 和 `Server running on http://localhost:3000`。由于服务端提供单页应用，缺失的静态资源会回退到 React 的 `index.html` 并返回 HTTP `200`；生产模式下未知 `/api/*` 路径也会走页面回退。

## 数据持久化与备份

挂载到 `/app/data` 的 `1Gi` ReadWriteOnce 声明包含全部持久状态：

- `library.sqlite`、`library.sqlite-wal` 和 `library.sqlite-shm` 保存图书、阅读日期、状态、评分、笔记和标签关系。WAL 模式会把近期写入保留在 `-wal` 文件中直到检查点，因此冷备份应同时包含这三个文件。
- `covers/` 保存本地下载的图书封面，包括来自 Goodreads 导入或 Audiobookshelf 同步的封面。
- `ui-config.json` 保存视图、主题、排序和可选 Audiobookshelf 设置，其中包含明文 API Key。
- `custom.css` 保存可选主题覆盖，缺失时会以默认模板重建。
- `library.csv` 仅用于旧版一次性迁移，成功导入后会重命名为 `library.csv.bak`。

如需一致备份，可使用 **EXTRACT ARCHIVE** CSV 导出获得可读副本，并在停止写入后复制 SQLite 文件。在运行中的 Pod 内，若镜像带有 `sqlite3` CLI，可执行 `sqlite3 /app/data/library.sqlite ".backup '/tmp/library.sqlite'"` 生成一致快照；镜像可能未安装该工具，因此可靠的通用方式是通过界面或 API 导出 CSV，并在维护停机期间归档 `/app/data`。若还需要封面和 Audiobookshelf 设置，请同时备份 `covers/` 与 `ui-config.json`。

复用相同 `app_name` 会让新 Pod 重新连接现有 StatefulSet 卷。使用新 `app_name` 部署会创建新的空卷。请将备份保持私密，因为 `ui-config.json` 可能包含 API 凭据，书库本身也可能包含个人笔记。

## 扩缩容

本模板有意将 StatefulSet 固定为单副本，设置 `spec.replicas: 1`、Launchpad 最小与最大副本注解均为 `1`，使用 ReadWriteOnce 卷上的 SQLite，并包含搜索缓存和最近活动标签等进程内状态。运行多个副本会导致 SQLite 写入分裂、同一 ReadWriteOnce 声明被多个 Pod 访问，并产生不一致的阅读状态。请保持单副本并采用纵向扩容，调整 CPU、内存或 `1Gi` 声明。

可使用 Sealos 资源卡片或 `kubectl set resources statefulset/<app-name>`，每次沿 Sealos 资源阶梯调整一档。实测个人低负载基线为 `requests: cpu 100m, memory 12Mi` 和 `limits: cpu 1, memory 128Mi`。`500m` CPU 档位超过 70% 余量上限并产生 `6.74%` CFS 节流；`1 / 128Mi` 以 `0.349` 核峰值和 `100.85Mi` 内存峰值通过。面对大型 CSV 导入、大型封面归档或更高并发浏览，可先将内存提升到 `256Mi`，然后重新执行 60 秒稳定性检查并确认零 OOM Kill、零重启。如果出站元数据查询恢复可用，验证流程中还应加入交互式搜索。

存储增长保存在 `1Gi` 声明上。扩容前请先备份；如果 `openebs-backup` StorageClass 支持卷扩容，则扩展 PVC，或者恢复到更大的卷。封面与 SQLite WAL 文件会随书库规模增长。请定期检查 `/app/data` 使用量，并为 SQLite 检查点和临时 CSV 导入上传保留空闲空间。

## 故障排查

### Add Tome 元数据搜索超时或返回 HTTP 500

请求能否成功取决于 Pod 的出站 HTTPS 连接。可在应用容器中检查连通性：

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node -e "fetch('https://openlibrary.org/search.json?title=Dune&limit=1').then(r=>console.log(r.status)).catch(console.error)"
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

在 2026-12-18 的 Sealos 测试中，容器无法连接 Open Library，界面搜索返回 HTTP `500`。请检查集群出站规则、DNS、代理和上游服务状态。外部元数据查询恢复前，可先导入 Goodreads CSV，或通过 `POST /api/books` 创建最小记录并在图书对话框中补全详情。本地编辑、搜索、书架和 CSV 导出无需互联网访问。

### 公网部署打开后没有登录提示

这是 Tzeentch 不包含认证功能的预期行为。任何拿到 URL 的访问者都可以修改和导出书库。在保存敏感笔记前，请不要把 URL 当作秘密，并应在前面部署认证代理，例如 Keycloak、Authentik、Authelia 或 Caddy Basic Auth，或者限制为私有网络访问。应用没有账号，因此不存在应用内密码可重置。如果未保护的 URL 曾被不受信任的用户访问，请及时检查并清理书库。

### Pod 被 OOMKilled、反复重启或被节流

检查事件和上次容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

请以 `requests: cpu 100m, memory 12Mi` 和 `limits: cpu 1, memory 128Mi` 为基线。`500m` CPU 档位在冷启动期间未满足 CPU 余量要求，`128Mi` 以 `100.85Mi` 峰值通过。更大书库、更多封面、CSV 导入或元数据请求需要更多内存；请提升到 `256Mi` 后重启，并重新执行 60 秒检查，确认零 OOM Kill、零重启。

### PVC 一直处于 Pending 或 `/app/data` 无法写入

检查声明与 StorageClass：

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-appvn-data-<app-name>-0
```

模板向 `openebs-backup` 请求 `1Gi` ReadWriteOnce，并以 UID/GID/fsGroup `1000` 和 `fsGroupChangePolicy: OnRootMismatch` 运行。请确认 StorageClass 存在且声明为 `Bound`。如果修改过安全上下文，请确保 UID/GID `1000` 对 `/app/data` 保持写权限。删除 PVC 会同时销毁书库、封面和已保存设置。

### 重新部署后书库缺失或卷空间已满

StatefulSet 声明名称由应用名生成。使用新 `app_name` 部署会创建空卷；在命名空间和声明仍存在时复用原名称会重新连接原数据。删除任何资源前，请先检查 Pod 与 PVC：

```bash
kubectl -n <namespace> get statefulset,pod,pvc
kubectl -n <namespace> exec statefulset/<app-name> -- df -h /app/data
```

如果 SQLite 报告 `SQLITE_FULL`，请在备份后释放卷内空间或扩容。仅在导出 CSV 副本之后，才考虑删除未使用的封面或重复导入记录。重启或调整部署大小时请沿用相同的 `app_name`。

### 导入的 CSV 出现错列或日期异常

Goodreads CSV 会用双引号包围包含逗号的字段，例如标题中的系列后缀和多行书评。编辑文件时移除引号会导致列错位并生成异常记录。请重新从 Goodreads 导出，保留双引号中的逗号，尽可能使用 ISO `YYYY-MM-DD` 日期，并在重新导入前删除异常记录。导入器将 `Date Added` 映射为开始阅读日期，将 `Date Read` 映射为完成阅读日期。

### 获取帮助

请查看 [Tzeentch README](https://github.com/h-quer/Tzeentch/blob/main/README.md)、[官方 Dockerfile](https://github.com/h-quer/Tzeentch/blob/main/Dockerfile) 和 [Tzeentch GitHub Issues](https://github.com/h-quer/Tzeentch/issues)。报告部署问题时，请提供模板名称、镜像摘要、Pod 状态、近期已脱敏日志、存储状态、出站连通性结果，以及失败路由的准确 HTTP 响应。

## 许可证

Tzeentch 基于 [GNU General Public License v3.0](https://github.com/h-quer/Tzeentch/blob/main/LICENSE) 发布。重新分发或生产运行本模板前，请审阅上游许可证，以及所连接的元数据服务商、身份代理、Audiobookshelf 服务器或备份服务的条款。
