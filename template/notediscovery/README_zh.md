# 在 Sealos 上部署和托管 NoteDiscovery

NoteDiscovery 是自托管知识库，每篇笔记都以纯 Markdown 文件保存，并提供全文搜索、反向链接、关系图、绘图、分享和可选 MCP 访问。本 Sealos 模板运行 NoteDiscovery 0.36.2，以单密码登录保护实例，挂载 1Gi 持久卷并带托管 HTTPS。

![NoteDiscovery Markdown 笔记预览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/notediscovery/website-screenshot.webp)

## 关于 NoteDiscovery 托管

NoteDiscovery 在一个 StatefulSet 中以单个 Python 与 Uvicorn 进程运行，监听 `8000` 端口。笔记、媒体、绘图和已安装插件保存在 `/app/data` 的 1Gi 卷上；应用进程启动时会从该知识库重建内存文件索引。部署无需外部数据库、Redis、对象存储或后台任务进程。

本模板启用单用户密码登录，并生成独立的 64 字符会话密钥。首次请求会打开登录页，密码正确后创建七天会话，所有 API 路由共用同一保护。公网分享地址使用生成的 Sealos 域名，因此分享链接和二维码会指向 HTTPS 地址。

容器镜像包含应用文件、主题、语言包和内置 `note_stats` 插件。`prepare-data` 初始化容器会创建笔记与插件目录，并在插件缺失时把镜像内置插件复制到持久卷。应用镜像保持只读，已安装插件则能在 Pod 重启后继续保留。

## 常见使用场景

- **个人知识库**：用搜索、标签、反向链接和关系图维护私有的 Markdown 第二大脑。
- **工程笔记**：把部署手册、基础设施检查清单和项目文档保存为可迁移的纯文件。
- **研究笔记本**：在同一知识库中组合 Markdown、图片、PDF、绘图、LaTeX 和 Mermaid 图表。
- **共享资料库**：通过 NoteDiscovery 分享链接发布指定笔记，其余内容继续由密码保护。
- **AI 辅助笔记**：通过可选 `/mcp` 端点连接兼容 MCP 的客户端，搜索、创建、追加、编辑和整理笔记。

## NoteDiscovery 托管依赖

- 一个至少具备 512Mi 可用内存和 1Gi 持久存储的 Sealos 工作空间。
- 一个用于 NoteDiscovery 单用户账号的强密码。
- 支持编辑器、关系图、分享对话框和绘图工具的现代浏览器。
- 首次拉取镜像时需要访问 `ghcr.io`。
- 无需数据库、Redis、对象存储、CDN 或外部搜索服务。

### 部署依赖

