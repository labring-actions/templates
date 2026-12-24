# 在 Sealos 上部署和托管 MiStatic

MiStatic 是使用 PocketBase、SvelteKit 和 Go 构建的极简自托管静态站点管理平台。本 Sealos 模板将固定版本 `v2.0.0` 镜像作为单副本 StatefulSet 运行，提供两个 `1Gi` 持久化卷、公网 HTTPS Ingress，以及首次启动所需的 PocketBase 超级管理员输入。

![MiStatic 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mistatic/website-screenshot.webp)

## 关于 MiStatic 托管

模板创建一个加固的单副本 MiStatic StatefulSet、一个主容器、`openebs-backup` 上的两个 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。基于 Alpine 的镜像内嵌 Go 二进制、PocketBase 和静态 SvelteKit 控制台，监听 `8090` 端口，并将 PocketBase 数据保存在 `/pb/pb_data`、将解压后的静态站点保存在 `/sites`。部署无需外部数据库、缓存、消息队列或对象存储服务。

必填输入 `superuser_email` 与 `superuser_password` 会在首次数据库迁移时创建首个 PocketBase `_superusers` 记录。MiStatic 控制台使用独立的 PocketBase `users` 集合，每个应用的账号都必须选择 `Admin` 或 `Reader` 角色。因此首次引导流程依次为：通过部署输入生成 PocketBase 超级管理员，在 `/_/` 的 PocketBase 管理界面创建首个 `Admin` 应用账号，然后使用该应用账号在 `/login` 登录 MiStatic。

2026-12-19 的 Sealos 线上验证确认了 PocketBase 超级管理员登录、`Admin` 与 `Reader` 账号创建、MiStatic 登录、站点创建、zip 与多文件部署、不可变版本激活与回滚、文件清单浏览、zip 下载与内容一致性、SPA 回退、缺失页面 `404`、请求日志记录、私有站点 SSO 跳转与回跳，以及 Pod 替换后用户、站点、部署和文件仍然保留。最终 `50m / 12Mi` 请求与 `500m / 128Mi` 上限配置约 15 秒达到 Ready，内存峰值 `13.88Mi`，采样窗口内零 OOM 终止、零重启和零 CFS 限流周期。

## 常见使用场景

- **演示与预览托管**：直接发布 HTML、CSS、JavaScript、静态资源和完整站点包，无需为每个项目单独构建或维护 NGINX、Caddy 配置。
- **AI 生成站点与概念验证**：将生成的 `index.html` 或 zip 压缩包上传到持久化站点，使用稳定的 HTTPS 路径共享与迭代。
- **私有客户门户与文档**：使用内置 SSO 流程保护站点，并向协作者、客户或评审人员分发只读 `Reader` 账号。
- **不可变发布与即时回滚**：将每次上传保存为不可变版本，比较文件清单、下载历史压缩包，并在控制台中重新激活已验证版本。
- **小型多站点管理**：通过一个 PocketBase 控制台管理多个静态站点，并按站点启用请求日志进行流量核验与排障。

## MiStatic 托管依赖

- 可调度一个单副本 StatefulSet 的 Sealos 工作区，已验证请求规格为 `50m` CPU 与 `12Mi` 内存，上限为 `500m` CPU 与 `128Mi` 内存。
- `openebs-backup` 上的两个 `1Gi` ReadWriteOnce 卷：一个挂载到 `/pb/pb_data`，保存 PocketBase 数据库、设置、认证记录和部署归档；另一个挂载到 `/sites`，保存解压后的部署文件。
- 必填部署输入 `superuser_email`（有效邮箱地址）与 `superuser_password`（至少 8 个字符），仅在首次迁移时创建初始 PocketBase 超级管理员。
- 带托管 TLS 的公网 HTTPS 主机名。模板 Ingress 允许最大 `32m` 请求体，配置 64k 请求头与代理缓冲区，使用 HTTP/1.1 代理与 300 秒读写超时，并为 JavaScript、CSS、GIF、JPEG 和 PNG 资源设置 30 天缓存。
- 支持 JavaScript 的现代浏览器。MiStatic 控制台是静态 SvelteKit 应用，通过 `/api/` 调用 PocketBase REST 接口。
- 运维方管理的 `/pb/pb_data` 与 `/sites` 双卷备份。SQLite 数据库、部署元数据、归档文件和解压后的站点文件组成一个完整恢复单元。
- 需要 PocketBase 密码重置或验证邮件时，在自定义部署中接入真实 SMTP 服务。模板为满足上游设置迁移校验配置了回环占位 SMTP 参数，这些占位值不提供邮件发送能力。

