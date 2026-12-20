# 在 Sealos 上部署和托管 MiroTalk WEB

MiroTalk WEB 是一个可自托管的 WebRTC 会议室调度与控制平面，提供用户账户、会议室管理、控制台、可用时间日历、公开预约页面、邀请以及完整的 REST API。

![MiroTalk WEB 官方官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mirotalkwebrtc/website-screenshot.webp)

## 关于 MiroTalk WEB 托管

此 Sealos 模板将固定摘要的 `mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` 镜像（上游版本 `1.9.70`）部署为一个加固的单副本 Deployment。模板同时创建一个带 `1Gi` 持久化卷的 KubeBlocks MongoDB `8.0.4` Cluster、挂载 `/src/backend/config.js` 的 ConfigMap、ClusterIP Service、TLS Ingress 与 Sealos App 入口。MongoDB 保存用户账户、会议室、预约与运行配置，因此替换应用 Pod 后，已注册管理员与会议数据仍会保留。

MiroTalk WEB 是 MiroTalk 套件的 Web 控制平面。默认 `backend/config.js` 会把会议操作指向公开的 MiroTalk P2P、SFU、C2C、BRO、CME 与 RND 端点。若要让媒体流量完全留在自有基础设施中，需要另行部署这些 MiroTalk 媒体服务，并在挂载的 ConfigMap 中修改对应 URL。2026-12-21 的线上验证覆盖了管理员注册、登录、会议室创建与编辑、页面刷新后的持久化、控制台统计、Swagger API 文档、未认证访问处理与干净的 Pod 日志。

## 常见使用场景

- **自托管会议调度**：为团队提供统一的私有控制台，用于创建、编辑和分享视频会议室。
- **账户与会议室管理**：在受控工作区内管理用户注册、管理员权限、会议室归属与会议记录。
- **公开预约与可用时间工作流**：发布预约页面与会议类型，让外部访客选择可用时间并接收确认信息。
- **品牌化内部协作入口**：通过一个组织专属 HTTPS 地址，启动选定的 MiroTalk 会议服务。
- **小团队视频 SaaS 基础**：从轻量 MongoDB 支撑的自托管控制平面起步，再按需连接自托管 P2P、SFU、直播或通话服务。
- **API 驱动自动化**：通过文档化 REST API 集成用户认证、会议室可用性查询、房间查询与控制台统计。

## MiroTalk WEB 托管依赖

- 一个可容纳单应用 Deployment、单副本 KubeBlocks MongoDB `8.0.4` 与单个 `1Gi` ReadWriteOnce MongoDB 卷的 Sealos 命名空间。
- 一个自动生成的公网 HTTPS 主机名并启用 TLS 终止。模板通过同一个根路径 Ingress 路由全部浏览器与 API 路径。
- 部署时提供的管理员邮箱、用户名与强密码。这些值决定首个使用相同凭据注册的账户所获得的管理员权限。
- `openebs-backup` 上的一个 `1Gi` ReadWriteOnce MongoDB 卷。该卷应与手动修改后的应用配置一起备份。
- MongoDB `8.0.4` 的资源配置为请求 `50m / 51Mi`、上限 `500m / 512Mi`。应用初始配置为请求 `400m / 12Mi`、上限 `4 / 128Mi`。
- 仅在启用可选外部 MiroTalk 会议端点、SMTP 密码找回、OIDC、Stripe、短信或其他集成时需要出站 HTTPS。核心账户、会议室与调度功能均在集群内运行。
- 若希望全部会议媒体流量都位于自有基础设施中，还需要可选部署 MiroTalk P2P、SFU、C2C、BRO、CME 或 RND。
- 若需要忘记密码邮件与服务端会议室邀请，还需要可选 SMTP 凭据。模板本身未包含 SMTP 提供商。

### 部署依赖

