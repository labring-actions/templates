# 在 Sealos 上部署和托管 Linkwarden

Linkwarden 是一款协作式书签管理器，可以把链接、可读文章、网页截图、网页归档和 PDF 统一保存到可搜索的资料库中。本 Sealos 模板运行 Linkwarden 2.17.0，并配套 PostgreSQL 16.4、内置 Meilisearch、持久化存储和托管 HTTPS 入口。

![Linkwarden 仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/linkwarden/website-screenshot.webp)

## 关于托管 Linkwarden

Linkwarden 为个人和团队提供统一的网页内容收集、阅读、标注与保存空间。每条链接可以保存四种格式：完整网页归档、网页截图、PDF 和适合阅读的正文视图。收藏集、标签、高亮、公开分享、RSS 订阅和全文搜索让已保存的资料随时可查。

本模板创建一套 StatefulSet，其中运行两个容器。Linkwarden 容器负责 Next.js Web 服务和后台 worker，Meilisearch 容器维护搜索索引。KubeBlocks PostgreSQL 16.4 集群保存用户、收藏集、链接、标签、高亮、会话和应用设置。worker 会在 PostgreSQL 迁移完成、且本地 Meilisearch 健康检查通过之后启动。

部署包含三个 1Gi 卷。Linkwarden 在 `/data/data` 下保存网页归档、截图、PDF、上传文件和本地应用数据。Meilisearch 在 `/meili_data/data.ms` 下保存搜索数据库。PostgreSQL 使用独立卷保存关系数据。生成的 `NEXTAUTH_SECRET`、`MEILI_MASTER_KEY`、PostgreSQL 凭据、HTTPS 证书和公网域名会随部署保持稳定。

## 常见使用场景

- **搭建研究资料库**：保存文章、文档、视频和参考页面，并保留可搜索的正文和长期归档。
- **团队协作**：把书签整理到共享收藏集，邀请成员协作，并公开选定的收藏集。
- **沉浸式阅读**：在可读视图中调整排版、标记重点并添加批注。
- **保存易变内容**：在网页改版或下线之前，同时保留网页快照、PDF、截图和正文提取结果。
- **集中整理链接**：用标签、嵌套收藏集、置顶链接、批量操作和仪表盘分区管理持续增长的书签。
- **连接外部工作流**：通过 REST API、访问令牌、浏览器扩展、移动端应用、RSS 订阅和公开分享接口接入现有流程。

## 托管 Linkwarden 的依赖

模板包含 Linkwarden Web 与 worker 进程、Meilisearch、PostgreSQL、生成的凭据、三个持久卷、Service、托管 HTTPS Ingress 和 App 入口。首次注册和管理需要浏览器。网页保存、元数据抓取、favicon、截图和 PDF 生成会访问你保存的目标站点，因此 Pod 需要出站网络。

### 部署依赖

