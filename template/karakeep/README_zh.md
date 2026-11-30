# 在 Sealos 上部署和托管 Karakeep

Karakeep 是一款自托管书签管理器，可以把链接连同全文搜索、自动标签、整页归档、网页截图和 PDF 一起保存。本 Sealos 模板运行 Karakeep 0.35.0，并配套 Chrome、Meilisearch、三个持久卷和托管 HTTPS 入口。

![Karakeep 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/karakeep/website-screenshot.webp)

## 关于托管 Karakeep

Karakeep 为书签、文章、图片和文档提供统一的资料库。每条保存的网址可以保留可读正文、完整 HTML 网页归档、网页截图和 PDF。列表、标签、高亮、归档书签、全文搜索、AI 标签，以及浏览器、移动端、API 和 Feed 集成，让持续增长的内容保持可查。

本模板创建一套 StatefulSet，其中运行三个容器。Karakeep 容器在 `3000` 端口运行 Next.js Web 应用和后台抓取 worker。Chrome 容器在 `9222` 端口提供无头 Chromium，用于页面渲染、截图和 PDF。Meilisearch 容器在 `7700` 端口提供全文与向量搜索。三个容器通过 Pod 内的 `127.0.0.1` 通信。

部署包含三个 1Gi 卷。Karakeep 在 `/data` 下保存 SQLite 数据库、资源文件、网页归档、截图、PDF 和应用数据。Chrome 使用独立的 `/dev/shm` 卷保存共享内存。Meilisearch 在 `/meili_data` 下保存数据库。生成的认证与搜索密钥、HTTPS 证书和公网域名会随部署保持稳定。

## 常见使用场景

- **搭建个人知识库**：保存文章、文档和参考页面，同时保留可读正文和长期归档。
- **维护可搜索的阅读清单**：全文搜索、标签、列表和高亮让已保存内容随时可查。
- **保存易变网页**：在网页改版或下线之前，保留 HTML、截图和 PDF。
- **收集研究资料**：通过浏览器扩展、移动端应用、REST API 和单点登录链接从任意设备收集内容。
- **组织团队阅读**：共享列表、邀请用户，并由首个账号担任管理员。
- **发现相关内容**：配置模型提供商后，使用自动标签和 AI 辅助摘要。

## 托管 Karakeep 的依赖

模板包含 Karakeep Web 应用与 worker、无头 Chrome、Meilisearch、生成的密钥、三个持久卷、Service、托管 HTTPS Ingress 和 App 入口。首次注册和管理需要浏览器。网页抓取、截图、整页归档、PDF、元数据和 favicon 需要 Pod 访问目标站点。自动标签和摘要需要 OpenAI 兼容的模型提供商。

### 部署依赖