- [MiroTalk WEB 官方网站](https://webrtc.mirotalk.com) — 托管产品与调度平台介绍。
- [MiroTalk WEB 官方文档](https://docs.mirotalk.com/mirotalk-web/) — 产品功能、配置与部署指南。
- [官方自托管指南](https://docs.mirotalk.com/mirotalk-web/self-hosting/) — 官方支持的 Node.js 与 Docker 部署流程。
- [MiroTalk WEB GitHub 仓库](https://github.com/miroslavpejic85/mirotalkwebrtc) — 源码、议题与发布历史。
- [提交 `d8b2244c` 的上游 README](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/README.md) — 版本 `1.9.70` 的功能与配置参考。
- [官方 Docker Compose 模板](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/docker-compose.template.yml) — 上游应用与 MongoDB 服务定义。
- [官方环境变量模板](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/.env.template) — 认证、SMTP、OIDC、Stripe、日历同步与日志变量。
- [官方前端配置模板](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/backend/config.template.js) — MiroTalk 服务端点与界面开关。
- [MiroTalk WEB REST API 文档](https://docs.mirotalk.com/mirotalk-web/api/) — 认证、会议室与集成 API 参考。
- [Docker Hub 官方镜像](https://hub.docker.com/r/mirotalk/webrtc) — 已发布的 `mirotalk/webrtc` 镜像。
- [MiroTalk WEB 许可证](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/LICENSE) — GNU Affero 通用公共许可证第 3 版。

## 实现细节

**架构组件：**

- **Template CR（`Template/mirotalkwebrtc`）**：声明 `MiroTalk WEB` 标题、官网 `https://webrtc.mirotalk.com`、GitHub 仓库、作者 `miroslavpejic85`、中英文描述、Logo、截图、双语 README 链接与 `tool` 分类。模板自动生成唯一的 `app_name` 与 `app_host`（`mirotalkwebrtc-${{ random(8) }}`），以及 64 字符的 `jwt_key` 与 `api_secret_key` 默认值。
- **MongoDB RBAC（`${{ defaults.app_name }}-mongo`）**：创建一个命名空间级 ServiceAccount、Role 与 RoleBinding，并带有 KubeBlocks 要求的 `sealos-db-provider-cr`、`app.kubernetes.io/instance` 与 `app.kubernetes.io/managed-by` 标签。
- **KubeBlocks MongoDB Cluster（`${{ defaults.app_name }}-mongo`）**：声明使用 `componentDef: mongodb` 与版本 `8.0.4` 的 `apps.kubeblocks.io/v1alpha1` Cluster，运行一个 `mongodb` 副本，启用优先 Pod 反亲和、`SharedNode` 租户策略、`terminationPolicy: Delete`，并在 `openebs-backup` 上声明一个 `1Gi` ReadWriteOnce `data` 卷。
- **应用 ConfigMap（`${{ defaults.app_name }}`）**：在路径派生键 `vn-srcvn-backendvn-configvn-js` 中保存完整的 `backend/config.js` 文件。该文件配置公网源地址、MiroTalk P2P/SFU/C2C/BRO/CME/RND 链接、英文界面默认值、禁用分析、禁用 SaaS 模式、默认禁用服务端邮件以及运维方法律元数据。
- **应用 Deployment（`${{ defaults.app_name }}`）**：以 UID/GID `1000:1000` 加固运行一个 `mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` 副本，配置 `fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`seccompProfile: RuntimeDefault`、`automountServiceAccountToken: false`、`allowPrivilegeEscalation: false`、丢弃全部 Linux Capability 以及 `revisionHistoryLimit: 1`。名为 `${{ defaults.app_name }}` 的主容器监听命名端口 `http`（`9000`）。
- **MongoDB 就绪初始化容器（`wait-for-mongodb`）**：以非 root 且无额外权限的 `busybox:1.36.1` 容器运行，在 Node.js 启动前等待 `${{ defaults.app_name }}-mongo-mongodb.${{ SEALOS_NAMESPACE }}.svc.cluster.local` 的 TCP `27017` 端口可连接。
- **MongoDB 持久化卷（`data-${{ defaults.app_name }}-mongo-mongodb-0`）**：`openebs-backup` 上的 `1Gi` ReadWriteOnce KubeBlocks 卷，用于保存 MongoDB 数据库，包括 MiroTalk 用户账户、会议室、预约与运行配置。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露端口 `80`，转发到 Deployment 的命名端口 `http`（`9000`），供 Ingress 与集群内调用使用。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 的 `/` 前缀转发到应用 Service，强制 HTTP 跳转 HTTPS，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，允许 `32m` 请求体，设置 64k 缓冲区、300 秒代理读写超时，并对静态资源添加 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个名称为 `MiroTalk WEB`、类型为 `link`、`displayType: normal` 的 App，使用生成的 HTTPS URL 与模板 Logo，使应用出现在 Launchpad、Desktop 与 Canvas。
- **运行时清单**：包含一个 Template、一个 ServiceAccount、一个 Role、一个 RoleBinding、一个 KubeBlocks MongoDB Cluster、一个 ConfigMap、一个带一个初始化容器与一个应用容器的 Deployment、一个 `1Gi` MongoDB 卷、一个 Service、一个 Ingress 与一个 App 入口。

**配置：**

- **固定应用镜像**：`mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` 对应上游版本 `1.9.70`。容器设置 `NODE_ENV=production`、`SERVER_HOST=0.0.0.0`、`SERVER_PORT=9000` 与 `NODE_OPTIONS=--max-http-header-size=65536`。
- **生成名称与公网 URL**：`app_name` 与 `app_host` 的默认值为 `mirotalkwebrtc-${{ random(8) }}`。`SERVER_URL`、`CORS_ORIGIN`、Ingress 主机、TLS 主机与 App URL 均使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **管理员输入**：`admin_email`、`admin_username` 与 `admin_password` 是必填部署输入，分别映射到 `ADMIN_EMAIL`、`ADMIN_USERNAME` 与 `ADMIN_PASSWORD`。邮箱需有效，用户名最多 20 个字符，密码为 6 至 64 个字符，必须包含小写字母、大写字母、数字与符号，且 UTF-8 编码不超过 72 字节。
- **生成密钥**：`jwt_key` 与 `api_secret_key` 分别使用 `${{ random(64) }}`。`JWT_KEY` 用于签发生效两小时的登录令牌（`JWT_EXP=2h`），`API_SECRET_KEY` 用于校验服务间 API 请求。
- **MongoDB 连接**：应用从 KubeBlocks Secret `${{ defaults.app_name }}-mongo-mongodb-account-root` 读取 `MONGO_USERNAME` 与 `MONGO_PASSWORD`，然后组装 `MONGO_URL=mongodb://$(MONGO_USERNAME):$(MONGO_PASSWORD)@$(MONGO_HOST):$(MONGO_PORT)/mirotalk?authSource=admin`。模板设置 `MONGO_DATABASE=mirotalk`，并通过端口 `27017` 连接集群内 MongoDB Service。
- **挂载的前端配置**：ConfigMap 通过 `subPath: vn-srcvn-backendvn-configvn-js` 以只读方式挂载到 `/src/backend/config.js`。该文件控制公网源地址、MiroTalk 端点 URL、可见会议服务、法律联系信息、价格展示与界面默认值。
- **认证与注册**：`USER_REGISTRATION_MODE=true`、`EMAIL_VERIFICATION=false`、`USER_DEMO_MODE=false` 与 `ADMIN_REQUIRE_2FA=false`。首个使用已配置管理员邮箱、用户名与密码完成注册的账户获得 `admin` 角色；后续注册创建普通账户。
- **关闭的集成**：`OIDC_ENABLED=false`、`SAAS=false`、`NGROK_ENABLED=false`、`TWILIO_SMS=false`、`SENTRY_ENABLED=false` 与 `UMAMI_ENABLED=false`。部署无需 OIDC 提供商、Stripe Key、短信提供商或监控服务。
- **邮件行为**：`EMAIL_INVITATION_SERVER_SIDE` 未设置，因此服务端邀请默认关闭，会议室分享动作通过 `mailto:` 调用本地邮件客户端。模板未包含 SMTP 凭据；忘记密码邮件需先由运维方提供 SMTP 变量才能发送重置链接。
- **时区与 CORS**：`TZ=Asia/Shanghai` 设置运行时时区。`CORS_ORIGIN` 仅允许生成的公网 HTTPS 源，`CORS_METHODS` 允许 `GET`、`POST`、`PATCH` 与 `DELETE`。
- **健康探针**：启动、就绪与存活探针均在命名端口 `http` 上调用 `GET /app-config`。启动探针每 5 秒执行，失败阈值 60；就绪探针每 10 秒执行，阈值 6；存活探针每 30 秒执行，阈值 3。
- **公网与内部路由**：`/` 提供 Web 应用，`/app-config` 提供公开应用元数据，`/api/v1/docs/` 提供 Swagger UI，`/api/v1/user/login` 与 `/api/v1/user` 处理认证与注册，需要认证的 `/api/v1/*` 路由负责用户、会议室、预约、日历与控制台统计。
- **持久化**：MongoDB 使用 `openebs-backup` 上的 `1Gi` `data` 卷。`terminationPolicy: Delete` 会随 Cluster 删除派生数据库资源，删除部署前请导出或快照 MongoDB 数据。
- **运行时安全**：Pod 以非 root UID/GID `1000:1000` 运行，使用 `RuntimeDefault` seccomp，禁用 ServiceAccount Token 自动挂载，阻止权限提升，并丢弃全部 Linux Capability。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 应用容器（`${{ defaults.app_name }}`） | 400m | 4 | 12Mi | 128Mi | 无；从 ConfigMap 读取配置 |
| `wait-for-mongodb` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks MongoDB `8.0.4` `mongodb` 组件 | 50m | 500m | 51Mi | 512Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce `data` 卷 |

线上资源调优排除了 `500m` CPU，因为冷启动与会议室操作峰值达到 `1.2706` 核，并出现 `59/484` 个 CFS 限流周期（`12.19%`）；也排除了 `1`、`2` 与 `3` CPU 档位，因为峰值分别达到 `1.0811`、`1.9251` 与 `2.1289` 核。最终 `4` CPU / `128Mi` 配置记录到 `1.5728` 核峰值（占上限 `39.3%`）、`0/843` 个 CFS 限流周期、包含可回收文件缓存的 `127.59Mi` 当前内存峰值、`92.55Mi` 匿名内存峰值、零 OOM、零重启与零就绪抖动；最后 60 秒窗口 CPU 峰值为 `0.4351` 核。由于当前内存峰值达到 `127.59Mi`，在启用额外集成、增大流量、日历同步或其他后台任务时，请将内存提升至 `256Mi` 或更高档位。

## 为什么在 Sealos 上部署 MiroTalk WEB？

- **一键部署**：通过一个模板同时创建应用、加固非 root 工作负载、MongoDB Cluster、持久化卷、Service、HTTPS Ingress 与 App 入口。
- **托管 Kubernetes 运维**：在 Canvas 中使用原生 Kubernetes 能力查看 Deployment、初始化容器、KubeBlocks Cluster、Pod、PVC、Service 与 Ingress。
- **持久化会议数据**：将用户、会议室、预约与安全配置保存在您控制的专用 MongoDB 持久化卷中。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、HTTP 自动跳转 HTTPS、大请求体支持与长连接代理超时。
- **实测资源基线**：从经过数值验证的 CPU 与内存配置起步，并随使用量增长调整资源卡片。
- **按量付费资源**：在 Canvas 中分别扩展 CPU、内存与存储，同时监控实时用量与 Kubernetes 事件。
- **Canvas、AI 对话框与资源卡片**：在同一工作区内操作、观察与调优部署，并查看拓扑、日志与资源健康状况。
- **开源控制权**：在自有基础设施上运行 AGPL-3.0 平台，并连接您选择的 MiroTalk 服务、SMTP 邮件、身份提供商或支付体系。

## 部署指南

1. 打开 [MiroTalk WEB 模板](https://sealos.io/products/app-store/mirotalkwebrtc) 并点击 **Deploy Now**。
2. 保留自动生成的 `app_name` 与 `app_host`（也可自定义），然后填写必填的管理员邮箱、用户名与密码。拉取固定镜像、启动 MongoDB `8.0.4`、绑定 `1Gi` 持久化卷并通过全部探针通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 Deployment 为 `1/1 Running` 且零重启、KubeBlocks MongoDB Cluster 正在运行、PVC 为 `Bound`，并且 Service、Ingress 与 App 入口均已创建。
4. 登录前验证工作负载状态、日志、应用元数据与 API 文档：

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> get cluster | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos 域名>/app-config
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/v1/docs/
```

`/app-config` 返回包含应用名称、分析状态、法律元数据与 SaaS 状态的 JSON。`/api/v1/docs/` 返回 HTTP `200`。`wait-for-mongodb` 初始化容器在端口 `27017` 可连接后会成功退出，启动日志会报告公网服务 URL 与 MongoDB 连接。

5. 打开 `https://<app-host>.<Sealos 域名>/`，选择 **Sign up**。
6. 使用部署时填写的完全相同的 `admin_email`、`admin_username` 与 `admin_password` 完成注册。注册并登录后，确认该账户拥有管理员角色。
7. 进入会议室控制台，创建会议室、保存、编辑并在浏览器中刷新，确认修改已持久化到 MongoDB。
8. 检查 `backend/config.js` 中的 MiroTalk P2P、SFU、C2C、BRO、CME 与 RND 链接。若要连接自托管媒体服务，请在 Canvas 中编辑 `${{ defaults.app_name }}` ConfigMap，并重启 Deployment 使新配置生效。
9. 删除 Instance 前请备份 MongoDB 数据，因为 Cluster 遵循 `terminationPolicy: Delete`。

## 登录与首次启动

MiroTalk WEB 没有预创建的用户数据库，也没有硬编码默认账户。三个必填输入决定首个完成注册并成为管理员的身份。

1. 打开 `https://<app-host>.<Sealos 域名>/`，选择 **Sign up**。
2. 输入部署时提供的精确 `admin_email`、`admin_username` 与 `admin_password`。密码必须同时包含大小写字母、数字与符号，长度为 6 至 64 个字符。
3. 完成注册。`USER_REGISTRATION_MODE=true` 与 `EMAIL_VERIFICATION=false` 允许无需 SMTP 服务即可立即登录。
4. 通过账户界面与认证 API 确认管理员权限。线上验证确认使用配置凭据注册的账户获得 `role=admin`。
5. 退出并重新登录以确认凭据有效。登录令牌使用生成的 `JWT_KEY` 签名，两小时后过期（`JWT_EXP=2h`）。
6. 管理员创建后公开注册仍保持开启，新注册用户获得普通用户权限。若需要仅邀请注册，可在 Canvas 中为 Deployment 设置 `USER_REGISTRATION_MODE=false` 并重启 Pod，再由管理员通过 API 创建账户。
7. 密码重置依赖邮件。由于模板未包含 SMTP 提供商，使用 **Forgot Password** 前请在 Deployment 中添加 `EMAIL_HOST`、`EMAIL_PORT`、`EMAIL_USERNAME`、`EMAIL_PASSWORD` 与 `EMAIL_FROM`。密码重置链接使用已指向生成 HTTPS 源地址的 `SERVER_URL`。
8. 管理员两步验证默认关闭（`ADMIN_REQUIRE_2FA=false`），可在登录后的安全界面按账户启用。

## 使用 MiroTalk WEB

### 会议室、控制台与会议调度

登录后，根路径应用会打开会议工作区。线上验证创建了名为 `Sealos QA Standup` 的会议室、保存、将其编辑为 `Sealos QA Standup Edited`、重新打开会议室详情、刷新浏览器，并确认更新后的值已持久化在 MongoDB 中。

- **会议室**：创建、更新、打开、分享与删除计划会议室。会议室记录保存在 MongoDB 中，可在页面刷新与 Pod 替换后保留。
- **控制台统计**：需要认证的 `/api/v1/dashboard/stats` 端点返回控制台使用会议室与账户总数。
- **会议启动目标**：每种会议类型会打开 `/src/backend/config.js` 中配置的对应 MiroTalk P2P、SFU、C2C、BRO、CME 或 RND URL。默认模板显示公开 MiroTalk 服务；编辑 ConfigMap 可将其指向自有部署。
- **预约与可用时间**：上游应用在 `/api/v1/booking/*` 下提供认证的预约资料与会议类型路由，以及公开的时间槽、预约、取消与改期路由。这些数据共用同一 MongoDB 数据库。

### API、健康检查与预期访问响应

- **健康与元数据**：`GET /app-config` 无需认证即返回 HTTP `200` 与公开应用元数据。Kubernetes 启动、就绪与存活探针均使用该路由。
- **Swagger UI**：`GET /api/v1/docs/` 提供内置 OpenAPI 文档界面，覆盖用户、会议室、预约、令牌与控制台操作。
- **认证用户路由**：`POST /api/v1/user` 注册账户，`POST /api/v1/user/login` 返回会话令牌，`GET /api/v1/user/me` 返回当前账户与角色。
- **匿名 API 请求**：缺少 JWT 令牌时，受认证保护的路由返回 HTTP `404` 与 `{"message":"Token not found"}`。线上验证在 `/api/v1/dashboard/stats` 与 `/api/v1/room/findBy/...` 上观察到了该响应。
- **无效令牌**：提供过期或格式错误的 Bearer Token 会返回 HTTP `401` 与 `{"message":"Token invalid or expired"}`。
- **缺失路由**：未知路径返回 HTTP `404`。线上验证确认 `/does-not-exist` 返回 `{"message":"Page not found"}`，同时 `/app-config` 仍保持健康。
- **服务间 API Key**：上游中间件在 JSON 请求体中读取 `api_secret_key`，并通过恒定时间比较与 `API_SECRET_KEY` 校验，用于服务间接口。

### 自托管会议服务与邮件

挂载的 ConfigMap 包含完整的 `MiroTalk` 端点映射。部署自有 MiroTalk 服务后，可在 Canvas 或 Kubernetes 中更新配置：

```bash
kubectl -n <namespace> edit configmap <app-name>
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

将 `MiroTalk.P2P.Home`、`MiroTalk.P2P.Room`、`MiroTalk.SFU.Home` 及其 `Join` URL 等条目替换为媒体服务生成的 HTTPS 地址，然后重启 Deployment。请保持 `SERVER_URL` 与 `CORS_ORIGIN` 与 MiroTalk WEB 公网主机名一致。

若希望由服务器直接发送邀请邮件，请在 Deployment 上配置 SMTP 变量并设置 `EMAIL_INVITATION_SERVER_SIDE=true`。ConfigMap 会读取该开关以显示服务端邀请操作；排队邀请与提醒使用 MongoDB 保存投递状态。

## 存储与持久化

- **MongoDB 卷（`data-${{ defaults.app_name }}-mongo-mongodb-0`）**：`openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷，保存 `mirotalk` 数据库，包括账户、密码哈希、会议室、预约、日历连接与运行配置。
- **KubeBlocks 生命周期**：MongoDB Cluster 使用 `terminationPolicy: Delete`。删除 Sealos Instance 会同时移除派生 KubeBlocks 资源与 MongoDB PVC。
- **应用配置**：ConfigMap 以声明式资源形式保存在集群内。若自定义会议端点或法律元数据，请同时保存修改后的 `vn-srcvn-backendvn-configvn-js` 内容副本。
- **备份集合**：完整恢复集由 MongoDB 卷与最终 ConfigMap 组成。恢复数据库可保留用户与会议室，恢复 ConfigMap 可保留配置。
- **容量增长**：`1Gi` 足以覆盖个人或小团队初始使用。在会议室历史、预约或日历数据接近卷容量前，请先扩展 MongoDB 存储。

## 扩缩容

此模板将应用 Deployment 固定为单副本，`deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`，并让 KubeBlocks MongoDB 运行一个副本。模板中未包含 HorizontalPodAutoscaler。应用使用共享 `JWT_KEY` 签发 JWT 会话，账户与会议室状态保存在 MongoDB 中；水平扩容前仍需验证共享会话行为、MongoDB 高可用与具体部署的负载均衡，再提高副本数。

可通过 Canvas 资源卡片，或直接在 Kubernetes 中编辑 Deployment 与 KubeBlocks Cluster 资源进行纵向扩容。已验证的初始配置为：应用请求 `400m / 12Mi`、上限 `4 / 128Mi`；`wait-for-mongodb` 请求 `50m / 12Mi`、上限 `500m / 128Mi`；MongoDB `8.0.4` 请求 `50m / 51Mi`、上限 `500m / 512Mi`。每次只调整一个维度，然后重新执行冷启动、注册、登录、会议室 CRUD、API 调用、Pod 替换与 60 秒稳定性采样，并观察 OOM、重启、就绪抖动与 CFS 限流。

MongoDB 存储从 `openebs-backup` 上的 `1Gi` 起步。当存储使用量增长时，请扩展该卷；若存储类无法原地扩展，则在计划迁移时创建更大的数据库卷。

## 故障排查

### 首个账户未获得管理员权限

注册时必须使用部署时配置的精确 `admin_email`、`admin_username` 与 `admin_password`。邮件验证已关闭，注册已启用，用户名限制为 20 个字符。

```bash
kubectl -n <namespace> get deployment <app-name> -o yaml | grep -E 'ADMIN_EMAIL|ADMIN_USERNAME|USER_REGISTRATION_MODE'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'admin|register|login|error'
curl -fsS -H "Authorization: Bearer <token>" https://<app-host>.<Sealos 域名>/api/v1/user/me
```

确认 `/api/v1/user/me` 返回 `admin` 角色。若目标邮箱已被普通账户占用，请使用由部署输入创建的管理员凭据登录；或在管理员登录后移除错误的普通账户并重新注册。

### Pod 停留在 Init 或一直无法进入 Ready

`wait-for-mongodb` 初始化容器会等待 TCP `27017`。请检查 MongoDB Cluster、其 Pod、PVC 与凭据 Secret，并查看近期 Kubernetes 事件。

```bash
kubectl -n <namespace> get cluster,pod,pvc,svc | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name> | tail -n 80
kubectl -n <namespace> logs deployment/<app-name> -c wait-for-mongodb --tail=80
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
```

确认 `${{ defaults.app_name }}-mongo` Cluster 为 Running、其 `data` 卷为 `Bound`，且 root 凭据 Secret 已存在。新卷上的 MongoDB 冷启动可能需要数十秒。

### 登录循环、API 返回 `404` 或浏览器出现 CORS 错误

检查 `SERVER_URL`、`CORS_ORIGIN`、Ingress 主机与 App URL，它们必须使用同一个生成的 `https://<app-host>.<Sealos 域名>` 源。缺少 JWT 会返回 HTTP `404` 与 `Token not found`；无效或过期 JWT 返回 HTTP `401`。会话在两小时后过期，请重新登录获取新令牌。

```bash
kubectl -n <namespace> get deployment <app-name> -o yaml | grep -A2 -E 'SERVER_URL|CORS_ORIGIN|JWT_EXP'
kubectl -n <namespace> get ingress <app-name> -o yaml | grep -E 'host:|secretName:'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'cors|jwt|auth|error'
```

使用浏览器开发者工具确认请求指向生成的 HTTPS 主机名。错误的 Host 头、混合 HTTP/HTTPS 源或部署后修改 `app_host` 都会破坏 CORS 与 Cookie 流程。

### Forgot Password 或邮件邀请失败

模板未包含 SMTP 凭据。内置 `.env` 将 SMTP 默认指向 `localhost:1025`，该地址在此 Pod 内不可达。请为 Deployment 添加真实 SMTP 变量、重启，并确认 `/src/.env` 或容器环境值后再重试。

```bash
kubectl -n <namespace> set env deployment/<app-name> \
  EMAIL_HOST=<smtp-host> EMAIL_PORT=<smtp-port> \
  EMAIL_USERNAME=<username> EMAIL_PASSWORD=<password> EMAIL_FROM=<from-address>
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'smtp|mail|reset|error'
```

密码重置链接使用 `SERVER_URL` 并在一小时后过期。服务端会议室邀请还需要 `EMAIL_INVITATION_SERVER_SIDE=true`；未启用时，界面通过 `mailto:` 打开访客本地邮件客户端。

### 会议按钮打开 mirotalk.com 或不可达的媒体服务

MiroTalk WEB 是调度与账户控制平面。会议按钮会打开 `/src/backend/config.js` 中配置的端点。新部署默认指向公开 MiroTalk P2P、SFU、C2C、BRO、CME 与 RND 服务。

```bash
kubectl -n <namespace> get configmap <app-name> -o yaml | grep -A4 -E 'Home:|Room:|Join:'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240
```

在 HTTPS 上部署所需 MiroTalk 媒体服务，替换 `${{ defaults.app_name }}` ConfigMap 中的对应 URL，然后重启 Deployment。确认用户浏览器可以访问公开会议端点与 MiroTalk WEB 源站。

### 更高负载下应用出现 OOM、重启或限流

已验证的低负载配置使用 `4` CPU 与 `128Mi` 内存，记录到零 OOM、零重启与零 CFS 限流。`127.59Mi` 当前内存峰值包含可回收文件缓存，匿名内存峰值为 `92.55Mi`。额外预约、后台邮件任务、大量并发操作或日历同步可能进一步提高内存与 CPU 使用量。

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe deployment <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --previous --tail=240
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{.items[0].status.containerStatuses[0].lastState}'
```

将应用上限提升到下一个已验证档位（`256Mi` 内存或合适的 CPU 档位），保持请求与预期稳态负载对齐，并重新执行线上验证流程。请单独监控 MongoDB `50m / 51Mi -> 500m / 512Mi`。

### 获取帮助

- [MiroTalk WEB GitHub Issues](https://github.com/miroslavpejic85/mirotalkwebrtc/issues)
- [MiroTalk WEB 官方文档](https://docs.mirotalk.com/mirotalk-web/)
- [MiroTalk Discord 社区](https://discord.gg/rgGYfeYW3N)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

MiroTalk WEB 采用 [GNU Affero 通用公共许可证第 3 版](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/LICENSE)。商业 SaaS 运营可能需要向上游项目获取扩展许可证。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
