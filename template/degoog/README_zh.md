# 在 Sealos 上部署和托管 Degoog

Degoog 是自托管的搜索聚合器，可同时查询多个搜索引擎，并在一个注重隐私的页面中合并结果。它支持自定义引擎、自动补全、插件、主题、快捷命令和结果面板。本 Sealos 模板运行 Degoog 1.2.0，以带密码保护的公开搜索实例形式提供，挂载 1Gi 持久卷并带托管 HTTPS 访问。

![Degoog 返回的 Sealos Cloud 搜索结果](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/degoog/website-screenshot.webp)

## 关于 Degoog 托管

Degoog 在一个 StatefulSet 中以单个 Bun 进程运行，监听 `4444` 端口。Web 界面、搜索 API、设置 API、扩展加载器和进程内缓存共用该进程。1Gi 卷挂载到 `/app/data`，保存设置、搜索引擎、自动补全提供方、插件、主题、扩展商店仓库、缓存和安装标识。

本模板开启公开实例模式，并用必填输入 `settings_password` 保护设置控制台。访客可以直接搜索；引擎安装、服务器设置、API 密钥以及所有会执行扩展代码的操作都需要密码。

上游项目默认不启用任何搜索引擎。本模板会在主容器启动前预装官方 Bing 引擎和 Bing 自动补全提供方，使新部署第一次搜索就能返回结果。实测中 Bing 返回了 10 条结果，删除 Pod 后 8 秒达到 Ready，设置和引擎文件均保留在卷上。

## 常见使用场景

- **私有搜索入口**：把多个搜索引擎集中到一个 HTTPS 地址，并保持一致的搜索体验。
- **社区搜索实例**：面向公众提供搜索服务，同时保护管理与扩展控制台。
- **研究工具箱**：为特定团队安装专用引擎、快捷命令、结果面板和自动补全提供方。
- **扩展测试环境**：在持久化的自托管实例中验证社区引擎、主题和插件。
- **搜索 API 后端**：供兼容工具、仪表盘或自定义客户端调用 JSON 端点。
- **注重隐私的部署**：由自己控制引擎凭据和服务器侧网络出口。

## Degoog 托管依赖

- 一个至少具备 1Gi 内存和 1Gi 持久存储的 Sealos 工作空间。
- 到 `github.com`、`api.bing.com` 以及所启用搜索引擎的出站 HTTPS 网络。
- 一个用于设置和管理控制台的强密码。
- 访问 Web 界面和扩展商店的浏览器。
- 本单副本配置无需外部数据库、Redis 或对象存储。

### 部署依赖

