# 在 Sealos 上部署和托管 Dreeve

Dreeve 是一个自托管的运动与健身数据面板，提供活动导入、训练负荷分析、装备追踪、赛段、热力图和长期趋势。本模板将 Dreeve 5.9.4 部署到 Sealos Cloud，以单副本 StatefulSet 运行 Web 应用和后台守护进程，并共享持久化 SQLite 存储。

![Dreeve 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dreeve/website-screenshot.webp)

## 关于托管 Dreeve

Dreeve 可以从监控目录或管理员面板导入 FIT、TCX 和 GPX 活动文件。Web 容器提供数据面板和管理界面，守护进程容器负责导入、自动化规则、维护任务和通知。两个容器使用同一个官方镜像，并挂载相同的数据库、文件、渲染缓存、监控目录和备份卷。

部署使用位于 `/var/www/storage/database/dreeve.db` 的 SQLite 数据库，在 `/var/www/storage/files` 保存上传的活动文件，在 `/var/www/build` 生成缓存，在 `/var/www/watch` 接收待导入文件，并在 `/var/www/backups` 保存本地备份。五个 1Gi ReadWriteOnce 卷将这些目录分开，并在 Pod 替换后继续保留数据。

Sealos 自动提供公网 HTTPS 地址、Service、Ingress、持久化卷和桌面 App 入口。首位管理员使用部署时设置的密码登录，完成运动员资料后即可导入活动并浏览数据面板。

## 常见使用场景

- **骑行与跑步历史**：将多年的 FIT、TCX 和 GPX 文件汇总到一个训练面板。
- **训练负荷复盘**：对比体能、疲劳、状态、周训练量和分运动趋势。
- **装备维护**：追踪自行车、跑鞋和其他装备的里程与使用情况。
- **路线与赛段分析**：查看热力图、赛段成绩、个人最佳和活动地点。
- **私有健身档案**：在自有基础设施上保存活动文件与统计数据。
- **本地自动化**：定时执行导入、自动化规则、备份和通知，无需托管账户。

## 托管 Dreeve 的依赖项

模板包含 Dreeve Web 容器、Dreeve 守护进程、五个持久化卷、Service、HTTPS Ingress 和 Sealos App 入口。部署不需要外部数据库、缓存或对象存储。

### 部署依赖

