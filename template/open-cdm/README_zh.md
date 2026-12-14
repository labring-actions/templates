# 在 Sealos 上部署和托管 CloudDM

CloudDM 是一个开源数据库开发与管理平台，提供 Web SQL 控制台、基于角色的访问控制、SQL 审计、数据脱敏、审批工作流、数据库 CI/CD，并支持 44 种数据源类型。本 Sealos 模板运行官方 CloudDM 4.9.0 独立镜像，内置 MySQL 元数据库，并提供四个持久卷、HTTPS Ingress 和首次启动初始化向导。

![CloudDM 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-cdm/website-screenshot.webp)

## 关于 CloudDM 托管

CloudDM 为数据库团队提供统一的浏览器工作区，用于查询数据、评审 SQL 变更、授予细粒度访问权限、脱敏敏感字段，并交付经过审批的结构变更。独立镜像将 Console Web 应用、Sidecar 服务和嵌入式 MySQL 数据库打包在同一个容器中，这是官方面向小规模和单实例使用的部署模式。

本模板创建一个 StatefulSet、一个 ClusterIP Service、一个启用 TLS 的 Ingress、一个 Sealos App 入口和四个 1Gi ReadWriteOnce 卷。四个卷分别持久化 CloudDM 配置、日志、应用数据和嵌入式 MySQL 数据。部署过程不需要外部数据库、KubeBlocks 集群、Redis 缓存、对象存储桶或初始化 Job。

首次在浏览器中访问时会打开初始化向导。安装向导会验证嵌入式 MySQL 连接、创建管理员账号，并将初始化状态写入持久卷。初始化完成后再次访问会进入 CloudDM 登录页，已配置的数据源、用户和元数据会在 Pod 替换后继续保留。

## 常见使用场景

- **自托管 SQL 工作区**：在一个浏览器控制台中连接 MySQL、PostgreSQL、Oracle、SQL Server、MariaDB、ClickHouse、MongoDB、Redis 等受支持数据库。
- **数据库访问治理**：通过功能角色以及实例、数据库、模式或表级资源权限组织团队访问。
- **SQL 审核与变更交付**：通过审批工单或发布工作流交付 SQL 变更，并在执行前应用审计与脱敏规则。
- **数据库运维与排障**：在私有部署中浏览元数据、执行 SQL 查询、查看执行计划、导出结果并审阅审计历史。
- **在 Kubernetes 中评估 CloudDM**：先在 Sealos 上使用官方独立镜像、持久存储和 HTTPS 运行 CloudDM，再决定是否采用多区域 Console 与 Sidecar 部署模式。

## CloudDM 托管依赖

本模板提供固定摘要的 CloudDM 独立镜像、StatefulSet、Service、Ingress、App 入口和四个 1Gi ReadWriteOnce 卷。容器内置 MySQL，因此默认元数据库无需外部服务。节点和存储类需要允许镜像以 root 启动，并能够绑定全部四个 `openebs-backup` 声明。

公共访问由 Sealos Ingress 在 `https://<app-host>.<Sealos 域名>` 提供。你在 CloudDM 中添加的数据源必须可从 CloudDM Pod 访问，并具备各自的网络访问条件与凭据。本模板仅运行 CloudDM 独立模式；多区域 Console 与 Sidecar 拓扑、外部元数据库、Git 平台、审批集成和 AI 提供方凭据均不在交付的部署栈内。

### 部署依赖

