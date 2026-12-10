# 在 Sealos 上部署和托管 Libre Closet

Libre Closet 是一款自托管衣橱整理应用，可用于记录服装、搭配造型、安排穿搭计划，并把衣橱共享给家人或造型师。本 Sealos 模板运行官方 Libre Closet 0.6.0 镜像，默认启用 JWT 账号、SQLite 和本地图片存储，也可以选用 KubeBlocks PostgreSQL 16.4 与私有 Sealos 对象存储。

![Libre Closet 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libre-closet/website-screenshot.webp)

## 关于在 Sealos 上托管 Libre Closet

Libre Closet 把服装照片、分类、品牌、尺码、颜色、洗涤说明、造型组合、每周穿搭日历和天气信息放在一个私有空间里。上传照片时，应用会自动压缩为 WebP 并移除背景；安装为 PWA 后，手机端也能像独立应用一样使用衣橱。

默认拓扑由一个 StatefulSet 和一个应用容器组成，容器监听 `3000` 端口，`/app/data` 挂载 1Gi 持久卷，SQLite 数据库位于 `/app/data/sqlite3.db`，服装图片也保存在同一目录。这个紧凑配置适合个人或家庭衣橱，并把全部应用状态保留在一个持久卷中。

两个布尔输入可以切换存储层。`enable_postgresql=true` 会创建 KubeBlocks PostgreSQL 16.4 集群、数据库初始化 Job、`wait-for-postgres` 初始化容器，以及一份修正后的 0.6.0 PostgreSQL 迁移脚本。`enable_s3_storage=true` 会创建私有 Sealos `ObjectStorageBucket`，把服装图片从本地卷迁移到对象存储。两个输入可以组合使用，因此同一套模板既能运行 PostgreSQL 加本地图片，也能运行 SQLite 加 S3 图片。

## 常见使用场景

- **个人衣橱目录**：拍摄并记录服装的品牌、尺码、颜色、备注和洗涤说明，按分类浏览和筛选。
- **造型搭配**：在可视化搭配器中组合上装、下装、鞋履和配饰，保存为常用造型。
- **每周穿搭安排**：把造型分配到日历日期，标记已经穿过的搭配，并在手机上查看整周计划。
- **天气辅助穿搭**：在安排未来日期时查看 Open-Meteo 天气预报，按温度和天气选择服装。
- **衣橱共享**：通过邀请链接把衣橱共享给伴侣、朋友或造型师，并分别授予查看或编辑权限。
- **私有图片托管**：把服装照片保存在本地持久卷或私有 Sealos 对象存储桶中，不依赖第三方图片服务。

## Libre Closet 托管依赖

模板会创建 Libre Closet StatefulSet、随机 JWT 签名密钥、存储模式或数据库模式 ConfigMap、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。默认路径额外创建 1Gi 应用持久卷。PostgreSQL 路径额外创建 KubeBlocks PostgreSQL 16.4 集群、数据库初始化 Job、`wait-for-postgres` 初始化容器、RBAC 资源和迁移补丁 ConfigMap。S3 路径额外创建私有 `ObjectStorageBucket`，并读取 Sealos 管理的对象存储 Secret。

### 部署依赖

