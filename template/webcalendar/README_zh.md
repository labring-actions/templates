# 在 Sealos 上部署和托管 WebCalendar

WebCalendar 是一款自托管的多用户 PHP 日历，支持共享日程、个人与团队分层日历、重复事件、提醒、iCalendar 导入导出、报表和 RSS 订阅。本 Sealos 模板运行 WebCalendar 1.9.29 官方 Apache 与 PHP 镜像，默认使用 SQLite，可选 KubeBlocks MySQL 8.0，并包含持久化数据卷、公网 HTTPS 入口和经过实测的资源规格。

![WebCalendar 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/webcalendar/website-screenshot.webp)

## 关于 WebCalendar 托管

WebCalendar 为家庭、团队、俱乐部、学校和小型组织提供浏览器端共享日历。用户可以维护私人日历，把选定的日历层共享给其他账号，发布只读视图，按类别组织事件，邀请参与者，填写地点和描述，并导出或订阅 iCalendar 数据。月、周、日、年、议程和搜索视图在桌面端与移动端浏览器中展示同一批记录。

本模板创建一个 Apache 与 PHP StatefulSet、一个初始化容器、一个 ConfigMap、一个 1Gi 数据卷、一个 ClusterIP Service、一个根路径 HTTPS Ingress 和一个 Sealos 应用入口。默认分支把日历数据保存在 `/data/webcalendar.sqlite3`。设置 `enable_mysql=true` 后会增加一个单副本 KubeBlocks MySQL 8.0.30 集群及其 1Gi 数据卷，并把同一套表结构保存在 `webcalendar_php8` 数据库。

Headless 安装器使用必填的 `admin_login` 和 `admin_password` 输入创建首个管理员，通过 Apache 403 规则关闭浏览器安装向导，并把公网地址和时区写入应用配置。日历数据和管理员记录保存在持久化存储中，Pod 替换后继续可用。

## 常见使用场景

- **团队共享排期**：集中发布团队事件、班次、值班轮换、截止日期和办公室日历。
- **家庭与个人计划**：把私人日历与家庭共享事件、提醒组合在一起。
- **俱乐部与社区日历**：发布会议、比赛、排练、志愿班次和公开活动。
- **教育排课**：协调课程、考试、学期日期、教室占用和家长可见活动。
- **资源预订**：预订会议室、设备、车辆等共享资源，并通过日历视图检查冲突。
- **日历集成**：导入导出 iCalendar 文件，通过 RSS 订阅，并用稳定地址连接外部客户端。

## WebCalendar 托管依赖

模板提供 Web 运行时、安装器、数据库分支、持久化存储、自动生成的内部凭据、健康探针、HTTPS 路由以及经过实测的请求和限制。命名空间需要容纳一个 WebCalendar Pod 和一个可选 KubeBlocks MySQL Pod，声明限制最高为 `1` CPU 和 `640Mi` 内存；启用托管数据库时，还需要 `1Gi` 应用存储和 `1Gi` MySQL 存储。

核心日历功能在命名空间内部即可工作。邮件提醒需要在 WebCalendar 管理页面配置 SMTP 服务。LDAP、IMAP、HTTP 认证和自定义认证桥接属于可选的上游集成。公开日历订阅和 iCalendar 客户端使用生成的 HTTPS 域名。

SQLite 分支适合单应用副本的个人和小团队部署。MySQL 分支把数据库放到应用 Pod 之外，适合更大的日历、由 KubeBlocks 管理的备份，以及数据规模会超过单个 SQLite 文件的部署。

### 部署依赖

