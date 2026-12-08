# 在 Sealos 上部署和托管 Dashy

Dashy 是一个自托管起始页，可通过可定制仪表板集中整理链接、状态组件、家庭实验室服务与团队资源。本模板在 Sealos Cloud 上以持久化、单副本 Web 应用的方式运行 Dashy 4.10.0。

![Dashy 仪表板](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dashy/website-screenshot.webp)

## 关于托管 Dashy

Dashy 在浏览器中展示由 YAML 配置文件驱动的仪表板。分组、卡片、图标、主题、布局、搜索行为与组件都从配置文件渲染。编辑器支持预览修改、写入磁盘，也支持导出配置用于版本管理。

本模板会创建 StatefulSet、1Gi 持久卷、ClusterIP Service、HTTPS Ingress 与 Sealos App 入口。初始化容器仅在持久卷中不存在 `conf.yml` 时复制默认配置。之后通过 Dashy 的 **保存到磁盘** 功能完成的修改，会在 Pod 重启与滚动更新后保留。

Dashy 默认以公开仪表板形式运行，认证功能处于关闭状态。默认配置包含欢迎分组、基础设施分组、文档链接与 Sealos 官网卡片。需要私密访问时，可在 `conf.yml` 中启用认证。

## 常见使用场景

- **家庭实验室导航**：集中收录自托管服务、存储控制台与监控工具，一键直达。
- **团队资源目录**：按项目整理运行手册、仪表板、代码仓库与内部工具。
- **运维概览**：添加服务状态、天气、RSS、行情或版本发布组件。
- **个人起始页**：按类别整理书签，并使用内置搜索框快速筛选。
- **环境入口管理**：为开发、预发布与生产环境建立独立链接分组，并统一品牌样式。

## Dashy 托管依赖

模板包含 Dashy StatefulSet、持久化配置卷、Service、Ingress 与 App 入口。Dashy 需要启用 JavaScript 的现代浏览器。默认配置会使用远程图标，部分组件还会从上游服务获取公开数据。

### 部署依赖