- [Libre Closet 官方网站](https://librecloset.lazz.tech) - 在线演示、注册入口和产品介绍
- [Libre Closet GitHub 仓库](https://github.com/Lazztech/Libre-Closet) - 源码、版本、讨论区和问题跟踪
- [官方自托管指南](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#self-hosting) - Docker 运行、Compose 示例、环境变量和部署建议
- [官方 Dockerfile](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/docker/Dockerfile) - 已发布镜像的构建定义
- [Libre Closet 版本发布](https://github.com/Lazztech/Libre-Closet/releases) - 版本说明和镜像标签
- [Libre Closet 容器镜像](https://github.com/Lazztech/Libre-Closet/pkgs/container/libre-closet) - GHCR 已发布镜像
- [Libre Closet 讨论区](https://github.com/Lazztech/Libre-Closet/discussions) - 社区求助和部署交流

## 实现细节

**架构组件：**

- **Libre Closet StatefulSet**：单副本，一个应用容器，运行固定摘要的官方镜像并监听 `3000` 端口。
- **应用容器**：运行 NestJS 服务，启动时执行 MikroORM 迁移，提供衣橱页面和 `/file/<name>` 图片路由，并把运行数据写入 `/app/data`。
- **默认应用卷**：1Gi ReadWriteOnce 持久卷挂载到 `/app/data`，保存 `sqlite3.db` 和本地 WebP 服装图片。
- **`storage-mode` ConfigMap**：本地存储路径创建，设置 `FILE_STORAGE_TYPE=local`。
- **`database-mode` ConfigMap**：SQLite 路径创建，设置 `DATABASE_TYPE=sqlite` 和 `DATABASE_SCHEMA=/app/data/sqlite3.db`。
- **`wait-for-postgres` 初始化容器**：PostgreSQL 路径启用，等待生成的凭据可以查询 `libre_closet` 数据库。
- **KubeBlocks PostgreSQL 集群**：一个 `postgresql-16.4.0` 副本，1Gi 数据卷，并生成数据库连接 Secret。
- **PostgreSQL 初始化 Job**：幂等创建 `libre_closet` 数据库，为应用启动做准备。
- **工作负载 ConfigMap**：PostgreSQL 路径创建与 StatefulSet 同名的 ConfigMap，保存修正后的 `Migration20260612010041.js`；`-cm` 卷把它挂载到镜像原文件之上，确保 `garment.color` 保持 `varchar(255)`。
- **私有对象存储路径**：创建 `policy: private` 的 `ObjectStorageBucket`，应用从 Sealos 管理的 Secret 读取端点、桶名、访问密钥和私钥。
- **Service 与 Ingress**：ClusterIP Service 把 `80` 端口转发到容器的 `http` 命名端口；Ingress 发布生成的域名，启用 TLS 跳转、32Mi 请求体、64k 缓冲区和 300 秒代理超时。
- **Sealos App 入口**：桌面快捷方式，打开生成的公网 HTTPS 地址。
- **安全上下文**：Pod 以 UID/GID `1000` 运行，启用 `RuntimeDefault` seccomp，关闭权限提升并丢弃全部 Linux capabilities。

**配置：**

- **镜像**：`ghcr.io/lazztech/libre-closet:0.6.0@sha256:65d1e30cab596ad2b1c4a163a7c8bde61cc7e39d724e302730f8dfdf3ef955ae`
- **应用设置**：`NODE_ENV=production`、`APP_NAME=Libre Closet`、`PORT=3000`、`TZ=Asia/Shanghai` 和 `SITE_URL=https://<app_host>.<Sealos 域名>`
- **认证**：`AUTH_ENABLED=true`、`DISABLE_REGISTRATION=false`；账号使用邮箱加密码，每个账号拥有独立衣橱
- **会话签名**：`ACCESS_TOKEN_SECRET` 由模板默认值生成 64 位随机字符串，实例运行期间必须保持不变
- **PWA 与提示**：`PWA_ENABLED=true`、`SUPPORTER_PROMPT_ENABLED=false`
- **默认数据库**：`DATABASE_TYPE=sqlite`，`DATABASE_SCHEMA=/app/data/sqlite3.db`
- **可选数据库**：`DATABASE_TYPE=postgres`、`DATABASE_SCHEMA=libre_closet`，主机、端口、用户和密码来自 KubeBlocks 连接 Secret；集群内网络关闭数据库 SSL
- **默认文件存储**：`FILE_STORAGE_TYPE=local`，图片与 SQLite 数据库一起保存到 `/app/data`
- **可选对象存储**：`FILE_STORAGE_TYPE=object`、`OBJECT_STORAGE_ENDPOINT=https://<Sealos 对象存储域名>`、`OBJECT_STORAGE_REGION=us-east-1`、路径风格请求，以及生成的桶名与密钥
- **健康检查**：启动、就绪和存活探针访问 `/`；启动探针每 5 秒重试，最多 60 次，就绪探针每 5 秒检查，存活探针每 20 秒检查
- **持久化**：所有模式都使用 `/app/data` 的 1Gi 卷；PostgreSQL 数据保存在独立的 KubeBlocks 数据卷，S3 图片保存在对象存储桶
- **请求限制**：Ingress 接受最大 32Mi 的图片；应用把上传照片压缩为最长边 1080 像素的 WebP
- **首次启动**：MikroORM 自动执行数据库迁移，随后注册页面创建第一个账号

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Libre Closet | 200m | 2 | 25Mi | 256Mi | `/app/data` 1Gi PVC；临时存储请求 1Gi、限制 2Gi |
| `wait-for-postgres` 初始化容器（PostgreSQL 模式） | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 初始化 Job（PostgreSQL 模式） | 50m | 500m | 12Mi | 128Mi | 仅数据库 |
| KubeBlocks PostgreSQL（PostgreSQL 模式） | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |

Sealos 线上验证覆盖注册、退出后登录、创建服装并上传 4000 × 4000 PNG、背景移除、创建造型、衣橱回读，以及 Pod 重建后账号、服装、造型和图片全部保留且零重启。内存稳定在 `133Mi` 左右，大图上传峰值约 `190Mi`。`500m` CPU 限制下 CFS 节流约 `10.7%`，`1` CPU 限制下约 `32%`，最终 `2` CPU 限制保持在 `2%` 左右。

## 为什么在 Sealos 上部署 Libre Closet？

- **一键创建完整栈**：用同一个模板创建应用、可选 PostgreSQL、可选私有桶、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：直接获得公网 TLS 域名，无需自行维护证书或边缘代理。
- **持久化衣橱数据**：账号、服装、造型、日程和图片在 Pod 重建后继续保留。
- **灵活存储**：从单个 SQLite 持久卷起步，需要时启用 KubeBlocks PostgreSQL，并把图片迁移到私有对象存储桶。
- **手机端 PWA**：把衣橱安装到手机主屏幕，利用离线缓存保持界面可用。
- **Kubernetes 可观测性**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、卷、数据库状态和资源卡片。
- **按量付费容量**：从实测资源起步，随着衣橱增长提高 CPU、内存或存储。

## 部署指南

1. 打开 [Libre Closet 模板](https://sealos.io/products/app-store/libre-closet)，点击 **立即部署**。
2. 保留生成的应用名称和域名，按需要选择 `enable_postgresql` 和 `enable_s3_storage` 对应的存储拓扑。
3. 提交部署。典型部署在 2-3 分钟内完成；首次拉取镜像和新建 PostgreSQL 集群可能更久。
4. StatefulSet 以及所选数据库进入 Ready 后，打开公网 HTTPS 地址。
5. 打开 `/auth/register`，用邮箱和密码创建第一个账号并提交。整个过程不需要邮箱验证。
6. 创建一件服装并上传照片，确认衣橱列表显示处理后的 WebP 图片。
7. 创建一个造型，把服装加入对应分类槽位并保存，然后打开造型列表确认核心流程。
8. 打开日历为造型安排日期；需要手机访问时，从浏览器菜单把站点安装为 PWA。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。模板启用认证并保持开放注册，第一次访问 `/auth/register` 即可创建账号。Libre Closet 没有默认邮箱或密码，第一个账号会获得自己的衣橱，并单独使用一个用户身份。

密码至少 8 位，并包含一个大写字母、一个小写字母和一个数字。注册成功后应用写入会话 Cookie 并打开个人资料页，衣橱可以从顶部导航或手机底部导航进入。后续每个账号相互隔离并拥有独立衣橱；衣橱共享通过个人资料页的邀请链接完成。

退出登录使用 `/auth/logout`，重新登录使用 `/auth/login`。模板没有配置 SMTP，忘记密码邮件无法送达。请妥善保管账号密码；没有 SMTP 的实例没有邮件找回路径。需要邮件重置时，补充官方 `EMAIL_FROM_ADDRESS`、`EMAIL_TRANSPORT` 和 `EMAIL_API_KEY` 变量并重启 StatefulSet。

JWT 签名密钥在每次部署时生成一次，并保存在 StatefulSet 环境变量中。升级现有实例时保持相同的 `ACCESS_TOKEN_SECRET`；更换密钥会让全部已登录会话失效。

## 使用 Libre Closet

- **衣橱**：添加服装的名称、分类、品牌、尺码、颜色、购买日期、洗涤说明、备注和照片。
- **照片处理**：上传相机或相册图片，应用自动缩放、转换为 WebP 并移除背景。
- **造型**：在可视化搭配器中按分类组合服装，保存后从造型列表重新打开。
- **日历**：把造型分配到日期，标记已经穿过，并查看每周安排。
- **天气**：打开已安排的日期查看实例所在区域的 Open-Meteo 预报，预报缓存 30 分钟。
- **共享**：从个人资料页创建邀请链接，为对方选择查看或编辑权限。
- **PWA**：把站点安装到手机主屏幕，获得独立窗口和离线应用外壳。

## 可选 PostgreSQL

设置 `enable_postgresql=true` 会创建 KubeBlocks PostgreSQL 16.4 集群、`libre_closet` 数据库、数据库初始化 Job 和 `wait-for-postgres` 初始化容器。应用随后把用户、服装、造型、日程、共享和文件元数据保存到 PostgreSQL，图片继续使用所选择的文件后端。

固定版本的 0.6.0 镜像自带一个 PostgreSQL 迁移，会把 `garment.color` 改成 `smallint`，而应用写入 `black` 等字符串颜色值。模板从 `pg-migration-patch` ConfigMap 挂载修正后的迁移，使列保持 `varchar(255)`。全新 PostgreSQL 实例的线上验证确认了列类型、账号注册、服装创建、造型创建，以及 Pod 重建后的数据持久化。

把已有 SQLite 实例切换到 PostgreSQL 需要迁移数据；模板不会自动把 SQLite 文件导入集群。生产实例修改 `enable_postgresql` 前，请先导出或重新创建衣橱数据。

## 可选 S3 存储

设置 `enable_s3_storage=true` 会创建私有 Sealos `ObjectStorageBucket`。服装图片通过认证后的 S3 API 上传，应用通过 `/file/<uuid>.webp` 提供访问。用户、造型、日程和文件元数据继续保存在 SQLite 或 PostgreSQL。

线上验证上传了一张服装图片，经应用回读返回 HTTP `200`，在私有桶中可以列出该对象，匿名对象请求返回 HTTP `403`，并且 Pod 重建后图片仍可访问。桶使用 Sealos 外部端点、`us-east-1` 区域和路径风格寻址。

把已有本地存储实例切换到 S3 需要把 `/app/data` 中的图片复制到桶；模板从空桶和新的图片索引开始。请保持桶为私有，并通过应用认证或预签名 URL 访问。

## 扩缩容

模板固定一个 StatefulSet 副本，并把 Sealos 最小和最大副本数都设为 `1`。SQLite 和 ReadWriteOnce 应用卷使用单写入模型，因此受支持的扩缩容路径是纵向调整：在 Libre Closet 资源卡片上提高 CPU 和内存，以应对大图处理、多人同时编辑或 PWA 缓存增长。

实测配置使用 `2` CPU 限制，使冷启动和图片处理期间的 CFS 节流保持在 `2%` 左右。`500m` 限制实测约 `10.7%` 节流，`1` CPU 限制约 `32%`，更低限制适合安静的单用户实例。测试流程的内存始终低于 `190Mi`；建议至少保留 `256Mi` 余量，超大照片背景移除接近限制时继续上调。

应用卷为 1Gi，可以从 StatefulSet 的卷声明或 Sealos 卷资源卡片扩容。PostgreSQL 数据增长在独立的 1Gi KubeBlocks 数据卷上，可以从数据库资源卡片扩容。启用 S3 后，图片增长发生在私有桶中，应用卷只保存 SQLite 数据和临时文件。

水平扩容需要共享数据库、共享图片存储和经过负载均衡审查的 Service。模板保持单副本，因为默认拓扑依赖单个 SQLite 文件和 ReadWriteOnce 卷。

## 故障排查

### PostgreSQL 模式下 Pod 一直停留在 `Init:0/1`

查看 `wait-for-postgres` 初始化容器日志。确认 KubeBlocks PostgreSQL 集群为 `Running`、`<app-name>-pg-conn-credential` Secret 存在，并且 PostgreSQL 初始化 Job 已完成。托管数据库启动期间，初始化容器最多重试六分钟。

### PostgreSQL 模式下创建服装返回 HTTP 500

响应包含 `invalid input syntax for type smallint` 时，数据库仍使用 0.6.0 原始的 `garment.color` 列类型。确认与 StatefulSet 同名的 ConfigMap 存在、Pod 把其中的 `Migration20260612010041.js` 键挂载到 `/app/dist/dal/migrations/postgres/Migration20260612010041.js`，并确认列类型为 `character varying`：

```bash
kubectl exec -n <namespace> <app-name>-pg-postgresql-0 -- \
  psql -U postgres -d libre_closet -c \
  "SELECT data_type FROM information_schema.columns WHERE table_name='garment' AND column_name='color';"
```

对于在此模板修订之前创建的实例，执行一次 `ALTER TABLE garment ALTER COLUMN color TYPE varchar(255) USING color::varchar(255);`，然后重启应用。

### 启用 S3 后图片上传失败

确认私有 `ObjectStorageBucket` 存在，并且 `object-storage-key` Secret 和桶级 Secret 都存在。`OBJECT_STORAGE_ENDPOINT` 必须包含 `https://`，区域必须为 `us-east-1`，路径风格寻址必须保持开启。匿名对象请求按设计返回 HTTP `403`；请通过认证后的应用或预签名 URL 验证访问。

### 注册被跳转到登录页

`DISABLE_REGISTRATION=true` 会关闭公开注册，并把 `/auth/register` 跳转到 `/auth/login`。模板设置为 `false`；如果该值被修改，请恢复并重启 StatefulSet。已有账号仍可正常登录。

### 密码重置邮件一直收不到

模板没有 SMTP 配置，重置接口无法发信。按照[官方配置表](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#configuration)补充 `EMAIL_FROM_ADDRESS`、`EMAIL_TRANSPORT` 和 `EMAIL_API_KEY`，然后重启 StatefulSet。没有 SMTP 时请保管原始凭据；密码丢失后可以创建新账号，每个账号拥有独立衣橱。

### 升级后 PWA 仍显示旧界面

Service Worker 会缓存应用资源。关闭已安装的 PWA，清除站点数据或从浏览器重新安装，然后重新打开公网地址。普通浏览器强制刷新可以更新网页视图。

### 获取帮助

- [Libre Closet 自托管指南](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#self-hosting)
- [Libre Closet GitHub Issues](https://github.com/Lazztech/Libre-Closet/issues)
- [Libre Closet 讨论区](https://github.com/Lazztech/Libre-Closet/discussions)
- [Libre Closet 版本发布](https://github.com/Lazztech/Libre-Closet/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Libre Closet 使用 [GNU Affero General Public License v3.0](https://github.com/Lazztech/Libre-Closet/blob/main/LICENSE) 许可证。本 Sealos 模板使用 templates 仓库许可证。