- [Karakeep 官网](https://karakeep.app) - 产品介绍、托管服务和版本说明
- [Karakeep 文档](https://docs.karakeep.app) - 安装、配置、管理和 API 指南
- [Karakeep 源码仓库](https://github.com/karakeep-app/karakeep) - 源代码、版本发布和问题跟踪
- [Karakeep 容器镜像](https://github.com/karakeep-app/karakeep/pkgs/container/karakeep) - 模板使用的官方应用与 Chrome 镜像
- [Karakeep 环境变量](https://docs.karakeep.app/configuration/environment-variables) - 支持的运行时配置
- [Karakeep 安全指南](https://docs.karakeep.app/administration/security-considerations) - 公网暴露和归档注意事项
- [Meilisearch 文档](https://www.meilisearch.com/docs) - 搜索引擎配置与运维
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维

## 实现细节

**架构组件：**

- **Karakeep StatefulSet**：单副本运行 `ghcr.io/karakeep-app/karakeep:0.35.0`，监听 `3000` 端口，提供 Next.js 应用，并在同一进程组中运行抓取、搜索、推理、资源处理和运维 worker。
- **Chrome 边车容器**：运行 `ghcr.io/karakeep-app/karakeep-chrome:158.0.8127.88-r2`，监听 `9222` 端口，启动参数包含 `--disable-gpu`、`--disable-dev-shm-usage`、隐藏滚动条、自动化控制标志和 `1440x900` 窗口。应用通过 `BROWSER_WEB_URL=http://127.0.0.1:9222` 访问。
- **Meilisearch 边车容器**：运行 `getmeili/meilisearch:v1.55.0`，监听 `7700` 端口，由生成的 master key 保护。它使用生产模式、关闭遥测、单索引线程、`512MiB` 索引预算和降低索引内存占用的配置。
- **应用存储**：`/data` 卷承载 `DATA_DIR`、SQLite 数据库、上传资源、可读正文、整页归档、截图、PDF 和书签数据。
- **Chrome 共享内存**：`/dev/shm` 卷为 Chromium 提供可写的共享内存，无需依赖节点的默认大小。
- **搜索存储**：`/meili_data` 卷保存 `MEILI_DB_PATH=/meili_data/data.ms`。
- **归档配置**：`CRAWLER_FULL_PAGE_ARCHIVE=true` 和 `CRAWLER_STORE_PDF=true` 为每次抓取保留完整本地网页和 PDF。`CRAWLER_ENABLE_ADBLOCKER=false` 跳过当前部署无法从 GitHub 获取的广告拦截规则。
- **抓取限制**：`CRAWLER_PARSE_TIMEOUT_SEC=180` 为大型页面留出完成元数据和可读正文提取的时间。`CRAWLER_JOB_TIMEOUT_SEC=300`、`CRAWLER_FULL_PAGE_ARCHIVE_MAX_SIZE_MB=32`、`CRAWLER_PARSER_MEM_LIMIT_MB=768` 和 `CRAWLER_SCREENSHOT_TIMEOUT_SEC=30` 控制单个任务的上限，同时覆盖 4.9 MB 的标准页面。
- **Service 与 Ingress**：ClusterIP `80` 端口转发到 Karakeep 的 `3000` 端口。托管 Ingress 提供 TLS、`32m` 请求体上限、300 秒代理超时和更大的请求头缓冲区。
- **App 入口**：打开生成的 HTTPS 地址；已有资料库进入登录页，新实例进入注册页。

**配置：**

- **Karakeep 镜像**：`ghcr.io/karakeep-app/karakeep:0.35.0`
- **Chrome 镜像**：`ghcr.io/karakeep-app/karakeep-chrome:158.0.8127.88-r2`
- **Meilisearch 镜像**：`getmeili/meilisearch:v1.55.0`
- **应用端口**：`3000`
- **认证地址**：`NEXTAUTH_URL=https://<生成域名>`
- **认证密钥**：由 `defaults.nextauth_secret` 生成，跨重启保持不变
- **搜索密钥**：由 `defaults.meili_master_key` 生成，应用与 Meilisearch 共享
- **应用数据**：`DATA_DIR=/data`，挂载 1Gi 卷
- **Chrome 共享内存**：`/dev/shm`，挂载 1Gi 卷
- **搜索数据**：`MEILI_DB_PATH=/meili_data/data.ms`，挂载 1Gi 卷
- **抓取浏览器**：`BROWSER_WEB_URL=http://127.0.0.1:9222`
- **整页归档**：已开启
- **PDF 保存**：已开启
- **广告拦截**：已关闭
- **解析超时**：`180` 秒
- **任务超时**：`300` 秒
- **解析内存**：解析子进程使用 `768MiB`
- **时区**：`Asia/Shanghai`
- **健康检查**：Karakeep 使用 `/api/health`，Chrome 使用 `/json/version`，Meilisearch 使用 `/health`

**资源配置：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Karakeep | 300m | 3 | 204Mi | 2048Mi | 1Gi 数据 + 500Mi-2Gi 临时存储 |
| Chrome | 100m | 1 | 102Mi | 1024Mi | 1Gi 共享内存 + 1Gi-5Gi 临时存储 |
| Meilisearch | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据 + 100Mi-1Gi 临时存储 |

最终模板达到 `3/3 Ready`，三个容器均保持 0 重启。在 60 秒内完成 65 次页面切换，覆盖书签、搜索、标签、列表、收藏、归档和书签预览，三个容器均新增 0 个 CFS 节流周期；平均 CPU 分别为 `13.8m`、`0.5m` 和 `0.1m`，内存分别约 `636Mi`、`229Mi` 和 `22Mi`。抓取 4.9 MB 的 RFC 9110 页面后，生成了 `1,689,330` 字节整页归档、`1,745,690` 字节 PDF、`135,744` 字节截图和 `5,798` 字节可读 HTML 资源。搜索返回该书签；Pod 重启后，管理员账号、书签、四种附件、搜索结果和 Reader 内容全部保持。

命名空间的 LimitRange 默认给每个容器分配 `100Mi` 临时存储。Chrome 会把浏览器配置和临时渲染数据写入容器文件系统，这个默认值会在大型页面抓取时触发驱逐。模板为三个容器显式设置临时存储请求与上限；上面的性能数据来自使用这些字段创建的 Pod。

## 为什么在 Sealos 上部署 Karakeep？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，为 Karakeep 提供应用运行、存储、网络和运维能力：

- **一键部署**：用一个模板创建 Karakeep、Chrome、Meilisearch、密钥、卷、Service、Ingress 和 App 入口。
- **Kubernetes 基础**：把完整书签栈作为一套 StatefulSet 运行，并提供健康检查和资源控制。
- **按量使用资源**：从实测的请求与上限配置起步，在 Canvas 资源卡片中调整 CPU、内存或存储。
- **持久化归档**：数据库、网页归档、截图、PDF 和搜索索引可以跨 Pod 重启保留。
- **公网 HTTPS**：通过托管 TLS 域名发布仪表盘，无需额外反向代理。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、事件、资源使用和重启情况。

## 部署指南

1. 打开 [Karakeep 模板](https://sealos.io/products/app-store/karakeep)，点击 **Deploy Now**。
2. 检查生成的应用名称和 HTTPS 域名。模板没有额外必填参数。
3. 等待 2-3 分钟，直到 StatefulSet、Chrome、Meilisearch、Service、Ingress 和 TLS 证书全部就绪。
4. 打开生成的 HTTPS 地址。新实例的登录页会显示 **Sign Up** 入口。
5. 在 **Sign Up** 创建第一个账号。首个注册用户会成为管理员。
6. 点击 **New Bookmark**，粘贴网址，等待抓取、截图、归档和搜索索引完成。
7. 打开 `/admin/overview`，确认 Meilisearch、Chrome 和存储连接正常。
8. 从 `/help/quick-sharing` 安装浏览器扩展或移动端应用，加快日常收集。

### 首次登录与管理员创建

Karakeep 会把首个注册用户提升为管理员。打开 **Sign Up**，填写姓名、邮箱和密码并提交。注册完成后，用同一组凭据登录。管理员可以访问 `/admin/overview`、管理用户并修改实例设置。

模板不预置默认管理员账号，密码哈希保存在 SQLite 中。请在离开注册页面前把首个账号保存到密码管理器。注册入口默认开放；管理员账号建立后，可以在 Canvas 环境配置中设置 `DISABLE_SIGNUPS=true` 来限制公开注册。

### 保存和归档书签

点击 **New Bookmark**，粘贴网址、选择列表并提交。Karakeep 会立即保存书签并把抓取任务加入队列。worker 在 Chrome 中打开页面，提取元数据和可读正文，生成截图，通过 Monolith 生成完整 HTML 归档，并在目标站点允许时打印 PDF。

书签卡片会显示可用的归档格式。打开书签后，可以在可读视图、原始网页、截图、HTML 归档和 PDF 之间切换。搜索 worker 完成索引后，书签即可出现在全文搜索结果中。

### 启用 AI 标签

自动标签和摘要属于可选能力。通过环境变量或实例设置添加 OpenAI 兼容的提供商，然后为账号或实例开启推理。未配置提供商时，抓取、截图、归档、PDF、搜索、标签和手动整理仍然可用；推理 worker 会提示未配置客户端并跳过任务。

## 使用 Karakeep

**Bookmarks** 是主资料库，提供列表和卡片视图、排序、筛选、批量操作和归档内容。**Lists** 用于个人或团队分组。**Tags** 提供跨列表整理。**Highlights** 保存标注段落。**Search** 查询 Meilisearch 索引。**Settings** 管理账号偏好、API Key 和集成。**Admin** 展示用户、存储和服务状态。

`/help/quick-sharing` 页面提供浏览器扩展和移动端应用入口。REST API 接受在账号设置中创建的 Bearer Token，脚本和自动化流程可以用它添加或查询书签。

## 备份与持久化

请把 `/data` 卷和 `/meili_data` 卷一起备份。`/data` 保存权威的 SQLite 数据库、上传资源、网页归档、截图和 PDF。`/meili_data` 保存搜索索引，可以从 `/data` 重建；同时备份两者可以缩短恢复时间并保留排序状态。

`/dev/shm` 卷是运行时临时空间，无需备份内容。请把生成的 `NEXTAUTH_SECRET` 和 `MEILI_MASTER_KEY` 与卷备份一起保存，恢复后的部署才能解密会话并连接已有搜索数据库。

## 扩缩容

优先纵向扩容。并发执行多个抓取、整页归档或 PDF 任务时，提高 Karakeep 内存上限。渲染大型或依赖 JavaScript 的页面较多时，提高 Chrome 上限。资料库扩大后，同步提高 Meilisearch 内存上限和索引预算。

模板使用单副本 StatefulSet，因为 Karakeep、Chrome、Meilisearch 和 ReadWriteOnce 卷共享同一个 Pod。部署规模扩大后，可以先把 worker 和搜索服务拆开，把资源文件迁移到共享对象存储，并接入外部数据库，再增加副本。

## 故障排查

### 首次访问直接打开登录页

SQLite 中已经存在管理员，Karakeep 会把当前实例视为已初始化。请使用保存的管理员凭据。密码遗失且未配置邮件服务时，可以通过数据库重置密码，或删除卷后重新创建部署。

### Pod 停留在 `ContainerCreating` 或 `Pending`

检查三个 1Gi PVC 是否全部绑定，以及节点是否有足够的 CPU 和内存。StatefulSet 需要三个卷全部就绪才能启动容器。请查看 Pod 事件中的镜像拉取、调度或卷创建错误。

### Chrome 或 PDF 生成失败

查看 `chrome` 容器日志，确认 `9222` 端口的 `/json/version` 已返回就绪。模板为 Chrome 提供独立的 `/dev/shm` 卷，并使用 `--disable-dev-shm-usage` 启动。部分站点会阻止自动化、要求登录或返回超出限制的页面；这些页面仍可保留可读正文和元数据。

### Chrome 因临时存储上限被驱逐

Pod 事件会显示 `Container chrome exceeded its local ephemeral storage limit`。请确认 Chrome 容器同时声明 `requests.ephemeral-storage` 和 `limits.ephemeral-storage`；带 LimitRange 的集群会给每个未声明的容器分配较小的默认值。模板为 Chrome 设置 `1Gi` / `5Gi`，为 Karakeep 设置 `500Mi` / `2Gi`，为 Meilisearch 设置 `100Mi` / `1Gi`。

### 整页归档或 PDF 缺失

确认 Karakeep 容器中包含 `CRAWLER_FULL_PAGE_ARCHIVE=true` 和 `CRAWLER_STORE_PDF=true`，然后刷新书签的抓取任务。归档器会下载页面子资源，目标站点阻止这些请求时可能失败。Chrome 无法打印页面时 PDF 也可能为空；请查看抓取日志中的结果。

### 大型页面停在解析阶段或超时

Chrome 加载完页面后，解析子进程会提取元数据和可读正文。数 MB 的页面可能超过默认 60 秒和 512 MiB 的解析资源。模板把 `CRAWLER_PARSE_TIMEOUT_SEC` 提高到 `180`，把 `CRAWLER_PARSER_MEM_LIMIT_MB` 提高到 `768`。如果更大的页面仍然超时，请同步提高解析超时和解析内存，并确认 Karakeep 容器还有足够的内存余量。

### 抓取日志出现广告拦截下载错误

模板设置 `CRAWLER_ENABLE_ADBLOCKER=false`，因为当前部署无法从 GitHub 获取广告拦截规则。这样抓取和归档可以正常工作。只有在 Pod 能访问规则来源后，才应开启广告拦截。

### 搜索没有结果

检查 Meilisearch 容器健康和日志，并确认搜索 worker 已完成索引。书签在抓取和索引任务完成后才会进入搜索。`/meili_data` 丢失后，可以从应用数据重建索引。

### 仪表盘返回 HTTP 502 或 503

Karakeep 会在抓取和搜索 worker 初始化期间启动 Web 服务。首次拉取镜像或迁移较大数据时可能需要数分钟。先查看启动探针、Pod 事件和容器日志中的数据库、卷、Chrome 或 Meilisearch 错误，再决定是否重启部署。

### 获取帮助

- [Karakeep 文档](https://docs.karakeep.app)
- [Karakeep GitHub Issues](https://github.com/karakeep-app/karakeep/issues)
- [Karakeep Discord](https://discord.gg/karakeep)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Karakeep 采用 [GNU Affero General Public License v3.0](https://github.com/karakeep-app/karakeep/blob/main/LICENSE) 发布。本 Sealos 模板是独立的部署定义，遵循 templates 仓库的许可证。