- [Dashy 官方网站](https://dashy.to) - 产品概览与在线文档
- [Dashy 文档](https://dashy.to/docs) - 配置、认证、组件与部署指南
- [Dashy GitHub 仓库](https://github.com/Lissy93/dashy) - 源代码、版本发布与问题跟踪
- [Dashy Docker 镜像](https://hub.docker.com/r/lissy93/dashy) - 本模板使用的容器镜像
- [Sealos 文档](https://sealos.io/docs) - 平台、存储与网络指南

## 实现细节

**架构组件：**

- **Dashy StatefulSet**：单副本运行 `lissy93/dashy:4.10.0`，监听 `8080` 端口。
- **持久卷**：1Gi 卷挂载到 `/app/user-data`，保存 `conf.yml` 与仪表板资源。
- **初始化容器**：仅在配置不存在时，将默认配置复制到持久卷。
- **Service 与 Ingress**：ClusterIP 使用 `8080` 端口，Sealos 提供 HTTPS 公网域名。
- **Sealos App 入口**：可从 Sealos 桌面直接打开仪表板。

**配置：**

- **默认仪表板**：ConfigMap 提供欢迎分组、基础设施分组、文档链接与 Sealos 官网卡片。
- **编辑器持久化**：进入 **编辑模式**，点击 **保存到磁盘** 即可写入持久卷。
- **认证**：默认关闭；需要访问控制时，可在 `conf.yml` 中配置用户或 OIDC。
- **镜像与端口**：`lissy93/dashy:4.10.0`，容器端口 `8080`，Service 端口 `8080`。
- **健康检查**：启动、就绪与存活探针都会请求 HTTP 端口的 `/`。
- **安全上下文**：主容器与初始化容器均以 UID/GID `1000` 运行，关闭权限提升，并移除全部 Linux 能力。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dashy | 50m | 500m | 25Mi | 256Mi | 1Gi |
| 初始化容器 | 50m | 500m | 12Mi | 128Mi | 与 Dashy 共享 |

最终配置完成了冷启动、浏览器验证、搜索筛选、配置持久化、Pod 重启与 60 秒请求窗口，容器重启次数为零，CPU 限流周期新增为零。

## 为什么在 Sealos 上部署 Dashy？

Sealos 是构建在 Kubernetes 之上的 AI 云操作系统，将部署、网络、存储与运维集中在一个界面中。在 Sealos 上部署 Dashy 可以获得：

- **一键部署**：从应用商店直接启动，省去编写 Kubernetes 清单。
- **托管 HTTPS**：自动获得公网域名与证书。
- **配置持久化**：仪表板修改保存在托管卷中，可跨重启保留。
- **Canvas 运维**：在 Canvas 中查看 StatefulSet、Service、Ingress、卷与日志。
- **AI 辅助更新**：在 Canvas 对话框中描述资源或配置调整需求。
- **按量计费**：从轻量规格开始，根据访问量逐步提升资源。

## 部署指南

1. 打开 [Dashy 模板](https://sealos.io/products/app-store/dashy) 并点击 **Deploy Now**。
2. 检查自动生成的应用名称、访问域名与资源方案，然后开始部署。
3. 等待部署完成，通常需要 2-3 分钟。资源创建完成后，Sealos 会打开 Canvas。
4. 从 App 入口打开公网地址。Dashy 会直接展示仪表板，无需登录。
5. 确认欢迎与基础设施分组正常显示，在搜索框输入 `Sealos`，验证 Sealos 卡片仍然可见。
6. 打开 **选项**，进入 **编辑模式**，点击 **保存到磁盘**，确认持久卷具备写入权限。
7. 返回 Canvas，检查 StatefulSet、Service、Ingress、PVC 与日志。

## 配置

日常链接与布局调整可以使用仪表板编辑器；模板中的 ConfigMap 适合维护可重复部署的默认配置。初始化脚本仅在持久卷没有 `conf.yml` 时复制默认文件，因此 Pod 重启不会覆盖已有修改。

认证、OIDC、状态检查、RSS 组件与自定义主题都在 `conf.yml` 中配置。Dashy 文档提供了基础认证、Keycloak 与其他身份提供商的完整示例。

## 扩缩容

Dashy 默认使用一个配置卷与一个应用副本。个人或小团队仪表板通常保持单副本，并在组件数量或并发编辑增加时，通过 StatefulSet 资源卡片提升 CPU 或内存限制。多副本布局需要为 `conf.yml` 建立共享写入协调机制；当前模板采用单写入者方案，优先保证配置持久化与一致性。

需要更大规模时，可将共享仪表板资源迁移到对象存储，将配置纳入受控发布流水线，并只在应用 Pod 的配置改为只读后扩展副本。

## 故障排查

### 仪表板修改消失

确认已在 Dashy 编辑面板点击 **保存到磁盘**，然后检查 StatefulSet 持久卷与 `/app/user-data/conf.yml`。初始化容器会保留已有文件，只有明确需要重置时才删除目标配置。

### 仪表板提示配置无效

查看 Pod 日志中的配置 schema 检查结果。可从卷备份恢复上一版 `conf.yml`，也可在修改前通过编辑器的 **导出配置** 功能留存副本。

### 重启后页面返回 HTTP 503

StatefulSet 可能仍在启动，或 Service 尚未获得就绪端点。等待 Pod 进入 Ready 状态后重新加载公网地址；状态持续异常时，检查启动与就绪探针。

### 外部组件显示数据不可用

RSS、行情、天气与版本发布组件依赖上游服务。检查数据源地址与网络策略，并移除无法访问数据源的组件。

### 获取帮助

- [Dashy 配置文档](https://dashy.to/docs/configuring)
- [Dashy 认证文档](https://dashy.to/docs/authentication)
- [Dashy GitHub 问题跟踪](https://github.com/Lissy93/dashy/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Dashy 使用 [MIT License](https://github.com/Lissy93/dashy/blob/master/LICENSE)。本 Sealos 模板遵循模板仓库许可证。