- [NoteDiscovery 官网](https://www.notediscovery.com) - 产品介绍与在线演示
- [NoteDiscovery 文档](https://github.com/gamosoft/NoteDiscovery/tree/main/documentation) - 功能、API、认证、存储和 MCP 指南
- [NoteDiscovery GitHub 仓库](https://github.com/gamosoft/NoteDiscovery) - 源码与版本发布
- [NoteDiscovery 容器镜像](https://github.com/gamosoft/NoteDiscovery/pkgs/container/notediscovery) - 本模板使用的 GHCR 镜像
- [认证指南](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/AUTHENTICATION.md) - 密码、会话密钥和 API 密钥行为
- [环境变量参考](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/ENVIRONMENT_VARIABLES.md) - 存储、分享、上传和 MCP 配置
- [MCP 集成指南](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/MCP.md) - 远程 Streamable HTTP 配置和可用工具
- [REST API 参考](https://github.com/gamosoft/NoteDiscovery/blob/main/documentation/API.md) - 笔记、搜索、分享、插件和归档端点
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **NoteDiscovery StatefulSet**：单副本运行 FastAPI 应用和 Uvicorn 服务器，监听 `8000` 端口，包含编辑器界面、REST API、搜索、分享、关系图数据和插件加载器。
- **prepare-data 初始化容器**：创建 `/app/data/notes` 和 `/app/data/plugins`；当 `note_stats.py` 缺失时，把镜像内置插件复制到持久插件目录。
- **持久卷**：1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存 Markdown 知识库、上传媒体、绘图、模板、插件文件和插件配置。
- **Service**：ClusterIP 的 `80` 端口转发到 StatefulSet Pod 的命名 `http` 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，扩大请求头缓冲区，代理超时 300 秒，并为图片和前端静态资源设置 30 天缓存。
- **App 入口**：打开 `/` 知识库；未登录访客会跳转到 `/login`。
- **健康端点**：`GET /health` 驱动启动、就绪和存活探针。
- **单用户认证**：部署输入中的密码经 bcrypt 哈希，生成的会话密钥保护 UI 和 API，每次登录有效期七天。
- **持久插件层**：内置统计插件从 `/app/data/plugins` 启用，其他兼容插件也可保存在同一卷上。
- **可选 MCP 端点**：模板默认将 `MCP_ENABLED` 设为 `false`；设置为 `true` 并提供 `AUTHENTICATION_API_KEY` 后，会在 `/mcp` 暴露使用 API 密钥认证的 Streamable HTTP 端点。

**配置：**

- **镜像**：`ghcr.io/gamosoft/notediscovery:0.36.2`
- **容器端口**：`8000`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **分享来源**：`SHARE_PUBLIC_ORIGIN` 使用生成的公网地址，使分享链接、二维码和 API 分享 URL 在当前浏览器域名之外仍然有效。
- **登录**：`AUTHENTICATION_ENABLED=true`；必填输入 `authentication_password` 通过 `AUTHENTICATION_PASSWORD` 传入。
- **会话密钥**：`AUTHENTICATION_SECRET_KEY` 接收生成的 64 字符值，并在部署生命周期内保持稳定。
- **笔记路径**：`NOTES_DIR=/app/data/notes`
- **插件路径**：`PLUGINS_DIR=/app/data/plugins`
- **MCP**：默认 `MCP_ENABLED=false`；外部助手需要访问 `/mcp` 时同时配置 API 密钥并启用。
- **时区**：`TZ=Asia/Shanghai`
- **存储**：一个名为 `vn-appvn-data` 的 1Gi 卷，挂载到 `/app/data`。
- **健康检查**：HTTP `GET /health`；启动探针为大知识库索引留出最多 150 秒，就绪探针每 10 秒运行，存活探针每 20 秒运行。
- **安全上下文**：以 UID `1000`、GID `1000` 和 `fsGroup: 1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置。
- **首次启动**：初始化容器准备插件目录，应用随后扫描 Markdown 知识库并在开始服务前重建内存索引。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| NoteDiscovery | 100m | 1 | 51Mi | 512Mi | 1Gi |
| prepare-data（初始化） | 50m | 500m | 12Mi | 128Mi | - |

Sealos 实测中，Pod 重建后的主容器约占 `48m` CPU 和 `48Mi` 内存。删除 Pod 后，密码登录、Markdown 笔记读取、全文搜索、插件目录写入以及笔记和插件哈希均通过，应用零重启；138 个 CFS 周期内记录 3 个限流周期和 `6.97ms` 限流时间，CPU 限制为 1。

## 为什么在 Sealos 上部署 NoteDiscovery？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 NoteDiscovery 所需的计算、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：用稳定公网域名和自动管理的证书发布登录页与分享链接。
- **持久 Markdown 知识库**：笔记、媒体、绘图和插件保存在独立持久卷上，Pod 重启后仍然存在。
- **资源可控**：随着知识库、插件和媒体增长，在资源卡片中调整 CPU 和内存。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件、卷使用量和资源指标。
- **按量扩容**：从较小的单副本配置起步，在大知识库或密集编辑时提高限制。

## 部署指南

1. 打开 [NoteDiscovery 模板](https://sealos.io/products/app-store/notediscovery)，点击 **Deploy Now**。
2. 为 NoteDiscovery 单用户账号填写强密码。
3. 确认自动生成的应用名称，使用默认资源配置部署。
4. 等待 2-3 分钟，直到容器、健康检查和 HTTPS 证书就绪。
5. 打开 App 卡片，登录并创建一篇笔记，确认它可以被搜索到。

### 访问与初始设置

打开公网地址，输入 `authentication_password` 提供的密码。NoteDiscovery 使用仅密码表单，没有单独的用户名。密码正确会跳转到笔记列表；密码错误会返回 `/login?error=incorrect_password`。

在文件侧栏点击 **New** 创建第一篇笔记。编辑器支持 Markdown、分栏与预览、标签、内部链接、反向链接、关系图、收藏、大纲、LaTeX、Mermaid 和媒体上传。内容会自动保存，并作为 `.md` 文件写入 `/app/data/notes`。

修改密码时，更新部署输入 `authentication_password` 并重新部署。知识库和插件目录保留在持久卷上。修改生成的应用名或删除并重建部署会产生新的会话密钥，已有浏览器会话需要重新登录。

### 使用笔记与分享

文件侧栏展示 Markdown 知识库和文件夹。搜索使用内存全文索引，标签和反向链接从笔记内容派生，关系图展示笔记之间的链接。图片、音频、视频、PDF 和绘图保存在同一数据卷中，并与对应笔记关联。

选择笔记后使用分享操作创建公开链接。生成的 URL 使用 `SHARE_PUBLIC_ORIGIN`，因此即使通过其他域名打开笔记，链接也指向 Sealos HTTPS 地址。已分享笔记可以在分享控制中查看并撤销。

MCP 端点默认关闭。需要使用时可为主容器环境添加 `MCP_ENABLED=true` 和强随机 `AUTHENTICATION_API_KEY`，重启 Pod 后用支持 MCP 的客户端连接 `https://<app-host>/mcp`，并发送 Bearer token 或 `X-API-Key` 请求头。同一 API 密钥也允许脚本访问 REST API。

## 扩缩容

本模板运行一个副本，因为 Markdown 知识库使用 ReadWriteOnce 卷，搜索索引保存在进程内存中。搜索、关系图、归档或插件负载较高时纵向提高 CPU；知识库较大或并发浏览器会话较多时提高内存。在资源卡片中应用新值后，Pod 会用更新后的限制重启并重建索引。

1Gi 卷保存笔记、媒体、绘图和插件。知识库增长时扩展 `vn-appvn-data`，在接近容量前清理不再使用的媒体或归档笔记。多副本拓扑需要共享存储和不同的上游部署架构，因此本模板保持文件后端的单写入模型。

## 故障排查

### 登录页拒绝密码

确认部署输入中的 `authentication_password`。密码未知时更新该值并重新部署，再打开新的浏览器会话。应用启动时会对密码做哈希处理，当前环境变量优先于镜像内置的 `config.yaml`。

### 插件无法加载或插件目录只读

查看 `prepare-data` 初始化容器和主容器日志。可写插件路径为 `/app/data/plugins`，初始化容器仅在 `note_stats.py` 缺失时复制内置插件。确认 PVC 挂载到 `/app/data`；只有只读镜像文件系统而没有该挂载时，`/app/plugins` 无法写入配置。

### 重启后笔记消失

确认 StatefulSet 仍使用 `vn-appvn-data` 卷，且 `NOTES_DIR` 指向 `/app/data/notes`。从 Pod 或 Sealos 卷视图检查卷内容。位于 `/app/data` 之外的笔记目录存在于容器文件系统中，Pod 被替换后就会丢失。

### 大知识库启动时间过长

应用启动时会扫描 Markdown 知识库并重建搜索和链接索引。观察启动探针和容器日志中的索引重建记录。Pod 超过 150 秒仍未就绪时，可以提高启动探针等待时间，或缩小异常庞大的知识库。

### 上传返回 HTTP 413

Ingress 接受最大 32Mi 的请求体。NoteDiscovery 也按文件类型设置了应用限制，例如图片 10Mi、PDF 20Mi。需要更大媒体文件时，同时提高对应的应用限制和 Ingress 请求体上限。

### 分享链接打开了错误域名

确认 `SHARE_PUBLIC_ORIGIN` 与生成的 Sealos App URL 一致，包含 `https://` 且末尾没有斜杠。修改应用域名或通过其他域名暴露实例后，更新该变量并重启 Pod。

### MCP 端点不可用

端点默认关闭。在主容器中设置 `MCP_ENABLED=true` 和 `AUTHENTICATION_API_KEY`，重启 Pod，并确认启动日志出现 `MCP Streamable HTTP endpoint enabled at /mcp`。请求时发送 `Authorization: Bearer <key>` 或 `X-API-Key: <key>`。

### 负载下 Pod 反复重启

在导入媒体、打开大笔记、生成关系图或构建 ZIP 归档时查看主容器日志和内存占用。较大操作需要时把 512Mi 内存限制提高；若重启紧跟某个插件加载发生，可禁用不兼容插件。保持 1Gi 卷有余量，为临时归档文件留出空间。

### 获取帮助

- [NoteDiscovery 文档](https://github.com/gamosoft/NoteDiscovery/tree/main/documentation)
- [NoteDiscovery GitHub Issues](https://github.com/gamosoft/NoteDiscovery/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

NoteDiscovery 采用 [MIT License](https://github.com/gamosoft/NoteDiscovery/blob/main/LICENSE)。本模板是独立部署定义，与 NoteDiscovery 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
