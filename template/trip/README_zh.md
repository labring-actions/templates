# 在 Sealos 上部署和托管 TRIP

TRIP（Tourism and Recreational Interest Points）是自托管地图收藏与旅行规划工具。本 Sealos 模板运行 TRIP `1.50.1`，使用单容器和 SQLite 存储，提供公网 HTTPS 地址，并通过 App 入口访问地点、多日行程、预订、打包清单和行程分享。

![TRIP 旅行规划器中的两日伦敦行程和 OpenStreetMap 地图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/trip/website-screenshot.webp)

## 关于 TRIP 托管

TRIP 将基于 OpenStreetMap 的地点收藏与按天规划的行程工具组合在一起。FastAPI 后端在容器端口 `8000` 上提供 Angular 前端、REST API、JWT 认证、图片处理、PDF 附件、日历订阅和备份导出。

本模板运行一个 StatefulSet 副本，SQLite 位于同一个容器内。数据库文件保存在 `/app/storage/trip.sqlite`，上传图片和生成的资源保存在 `/app/storage/assets`，PDF 附件保存在 `/app/storage/attachments`，备份归档保存在 `/app/storage/backups`。一个 1Gi ReadWriteOnce 卷在 Pod 重建和升级后继续保留这些路径。Sealos 提供 ClusterIP Service、托管 HTTPS Ingress 和地图 App 入口。

第一个注册的账号自动成为管理员。注册默认开启，管理员可以先创建初始账号，再在实例准备好供私有团队使用时关闭注册。

## 常见使用场景

- **个人旅行规划**：收藏地点，并把它们整理成按天执行的行程。
- **多人旅行**：邀请同行成员，分配预订信息，并共享打包清单和检查清单。
- **地点调研**：在同一个地图中收集餐厅、博物馆、户外地点和住宿候选。
- **行程分享**：发布只读行程链接，或通过 ICS 日历订阅行程日期。
- **小型自托管部署**：使用 SQLite 和一个持久卷运行私有旅行工作空间。

## TRIP 托管依赖

- 一个能够容纳一个 TRIP 副本和一个 1Gi 持久卷的 Sealos 工作空间。
- 用于地图、地点编辑、行程规划和后台管理界面的现代浏览器。
- 首次拉取 `ghcr.io/itskovacs/trip:1.50.1` 镜像时需要访问 `ghcr.io`。
- 访问 OpenStreetMap 瓦片以及可选地理编码或路线服务所需的出站 HTTPS 网络。
- 1Gi 卷中用于地点图片、PDF 附件和备份归档的存储空间。

### 部署依赖