- [CloudDM 官方网站](https://www.cdmgr.com/) - 产品概览、版本和功能介绍
- [CloudDM 文档](https://www.cdmgr.com/docs/intro/product_intro) - 产品介绍、使用指南和参考文档
- [CloudDM 部署指南](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/guides/deployment.en.md) - 官方独立模式、Docker、Compose、Kubernetes 和集群部署说明
- [CloudDM Docker 快速开始](https://github.com/ClouGence/open-cdm/blob/v4.9.0/README.md#quick-start) - 官方镜像、端口与持久卷示例
- [CloudDM Kubernetes 清单](https://github.com/ClouGence/open-cdm/blob/v4.9.0/package/docker/k8s-alone.yml) - 本模板参考的上游独立模式 Kubernetes 清单
- [CloudDM 常见问题](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) - 部署模式、支持数据库和管理员恢复说明
- [CloudDM GitHub 仓库](https://github.com/ClouGence/open-cdm) - 源代码、版本发布、问题跟踪和贡献指南
- [CloudDM 4.9.0 版本](https://github.com/ClouGence/open-cdm/releases/tag/v4.9.0) - 本模板固定的上游版本
- [CloudDM 容器镜像](https://hub.docker.com/r/bladepipe/cgdm-alone) - 已发布的独立镜像标签
- [CloudDM GitHub 问题跟踪](https://github.com/ClouGence/open-cdm/issues) - 上游缺陷报告和社区支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和 Kubernetes 运维指南

## 实现细节

**架构组件：**

- **CloudDM StatefulSet（`${{ defaults.app_name }}`）**：运行一个固定摘要的独立镜像副本。单个容器同时运行 CloudDM Console、Sidecar 服务和嵌入式 MySQL 进程，在 `8222/tcp` 暴露 Web UI，在 `8008/tcp` 提供内部 Sidecar 服务。
- **运行时环境 ConfigMap（`${{ defaults.app_name }}-env`）**：保存 `MYSQL_EMBEDDED=true` 与自动生成的 `MYSQL_ROOT_PASSWORD`，通过 `envFrom` 注入 CloudDM 容器。该 ConfigMap 作用域限定于本应用，并带有相互匹配的 `app` 和 `cloud.sealos.io/app-deploy-manager` 标签。
- **配置卷（`vn-rootvn-cgdmvn-alonevn-conf`）**：一个位于 `openebs-backup` 的 1Gi ReadWriteOnce 卷，挂载到 `/root/cgdm/alone/conf`。目录为空时，CloudDM 会在启动时写入默认配置文件。StatefulSet 会创建名为 `<卷模板名>-<应用名>-0` 的声明。
- **日志卷（`vn-rootvn-cgdmvn-alonevn-logs`）**：一个位于 `openebs-backup` 的 1Gi ReadWriteOnce 卷，挂载到 `/root/cgdm/alone/logs`，用于保存应用日志。
- **应用数据卷（`vn-rootvn-cgdmvn-alonevn-data`）**：一个位于 `openebs-backup` 的 1Gi ReadWriteOnce 卷，挂载到 `/root/cgdm/alone/data`，用于保存安装状态、临时文件、查询结果和运行时数据。
- **MySQL 数据卷（`vn-varvn-libvn-mysql`）**：一个位于 `openebs-backup` 的 1Gi ReadWriteOnce 卷，挂载到 `/var/lib/mysql`，用于保存 CloudDM 使用的嵌入式 MySQL 元数据库。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到 CloudDM 容器的 `http` 端口（`8222/tcp`）。Sidecar 端口 `8008/tcp` 仅在 Pod 内部使用。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：通过 TLS 发布 `https://<app-host>.<Sealos 域名>`，并将 `/` 路由到 Service 的 `80` 端口。Ingress 启用 HTTPS 重定向、HTTP/1.1 上游代理、禁用代理缓冲、64k 客户端与代理缓冲、`32m` 请求体限制、300 秒读写超时，以及 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg`、`.png` 资源的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：一个 `app.sealos.io/v1` 链接，在 Launchpad 和 Desktop 中使用 CloudDM Logo 打开生成的 HTTPS 地址。
- **嵌入式元数据库**：MySQL 在同一容器内的 `127.0.0.1:3306` 运行，数据库为 `cdmgr`，用户为 `root`，密码使用自动生成的 `MYSQL_ROOT_PASSWORD`。镜像初始化脚本会将 `DB_HOST`、`DB_PORT`、`DB_DATABASE`、`DB_USERNAME` 与 `DB_PASSWORD` 默认指向该嵌入式数据库，其中 `DB_PASSWORD` 回退使用 `MYSQL_ROOT_PASSWORD`，并将配置写入 `/root/cgdm/alone/conf/alone.properties`。模板不会创建外部数据库或 KubeBlocks 集群。

**配置：**

- **镜像**：`docker.io/bladepipe/cgdm-alone:4.9.0@sha256:14e8fa4c42962674337c3492132fe0defd71e305085e3578075be15b84ae315c`。
- **生成默认值**：`app_name` 与 `app_host` 使用 `open-cdm-<random>` 模式；`mysql_root_password` 生成 32 位随机字符。
- **服务设置**：`APP_WEB_PORT=8222`、`APP_SERVE_NAME=127.0.0.1`、`APP_SERVE_PORT=8008`。Web UI 监听 `8222/tcp`；Sidecar 监听器在 Pod 内绑定本地 `8008/tcp`。
- **嵌入式数据库设置**：应用专用 ConfigMap 注入 `MYSQL_EMBEDDED=true` 与来自 `defaults.mysql_root_password` 的 `MYSQL_ROOT_PASSWORD`。上游初始化脚本保留内置默认值 `DB_HOST=127.0.0.1`、`DB_PORT=3306`、`DB_DATABASE=cdmgr` 与 `DB_USERNAME=root`，并由 `MYSQL_ROOT_PASSWORD` 推导 `DB_PASSWORD`。首次启动时，脚本会将这些值渲染到 `/root/cgdm/alone/conf/alone.properties`；后续启动时会根据该持久化文件同步账号配置。
- **公共地址与时区**：Ingress 与 App 指向 `https://<app-host>.<Sealos 域名>`。模板未设置 `TZ`，镜像使用默认 UTC 时钟，容器日志时间戳体现了这一点。
- **持久化**：由 `volumeClaimTemplates` 创建四个独立的 1Gi ReadWriteOnce 声明，分别保留 `/root/cgdm/alone/conf`、`/root/cgdm/alone/logs`、`/root/cgdm/alone/data` 与 `/var/lib/mysql`。升级前至少备份应用数据卷和 MySQL 数据卷。
- **健康探针**：startup、readiness 与 liveness 探针均请求 `http` 端口（`8222/tcp`）上的 `GET /`。startup 每 5 秒检查一次，允许连续失败 60 次；readiness 每 10 秒检查一次，允许连续失败 6 次；liveness 每 30 秒检查一次，允许连续失败 3 次。
- **运行时权限**：容器沿用镜像默认 root 用户，以 UID `0`、GID `0` 运行。Pod 使用 `RuntimeDefault` seccomp，并卸载 ServiceAccount Token（`automountServiceAccountToken: false`）。
- **反向代理限制**：Ingress 接收最大 `32m` 请求体，禁用上游响应缓冲，允许 300 秒读写操作，并为 CloudDM 请求扩大请求头与代理缓冲。超过限制的长时间查询或上传可能被代理拒绝。
- **首次启动行为**：全新安装会在浏览器中进入初始化向导。向导会检查嵌入式 MySQL 连接、采集管理员账号与密码，并写入初始化状态。初始化完成后，再次访问会显示登录页。
- **日志**：CloudDM 会将心跳、会话清理、Web 请求和错误写入 `/root/cgdm/alone/logs` 以及容器日志。空闲会话清理期间会重复出现上游消息 `DsObject - close ignored, the 'close' interface was not set.`；线上验证确认该消息不会导致重启或健康检查失败。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| CloudDM 独立容器（Console、Sidecar、嵌入式 MySQL） | 300m | 3 | 204Mi | 2048Mi | 4 × 1Gi ReadWriteOnce，分别挂载 `/root/cgdm/alone/conf`、`/root/cgdm/alone/logs`、`/root/cgdm/alone/data` 与 `/var/lib/mysql` |

Sealos 线上验证表明，`1024Mi` 内存限制会在冷启动阶段触发 OOMKilled。在 `2 CPU / 2048Mi` 下，冷启动 CFS 节流周期为 `175/225`（`77.8%`），全生命周期累计节流为 `213/1064`（`20.0%`），CPU 余量不足。采用最终 `3 CPU / 2048Mi` 限制后，容器进程约 12 秒达到 Ready，首个稳定冷启动采样记录 `16/180`（`8.9%`）节流，60 秒流量窗口记录 `8/1001`（`0.8%`），全生命周期累计节流为 `24/1464`（`1.6%`），工作集内存为 `1551Mi`，OOM 次数为零，重启次数为零。线上验证覆盖了初始化向导完成、嵌入式 MySQL 连接测试、管理员创建、登录、MySQL 数据源创建与连接测试、SQL 查询（`SELECT 1` 与 `information_schema.tables`）、退出后重新登录，以及 Pod 重启后的数据源持久化。

## 为什么在 Sealos 上部署 CloudDM？

- **一键部署应用栈**：通过单个模板创建 CloudDM StatefulSet、Service、Ingress、App 入口和四个持久卷。
- **托管公共 HTTPS**：获得 Sealos 域名与 TLS 证书，并预先配置 HTTP 到 HTTPS 重定向、缓冲和超时行为。
- **持久化独立数据库**：配置、日志、应用状态和嵌入式 MySQL 数据可在 Pod 重启和升级后继续保留。
- **Kubernetes 原生运维**：通过 Sealos Canvas 查看 StatefulSet、Pod、PVC、Service 与 Ingress。
- **按量使用资源**：随着查询规模和元数据增长，通过 Sealos 资源卡片调整 CPU、内存与持久卷。
- **快速自托管评估**：使用官方独立镜像即可评估 CloudDM 的访问治理与 SQL 工作流，无需外部数据库或编排依赖。
- **Canvas 与 AI 运维**：使用 Sealos Canvas 和 AI 对话查看并运维整套应用栈。
- **便捷的镜像获取**：部署镜像固定到官方 `bladepipe/cgdm-alone` 仓库并进行摘要校验，同一版本也发布在上游中国区镜像仓库。

## 部署指南

1. 打开 [CloudDM 模板](https://sealos.io/products/app-store/open-cdm) 并点击 **Deploy Now**。
2. 保留生成的 `app_name` 与 `app_host` 值，或填写有效的自定义值。模板会自动部署嵌入式 MySQL、Service、根路径 Ingress 和四个持久卷，无需填写外部数据库配置。
3. 典型部署在 2-3 分钟内完成；首次拉取镜像可能需要更长时间。提交后在 Canvas 中查看 StatefulSet、Pod 与四个 PersistentVolumeClaim。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零，并确认四个 1Gi PVC 均为 Bound。
5. 在打开初始化向导前，从 `MYSQL_ROOT_PASSWORD` 读取自动生成的嵌入式 MySQL 密码。可在 Canvas 的 StatefulSet 环境变量中复制，也可在终端执行：

   ```bash
   kubectl -n <namespace> get statefulset <app-name> \
     -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="MYSQL_ROOT_PASSWORD")].value}{"\n"}'
   ```

6. 在浏览器打开 `https://<app-host>.<Sealos 域名>`。全新部署会进入 CloudDM 初始化向导。
7. 在数据库步骤中保持 MySQL 类型，填写主机 `127.0.0.1`、端口 `3306`、数据库 `cdmgr`、用户名 `root`，并填入从 `MYSQL_ROOT_PASSWORD` 复制的密码。点击 **Test Connection**，测试成功后继续。
8. 在安全步骤中使用默认管理员邮箱 `admin@cdmgr.com` 并设置强密码。检查确认步骤并执行初始化。
9. 初始化完成后，使用 `admin@cdmgr.com` 和刚设置的管理员密码登录。
10. 添加数据源、测试连接，并在 SQL 控制台执行查询。在接入生产数据源前，通过 Canvas 检查资源使用、PVC 使用量和日志。

## 访问与首次登录

公共入口为 `https://<app-host>.<Sealos 域名>`。模板不创建共享默认管理员密码。CloudDM 使用 `admin@cdmgr.com` 作为默认管理员账号，密码由你在初始化向导中设置。

向导还需要嵌入式 MySQL 元数据库的密码。该值由 `defaults.mysql_root_password` 生成 32 位随机字符串，并作为 `MYSQL_ROOT_PASSWORD` 注入 Pod；镜像初始化脚本在渲染 `alone.properties` 时会将该值用作 `DB_PASSWORD`。可在 Canvas 或 `kubectl` 中查看 StatefulSet 环境变量；README 不展示该密码，模板也不使用固定密码。

首次登录步骤：

1. 从 StatefulSet 环境变量获取 `MYSQL_ROOT_PASSWORD`。
2. 打开 `https://<app-host>.<Sealos 域名>`，新实例会进入初始化向导。
3. 在数据库步骤中保持 MySQL 类型，填写 `127.0.0.1`、`3306`、`cdmgr`、`root` 以及复制的 `MYSQL_ROOT_PASSWORD`，点击 **Test Connection**。
4. 在安全步骤中使用 `admin@cdmgr.com` 并输入强管理员密码。
5. 确认配置并等待初始化任务完成。
6. 在 CloudDM 登录页使用 `admin@cdmgr.com` 和刚设置的管理员密码登录。
7. 打开 SQL 控制台或数据源页面验证访问。初始化完成后再次访问会直接进入登录页。

如需稍后修改管理员密码，请在登录后的账号菜单中操作。本模板未配置外部邮件服务，因此无法使用邮箱自助重置密码。[上游常见问题](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) 说明了管理员恢复方式：删除运行时 MySQL 驱动目录（`drivers/cgdm-runtime-mysql`）并重启应用，使初始化流程再次运行。该恢复流程具有破坏性，执行前请备份 `/root/cgdm/alone/data` 与 `/var/lib/mysql` 卷，并在当前运行镜像中确认实际目录后再删除。

## 使用 CloudDM

- **初始化元数据库**：向导使用数据库 `cdmgr` 和用户 `root` 连接 `127.0.0.1:3306` 的嵌入式 MySQL。线上验证确认了连接测试和初始化完成。
- **添加并测试数据源**：打开数据源区域，创建 MySQL 连接并在保存前测试连通性。线上验证添加了嵌入式 MySQL 元数据库作为数据源，确认连接测试成功，并在 Pod 重启后保留数据源。
- **执行 SQL 查询**：打开数据源查询控制台并执行 SQL。线上验证成功执行了 `SELECT 1` 和查询 `information_schema.tables`。
- **管理访问与工作流**：CloudDM 支持功能角色、资源权限、权限工单、SQL 评审工作流、数据库 CI/CD 触发器和审计日志。启用可选能力时，请分别配置 Git 平台、审批集成、邮件服务或 AI 提供方凭据。
- **配置数据保护**：为已连接数据库设置操作规则、SQL 审计警告或拦截规则以及数据脱敏策略。
- **验证重启持久化**：Pod 重启后退出并重新登录，确认管理员账号、嵌入式数据库和已保存数据源仍然可用。线上验证确认 Pod 替换后数据源保持持久化，且重启次数为零。
- **健康检查**：`8222` 端口上的 `GET /` 为三种 Pod 探针提供依据，就绪后返回 Web 应用入口页面。

## 扩缩容

请将 StatefulSet 保持在单个副本。本模板运行 CloudDM 独立模式，Console、Sidecar 与嵌入式 MySQL 共用一个 Pod 和四个 ReadWriteOnce 卷。将同一个 StatefulSet 扩展到多个副本会产生彼此冲突的嵌入式数据库和独立卷声明。上游多实例部署采用 Console 与 Sidecar 分离的集群模式；如需多区域或高可用访问，请单独迁移到该拓扑。

通过 Canvas 中的 StatefulSet 资源卡片调整 CPU 与内存。已验证最低配置为 `2048Mi` 内存和 `3` CPU 限制；`1024Mi` 限制会在冷启动时触发 OOMKilled，`2` CPU 的冷启动节流超过允许阈值。采用已验证配置时保持请求值 `300m` CPU 与 `204Mi` 内存，提高限制时请选择一致的 Sealos 资源阶梯。增加并发用户或大型查询后，重新检查 CFS 节流、工作集内存和重启次数。

当 `openebs-backup` 存储类支持扩容时，可通过扩展或重建四个已绑定声明来增加存储。元数据增长时扩展 `/var/lib/mysql`，查询结果和运行时数据增长时扩展 `/root/cgdm/alone/data`，日志保留需求增加时扩展 `/root/cgdm/alone/logs`，配置需要更多空间时扩展 `/root/cgdm/alone/conf`。调整容量或升级前，请同时备份应用数据和 MySQL 数据。

## 故障排查

### 初始化向导提示数据库连接错误

向导必须使用注入 Pod 的同一个密码连接嵌入式 MySQL。确认主机为 `127.0.0.1`、端口为 `3306`、数据库为 `cdmgr`、用户名为 `root`，且密码与 `MYSQL_ROOT_PASSWORD` 完全一致。检查 StatefulSet 环境变量和 Pod 日志：

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="MYSQL_ROOT_PASSWORD")].value}{"\n"}'
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'mysql|database|init|error'
```

如果 MySQL 初始化后修改了 `MYSQL_ROOT_PASSWORD`，请恢复原值，或同时在数据库内部轮换 MySQL root 密码并更新持久化的 `spring.datasource.password` 值后再重启。

### Pod 出现 OOMKilled、重启或启动缓慢

`1024Mi` 限制会在冷启动时触发 OOMKilled。已验证最低内存为 `2048Mi`；`2` CPU 还会产生 `77.8%` 冷启动 CFS 节流，`3` CPU 则可将冷启动节流控制在阈值以内。检查当前用量、节流和终止原因：

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> \
  -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-pod> --tail=200
```

在 StatefulSet 资源卡片中将内存提高到 `2048Mi`、CPU 提高到 `3`。增加并发后如初始化或查询仍出现节流，请按一致的 Sealos 资源阶梯继续提高限制并复查用量。

### PersistentVolumeClaim 持续 Pending 或 Pod 无法写入数据

四个卷都需要在 `openebs-backup` 上创建 1Gi ReadWriteOnce 声明。检查声明状态、存储事件和 Pod 调度：

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl describe pvc -n <namespace> <pvc-name>
kubectl describe pod -n <namespace> <app-pod>
```

确认 `openebs-backup` 存在、可在可调度节点上提供充足容量，并支持所请求的访问模式。如果声明是在不可用的存储类下创建，请删除 Instance 并重新部署。

### 通过 Ingress 访问时返回 502、504 或 413

Service 将 `80` 端口转发到 `8222`，Ingress 接收最大 `32m` 请求体，并设置 300 秒读写超时。确认 Pod 已 Ready 且 Service Endpoints 已填充：

```bash
kubectl get pod,svc,endpoints,ingress -n <namespace> | grep <app-name>
kubectl describe ingress -n <namespace> <app-name>
```

对于超过 `32m` 的上传或预计运行超过 300 秒的查询，请在模板中提高 Ingress 请求体与超时注解并重新部署。调整代理限制前，可先拆分或缩短超大请求。

### 日志反复出现 `DsObject - close ignored`

消息 `com.clougence.drivers.DsObject - close ignored, the 'close' interface was not set.` 会在 CloudDM 清理空闲会话时出现。线上验证确认该消息出现期间，就绪状态、心跳、登录与查询均保持正常，重启次数为零。若日志中仅有此错误，可按无害噪音处理。排查实际故障时，请按失败组件过滤日志：

```bash
kubectl logs -n <namespace> <app-pod> --tail=300 | grep -i -E 'fatal|exception|timeout|refused|oom|mysql'
```

### 管理员密码丢失

本模板未配置 SMTP 服务器，无法使用邮件找回密码。请先备份 `/root/cgdm/alone/data` 与 `/var/lib/mysql` 卷，再按照 v4.9.0 的 [CloudDM 常见问题](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md) 执行恢复流程。常见问题说明了删除运行时 MySQL 驱动目录并重启应用，以便通过初始化流程重置管理员账号。

### 获取帮助

- [CloudDM 部署指南](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/guides/deployment.en.md)
- [CloudDM 常见问题](https://github.com/ClouGence/open-cdm/blob/v4.9.0/docs/reference/faq.en.md)
- [CloudDM GitHub 问题跟踪](https://github.com/ClouGence/open-cdm/issues)
- [CloudDM 版本发布](https://github.com/ClouGence/open-cdm/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

CloudDM 采用 [Apache License 2.0](https://github.com/ClouGence/open-cdm/blob/v4.9.0/LICENSE.txt) 许可证。修改或分发应用前，请阅读上游许可证与声明文件。
