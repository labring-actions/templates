# 在 Sealos 上部署和托管 Atlas CMMS

Atlas CMMS 是自托管的计算机化维护管理系统，覆盖工单、预防性维护、资产、备件、请求、采购订单、仪表、团队和维护分析。本 Sealos 模板运行官方 Atlas CMMS 1.9.0 后端与前端、nginx、KubeBlocks PostgreSQL 16.4、内置 MinIO 兼容对象存储、公网 HTTPS 地址和实测资源规格。

![Atlas CMMS 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/atlas-cmms/website-screenshot.webp)

## 关于 Atlas CMMS 托管

Atlas CMMS 为维护团队提供浏览器工作区，用于计划工作、分配技术人员、记录资产历史、管理库存、安排预防性任务、审阅请求和衡量维护绩效。应用同时服务网页端和移动端，移动应用通过公网 `/api` 路由连接同一套后端。

本模板创建 5 个应用组件：1 个 nginx 入口 Deployment、1 个 React 前端 Deployment、1 个 Spring Boot API Deployment、1 个 MinIO 兼容 StatefulSet 和 1 个 KubeBlocks PostgreSQL Cluster。模板还创建 4 个应用 Service、2 个 1Gi ReadWriteOnce 卷、1 个根路径 HTTPS Ingress 和 1 个 Sealos App 入口。nginx 把 `/` 路由到前端，把 `/api/` 路由到后端，把 `/storage/` 路由到对象存储。

该部署运行社区版本，邮件、SSO、LDAP 和云端计费功能保持关闭。首个注册账户会成为组织管理员。工单、资产、位置、备件、用户和设置保存在 PostgreSQL；对象数据保存在内置对象存储的私有 `atlas-bucket` 中。文件附件和部分品牌定制功能需要上游 Atlas CMMS 商业许可证。

## 常见使用场景

- **设施维护**：跟踪楼宇、设备、请求、巡检和周期性维护工作。
- **制造维护**：管理机械、生产资产、备件、停机时间和技术人员分配。
- **现场服务**：创建工单、分配团队或供应商，并从网页或移动端查看完成历史。
- **预防性维护计划**：安排周期性工作、检查清单和资产专属维护计划。
- **库存控制**：监控备件、最小数量、位置、成本、采购订单和库存消耗。
- **维护报表**：查看工单合规、资产可靠性、人工、成本趋势和运营仪表盘。

## Atlas CMMS 托管依赖

模板提供全部运行时组件、持久化存储、生成凭据、内部网络、HTTPS 路由、健康探针，以及实测 CPU 与内存请求和限制。Sealos 命名空间需要容纳 5 个长期运行 Pod，声明限制合计最高 `4.5` CPU、约 `2.3Gi` 内存和 `2Gi` 持久化存储。

核心维护功能无需外部服务即可工作。Google Maps、Google Analytics、Sentry、Clarity、SMTP、SendGrid、OAuth2 SSO、LDAP、Paddle 计费和商业品牌配置均保持关闭或未配置。移动应用可以通过公网地址和 `/api` 路径连接。Atlas CMMS 商业许可独立于 AGPL 社区部署。

### 部署依赖