- [WebCalendar 官网](https://www.k5n.us/webcalendar/) - 产品概览、功能列表、截图、下载和版本记录
- [WebCalendar Docker 指南](https://www.k5n.us/webcalendar/webcalendar-docker/) - 官方容器部署说明和镜像用法
- [WebCalendar GitHub 仓库](https://github.com/craigk5n/webcalendar) - 源代码、版本、翻译、Wiki 和问题跟踪
- [WebCalendar v1.9.29 版本](https://github.com/craigk5n/webcalendar/releases/tag/v1.9.29) - 本模板使用的上游版本
- [安装指南](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docs/installation.md) - Web 向导、Headless CLI、环境变量、数据库设置和升级说明
- [生产 Docker Compose](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docker/docker-compose-prod.yml) - 官方 MariaDB 与 WebCalendar 容器拓扑
- [WebCalendar 镜像](https://hub.docker.com/r/craigk5n/webcalendar) - 已发布的 Apache 与 PHP 镜像标签
- [WebCalendar GitHub Issues](https://github.com/craigk5n/webcalendar/issues) - 上游缺陷报告和支持
- [WebCalendar Wiki](https://github.com/craigk5n/webcalendar/wiki) - 社区文档和运维说明
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **WebCalendar StatefulSet**：一个运行在 `80` 端口的 Apache 与 PHP 8.4 容器，提供应用、登录、日历视图、报表、iCalendar 端点和 RSS 订阅。
- **安装初始化容器**：使用同一个 WebCalendar 镜像，校验管理员输入，按环境变量运行 `wizard/headless.php`，在全新 MySQL 数据库首次建库后自动重试一次，并通过 `/opt/sealos/configure.php` 写入运行时设置。
- **WebCalendar ConfigMap**：挂载 Headless 安装脚本、设置写入脚本、拒绝 `/wizard/` 的 Apache 规则，以及包含 `Asia/Shanghai` 时区和 `128M` 内存限制的 PHP 配置。
- **应用数据卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/data`，保存 `/data/webcalendar.sqlite3` 和 `/data/cache` 查询缓存。
- **KubeBlocks MySQL Cluster**：在 `enable_mysql=true` 时创建；包含一个 `ac-mysql-8.0.30-1` MySQL 组件、一个副本、`webcalendar_php8` 数据库、1Gi 数据卷，以及 `<app-name>-mysql-conn-credential` Secret 中的连接凭据。
- **MySQL 支持资源**：ServiceAccount、Role 和 RoleBinding 带上 Sealos 数据库提供方使用的 `sealos-db-provider-cr` 标签。
- **应用 Service**：ClusterIP Service 把 WebCalendar 的 `80` 端口提供给 Ingress 和内部客户端。
- **MySQL Service**：KubeBlocks 暴露 `3306` 端口的可写 MySQL 端点，以及包含 MySQL 管理和 exporter 端口的 Headless Service。
- **根路径 Ingress**：发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体限制、64k 请求头和代理缓冲区、300 秒上游超时，以及静态资源 30 天缓存。
- **Sealos 应用入口**：一个 `app.sealos.io/v1` 链接，可从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **运行时安全**：Pod 以 UID 和 GID `33` 运行，使用 `RuntimeDefault` seccomp，关闭权限提升，丢弃全部 Linux capabilities，并关闭服务账号令牌挂载。

**配置：**

- **镜像**：`craigk5n/webcalendar:1.9.29-php8-apache@sha256:5ece0e49b0d4c792d339e4124fc9997af46f368ee1621242d19e612e68ac883b`。
- **公网地址**：`WEBCALENDAR_SERVER_URL`、应用设置 `SERVER_URL`、Ingress 和 App 入口统一使用 `https://<app_host>.<Sealos 域名>`。
- **端口与探针**：容器监听 `80/tcp`；启动、就绪和存活探针通过 HTTP 请求 `/login.php`。
- **管理员输入**：`admin_login` 至少包含三个字母、数字、下划线或连字符；`admin_password` 至少包含八个字符。两个输入均为必填，并且没有默认凭据。
- **首次启动行为**：只有在用户表中没有管理员时，Headless 安装器才会创建管理员。安装输入用于初始化首个管理员，后续部署保留已有密码。
- **数据库模式**：`enable_mysql=false` 选择 `/data/webcalendar.sqlite3` 的 SQLite；`enable_mysql=true` 通过 KubeBlocks 连接 Secret 选择 `webcalendar_php8` MySQL 数据库。
- **MySQL 初始化**：安装器创建数据库，在基础表和首个管理员就绪前自动重试，并在管理员已存在时跳过管理员创建。
- **运行时设置**：`TIMEZONE`、`SERVER_TIMEZONE` 和 PHP `date.timezone` 使用 `Asia/Shanghai`；`TZ` 把同一时区应用到容器进程。
- **PHP 限制**：`memory_limit=128M`、`upload_max_filesize=32M`、`post_max_size=32M`。
- **上传路径**：Ingress 接受最大 `32m` 的请求体，与 PHP 上传和 POST 限制保持一致。
- **向导访问**：`/wizard/` 按设计返回 HTTP 403；Headless 安装器负责受支持的首次启动配置。
- **持久化**：应用卷为 1Gi，挂载到 `/data`；可选 MySQL 组件使用 KubeBlocks 管理的独立 1Gi 卷。
- **时区与语言**：界面语言跟随浏览器偏好，存储时间戳和服务器设置使用配置好的 `Asia/Shanghai` 时区。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebCalendar 容器 | 50m | 500m | 12Mi | 128Mi | 1Gi，挂载到 `/data` |
| `install` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/data` 卷 |
| MySQL 8.0.30 组件 | 50m | 500m | 51Mi | 512Mi | 1Gi 数据卷 |

Sealos 线上验证覆盖了两个数据库分支。SQLite 分支完成了管理员登录、两个事件创建、月视图和详情页、包含 39 次已认证 HTTP 请求的 60 秒稳定性窗口，以及 Pod 替换后的持久化验证。MySQL 分支完成了首次启动初始化、登录、两个事件创建、管理页面、包含 36 次已认证 HTTP 请求的 60 秒稳定性窗口，以及 Pod 替换后的持久化验证。应用 CPU 使用保持在 `9m` 到 `21m`，内存使用保持在 `22Mi` 到 `39Mi`，最终稳定性采样期间重启次数为零，CFS 限流周期为零。

## 为什么在 Sealos 上部署 WebCalendar？

- **一键创建日历栈**：用一个模板创建 Web 运行时、安装器、数据库分支、持久化卷、HTTPS 路由和应用入口。
- **共享记录持久化**：Pod 替换后保留用户、事件、类别、参与者和设置。
- **两种数据库模式**：用 SQLite 构建紧凑的个人部署，或启用托管 MySQL 支撑更大的共享日历。
- **公网 HTTPS 访问**：使用 Sealos 生成的证书和域名，从桌面端和移动端浏览器访问。
- **经过实测的资源**：初始规格经过两个数据库分支的登录、事件创建、管理、稳定性和重启持久化验证。
- **私有数据服务**：SQLite 保存在命名空间数据卷中，可选 MySQL 端点只在命名空间内部暴露。
- **Kubernetes 运维**：可从 Canvas 或 Sealos AI 对话查看 StatefulSet、可选 MySQL Cluster、Pod、日志、事件、Service、Ingress 和 PVC。
- **按量调整容量**：从工作负载资源卡调整 CPU 和内存，并随日历历史增长扩展存储。
- **可维护生命周期**：升级镜像或替换 Pod 时保留数据卷。

## 部署指南

1. 打开 [WebCalendar 模板](https://sealos.io/products/app-store/webcalendar)，点击 **Deploy Now（立即部署）**。
2. 输入管理员登录名和密码，选择是否启用托管 MySQL，并保留生成的应用名称和公网域名。
3. 提交部署。典型部署在 2-3 分钟内完成；打开 Canvas 查看 StatefulSet、可选 MySQL Cluster、Service、Ingress、PVC 和 App 入口。
4. 等待 WebCalendar Pod 进入 `1/1 Running`。启用 MySQL 时，等待 MySQL Pod 进入 `4/5 Running`，Cluster 进入 `Running`。
5. 打开 `https://<app-host>/login.php`，使用部署时输入的管理员登录名和密码登录。
6. 在不同日期创建两个事件，打开月视图和日视图，确认两个条目都能显示。
7. 打开 `/admin.php`，检查站点名称、服务器地址、语言、时区、用户、组和日历设置。
8. 导出一个事件的 iCalendar 文件，确认下载文件包含该事件。

## 访问与首次登录

公网入口为 `https://<app-host>/login.php`。初始用户名和密码来自必填的 `admin_login` 和 `admin_password` 模板输入；Headless 安装器在首次启动时创建该管理员。除这两个输入外，模板没有默认 `admin` 账号，也没有自动生成的管理员密码。

首次登录：

1. 打开 `https://<app-host>/login.php`。
2. 把 `admin_login` 作为用户名，把 `admin_password` 作为密码填入表单。
3. 提交表单，确认进入月视图。
4. 打开 `/admin.php`，检查管理员设置、服务器地址、时区、用户、组和应用默认值。
5. 打开某个日视图，创建事件，确认事件出现在月视图和详情页。
6. 退出登录并重新登录，确认账号已经持久化。

登录输入属于初始化值。后续部署会保留已有管理员密码，即使输入值发生变化。使用 WebCalendar 用户管理页面修改密码和管理其他账号。密码找回属于管理员流程；本模板没有配置基于 SMTP 的自助重置。

浏览器安装向导在 `/wizard/` 被有意阻止。受支持的配置路径是 Headless 安装器，后续配置通过 `/admin.php` 完成。

## 使用 WebCalendar

- **日历视图**：在月、周、日、年、议程和搜索视图之间切换。
- **事件**：创建定时或全天事件，填写描述、地点、类别、优先级、参与者、提醒和访问级别。
- **重复事件**：定义每日、每周、每月、每年、工作日和自定义重复模式。
- **共享日历**：向其他用户、组和资源授予查看或编辑权限。
- **提醒**：配置浏览器可见提醒，并在 SMTP 可用时发送邮件通知。
- **iCalendar**：导入导出 `.ics` 文件，与桌面端和移动端日历客户端互通。
- **RSS 订阅**：把选定的日历视图发布为 RSS 订阅。
- **报表与搜索**：查看事件历史、即将到来的日程和匹配记录。
- **管理**：在 `/admin.php` 管理用户、组、资源、类别、颜色、站点设置、邮件和 MCP Server。

实际验证的部署创建了两个事件，打开了两个事件详情页，月、日和管理视图均返回 HTTP 200，并在替换应用 Pod 后保留了管理员和两个事件。

### 数据存储与 MySQL 分支

默认 SQLite 分支把完整日历数据库保存在 `/data/webcalendar.sqlite3`。1Gi 卷同时保存 `/data/cache`，因此 StatefulSet 替换后账号、事件和配置继续位于同一个卷。

MySQL 分支在单副本 KubeBlocks MySQL 8.0.30 集群中创建 `webcalendar_php8` 数据库。数据库凭据保存在自动生成的连接 Secret 中，应用通过环境变量读取这些凭据。应用数据卷继续挂载，用于缓存数据。

请在首次部署时选定数据库模式。在已有部署上切换 `enable_mysql` 会让应用指向一个空数据库，切换前需要先迁移已有记录。备份时把选定的数据库卷与应用卷放在同一个恢复点。

## 扩缩容

模板把应用固定为一个副本。SQLite 是 ReadWriteOnce 卷上的单写入数据库，MySQL 分支的 PHP 会话文件仍然保存在各自 Pod 内。增加第二个应用副本需要共享会话存储、协调上传和缓存存储，并采用粘性路由或共享会话后端。本模板提供经过验证的单副本部署。

纵向扩缩容可从 WebCalendar 工作负载资源卡完成。已验证规格使用 `50m` CPU 请求、`500m` CPU 限制、`12Mi` 内存请求和 `128Mi` 内存限制。导入大型 iCalendar 文件、启用高负载报表或服务大量并发用户前，优先提高内存。安装初始化容器应保持相同的 CPU 和内存档位，使首次启动初始化拥有相应余量。

应用卷初始为 1Gi。随着 SQLite 数据库、缓存条目和导入文件增长，可以扩展该卷。启用 MySQL 后，事件历史和用户记录增长时单独扩展 KubeBlocks 数据卷。备份时从同一恢复点获取应用卷和 MySQL 卷。

## 故障排查

### Pod 停留在 Init 或首次请求返回 HTTP 502

初始化容器会校验管理员输入，在启用 MySQL 分支时等待数据库，运行表结构安装器，并写入运行时设置。首次启动可能需要几分钟，等待 MySQL Cluster 启动并创建表结构。

```bash
kubectl get pod,pvc,cluster -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 -c install --tail=120
kubectl logs -n <namespace> <app-name>-0 --tail=120
```

MySQL 分支需要确认 MySQL Pod 进入 `4/5 Running`，Cluster 进入 `Running`。安装器在创建全新 MySQL 数据库后会自动重试一次，第二次执行会创建基础表和首个管理员。持续失败时，检查数据库 Secret、MySQL 就绪状态，以及初始化日志中的管理员输入校验信息。

### 使用部署输入无法登录

管理员在首次启动时根据 `admin_login` 和 `admin_password` 创建。后续部署会保留已有管理员密码，即使输入值发生变化。

```bash
kubectl logs -n <namespace> <app-name>-0 -c install --tail=80 | grep -E "Admin user|Admin users"
kubectl exec -n <namespace> <app-name>-0 -- ls -l /data/webcalendar.sqlite3
```

SQLite 分支需要确认 `/data/webcalendar.sqlite3` 存在，并且安装日志报告管理员已创建。MySQL 分支需要确认 Cluster 为 Running，并且连接 Secret 存在。已有密码可通过 WebCalendar 用户管理页面重置。

### 管理页面显示服务器地址警告

初始化容器通过 `/opt/sealos/configure.php` 写入 `SERVER_URL`、`TIMEZONE` 和 `SERVER_TIMEZONE`。`/admin.php` 出现警告，说明设置写入没有完成，或者初始化后公网域名发生了变化。

```bash
kubectl logs -n <namespace> <app-name>-0 -c install --tail=120
kubectl exec -n <namespace> <app-name>-0 -- php -r 'echo getenv("WEBCALENDAR_SERVER_URL"), "\n";'
```

公网域名变化后，在 `/admin.php` 更新 **Server URL** 字段，并保持 `WEBCALENDAR_SERVER_URL` 与 Ingress 域名一致。

### `/wizard/` 返回 HTTP 403

模板通过 Apache `LocationMatch` 规则拒绝浏览器安装向导，因为首次启动配置由 Headless 安装器负责。该响应属于预期行为。访问使用 `/login.php`，配置使用 `/admin.php`。只有在运维人员需要执行刻意恢复流程时，才移除该 Apache 规则。

### 上传或导入返回 HTTP 413

Ingress 接受最大 `32m` 的请求体，PHP 接受 `32M` 上传和 POST 请求体。更大的 iCalendar 导入或附件需要同时提高两层限制。

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
kubectl exec -n <namespace> <app-name>-0 -- php -i | grep -E "upload_max_filesize|post_max_size"
```

同步提高 `nginx.ingress.kubernetes.io/proxy-body-size` 和两个 PHP 限制，然后重启 Pod。

### MySQL 分支无法就绪

检查 KubeBlocks Cluster、MySQL Pod 和自动生成的连接 Secret：

```bash
kubectl get cluster,pod,pvc -n <namespace> | grep <app-name>-mysql
kubectl describe cluster -n <namespace> <app-name>-mysql
kubectl logs -n <namespace> <app-name>-mysql-mysql-0 -c mysql --tail=120
```

等待 Cluster 条件报告 `Running`，然后检查 WebCalendar 初始化日志。缺失 Secret 或处于 Pending 的 1Gi 数据卷会阻止应用启动。

### Pod 替换后会话失效

PHP 会话文件保存在应用容器内部，替换 Pod 会让用户退出登录，日历记录继续保存在数据库卷中。滚动更新后重新登录即可。水平扩容需要共享会话后端和经过验证的负载均衡模型。

### 重新部署后日历记录消失

确认 StatefulSet 仍然使用原来的应用卷，并且数据库模式与首次部署一致：

```bash
kubectl get statefulset,pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /data
```

删除 PVC 会移除 SQLite 数据。切换 `enable_mysql` 会选择一个不同的数据库，原有记录仍保留在原来的存储中。恢复原数据卷或原数据库后再向用户提供服务。

### 获取帮助

- [WebCalendar 安装指南](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docs/installation.md)
- [WebCalendar Docker 指南](https://www.k5n.us/webcalendar/webcalendar-docker/)
- [WebCalendar GitHub Issues](https://github.com/craigk5n/webcalendar/issues)
- [WebCalendar Wiki](https://github.com/craigk5n/webcalendar/wiki)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

WebCalendar 使用 [GNU General Public License v2.0](https://github.com/craigk5n/webcalendar/blob/v1.9.29/LICENSE) 许可证。修改、分发或运营该应用前请阅读许可证条款。