- [TRIP 文档](https://itskovacs.github.io/trip/docs/intro) - 产品介绍和功能指南
- [TRIP 部署指南](https://itskovacs.github.io/trip/docs/getting-started/deploy) - Docker Compose 和 Docker run 部署说明
- [TRIP 配置参考](https://itskovacs.github.io/trip/docs/getting-started/configuration) - 环境设置、认证、存储路径和导入限制
- [TRIP GitHub 仓库](https://github.com/itskovacs/trip) - 源码、版本发布和问题跟踪
- [TRIP 1.50.1 发布页](https://github.com/itskovacs/trip/releases/tag/1.50.1) - 当前部署版本的发布说明
- [TRIP 演示站](https://itskovacs-trip.netlify.app) - 地图和旅行规划器的公开英文演示
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **TRIP StatefulSet**：单副本运行 `ghcr.io/itskovacs/trip:1.50.1`，容器端口为 `8000`，提供 Angular 前端、FastAPI REST API、JWT 认证、静态资源和备份任务。
- **SQLite 数据卷**：一个名为 `vn-appvn-storage` 的 1Gi ReadWriteOnce 卷挂载到 `/app/storage`，保存数据库、资源、附件、备份和生成的 `config.env`。
- **Service**：ClusterIP 的 `80` 端口转发到命名 `http` 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，客户端和代理缓冲区 64k，代理超时 300 秒，静态资源缓存 30 天。
- **App 入口**：打开 `/home` 的地图；未登录访问会进入 `/auth`。
- **健康探针**：启动、就绪和存活探针调用 `GET /api/info`，返回运行版本。
- **运行安全**：Pod 以 UID/GID `1000` 运行，设置 `runAsNonRoot`、`fsGroup`、`RuntimeDefault` seccomp 配置、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`ghcr.io/itskovacs/trip:1.50.1`
- **容器端口**：`8000`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **时区**：`TZ=Asia/Shanghai`
- **持久化**：`/app/storage` 保存 `trip.sqlite`、`assets`、`attachments`、`backups` 和 `config.env`。
- **会话密钥**：TRIP 首次启动时将 `SECRET_KEY` 写入 `/app/storage/config.env`，并在后续每次重启时继续使用。
- **注册开关**：`REGISTER_ENABLE` 默认是 `true`；第一个注册的账号获得管理员角色。
- **管理员恢复**：实例没有管理员时，`BOOTSTRAP_ADMIN_USERNAME` 会把已有用户提升为管理员。
- **附件**：应用接受 PDF 文件，默认上限 `ATTACHMENT_MAX_SIZE` 为 10MiB。
- **备份导入**：`BACKUP_IMPORT_MAX_ENTRY_SIZE` 默认 100MiB，`BACKUP_IMPORT_MAX_TOTAL_SIZE` 默认 500MiB。
- **健康检查**：启动探针允许 180 秒，就绪探针每 10 秒运行，存活探针每 20 秒运行。
- **首次启动**：TRIP 创建数据库结构、初始化默认分类、生成会话密钥，并启动 Web 服务。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| TRIP | 50m | 500m | 51Mi | 512Mi | 1Gi |

一次实际部署达到 `1/1 Ready`，应用零重启，`/api/info` 返回 `{"version":"1.50.1"}`。第一个注册账号获得管理员角色，测试创建了一个地点、一个两日行程、三个行程条目、一个 218 字节的 PDF 附件和一个 941 字节的备份归档。删除 Pod 后，账号、行程、地点、附件、备份和原 `SECRET_KEY` 继续保留；替换后的 Pod 仍接受之前的 JWT 会话。空闲 Pod 使用约 4m CPU 和 111Mi 至 119Mi 内存。

## 为什么在 Sealos 上部署 TRIP？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供应用、持久存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 TRIP StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **持久旅行数据**：地点、行程、图片、附件、备份和会话密钥在 Pod 重启和升级后继续保留。
- **公网 HTTPS**：在生成的 Sealos 域名上发布地图和旅行规划器，并自动管理证书。
- **资源可控**：在 Canvas 或 Sealos AI 对话中查看并调整 CPU、内存和存储。
- **Kubernetes 基础能力**：使用健康探针、非 root 安全和声明式资源运行应用。
- **按量扩容**：从实测的 512Mi 内存配置起步，在地图、图片和备份增长时提高资源。

## 部署指南

1. 打开 [TRIP 模板](https://sealos.io/products/app-store/trip)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和域名，并使用默认 1Gi 卷完成部署。
3. 等待 2-3 分钟，直到 StatefulSet、PersistentVolumeClaim、Service、Ingress 和 HTTPS 证书就绪。
4. 打开生成的 TRIP 地址，在认证页面选择 **Create an account**。
5. 注册第一个账号。TRIP 会自动为该账号分配管理员角色。
6. 在地图上添加地点，创建行程，添加天数和行程条目，并按需上传 PDF 附件。
7. 打开 **Settings → About → Admin** 管理用户、查看配置或生成完整备份。

### 登录与访问

地图入口为 `/home`，未登录访问会跳转到 `/auth`。注册默认开启。第一个注册的用户名和密码成为管理员凭据；后续注册会创建普通用户。

管理员可以在初始设置完成后关闭开放注册。把 `REGISTER_ENABLE=false` 写入 `/app/storage/config.env` 并重启 Pod，或在后台管理配置页面修改该值。关闭注册后，管理员可以为新用户创建 Magic Link；链接有效期为 24 小时，并且只能使用一次。

实例已有用户但没有管理员时，把 `BOOTSTRAP_ADMIN_USERNAME` 设置为一个已有用户名并写入 `/app/storage/config.env`，然后重启 Pod。TRIP 会在下次启动时提升该用户。管理员可以在后台用户列表中重置用户密码。

`/app/storage/config.env` 中的 `SECRET_KEY` 用于签发访问令牌和刷新令牌。保留实例的数据卷，现有的浏览器会话可以在 Pod 替换后继续使用。

## 扩缩容

本模板运行一个 TRIP 副本，因为 SQLite 和 `/app/storage` ReadWriteOnce 卷使用单写入者模式。单副本适合个人规划、家庭旅行和小型旅行团队。

在 TRIP StatefulSet 资源卡片中纵向调整资源。较大的地点图片、PDF 附件或备份创建推高工作集时增加内存；地图交互或批量导入持续触发限流时增加 CPU。图片、附件和备份增长时，在持久卷卡片中扩展 1Gi 卷。

SQLite 拓扑保持一个副本。迁移到多副本需要共享关系型数据库和共享对象存储；官方部署指南说明了当前支持的单容器拓扑。

## 故障排查

### 地图瓦片无法加载

TRIP 由浏览器请求 OpenStreetMap 瓦片，因此用户浏览器需要访问 `tile.openstreetmap.org`。可以在 `/app/storage/config.env` 或后台管理配置页面把 `DEFAULT_TILE` 替换为自托管瓦片服务。修改瓦片地址后，重新加载地图页面。

### PDF 附件被拒绝

TRIP 只接受 PDF 附件。上传文件需要使用 `application/pdf` 内容类型，并以 `%PDF-` 文件头开头。默认最大大小为 10MiB。把其他文档转换为 PDF，保持文件小于 `ATTACHMENT_MAX_SIZE`，然后重新上传。

### 备份导入返回 HTTP 413

模板 Ingress 允许最大 32MiB 的请求体，TRIP 限制单个归档条目最大 100MiB、声明的总大小最大 500MiB。检查归档大小以及 `BACKUP_IMPORT_MAX_ENTRY_SIZE` 和 `BACKUP_IMPORT_MAX_TOTAL_SIZE` 数值。需要更大归档时，提高 Ingress 的 `proxy-body-size` 注解。

### 修改输入后管理员无法登录

管理员角色属于数据库中第一个注册的账号。已有实例不会因为修改部署输入而创建新的管理员。把 `BOOTSTRAP_ADMIN_USERNAME` 设置为已有用户名并重启 Pod，或使用另一位管理员账号在后台用户列表中重置密码。

### 大型导入时 Pod 重启

备份导入、图片处理和 PDF 处理都运行在 512Mi 内存限制内。检查 Pod 内存曲线，把内存限制提高到下一档实测值，并一次导入一个归档。本模板的 512Mi 限制已通过功能测试和导航测试；更大的归档可能需要更多余量。

### 获取帮助

- [TRIP 文档](https://itskovacs.github.io/trip/docs/intro)
- [TRIP 部署指南](https://itskovacs.github.io/trip/docs/getting-started/deploy)
- [TRIP 配置参考](https://itskovacs.github.io/trip/docs/getting-started/configuration)
- [TRIP GitHub Issues](https://github.com/itskovacs/trip/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

TRIP 使用 [MIT License](https://github.com/itskovacs/trip/blob/1.50.1/LICENSE) 授权。本模板是独立的部署定义，与 TRIP 项目不存在隶属或背书关系。本 Sealos 模板遵循 templates 仓库的许可证。