- [Degoog 官网](https://degoog.org/) - 项目介绍和公开实例
- [Degoog 文档](https://degoog-org.github.io/docs/) - 设置、引擎、插件、传输和部署说明
- [Degoog GitHub 仓库](https://github.com/degoog-org/degoog) - 源码与版本发布
- [Degoog 容器镜像](https://github.com/degoog-org/degoog/pkgs/container/degoog) - 本模板使用的 GHCR 镜像
- [官方扩展仓库](https://github.com/degoog-org/official-extensions) - 初始化容器预装的 Bing 引擎和自动补全来源
- [环境变量参考](https://degoog-org.github.io/docs/environment-variables.html) - 运行时配置和存储路径
- [社区扩展](https://degoog-org.github.io/community-extensions) - 更多引擎、插件、主题和传输
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Degoog StatefulSet**：单副本，运行 Bun Web 服务器、搜索聚合、设置控制台、扩展加载器和进程内缓存，监听 `4444` 端口。
- **prepare-data 初始化容器**：检查 `/app/data/engines/bing`；目录缺失时浅克隆 `degoog-org/official-extensions`，把 Bing 引擎和 Bing 自动补全提供方复制到数据卷。
- **数据卷**：1Gi 卷挂载到 `/app/data`，保存引擎、自动补全提供方、主题、插件、商店仓库、设置、缓存和设置会话。
- **Service**：ClusterIP 的 `80` 端口转发到 Degoog HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，关闭代理缓冲，代理超时 300 秒，并扩大请求头缓冲区。
- **App 入口**：打开 `/` 搜索页。
- **受保护控制台**：`/settings` 和 `/admin` 进入密码门保护的管理界面。
- **搜索 API**：`/api/search`、`/api/suggest` 和 `/api/suggest/opensearch` 提供 JSON 搜索与建议响应。

**配置：**

- **镜像**：`ghcr.io/degoog-org/degoog:1.2.0`
- **HTTP 端口**：`4444`
- **公开实例模式**：`DEGOOG_PUBLIC_INSTANCE=true`
- **设置密码**：必填输入 `settings_password` 的值，通过 `DEGOOG_SETTINGS_PASSWORDS` 传入
- **公网地址**：`DEGOOG_BASE_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **数据目录**：`DEGOOG_DATA_DIR=/app/data`
- **代理处理**：`DEGOOG_DISTRUST_PROXY=false`，让 Sealos 代理头正确识别客户端 IP
- **Home 目录**：`HOME=/app/data/home`
- **预装搜索源**：官方 Bing 引擎，路径为 `/app/data/engines/bing`
- **预装自动补全源**：官方 Bing 提供方，从 `/app/data/autocomplete/bing-autocomplete` 加载
- **健康检查**：`GET /readyz`，用于启动、就绪和存活探针
- **设置会话**：密码登录签发安全、HTTP-only 的设置 Cookie，有效期 24 小时
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Degoog | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| prepare-data（初始化） | 50m | 500m | 51Mi | 512Mi | - |

以上为实测配置。预装的 Bing 引擎返回了 10 条结果，正确与错误设置密码分别返回 `200` 和 `401`，删除 Pod 后引擎和设置均保留。主容器空闲时占用约 `33Mi` 内存，在 64 秒内执行 12 次搜索和 3 次建议请求时约占用 `55Mi`；该窗口平均 CPU 约 `8.4m`，未新增 CFS 限流周期。1 CPU 限制下冷启动出现 6 个限流周期，测试 Pod 零重启达到 Ready。

## 为什么在 Sealos 上部署 Degoog？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 Degoog 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：用稳定公网域名和自动管理的证书发布搜索页。
- **扩展持久化**：引擎、主题、插件和设置保存在独立持久卷上，Pod 重启后仍然存在。
- **资源可控**：随搜索量、扩展数量或访客增长，在资源卡片中调整 CPU 和内存。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件和资源使用情况。
- **按量扩容**：从较小资源起步，在实例公开或访问繁忙时提高限制。

## 部署指南

1. 打开 [Degoog 模板](https://sealos.io/products/app-store/degoog)，点击 **Deploy Now**。
2. 为设置控制台填写强密码。
3. 确认自动生成的应用名称，使用默认资源配置部署。
4. 等待 2-3 分钟，直到容器和 HTTPS 证书就绪。
5. 打开 App 卡片，输入查询并确认预装的 Bing 引擎返回结果。

### 访问与初始设置

公开搜索页没有账号登录。在首页输入查询并提交，Degoog 会通过服务器侧 Bing 引擎发送请求并渲染合并后的结果。设置齿轮会打开受保护控制台。

Degoog 使用密码表单保护设置。输入 `settings_password` 提供的值。密码正确会创建 24 小时安全会话，密码错误返回 `401`。首次访问应确认搜索页、设置页和一次实时搜索均正常。

后续修改密码时，更新 `settings_password` 输入并重新部署。Degoog 启动时会计算当前密码环境变量的指纹，使旧密码创建的会话退出，并在下一次登录时接受新密码。数据卷和已安装扩展保持不变。

### 安装更多搜索源

打开设置控制台，选择 **Store**，通过官方扩展仓库安装更多引擎、自动补全提供方、主题和插件。已安装扩展保存在 `/app/data`，Pod 重启后仍然存在。

插件和传输可以执行服务器侧代码。安装社区扩展前应审查其源码。添加或更新引擎后，在 **Engines** 页面启用它，设置权重并选择需要运行的结果标签。

本模板预装 Bing，因为它是测试集群中持续返回结果的公开搜索引擎。Bing 自动补全也已安装，其实时建议依赖服务器访问 `api.bing.com`；建议列表为空时，普通搜索仍可正常使用。

## 扩缩容

Degoog 的配置和扩展保存在一个 ReadWriteOnce 卷上，并使用进程内缓存，因此本模板运行一个副本。多个引擎并发返回时提高 CPU 限制；多个扩展、商店仓库或结果面板长期加载时提高内存限制。在资源卡片中应用新值，Pod 会用更新后的限制重启。

1Gi 卷保存引擎、插件、主题、缓存和扩展仓库。可在 Store 中移除不再使用的扩展，在设置控制台清理 Degoog 缓存，并在工作集接近容量时扩展 `vn-appvn-data` PVC。

需要多个副本时，上游项目支持共享 Valkey 和 PostgreSQL 部署。本模板保持单副本、文件后端配置；增加副本前应先切换到外部缓存和数据库拓扑。

## 故障排查

### 搜索没有返回结果

打开设置控制台，在 **Engines** 中确认至少安装并启用了一个引擎。模板会预装 Bing；若 `/app/data/engines/bing` 缺失，初始化容器会在下一次 Pod 启动时克隆官方扩展仓库。确认 Pod 可以访问 `github.com` 和所选引擎的搜索域名。

### prepare-data 初始化容器失败

初始化容器需要到 GitHub 的出站 HTTPS 网络。使用 `kubectl logs <pod> -c prepare-data` 查看日志。克隆失败会导致 `/app/data/engines/bing` 缺失并阻止启动。恢复 GitHub 出口后删除 Pod，等待 StatefulSet 重建。卷上文件已存在时不会再次克隆。

### Bing 自动补全显示空列表

Bing 自动补全提供方调用 `https://api.bing.com/osjson.aspx`。网络过滤、区域封锁或上游返回空内容会产生空数组，普通 Bing 搜索仍可工作。可在 Store 中安装其他自动补全提供方，或保持建议功能关闭。

### 设置密码被拒绝或忘记

打开部署输入，确认当前 `settings_password`。密码未知时更新该值并重新部署。Degoog 启动时读取 `DEGOOG_SETTINGS_PASSWORDS`，并使旧密码关联的会话失效。更新输入会保留数据卷和已安装扩展。

### 新引擎安装后没有出现

刷新设置页并检查 Store 的已安装列表。部分扩展类型需要 Degoog 重启；使用页面中的重启提示，或从 Sealos 重启 Pod。重启后确认扩展目录存在于 `/app/data/engines`、`/app/data/plugins` 或对应的扩展路径，再在相应的设置标签中启用。

### 卷空间不足或实例变慢

1Gi 卷保存商店仓库、扩展和缓存数据。移除不再使用的扩展，在 **Settings** → **Server** 中清理缓存，并从 Sealos 查看卷使用量。引擎、插件或主题无法继续容纳时扩展 `vn-appvn-data`。多个结果面板和扩展长期活跃时提高内存限制。

### 加载扩展时 Pod 反复重启

不兼容或有故障的插件可能终止 Bun 进程。查看主容器日志，确认最后加载的扩展，然后从 `/app/data` 移除其目录，或在设置控制台禁用它。每次只启用一个引擎和一个插件，可以定位导致启动失败的扩展。

### 获取帮助

- [Degoog 文档](https://degoog-org.github.io/docs/)
- [Degoog GitHub Issues](https://github.com/degoog-org/degoog/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Degoog 采用 [GNU Affero General Public License v3.0](https://github.com/degoog-org/degoog/blob/main/LICENSE)。本模板是独立部署定义，与 Degoog 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