- [Atlas CMMS 官方网站](https://atlas-cmms.com/) - 产品介绍、云服务方案、自托管版本和在线演示
- [Atlas CMMS 官方文档](https://docs.atlas-cmms.com/) - 工单、资产、库存、用户和维护工作流指南
- [Atlas CMMS GitHub 仓库](https://github.com/Grashjs/cmms) - 源码、发行版、讨论和问题跟踪
- [Atlas CMMS v1.9.0 版本](https://github.com/Grashjs/cmms/releases/tag/v1.9.0) - 本模板采用的上游版本
- [自托管快速开始](https://github.com/Grashjs/cmms/blob/v1.9.0/README.MD#-quick-start-2-minutes) - Docker Compose 文件、环境设置和本地访问
- [官方 Docker Compose 拓扑](https://github.com/Grashjs/cmms/blob/v1.9.0/docker-compose.yml) - PostgreSQL、后端、前端、MinIO、nginx、环境变量和卷
- [官方环境示例](https://github.com/Grashjs/cmms/blob/v1.9.0/.env.example) - 数据库、对象存储、JWT、邮件、SSO、LDAP 和品牌设置
- [Atlas CMMS 后端镜像](https://hub.docker.com/r/intelloop/atlas-cmms-backend) - 已发布 Spring Boot API 镜像
- [Atlas CMMS 前端镜像](https://hub.docker.com/r/intelloop/atlas-cmms-frontend) - 已发布 React 前端镜像
- [Atlas CMMS GitHub Issues](https://github.com/Grashjs/cmms/issues) - 上游支持和缺陷跟踪
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **nginx Deployment**：1 个 nginx `1.31.9-alpine` 副本和 1 个监听 `80` 端口的 ClusterIP Service；作为网页、API 和对象存储路由的统一公网入口。
- **nginx ConfigMap**：挂载 `/etc/nginx/conf.d/default.conf`，定义前端、API 和对象存储 upstream，并设置响应安全 Header。
- **前端 Deployment**：1 个 Atlas CMMS React 前端容器，监听 `3000` 端口，运行时环境包含 API 路径和公网主页地址。
- **API Deployment**：1 个 Atlas CMMS Spring Boot 容器，监听 `8080` 端口，并包含名为 `wait-for-postgres` 的 PostgreSQL 就绪 init 容器。
- **PostgreSQL Cluster**：1 个 KubeBlocks `postgresql-16.4.0` 组件，使用 1Gi ReadWriteOnce `data` 声明。
- **MinIO 兼容 StatefulSet**：1 个 `pgsty/silo` 对象存储服务，监听 `9000` 端口，并使用 1 个挂载到 `/data` 的 1Gi ReadWriteOnce 卷。
- **应用 Service**：为 nginx `80`、前端 `3000`、API `8080` 和对象存储 `9000` 提供 ClusterIP Service；KubeBlocks 还暴露 PostgreSQL `5432` 和内部管理端口。
- **持久化存储**：1 个 1Gi PostgreSQL 声明和 1 个 1Gi 对象数据声明。
- **根 Ingress**：发布 `https://<app_host>.<Sealos 域名>`，通过 nginx 路由 `/`、`/api/` 和 `/storage/`。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **运行时安全**：在支持的组件上关闭 ServiceAccount Token 自动挂载；API 和 nginx Pod 使用 `RuntimeDefault` seccomp，API init 容器丢弃全部 Linux capabilities。

**配置：**

- **API 镜像**：`intelloop/atlas-cmms-backend:v1.9.0@sha256:07b6e0ab5114bc8d726232af9aef73f2a0c2e9e866083f258d4ac5fd8a5573da`
- **前端镜像**：`intelloop/atlas-cmms-frontend:v1.9.0@sha256:073c1f9883b237dad74d9a5718142e029c7d7d3646fbbe08c03ad67e5b151eef`
- **对象存储镜像**：`pgsty/silo:RELEASE.2026-10-18T00-00-00Z@sha256:2636fc4155d9a7e41ff58cdb65ddd13ba9304e67184e13c25bc5cb34016269d7`
- **nginx 镜像**：`nginx:1.31.9-alpine@sha256:fb4658584bd9a916ffb6f6e365f97c25cfdb2923801f551ea08356e695f14ff7`
- **PostgreSQL**：KubeBlocks `postgresql-16.4.0`，1 个副本，数据库为 `postgres`，凭据通过 KubeBlocks 连接 Secret 提供。
- **公网地址**：`PUBLIC_SERVER_URL`、`PUBLIC_API_URL`、`PUBLIC_FRONT_URL`、`HOME_URL`、Ingress 和 App 入口统一使用 `https://<app_host>.<Sealos 域名>`。
- **公网路由**：`/` 提供 React 应用，`/api/` 提供 Spring Boot API，`/storage/` 提供对象存储代理。
- **端口**：nginx `80/tcp`、前端 `3000/tcp`、API `8080/tcp`、对象存储 `9000/tcp`、PostgreSQL `5432/tcp`；只有 nginx 对外开放。
- **认证输入**：部署时无需管理员凭据。部署后打开 `/account/register`，首个注册用户会成为组织管理员并自动登录。
- **生成密钥**：`jwt_secret` 是 64 位小写十六进制值；`minio_root_user` 默认是 `atlasadmin`，`minio_root_password` 是生成的 32 位字母数字值。
- **JWT 行为**：`JWT_SECRET_KEY` 用于签名浏览器和 API 会话。部署后应保持该值稳定，让现有会话继续有效。
- **对象存储**：`STORAGE_TYPE=MINIO`，内部地址为 `http://<app-name>-minio:9000`，桶名为 `atlas-bucket`，公网代理前缀为 `/storage`。
- **关闭的集成**：邮件通知、邀请邮件、邮件健康检查、SSO、LDAP、Paddle 计费、分析、Sentry 和 Clarity 均保持关闭或留空。
- **商业文件附件**：社区模式在用户添加附件时显示 `You need a license to add a file`。需要附件工作流时，应通过上游运行配置提供适用的商业许可证。
- **持久化**：对象数据使用 `/data` 上的 1Gi ReadWriteOnce 声明；PostgreSQL 使用独立的 1Gi ReadWriteOnce 声明。
- **健康检查**：nginx、前端、API 和对象存储容器使用 TCP startup、readiness 和 liveness 探针；API 会在 init 容器中等待 PostgreSQL 最多 6 分钟。
- **大小限制**：nginx 接受最大 `500M` 请求体，Sealos Ingress 注解允许单个请求最大 `32m`。需要更大浏览器上传时，应同步提高两层限制。
- **时区**：模板没有设置 `TZ`，容器使用镜像默认值。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx 容器 | 50m | 500m | 25Mi | 256Mi | - |
| 前端容器 | 50m | 500m | 25Mi | 256Mi | - |
| API 容器 | 200m | 2 | 102Mi | 1024Mi | - |
| `wait-for-postgres` init 容器 | 50m | 500m | 12Mi | 128Mi | - |
| 对象存储容器 | 100m | 1 | 25Mi | 256Mi | `/data` 1Gi |
| PostgreSQL 16.4 组件 | 50m | 500m | 51Mi | 512Mi | `/home/postgres/pgdata` 1Gi |

Sealos 线上验证完成了首用户注册、组织管理员访问、工单 `WO000001`、资产 `A000001` 和备件 `Sealos QA Filter` 创建。替换 API、对象存储和 PostgreSQL Pod 后，登录、工单、资产和备件记录全部保留。32Mi 原始对象上传与回读的 SHA-256 一致；通过 `/storage` 发起的匿名请求返回 HTTP 403。API 最终 60 秒采样使用约 `288m` CPU 和 `544Mi` 内存，CFS 节流为 3.0%。对象存储稳定在约 `98Mi`，PostgreSQL 稳定在约 `150Mi`，所有应用 Pod 保持 Ready，重启次数为零。

## 为什么在 Sealos 上部署 Atlas CMMS？

- **一键维护平台**：用 1 个模板创建网页入口、前端、API、PostgreSQL、对象存储、持久化卷、HTTPS 路由和 App 入口。
- **持久化运营数据**：在 Pod 替换后继续保留工单、资产、库存、账户、附件和对象数据。
- **公网 HTTPS 访问**：使用 Sealos 自动生成的证书和域名，从桌面、平板和移动客户端访问。
- **实测资源规格**：采用经过注册、核心维护流程、对象上传和三组件重启验证的资源档位。
- **私有数据服务**：PostgreSQL 和对象存储通过命名空间内部 ClusterIP Service 通信。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Deployment、StatefulSet、Cluster、Pod、日志、事件、Service、Ingress 和 PVC。
- **按量使用容量**：从工作负载资源卡调整 CPU 与内存，并独立扩展两个存储卷。
- **易维护生命周期**：数据保存在托管卷中，应用镜像更新和 Pod 替换可以独立进行。

## 部署指南

1. 打开 [Atlas CMMS 模板](https://sealos.io/products/app-store/atlas-cmms)，点击 **Deploy Now**。
2. 保留自动生成的应用名、公网 host、JWT 密钥和对象存储凭据。
3. 提交部署。典型部署耗时为 2-3 分钟；在 Canvas 中观察 5 个工作负载、2 个 PVC、Service、Ingress 和 App 入口。
4. 等待 nginx、前端、API 和对象存储 Pod 显示 `1/1 Running`，PostgreSQL Pod 显示 `4/4 Running`。
5. 立即打开 `https://<app-host>/account/register` 并创建首个账户。该账户会成为组织管理员。
6. 打开 `/app/work-orders`，创建测试工单并确认列表出现记录。
7. 打开 `/app/assets` 和 `/app/inventory/parts`，创建测试资产与备件，确认两条记录都已保存。
8. 登录状态下打开 `/api/license/state`，确认 API 返回当前社区版状态。

## 访问与首次登录

访问入口为 `https://<app-host>`。注册页面位于 `/account/register`。首个注册账户会成为组织管理员并自动登录。部署完成后应立即注册，让预期运维人员取得管理员角色。

首次登录步骤：

1. 打开 `https://<app-host>/account/register`。
2. 按注册表单填写管理员姓名、电子邮件地址、组织信息和密码。
3. 提交表单，确认浏览器进入 Atlas CMMS 应用。
4. 打开 **Settings**，检查组织、用户、角色、日期格式、时区、货币和维护配置。
5. 使用 **Logout** 退出，再从登录表单重新登录，确认账户已持久化。
6. 随着组织扩展，在人员与团队区域创建其他用户或请求者。

密码找回入口为 `/account/recover-password`，本模板保持 SMTP 关闭。依赖邮件找回之前，需要配置上游 SMTP 服务。安装管理员登录后可以从应用内管理用户。

## 使用 Atlas CMMS

- **工单**：创建、设置优先级、分配、排期、更新和完成维护工作。
- **预防性维护**：定义周期性工作、计划、检查清单、触发器及资产关系。
- **资产**：跟踪资产标识、状态、位置、类别、序列号、保修、停机时间和维护历史。
- **备件与库存**：维护库存数量、最低水平、成本、位置、条形码和分配人员。
- **请求**：收集内部或外部维护请求，并把已接受的请求转换为工单。
- **位置**：组织站点、楼宇、楼层、房间和资产位置。
- **人员与团队**：管理管理员、技术人员、请求者、团队、供应商和承包商。
- **采购订单与仪表**：记录采购流程和设备读数。
- **分析**：查看维护活动、成本、可靠性、合规性和工单指标。
- **移动访问**：把上游 Android 或 iOS 客户端连接到 `https://<app-host>/api`。

线上社区部署创建并重新打开了工单、资产和备件记录，并在替换 API 与数据库 Pod 后继续保留。文件附件属于商业许可证功能，社区版提供核心维护、资产和库存工作流。

### 对象存储

内置对象存储把应用对象数据保存在私有 `atlas-bucket` 中。API 通过内部 `<app-name>-minio:9000` 地址访问，nginx 在 `/storage` 发布配置好的交付前缀。模板关闭匿名桶访问。

模板不包含对象桶管理 UI。运维人员可以在对象存储 Pod 内使用内置 `mcli` 客户端检查对象。备份或迁移安装时，应同时保留 PostgreSQL 声明和对象存储声明。

## 扩缩容

模板为 nginx、前端、API、对象存储和 PostgreSQL 各运行 1 个副本。应用把用户、资产、工单、库存和设置保存在 PostgreSQL，使用 1 个 ReadWriteOnce 对象存储卷，并让全部公网流量经过 1 个 nginx 入口。该布局提供经过验证的单写入部署和清晰的恢复路径。

前端可以扩展到多个副本并位于 nginx upstream 之后；API 横向扩容需要验证 WebSocket 路由、Quartz 定时任务和共享数据库连接容量。该模板中的对象存储和 PostgreSQL 保持单写入部署。生产高可用拓扑应使用带复制的数据库与对象存储服务、协调会话和负载均衡 Web 层。

纵向扩容可以从各工作负载资源卡完成。已验证 API 规格为 `200m` CPU 请求、`2` CPU 上限、`102Mi` 内存请求和 `1024Mi` 内存上限。大量导入、报表任务或高并发使用前，应优先提高 API 内存。对象存储使用 `100m` CPU 与 `25Mi` 内存请求，`1` CPU 与 `256Mi` 内存上限；附件规模或对象并发增长后，应同步提高这些限制。PostgreSQL 使用 `50m` CPU 与 `51Mi` 内存请求，`500m` CPU 与 `512Mi` 内存上限。

两个卷都从 1Gi 起步。维护历史、用户和元数据增长时，扩展 PostgreSQL 声明。附件和生成文件增长时，扩展对象存储声明。数据库和对象存储备份应来自同一恢复时间点，让元数据与文件保持一致。

## 故障排查

### 首个账户无法注册

确认公网地址可解析，前端和 API Pod 已 Ready：

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-frontend --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

首次注册会创建组织管理员。预期管理员完成注册前，应限制公网地址访问。如果意外账户取得了首用户角色，请保留数据库备份，在 PostgreSQL 或应用管理区域检查组织角色，并通过 Atlas CMMS 支持的用户流程修正账户状态。

### 首次启动期间页面返回 HTTP 502

API init 容器会等待 PostgreSQL，然后运行 Spring Boot 迁移。首次数据库初始化和镜像拉取可能需要数分钟。检查 Pod 事件和两个工作负载：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-postgres --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

等待 PostgreSQL 显示 `4/4 Running`、API 显示 `1/1 Running`，并确认 API 日志报告应用启动完成。PVC 处于 Pending 或镜像拉取失败时，需要先解决对应的存储或镜像仓库事件，再重启 Deployment。

### 文件附件显示许可证提示

社区版在用户添加附件时显示 `You need a license to add a file`。这是 Atlas CMMS 的许可证控制。需要附件工作流时，应通过上游运行配置提供适用的商业许可证。核心工单、资产、位置、备件和维护记录无需该许可证即可使用。

### 上传返回 HTTP 413

Sealos Ingress 允许单个请求最大 `32m`。nginx 接受最大 `500M`，边缘限制会先生效。需要更大浏览器上传时，应提高 Ingress 的 `nginx.ingress.kubernetes.io/proxy-body-size`，检查 nginx 的 `client_max_body_size`，并让 API 与对象存储内存同步匹配更大的传输。

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
```

### 配置变化后会话过期或 API 拒绝登录

`JWT_SECRET_KEY` 用于签名用户会话。升级期间应保留生成值或有计划地替换该值，并在修改后重启 API。更换密钥会让现有会话失效，用户需要重新登录。

### 对象请求或附件返回 HTTP 403

`atlas-bucket` 为私有桶。确认对象存储 Pod、`<app-name>-minio` Service 和对象存储凭据：

```bash
kubectl get pod,service,pvc -n <namespace> | grep <app-name>-minio
kubectl logs -n <namespace> statefulset/<app-name>-minio --tail=100
```

API 使用内部地址 `<app-name>-minio:9000`，浏览器使用经过认证的 `/storage/` 代理。匿名桶访问失败符合预期。

### 获取帮助

- [Atlas CMMS 官方文档](https://docs.atlas-cmms.com/)
- [Atlas CMMS 自托管指南](https://github.com/Grashjs/cmms/blob/v1.9.0/README.MD)
- [Atlas CMMS GitHub Issues](https://github.com/Grashjs/cmms/issues)
- [Atlas CMMS Discord](https://discord.gg/cHqyVRYpkA)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Atlas CMMS 采用双许可证：[GNU Affero General Public License v3.0](https://github.com/Grashjs/cmms/blob/v1.9.0/LICENSE) 和[商业许可证](https://github.com/Grashjs/cmms/blob/v1.9.0/COMMERCIAL_LICENSE.MD)。修改、分发或运营该应用前，请阅读两份许可证。白标、自定义品牌和部分高级功能需要上游项目提供的商业许可证。