- [Linkwarden 官网](https://linkwarden.app) - 产品介绍、托管服务和版本说明
- [Linkwarden 文档](https://docs.linkwarden.app) - 使用指南、API 参考和自托管说明
- [Linkwarden 源码仓库](https://github.com/linkwarden/linkwarden) - 源代码、版本发布和问题跟踪
- [Linkwarden 容器镜像](https://github.com/linkwarden/linkwarden/pkgs/container/linkwarden) - 模板使用的官方镜像
- [Linkwarden 环境变量](https://docs.linkwarden.app/self-hosting/environment-variables) - 支持的运行时配置
- [Linkwarden 保存指南](https://docs.linkwarden.app/usage/preservation) - 归档格式与保存机制
- [Meilisearch 文档](https://www.meilisearch.com/docs) - 搜索引擎配置与运维
- [KubeBlocks 文档](https://kubeblocks.io/docs) - PostgreSQL 集群生命周期、存储和备份
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维

## 实现细节

**架构组件：**

- **Linkwarden StatefulSet**：单副本运行 `ghcr.io/linkwarden/linkwarden:v2.17.0`，监听端口 `3000`。启动脚本先执行 Prisma 迁移、等待 Meilisearch，再通过 `concurrently` 启动 Next.js 服务和 worker。
- **Meilisearch 边车容器**：运行 `getmeili/meilisearch:v1.13.3`，监听端口 `7700`，由生成的 master key 保护。应用通过 Pod 内的 `127.0.0.1` 访问。
- **PostgreSQL Cluster**：KubeBlocks PostgreSQL 16.4 单副本，带 1Gi ReadWriteOnce 卷、生成凭据和专用的 `linkwarden` 数据库 schema。
- **启动协调**：初始化容器等待 PostgreSQL 主机和端口；Linkwarden 启动脚本随后执行迁移，并轮询 `http://127.0.0.1:7700/health`，健康检查通过后启动 Web 与 worker。
- **保存内容存储**：`/data/data` 卷挂载为 `STORAGE_FOLDER`，保存网页归档、截图、PDF、阅读数据和上传文件。
- **搜索存储**：`/meili_data` 卷保存 `/meili_data/data.ms` 下的 Meilisearch 数据库。
- **Service 与 Ingress**：ClusterIP 端口 `80` 转发到 Linkwarden 的 `3000` 端口。托管 Ingress 提供 TLS、`32m` 请求体上限、300 秒代理超时和更大的请求头缓冲区。
- **App 入口**：打开生成的 HTTPS 地址；新实例进入注册页，已登录会话进入仪表盘。

**配置：**

- **Linkwarden 镜像**：`ghcr.io/linkwarden/linkwarden:v2.17.0`
- **Meilisearch 镜像**：`getmeili/meilisearch:v1.13.3`
- **数据库**：PostgreSQL 16.4，数据库 `postgres`，schema `linkwarden`
- **数据库 URL**：从 KubeBlocks 连接 Secret 组装，并通过 `?schema=linkwarden` 将 Linkwarden 表与托管数据库对象分开。
- **认证地址**：`NEXTAUTH_URL` 使用 `https://<生成域名>/api/v1/auth`。
- **认证密钥**：由 `defaults.nextauth_secret` 生成，跨 Pod 重启保持不变。
- **搜索密钥**：由 `defaults.meili_master_key` 生成，应用与边车共享。
- **搜索配置**：生产模式、关闭遥测、单索引线程、`512MiB` 索引预算、降低索引内存占用，容器上限 `1024Mi`。
- **应用存储**：`STORAGE_FOLDER=/data/data`，挂载 1Gi 卷。
- **Meilisearch 存储**：`MEILI_DB_PATH=/meili_data/data.ms`，挂载 1Gi 卷。
- **时区**：`Asia/Shanghai`
- **安全上下文**：以 UID 和 GID `1000` 运行，关闭权限提升，移除全部 Linux capabilities，并应用 `RuntimeDefault` seccomp 配置。
- **健康检查**：Linkwarden 使用 `/` HTTP 探针，Meilisearch 使用 `/health`。

**资源配置：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Linkwarden | 400m | 4 | 204Mi | 2048Mi | 1Gi |
| Meilisearch | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| PostgreSQL 等待初始化 | 50m | 500m | 12Mi | 128Mi | - |

最终模板从提交文件重新部署后达到 `2/2 Ready`，两个容器均保持 0 重启。在 63 秒窗口中完成仪表盘、链接、置顶、收藏集、链接详情、标签和搜索共 28 次导航；新增 CFS 节流为 0，Linkwarden 平均 CPU 约 `31m`，内存约 `389Mi`，Meilisearch 内存约 `24Mi`。Pod 重启后，管理员会话、收藏集、两条链接、搜索结果和四种归档格式全部保持。

## 为什么在 Sealos 上部署 Linkwarden？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，为 Linkwarden 提供应用运行、托管数据库、持久化存储、网络和运维能力：

- **一键部署**：用一个模板创建 Linkwarden、Meilisearch、PostgreSQL、凭据、卷、Service、Ingress 和 App 入口。
- **托管 PostgreSQL**：通过 KubeBlocks 运行 PostgreSQL，自动生成凭据并提供持久卷。
- **托管 HTTPS**：通过 TLS 域名发布 Linkwarden，省去反向代理和证书配置。
- **持久化归档**：网页归档、文件、搜索数据和数据库记录可以跨 Pod 重启保留。
- **资源可控**：随着收藏集和归档任务增长，分别调整 CPU、内存和存储。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、事件、资源使用和数据库状态。

## 部署指南

1. 打开 [Linkwarden 模板](https://sealos.io/products/app-store/linkwarden)，点击 **Deploy Now**。
2. 检查生成的应用名称和 HTTPS 域名。模板没有额外必填参数。
3. 等待 2-3 分钟，直到 PostgreSQL 集群、数据库迁移、StatefulSet、Service、Ingress 和 TLS 证书全部就绪。
4. 打开生成的 HTTPS 地址。新部署会进入 `/register`。
5. 使用显示名称、用户名和至少八位密码创建第一个账号。
6. 在 `/login` 登录。第一个注册账号的用户 ID 为 `1`，自动获得管理员权限。
7. 从侧边栏或仪表盘创建收藏集，再用 **New Link** 把网址保存到收藏集。
8. 等待链接卡片出现归档格式图标，打开链接即可查看网页、截图、PDF 和可读视图。

### 首次登录与管理员创建

Linkwarden 通过普通注册页创建第一个管理员。打开 `/register`，填写显示名称、用户名和密码，提交 **Sign Up**。账号创建完成后，在 `/login` 使用同一组用户名和密码登录。第一个账号获得 ID `1`，Linkwarden 将其视为管理员。

模板不预置默认管理员账号，密码会以 bcrypt 哈希保存在 PostgreSQL 中。请在完成注册前把凭据保存到密码管理器。注册入口默认开放；管理员账号建立后，可以在 Canvas 环境配置中加入 `NEXT_PUBLIC_DISABLE_REGISTRATION=true` 来限制公开注册。

### 保存和归档链接

点击 **New Link**，粘贴网址、选择收藏集并提交。Linkwarden 会立即保存书签，并把内容保存任务加入队列。目标站点允许访问时，worker 会抓取完整网页、截图、PDF 和可读正文。

链接卡片上的四个图标分别打开对应的归档格式。网页归档由 Monolith 生成，截图和 PDF 使用 Chromium，可读视图保存正文提取结果和排版设置。搜索会读取 Meilisearch 中已索引的标题和正文。

## 使用 Linkwarden

**Dashboard** 展示链接、收藏集、标签和置顶项目的总数，以及最近链接和置顶链接。**Links** 提供列表和卡片两种视图、筛选、排序、批量操作和导入。**Pinned** 集中展示重要链接。**Collections** 支持收藏集分组、嵌套、分享和协作者访问。**Tags** 用于跨收藏集整理内容。

全局搜索支持普通文本和 `url:`、`tag:`、`pinned:true`、`before:`、`after:` 等操作符。搜索结果会关联数据库记录和归档文件。访问令牌、浏览器扩展配置、导入、公开收藏集、RSS 订阅和账号偏好可以在应用菜单中找到。

## 备份与持久化

PostgreSQL 保存权威的关系数据，包括用户、收藏集、链接、标签、高亮、会话和设置。备份 KubeBlocks 数据库时，请同时备份 `/data/data` 卷。数据库记录与归档文件共同组成完整的书签库：数据库标识每一条内容，`/data/data` 保存对应的网页、截图、PDF 和正文文件。

`/meili_data` 卷保证搜索索引跨重启保留。Meilisearch 属于派生服务，索引丢失后可以由数据库重新建立。请把生成的 `MEILI_MASTER_KEY` 与业务密钥一起保存，确保 worker 能重新连接已有搜索数据库。

## 扩缩容

优先纵向扩容。并发保存任务较多，或用户同时打开多个大型可读页面时，提高 Linkwarden 内存上限。归档任务与仪表盘访问重叠时，提高 CPU 上限。资料库扩大后，同步提高 Meilisearch 内存上限和索引预算。

模板使用单副本 StatefulSet，因为 Linkwarden、Meilisearch 和本地归档存储共享同一个 Pod 与一组 ReadWriteOnce 卷。部署规模扩大后，可以先把 Meilisearch 拆成独立工作负载，再接入共享对象存储，并把 worker 迁移到独立队列型部署，之后增加副本。

## 故障排查

### 首次访问直接打开登录页

PostgreSQL 中已经存在管理员账号，Linkwarden 会把当前实例视为已初始化。请在 `/login` 使用保存的管理员凭据。密码遗失且未配置邮件服务时，可以通过数据库重置密码，或删除卷后重新创建部署。

### Pod 停留在 `Init`，或数据库迁移失败

检查 PostgreSQL Cluster 状态和生成的 `-pg-conn-credential` Secret。`wait-for-postgres` 初始化容器需要可访问的主机和端口。查看 PostgreSQL 日志和 Linkwarden 迁移输出，然后再调整凭据。模板使用专用的 `linkwarden` schema，首次启动会执行全部 105 个迁移。

### Meilisearch 以 `OOMKilled` 退出

Meilisearch 会根据宿主机内存计算默认索引预算，在大规格节点上可能超过较小的容器上限。模板设置 `MEILI_MAX_INDEXING_THREADS=1`、`MEILI_MAX_INDEXING_MEMORY=512MiB` 和 `MEILI_EXPERIMENTAL_REDUCE_INDEXING_MEMORY_USAGE=true`。自定义部署时，请保留 `1024Mi` 容器上限和明确的 `/meili_data/data.ms` 路径。

### worker 报 `ECONNREFUSED 127.0.0.1:7700`

worker 在 Meilisearch 接受请求之前启动了。启动脚本会在拉起 Web 和 worker 之前轮询 `/health`。请确认 Meilisearch 容器正在运行、就绪探针通过，并且两个容器共享同一个 Pod 网络。边车反复重启时，检查搜索数据库路径和卷权限。

### 仪表盘返回 HTTP 502 或 503

Linkwarden 会执行数据库迁移并等待 Meilisearch，之后才启动 Web 服务。首次拉取镜像或迁移量较大时，启动可能需要数分钟。请先查看启动探针、Pod 事件和容器日志中的数据库、卷或搜索错误，再决定是否重启部署。

### 登录跳转到错误域名

`NEXTAUTH_URL` 必须与公开 HTTPS 域名一致，并包含 `/api/v1/auth`。修改应用域名后，请同时检查 Ingress 域名和环境变量。回调地址不一致会导致 NextAuth 会话和登录跳转异常。

### 搜索没有结果

打开链接详情，确认已经生成归档内容。检查 Meilisearch 日志中的索引任务，并查看 worker 日志中的索引错误。worker 会索引链接标题和提取正文，索引任务完成后链接才会出现在搜索结果中。

### 某个归档格式缺失

确认 Pod 可以访问目标网站，并且站点允许浏览器访问。部分站点会阻止自动化访问、要求登录或返回超大页面。目标站点恢复可访问后，在链接菜单中刷新归档格式。正文提取也可能受站点文章结构影响，此时网页、截图和 PDF 仍可正常使用。

### 获取帮助

- [Linkwarden 文档](https://docs.linkwarden.app)
- [Linkwarden GitHub Issues](https://github.com/linkwarden/linkwarden/issues)
- [Linkwarden Discord](https://discord.gg/linkwarden)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Linkwarden 采用 [GNU Affero General Public License v3.0](https://github.com/linkwarden/linkwarden/blob/main/LICENSE.md) 发布。本 Sealos 模板是独立的部署定义，遵循 templates 仓库的许可证。