### 部署依赖

- [MiStatic GitHub 仓库](https://github.com/VictorioBerra/mistatic) - 源码、问题追踪、发布历史与项目介绍。
- [MiStatic v2.0.0 发布页](https://github.com/VictorioBerra/mistatic/releases/tag/v2.0.0) - 与固定容器镜像对应的版本发布。
- [官方 Docker 部署指南](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/README.md#docker-deployment) - `v2.0.0` 的 Docker CLI、Compose、`APP_DOMAIN`、可选 `ROOT_DOMAIN` 与卷说明。
- [官方 Dockerfile](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/Dockerfile) - 多阶段 Node.js、Go 与 Alpine 镜像构建定义。
- [MiStatic Docker Hub 镜像](https://hub.docker.com/r/torydocker12784/mistatic) - 本模板引用的已发布镜像。
- [PocketBase 文档](https://pocketbase.io/docs/) - MiStatic 使用的集合、API 规则、认证、设置与文件系统说明。
- [MiStatic GitHub 问题追踪](https://github.com/VictorioBerra/mistatic/issues) - 上游缺陷报告与支持入口。

## 实现细节

**架构组件：**

- **Template CR（`Template/mistatic`）**：声明 `MiStatic` 标题、GitHub 仓库与项目 URL、中英文描述、SVG 图标、网站截图、README 链接、`tool` 与 `dev-ops` 分类、生成的 `app_name` 与 `app_host` 默认值，以及必填输入 `superuser_email` 和 `superuser_password`。
- **StatefulSet（`${{ defaults.app_name }}`）**：以 `revisionHistoryLimit: 1` 运行一个固定副本，`serviceName` 与生成名称一致，Launchpad 最小和最大副本注解均固定为 `1`。Pod 禁用 ServiceAccount Token 自动挂载，设置 `terminationGracePeriodSeconds: 30`，使用 `RuntimeDefault` seccomp，以 UID/GID `65532:65532`、`fsGroup: 65532` 和 `fsGroupChangePolicy: OnRootMismatch` 运行，移除全部 Linux capabilities 并禁止提权。
- **MiStatic 主容器（`${{ defaults.app_name }}`）**：使用 `imagePullPolicy: IfNotPresent` 运行 `docker.io/torydocker12784/mistatic:2.0.0@sha256:4615bad96187a2a0b7d9990df8d7f3a0da16b8bc68496e8620233ecc9a87c52c`。Go 二进制内嵌 PocketBase 与编译后的 SvelteKit 3 控制台，通过名为 `http` 的 `8090/tcp` 端口提供管理界面和静态站点，并在首次启动时执行内置 `pb_migrations` 目录中的迁移。
- **PocketBase 数据卷（`vn-pbvn-pbvn-data`）**：`volumeClaimTemplates` 在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，挂载到 `/pb/pb_data`，运行时创建 PVC `vn-pbvn-pbvn-data-<app_name>-0`。该卷保存 PocketBase SQLite 数据库、设置、超级管理员、应用用户、站点、部署、自定义域名、请求日志与上传的部署归档。
- **站点卷（`vn-sites`）**：第二个 `volumeClaimTemplates` 条目在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce，挂载到 `/sites`，创建 PVC `vn-sites-<app_name>-0`。每次部署会把不可变静态文件解压到 `/sites/<site-id>/<deployment-id>/`，路由器从该目录树提供文件。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 通过名为 `http` 的 `80/tcp` 端口转发到容器 `8090/tcp` 监听端口，并带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：使用托管通配 TLS Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 跳转、`32m` 请求体上限、64k 请求头与代理缓冲区、HTTP/1.1 后端代理、300 秒读写超时，以及常见静态资源扩展名的 30 天缓存规则。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：名为 `MiStatic` 的 `link` App 可从 Launchpad、Sealos Desktop 和 Canvas 打开生成的公网 HTTPS 地址。
- **运行时资源清单**：一个 Template CR、一个包含主容器的 StatefulSet、两个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。模板不创建初始化容器、边车、Job、ConfigMap、Secret、外部数据库、缓存或对象存储桶。

**配置：**

- **镜像与监听端口**：`docker.io/torydocker12784/mistatic:2.0.0@sha256:4615bad96187a2a0b7d9990df8d7f3a0da16b8bc68496e8620233ecc9a87c52c`，`imagePullPolicy: IfNotPresent`。入口运行 `/app/mistatic serve --http=0.0.0.0:8090 --dir=/pb/pb_data`，绑定容器 `8090` 端口；Service 将 `80` 端口映射到名为 `http` 的目标端口。
- **公网主机与路由变量**：`APP_DOMAIN` 接收 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，`SSO_DASHBOARD_URL` 接收 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。Ingress 主机与 App URL 使用同一生成主机。默认值为应用名和主机标签同时生成 `mistatic-${{ random(8) }}`。
- **构建时界面主机**：已发布镜像在构建时固化了 `PUBLIC_APP_DOMAIN=app.mistatic.local` 与 `PUBLIC_ROOT_DOMAIN=mistatic.local`。因此页头 **Admin UI** 链接和控制台默认 **Visit Site** 链接会显示本地开发主机名。请直接使用公网路径 `https://<app_host>.<Sealos 域名>/_/` 访问 PocketBase，并使用 `https://<app_host>.<Sealos 域名>/site/<subdomain>/` 访问静态站点。
- **初始超级管理员**：必填输入 `superuser_email` 和 `superuser_password` 分别映射到 `POCKETBASE_SUPERUSER_EMAIL` 与 `POCKETBASE_SUPERUSER_PASSWORD`。首次数据库迁移时，内置设置迁移会用该邮箱和密码创建 `_superusers` 记录。之后修改部署输入不会覆盖已保存的超级管理员。
- **应用角色**：PocketBase `users` 认证集合要求 `role` 字段取值为 `Admin` 或 `Reader`。`Admin` 账号可在 `/login` 登录，管理站点、上传部署、查看日志并访问私有站点。`Reader` 账号只能通过私有站点 SSO 跳转流程认证，并获得只读站点访问。
- **PocketBase 元数据与 SMTP**：模板设置 `POCKETBASE_META_APP_NAME=MiStatic`、`POCKETBASE_META_SENDER_NAME=MiStatic`、`POCKETBASE_META_SENDER_EMAIL=noreply@<app_host>.<Sealos 域名>` 与 `POCKETBASE_META_APP_URL=https://<app_host>.<Sealos 域名>`。PocketBase `0.43.3` 将 URL 保存在 `meta.appURL`，上游迁移写入的是 `meta.appUrl`，因此管理界面设置中可能继续显示 `http://localhost:8090`；MiStatic 路由使用 `APP_DOMAIN` 与 `SSO_DASHBOARD_URL`。`POCKETBASE_SMTP_HOST=127.0.0.1`、`POCKETBASE_SMTP_PORT=25` 与 `POCKETBASE_SMTP_TLS=false` 用于满足无条件的 SMTP 设置校验，该回环占位值不发送邮件。
- **时区与限流**：`TZ=UTC` 设置容器时区。模板未设置 `POCKETBASE_RATE_LIMITS_ENABLED`，因此 PocketBase 限流保持启用。迁移还将 `trustedProxy.headers` 设置为 `["CF-Connecting-IP"]`。
- **健康探针**：启动探针每 `5` 秒调用 `GET /api/health`，超时 `3` 秒，失败阈值 `30`；就绪探针每 `10` 秒调用同一路径，超时 `3` 秒，阈值 `3`；存活探针每 `20` 秒调用，超时 `5` 秒，阈值 `3`。健康响应为 HTTP `200` 与 `{"message":"API is healthy.","code":200,"data":{}}`。
- **运行时安全与权限**：Pod 以 UID/GID `65532:65532`、`fsGroup: 65532` 非 root 运行，使用 `RuntimeDefault` seccomp，禁止提权，移除全部 capabilities，并禁用 ServiceAccount Token 自动挂载。`fsGroupChangePolicy: OnRootMismatch` 让两个挂载卷对应用进程可写。
- **Ingress 行为**：根路径 Ingress 启用 TLS 跳转，允许最大 `32m` 请求体，设置 `client_header_buffer_size 64k` 与 `large_client_header_buffers 4 128k`，使用 64k 代理缓冲区，并将读写超时设置为 300 秒。JavaScript、CSS、GIF、JPEG 和 PNG 静态响应带 30 天公共缓存策略。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| MiStatic 主容器 | 50m | 500m | 12Mi | 128Mi | `openebs-backup` 上的两个 `1Gi` ReadWriteOnce 卷，挂载到 `/pb/pb_data` 与 `/sites` |

2026-12-19 的线上调优部署了最终 `50m / 12Mi` 请求与 `500m / 128Mi` 上限配置，并在 81 秒窗口内采集 48 次 Pod 状态与 44 次有效 cgroup 指标。冷启动约 15 秒达到 Ready。启动阶段 CPU 峰值 `67.57m`；Ready 后 CPU 峰值 `31.01m`，平均 `18.79m`。内存峰值为 `14,553,088` 字节（`13.88Mi`）。采样窗口记录 `135` 个 CFS 周期、`0` 个限流周期（`0%`）、零 OOM 终止、零重启、零就绪抖动，Pod 日志仅包含预期的缺少 `.env` 提示和随后监听 `8090` 端口的启动信息。

## 为什么在 Sealos 上部署 MiStatic？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为自托管静态站点发布整合计算、存储、网络与运维能力：

- **一键部署**：在 [Sealos](https://sealos.io) 上通过一个模板创建 StatefulSet、两个持久化卷、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础**：在 Canvas 中检查 StatefulSet、Pod、PVC、日志、事件、Service 与 Ingress，同时将 MiStatic 隔离在单个非 root Pod 中。
- **持久化存储**：将 PocketBase 记录、部署归档与解压后的静态站点保存在独立卷上，Pod 替换后继续可用。
- **自动公网 HTTPS**：获得托管 TLS 主机名、HTTPS 跳转、32 MiB 上传额度和长连接代理超时，无需自行运维独立 Web 服务器或证书栈。
- **按量付费规格**：从实测的 `50m / 12Mi` 请求和已验证的 `500m / 128Mi` 上限起步，并随站点数量和部署归档增长调整 CPU、内存或存储。
- **Canvas、AI 对话与资源卡片**：在 Sealos 桌面中查看资源压力、检查日志，并交互式调整 CPU、内存或存储。
- **开源基础**：运行 MIT 许可的 MiStatic `v2.0.0` 镜像，并将 PocketBase 存储纳入自己的备份与保留策略。

## 部署指南

1. 打开 [MiStatic 模板](https://sealos.io/products/app-store/mistatic) 并点击 **Deploy Now（立即部署）**。
2. 输入有效邮箱地址作为 `superuser_email`，并输入至少 8 个字符的 `superuser_password`。确认生成的应用名与公网主机后提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 MiStatic StatefulSet、Pod、两个 PVC、Service、Ingress 与 App 入口。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零，确认 `vn-pbvn-pbvn-data-<app-name>-0` 与 `vn-sites-<app-name>-0` 均为 `Bound`，并确认 `/api/health` 返回 HTTP `200`。
5. 打开 `https://<app-host>.<Sealos 域名>/_/`，使用第 2 步的 `superuser_email` 与 `superuser_password` 登录。在 `users` 集合中创建首个应用账号，填写有效邮箱、密码，并将 `role` 设为 `Admin`。
6. 打开 `https://<app-host>.<Sealos 域名>/login`，使用该 `Admin` 应用账号登录。创建包含名称与子域名的站点，然后上传 `index.html`、文件夹或 zip 压缩包。
7. 打开 `https://<app-host>.<Sealos 域名>/site/<subdomain>/`，确认部署内容加载成功。激活旧部署验证回滚，打开部署文件清单，下载部署 zip 并核对归档内容。
8. 可选：创建第二个 `role` 为 `Reader` 的 `users` 记录，为站点启用私有模式，然后打开其 `/site/<subdomain>/` URL，确认 SSO 跳转、登录与回跳流程。
9. 替换 Pod，确认用户、站点、部署历史与静态文件仍然存在。正式使用前删除 QA 记录，并为两个 PVC 配置备份。

## 登录与首次引导

公网入口分别为 `https://<app-host>.<Sealos 域名>/_/`（PocketBase 管理界面）与 `https://<app-host>.<Sealos 域名>/login`（MiStatic 控制台）。应用不提供预置账号或默认密码。

1. 首次启动时，PocketBase 执行内置迁移。迁移使用 `superuser_email` 和 `superuser_password` 创建初始 `_superusers` 记录，建立集合与索引，安装应用角色并准备设置。
2. 打开 `https://<app-host>.<Sealos 域名>/_/`，使用部署时填写的超级管理员凭据登录。请直接访问该 URL，因为控制台内置的 **Admin UI** 链接指向镜像构建时固化的本地主机名。
3. 打开 `users` 集合，创建包含邮箱、密码和 `role: Admin` 的应用账号。该账号与 `_superusers` 分离，是访问 MiStatic 控制台所必需的账号。
4. 打开 `https://<app-host>.<Sealos 域名>/login`，使用该 `Admin` 账号登录。登录成功会打开 `/` 的站点列表。
5. 如需只读访问私有站点，创建 `role: Reader` 的 `users` 记录。`Reader` 账号不能直接从 `/login` 登录；请打开私有站点 `/site/<subdomain>/`，按跳转进入 `/sso` 与登录表单，认证后回调会写入 `mistatic_auth` Cookie 并返回原始站点路径。
6. MiStatic 不提供公开注册路由和内置自助找回密码流程。PocketBase 超级管理员可在 `/_/` 的 `users` 集合中重置任意账号密码；`Admin` 账号可通过 PocketBase 集合 API 或管理界面执行相同操作。仅当需要基于邮件的 PocketBase 流程时，才需配置真实 SMTP。
7. `superuser_email` 与 `superuser_password` 仅在首次迁移时写入超级管理员。数据库已存在后修改部署输入不会更改已保存的超级管理员；请在 `/_/` 中管理密码。
8. 私有站点 SSO 使用的 `mistatic_auth` Cookie 为 `HttpOnly`，HTTPS 下带 `Secure`，并设置 `SameSite=None`。请始终使用生成的 HTTPS 主机名。PocketBase 认证端点保持启用限流。

## 使用 MiStatic

### 站点与控制台

在 `/login` 登录后，控制台列出每个站点的子域名、公开或私有模式、当前部署与管理入口。点击 **New Site** 可设置站点名称、至少两个字符的子域名、初始隐私模式、SPA 回退和请求日志。子域名会被规范化为小写字母、数字和连字符，并拒绝与现有站点或自定义域名冲突。

打开站点的 **Manage** 可修改公开/私有状态、SPA 回退、请求日志开关、部署列表和自定义域名记录。共享公网 URL 请使用 `https://<app-host>.<Sealos 域名>/site/<subdomain>/`。服务端 `ROOT_DOMAIN` 在本模板中采用上游默认值 `mistatic.local`，因此控制台中的 `<subdomain>.mistatic.local` 链接属于本地开发默认值；经 Sealos 主机名验证可用的路由为 `/site/<subdomain>/`。

### 部署与回滚

可以上传单个 `index.html`、带可选相对路径的多个文件、文件夹选择或单个 `.zip` 压缩包。部署端点会把每个版本保存为不可变记录，将文件解压到 `/sites/<site-id>/<deployment-id>/`，在 PocketBase 存储中保存归档 zip，并更新站点的 `active_deployment`。历史部署始终可用于重新激活、查看清单和下载 zip。

- **激活与回滚**：在任一历史部署上选择 **Activate** 即可上线该版本，无需重新上传文件。
- **查看清单**：打开部署，通过 `/api/mistatic/deploy/<site-id>/<deployment-id>/files` 列出每个解压路径、目录标记和文件大小。
- **下载归档**：使用 **Download Zip** 从 `/api/mistatic/deploy/<site-id>/<deployment-id>/download` 流式下载已保存的归档文件。
- **删除部署**：通过记录钩子清除对应 `/sites` 目录；删除前先激活已知正常版本可避免断链。
- **上传上限**：容器内部署归档字段允许最大 500 MB，模板 Ingress 设置 `proxy-body-size: 32m`，因此通过公网入口的有效上传上限为 32 MiB；如需更大文件，请在自定义部署中提高 Ingress 上限。

### 公开与私有站点

站点默认公开提供。启用 SPA 回退后，请求缺失文件会返回站点的索引文档（默认 `index.html`），用于支持客户端路由。关闭 SPA 回退时，缺失路径返回 HTTP `404`。

私有站点要求有效的 `mistatic_auth` Cookie，并校验其对应 `users` 账号的角色为 `Admin` 或 `Reader`。匿名访问私有 `/site/<subdomain>/...` 路径时会跳转到 `/sso`，在 `/login` 认证后将会话 Token 提交到 `/xapi/sso-callback`，写入 SSO Cookie 并返回最初请求的路径。

### 请求日志与健康检查

为站点启用 **Enable request logging** 后，每次请求会写入 `request_logs` 集合。记录包含 HTTP 方法、请求路径、毫秒耗时、User-Agent，以及按 `CF-Connecting-IP`、首个 `X-Forwarded-For`、`X-Real-IP` 或远端地址顺序解析的客户端 IP。无需日志时可关闭该开关以减少额外数据库写入。

公开健康检查端点返回 HTTP `200`：

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

预期响应：

```json
{"message":"API is healthy.","code":200,"data":{}}
```

`/api/mistatic/deploy/...` 下的部署端点要求已认证的 `Admin` 应用账号，并校验站点所有权。PocketBase 集合端点继续通过 `/api/collections/...` 提供浏览器客户端与管理访问。

## 存储与持久化

MiStatic 在 `openebs-backup` 上使用两个独立的 `1Gi` ReadWriteOnce 卷保存持久状态：

- **PocketBase 数据（`vn-pbvn-pbvn-data`，`/pb/pb_data`）**：保存 PocketBase SQLite 数据库、设置、`_superusers`、应用 `users`、`sites`、`deployments`、`custom_domains`、`request_logs` 与上传的部署归档。
- **解压后的站点（`vn-sites`，`/sites`）**：保存静态路由器提供的不可变部署目录树。删除站点或部署会移除对应的 `/sites/<site-id>/...` 目录，历史版本在删除前保留在磁盘上。

两个卷都使用 `ReadWriteOnce` 访问模式，在 StatefulSet 删除并重建 Pod 后保持绑定。Pod 以 UID/GID `65532`、`fsGroup: 65532` 写入，两个目录使用匹配的卷权限语义。使用相同应用名重建 StatefulSet 会复用卷模板；修改应用名会从全新的空卷启动。

请在一个一致时间点同时备份两个卷。仅恢复 `/pb/pb_data` 会缺失已解压的静态文件，仅恢复 `/sites` 会缺失数据库元数据和用户。删除任一 PVC 会永久清除该部分应用状态。请监控 PVC 使用量，在 `1Gi` 接近写满时清理旧部署；若 StorageClass 支持扩容则扩大卷声明，否则在维护窗口停止写入并迁移到更大卷。

## 扩缩容

模板通过 `spec.replicas: 1`、匹配的 `serviceName` 以及固定为 `1` 的 Launchpad 最小和最大副本注解将 StatefulSet 保持为单副本。MiStatic 使用内嵌 SQLite 与两个 ReadWriteOnce 卷，路由器从本地磁盘读取解压文件。多 Pod 水平扩展需要共享的 SQLite 兼容数据库存储、ReadWriteMany 或共享静态文件以及会话协调。需要更多容量或隔离站点组合时，请使用不同的 `app_name` 与 `app_host` 部署独立 MiStatic 实例。模板不包含 HorizontalPodAutoscaler。

纵向调优可通过 Canvas 资源卡片或 `kubectl set resources statefulset/<app-name>` 调整 StatefulSet。从已验证的 `50m` CPU / `12Mi` 内存请求和 `500m` CPU / `128Mi` 内存上限起步。每次只提升一个资源档位，然后重新执行站点登录、部署上传、回滚、私有站点 SSO、zip 下载、Pod 替换、日志检查、OOM/重启检查以及至少 60 秒稳定性采样。StatefulSet 控制器应用资源变更时会重启 Pod。

存储随站点历史、保留的部署归档和请求日志增长。请删除不再使用的部署或站点；若 StorageClass 支持卷扩展，可分别扩展两个 `1Gi` PVC。删除历史数据前先归档导出并执行数据库备份。

## 故障排查

### Pod 一直 Pending 或 PVC 未绑定

确认集群在 `openebs-backup` 上至少可用 `2Gi` 存储，且工作区配额允许两个 `1Gi` 卷声明。检查 StatefulSet、Pod 事件和两个 PVC：

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
```

`vn-pbvn-pbvn-data-<app-name>-0` 或 `vn-sites-<app-name>-0` 未处于 `Bound` 会阻止 Pod 启动。修复 StorageClass 或配额问题后，等待 StatefulSet 重新创建 Pod。

### 首次登录失败或 `/_/` 打开本地主机

请直接访问公网路径 `https://<app-host>.<Sealos 域名>/_/` 并输入 `superuser_email` 与 `superuser_password`。控制台中的 **Admin UI** 链接使用镜像构建时固化的 `app.mistatic.local` 主机，无法访问 Sealos 部署。若超级管理员登录失败，请核对首次安装时的部署输入，因为后续修改不会更新已有的 `_superusers` 记录。超级管理员或 `Admin` 可在 `/_/` 中创建或重置 `users` 记录。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

日志中的 `No .env file found (expected in prod)` 属于预期提示，因为容器使用环境变量。确认日志同时包含 `Server started at http://0.0.0.0:8090`。

### MiStatic 控制台返回 `/login` 或提示凭据无效

MiStatic 控制台针对 `users` 集合认证，其邮箱和密码独立于 `_superusers`。确认存在对应的 `users` 记录，其 `role` 精确为 `Admin` 或 `Reader`，且密码符合 PocketBase 最低要求。`Reader` 账号只能通过私有站点 `/sso` 跳转认证。清除该主机的旧浏览器存储，然后在 `/login` 重新登录。

### 公网站点返回 `404` 或默认站点链接失效

确认站点存在当前部署，并打开已验证路径 `https://<app-host>.<Sealos 域名>/site/<subdomain>/`。控制台默认 `Visit Site` 链接使用构建时固化的 `mistatic.local` 根域名，请使用其旁显示的 `/site/<subdomain>/` 链接。确认部署状态为 `success`，且目标版本处于激活状态。

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> exec <app-name>-0 -- sh -lc 'find /sites -maxdepth 3 -type f | head -30'
```

若单页应用的客户端路由返回 `404`，请在站点上启用 `spa_fallback`。若 Pod 替换后文件缺失，请确认 `vn-sites-<app-name>-0` 仍为 `Bound`，且未在更换应用名后重新创建。

### 部署上传返回 `413` 或解压失败

Ingress 将请求体限制为 `32m`。请将 zip 或文件集合缩减到该上限以内，或在自定义部署中提高 `nginx.ingress.kubernetes.io/proxy-body-size`。确认上传内容为有效 zip 或不含路径穿越条目的文件集合，并确认两个 PVC 仍有剩余空间。查看 Pod 日志中的 `Failed to` 信息。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'deploy|upload|zip|artifact|error'
```

### 私有站点 SSO 循环或 Reader 无法登录

请直接打开私有站点 URL `/site/<subdomain>/`，避免直接从 `/login` 登录。跳转链通过 `/sso` 与 `/login` 保留原始返回路径，`Reader` 账号依赖该重定向参数。确认 `APP_DOMAIN` 与 `SSO_DASHBOARD_URL` 与公网 HTTPS 主机一致，并确认 `mistatic_auth` 在 HTTPS 下保存为安全 Cookie。

### 邮件发送或 PocketBase 设置显示不完整

模板为满足上游设置迁移配置了回环 SMTP 占位值（`127.0.0.1:25`，关闭 TLS）。Pod 内没有邮件服务器，这些值无法发送密码重置或验证邮件。请在 PocketBase `/_/` 或自定义部署中配置真实 SMTP 凭据。另外，PocketBase `0.43.3` 的 `meta.appURL` 可能显示 `http://localhost:8090`，原因是上游迁移写入 `meta.appUrl`；MiStatic 路由使用 `APP_DOMAIN` 与 `SSO_DASHBOARD_URL`，不受该显示差异影响。

### Pod 重启或 SQLite 写入失败

保持 `replicas: 1`，并确保 `serviceName` 与 StatefulSet 名称一致。确认两个 PVC 均为 `Bound`，Pod 使用 UID/GID `65532` 与 `fsGroup: 65532`，且没有第二个工作负载写入相同卷。检查 Pod 状态、上一次日志和卷事件。

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --previous
```

### 获取帮助

- [MiStatic Docker 部署指南](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/README.md#docker-deployment)
- [PocketBase 文档](https://pocketbase.io/docs/)
- [MiStatic GitHub 问题追踪](https://github.com/VictorioBerra/mistatic/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

MiStatic 采用 [MIT License](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/LICENSE)，版权归 Victorio Berra（2026）所有。上游仓库与 GitHub 元数据均声明 `MIT`。本 Sealos 模板遵循 `labring-actions/templates` 仓库许可证。