- [Dreeve 官网](https://dreeve.app/) - 产品介绍、功能演示和在线 Demo
- [Dreeve 文档](https://docs.dreeve.app/) - 安装、导入、集成和管理说明
- [Docker 安装指南](https://docs.dreeve.app/getting-started/installation/) - 官方 Compose 拓扑和环境变量
- [Kubernetes 安装指南](https://docs.dreeve.app/getting-started/installation-on-k8s/) - 官方应用与守护进程 Pod 布局
- [Dreeve GitHub 仓库](https://github.com/dreeveapp/dreeve) - 源码、Issue 和版本记录
- [Dreeve 版本发布](https://github.com/dreeveapp/dreeve/releases) - 版本说明和升级记录

## 实现细节

**架构组件：**

- **Dreeve Web StatefulSet**：单副本运行 `robiningelbrecht/dreeve:v5.9.4`，容器端口为 `8080`。
- **Web 容器**：调用官方 FrankenPHP 入口，执行数据库迁移并提供数据面板和管理面板。
- **守护进程容器**：运行 `bin/console app:daemon:run`，处理文件导入、自动化规则、定时维护和通知。
- **数据库卷**：1Gi 卷挂载到 `/var/www/storage/database`，保存共享 SQLite 数据库。
- **文件卷**：1Gi 卷挂载到 `/var/www/storage/files`，保存已导入活动及相关数据。
- **构建缓存卷**：1Gi 卷挂载到 `/var/www/build`，保存共享渲染缓存。
- **监控目录卷**：1Gi 卷挂载到 `/var/www/watch`，接收自动导入文件。
- **备份卷**：1Gi 卷挂载到 `/var/www/backups`，保存 Dreeve 生成的本地备份。
- **Service 与 Ingress**：ClusterIP Service 暴露 `80` 端口，Sealos 提供 HTTPS 域名。
- **App 入口**：在 Sealos 桌面创建指向公网地址的快捷入口。

**配置：**

- **镜像**：`robiningelbrecht/dreeve:v5.9.4`
- **管理员用户名**：`admin`
- **管理员密码**：部署时必填的 `admin_password` 输入项
- **会话密钥**：`APP_SECRET` 自动生成 64 位随机值。
- **公网地址**：`APP_URL` 使用 Sealos 生成的 HTTPS 域名。
- **导入模式**：`IMPORT_MODE=files` 启用监控目录和上传页面的 FIT、TCX、GPX 导入。
- **时区**：`TZ=Asia/Shanghai`，可在 StatefulSet 中修改。
- **代理信任**：`TRUSTED_PROXIES=private_ranges` 接收 Sealos Ingress 转发的客户端信息。
- **PHP 内存**：挂载的 `memory-limit.ini` 设置 `memory_limit = 1024M`；普通个人使用时容器内存上限为 `128Mi`。
- **健康检查**：启动、就绪和存活探针访问 `8080` 端口的 `/`；守护进程启动探针等待 SQLite 文件。
- **密码哈希**：启动包装脚本根据部署密码生成 `ADMIN_PASSWORD_HASH`，随后调用官方入口。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 |
| --- | ---: | ---: | ---: | ---: |
| Dreeve Web | 100m | 1 | 12Mi | 128Mi |
| Dreeve 守护进程 | 100m | 1 | 12Mi | 128Mi |

线上验证覆盖管理员登录、运动员资料设置、GPX 上传、文件导入、活动列表、数据面板，以及替换 Pod 后账号、资料和活动继续保留。由于生成的 bcrypt 哈希会改变会话身份，替换 Pod 后需要重新登录。Web 容器使用约 `88Mi`，守护进程使用约 `30Mi`，两个容器均无重启。`500m` CPU 上限在冷启动期间约有 89% 的采样 CFS 周期被限流，`1` CPU 则仅约 5%，因此采用 `1` CPU。大文件导入或大规模活动库需要提高内存上限；上游对完整历史处理建议预留更多余量。

## 为什么在 Sealos 上部署 Dreeve？

- **一键部署**：同时创建 Web、守护进程、五个存储卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：直接获得公网 TLS 域名，无需自行配置反向代理。
- **持久化 SQLite 存储**：数据库、活动、缓存、导入目录和备份在 Pod 替换后继续保留。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话框查看日志、Pod、存储和资源使用。
- **资源可控**：随着数据增长，在 StatefulSet 资源卡片中调整 CPU、内存和存储。
- **按量计费基础设施**：为个人健身档案分配实际需要的计算与存储资源。

## 部署指南

1. 打开 [Dreeve 模板](https://sealos.io/products/app-store/dreeve)，点击 **Deploy Now**。
2. 输入至少 12 个字符的管理员密码，并保留自动生成的应用名和域名。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，Dreeve 会跳转到 `/admin/login`。
5. 使用用户名 `admin` 和第 2 步设置的密码登录。
6. 填写运动员资料并保存。
7. 返回应用，在 **File upload** 上传 FIT、TCX 或 GPX 文件，导入完成后查看 **Activities** 和数据面板。

## 登录与访问

管理员登录页位于 `/admin/login`。用户名为 `admin`，密码是部署时填写的 `admin_password`。运行中的容器只保存该密码的 bcrypt 哈希，会话密钥自动生成并持久化。

守护进程每五分钟执行一次文件导入。上传文件后也可以手动触发导入：

```bash
POD=$(kubectl get pod -n <namespace> -l app=<app-name> -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n <namespace> "$POD" -c daemon -- bin/console app:import:files --no-interaction
```

通过 **File upload** 上传文件，或将文件复制到 Web 容器的 `/var/www/watch`。管理面板还提供活动管理、装备、自动化规则、备份和系统设置。

## 导入活动

支持 `.fit`、`.tcx` 和 `.gpx` 格式。上传后 Dreeve 保存源文件，并由守护进程处理。活动列表显示已导入活动，数据面板计算距离、移动时间、爬升、训练负荷、连续运动、热力图和里程碑。

批量导入历史数据时，可将文件复制到监控卷并执行登录章节中的导入命令。大规模历史需要更多内存和 CPU；导入前应监控守护进程重启情况，并适时提高容器上限。

## 扩缩容

StatefulSet 应保持单副本。Web 和守护进程共享同一个 SQLite 数据库及 ReadWriteOnce 卷，多副本会产生并发写入和独立存储。通过在 StatefulSet 资源卡片中提高 CPU 和内存进行纵向扩容。

模板为普通个人档案和常规导入配置每个容器 `1` CPU、`128Mi` 内存。导入大文件、重建缓存或同时服务多个数据面板用户时，应同步提高 Web 和守护进程上限。存储类支持在线扩容时，可通过 Sealos 存储界面扩展五个卷。

## 故障排查

### 登录页拒绝管理员密码

使用新的 `admin_password` 重新部署。启动包装脚本会用该输入生成新的 bcrypt 哈希，会话密钥保持稳定。确认用户名是 `admin`，并检查外部密钥管理器是否截断了密码。

### 上传文件一直停留在队列中

守护进程每五分钟执行一次导入。确认两个容器均为 Ready，查看守护进程日志，并使用登录章节中的命令触发 `app:import:files`。无法解析的活动文件会在 **File imports** 中显示错误。

### 导入成功后数据面板仍无活动

导入完成后刷新数据面板。确认导入摘要显示至少一个文件成功导入，再打开 **Activities** 检查活动元数据。派生字段需要重建时，可执行 `app:import:refresh-activities-from-files`。

### 天气或地点信息为空

Dreeve 通过 `api.open-meteo.com`、`archive-api.open-meteo.com` 和 `nominatim.openstreetmap.org` 补全活动天气与反向地理编码。出站连接被阻断或触发限流时，活动仍可正常使用，天气和地点字段会保持为空。恢复对这些域名的访问后，使用活动行的 **Retry weather and reverse geocoding** 操作重试。

### Web 或守护进程容器被 OOMKilled

大文件导入、缓存重建和大规模历史计算比普通浏览消耗更多内存。同步提高两个容器的内存上限，然后重启 Pod。挂载的 PHP `memory_limit` 应不高于容器内存上限。

### Pod 出现 Pod Security 警告

上游 FrankenPHP 镜像以 root 启动，并在官方入口中降低权限，因此模板保留镜像的安全上下文。命名空间可能显示 restricted 配置警告，容器仍可正常运行。请使用允许官方镜像启动流程的命名空间策略。

### 公网地址返回 Ingress 错误

确认 Service 已产生 Endpoints，Ingress 主机名与自动生成的域名一致。检查 Dreeve Web 日志中的迁移或启动错误。超过 Ingress 请求上限的文件会在到达 Dreeve 前被拒绝。

### 获取帮助

- [Dreeve 文档](https://docs.dreeve.app/)
- [Dreeve GitHub Issue](https://github.com/dreeveapp/dreeve/issues)
- [Dreeve Discord](https://discord.gg/p4zpZyCHNc)

## 许可证

本 Sealos 模板供 Sealos Cloud 使用。Dreeve 使用 MIT 许可证；完整文本见 [Dreeve 仓库](https://github.com/dreeveapp/dreeve/blob/master/LICENSE)。
