# 在 Sealos 上部署和托管 Logseq

Logseq 是隐私优先的开源知识库，支持双向链接笔记、日志、任务、PDF 标注和可视化思考。本 Sealos 模板运行官方 Logseq Web App，通过公网 HTTPS 地址提供界面，并直接从用户电脑上的文件夹打开图谱文件。

![Logseq 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logseq/website-screenshot.webp)

## 关于 Logseq 托管

Logseq Web App 提供完整的浏览器界面，覆盖页面、日志、块引用、链接引用、查询、闪卡、白板和插件生态。内置示例图谱让界面开箱可用，三分钟教程会介绍块编辑、页面链接、标签、任务和优先级。

本模板运行一个 Deployment，使用按摘要固定版本的官方 `ghcr.io/logseq/logseq-webapp` 镜像。容器通过 Nginx 在 `80` 端口托管编译后的 Web 应用，ClusterIP Service 和 Sealos Ingress 通过 HTTPS 发布界面。模板不创建数据库、对象存储桶、凭据或持久化卷。

图谱内容保存在用户浏览器和所选的本地文件夹中。**Add Graph（添加图谱）** 通过 File System Access API 请求目录权限，在该文件夹中创建 Logseq 文件并将修改写回。Sealos 提供的 HTTPS 源满足现代浏览器调用此 API 的要求。请使用兼容的桌面浏览器，并定期备份所选图谱文件夹。

## 常见使用场景

- **个人知识管理**：通过页面和块引用连接日记、会议记录、书籍、人物和项目。
- **研究与写作**：收集资料、梳理大纲、标注 PDF，并从相互链接的块中组织长文。
- **任务与项目管理**：在每日日志中使用 TODO 状态、优先级、计划日期和截止日期。
- **学习与记忆**：把笔记转换为闪卡，并在复习主题时沿链接引用回溯上下文。
- **私有自托管**：控制公网 Web 入口，同时把图谱文件保留在日常工作设备上。

## Logseq 托管依赖

模板包含 Logseq Web App Deployment、Service、HTTPS Ingress 和 Sealos App 入口。图谱存储依赖受支持的本地浏览器以及用户电脑上的文件夹。服务器侧不需要数据库、缓存、对象存储或 Secret。

### 部署依赖

- [Logseq 官网](https://logseq.com/) - 产品介绍与桌面版下载
- [Logseq Docker Web App 指南](https://github.com/logseq/logseq/blob/master/docs/docker-web-app-guide.md) - 官方容器与 HTTPS 说明
- [Logseq GitHub 仓库](https://github.com/logseq/logseq) - 源代码、发布记录与问题跟踪
- [Logseq Web App 容器](https://github.com/logseq/logseq/pkgs/container/logseq-webapp) - 本模板使用的官方镜像
- [Logseq 文档](https://docs.logseq.com/) - 功能指南与参考材料
- [File System Access API 支持情况](https://caniuse.com/native-filesystem-api) - 本地图谱文件夹的浏览器兼容性

## 实现细节

**架构组件：**

- **Logseq Web App Deployment**：单副本运行按摘要固定版本的官方镜像，在 `80` 端口提供界面。
- **Service**：ClusterIP 的 `80` 端口转发到 Nginx 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 300 秒，静态资源缓存 30 天。
- **App 入口**：从 Sealos 桌面通过自动生成的公网地址打开 Logseq。
- **本地图谱文件夹**：浏览器在用户选择的文件夹中读写 Markdown、Org-mode、资源、配置和数据库文件。
- **持久化存储**：服务器只托管静态资源，图谱数据保存在客户端，因此不需要 Kubernetes 数据卷。

**配置：**

- **镜像**：`ghcr.io/logseq/logseq-webapp@sha256:de87c4a26986278b52f778d4d28c03e32d68a7c7f42bae128614bcaa3f26c231`
- **容器端口**：`80`
- **公网地址**：由 `defaults.app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成
- **健康检查**：对 `/` 执行 HTTP 启动、就绪和存活探针
- **持久化路径**：无服务器侧路径；图谱保存在通过 **Add Graph** 选择的文件夹
- **存储大小**：无 PVC
- **时区**：日志日期跟随浏览器本地时区，容器不接收应用时区设置
- **凭据**：不生成凭据；模板不创建账号、密码、API Key 或引导登录
- **首次启动**：打开不可持久化的示例图谱和三分钟交互教程
- **浏览器要求**：支持 File System Access API 的桌面浏览器，并处于安全 HTTPS 源

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logseq Web App | 50m | 500m | 12Mi | 128Mi | 无 |

最终规格通过了冷启动、示例图谱加载、教程页面导航、全局搜索和多次浏览器刷新，Pod 重启次数为 0。交互后的线上指标约为 1m CPU 和 28Mi 内存。

## 为什么在 Sealos 上部署 Logseq？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维统一在一个界面中。在 Sealos 上部署 Logseq 可以带来：

- **一键部署**：无需编写 Deployment、Service 和 Ingress 清单即可启动官方容器。
- **本地图谱访问所需的 HTTPS**：自动获得公网 TLS 地址，满足 File System Access API 的安全上下文要求。
- **客户端数据控制**：图谱文件保留在打开它的电脑上，无需上传到服务器。
- **低基础成本**：使用经过测试的 50m CPU 和 12Mi 内存请求规格运行静态 Web 层。
- **浏览器全局访问**：从任何兼容的桌面浏览器通过公网地址打开同一界面。
- **Sealos 运维**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、网络和资源卡片。

## 部署指南

1. 打开 [Logseq 模板](https://sealos.io/products/app-store/logseq)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和域名，或设置容易识别的域名，然后开始部署。
3. 等待 Deployment 就绪，通常需要 2-3 分钟。通过 Canvas 查看 Pod 和公网 Ingress 状态。
4. 在 Chrome、Edge 等兼容桌面浏览器中打开公网 HTTPS 地址。
5. 浏览示例图谱和教程；这里的修改不会持久化。
6. 点击 **Add Graph**，选择一个空文件夹或已有 Logseq 图谱文件夹，并允许读写访问。
7. 刷新页面，确认所选图谱的日志和页面完整打开。

## 访问 Logseq

Logseq 不使用应用账号。打开自动生成的公网地址后界面会直接加载，没有用户名、默认密码、注册流程或密码找回入口。

该地址发布 Web 界面，服务器侧没有身份认证边界。图谱内容保存在浏览器和所选本地文件夹中。后续访问时，如果浏览器再次请求权限，重新打开图谱文件夹即可。

## 使用 Logseq

- 使用左侧边栏在日志、页面、收藏和最近内容之间切换。
- 打开示例教程，或点击搜索按钮查找页面、块、命令和最近文件。
- 点击 **Add Graph** 打开本地图谱文件夹，开始持久化编辑。
- 按 `Enter` 创建块，按 `Shift+Enter` 换行，输入 `/` 打开命令菜单。
- 使用 `[[页面名称]]` 链接页面，使用 `#标签` 组织内容，通过块引用在不同笔记间复用思路。
- 在每日日志中添加任务、优先级、计划日期和截止日期。
- 使用右侧栏保持引用页面和块可见，边写边查看上下文。
- 需要扩展工作流时，从插件市场安装社区插件和主题。

## 扩缩容

模板运行单副本，并将 Sealos 的最小和最大副本数都设置为 `1`。Web 层无状态，流量增长时可以在现有 Service 后增加副本，提供同一套界面。请同时修改 `spec.replicas`、`deploy.cloud.sealos.io/minReplicas` 和 `deploy.cloud.sealos.io/maxReplicas`，然后滚动更新 Deployment。

资源增长主要来自浏览器静态资源和并发页面加载，与图谱数据存储无关。并发用户增多时提高 CPU 或内存限制。模板没有需要扩容的 PVC；请在保存图谱的客户端设备上扩展存储，并为该文件夹保留独立备份。

## 故障排查

### 示例图谱的修改消失

内置图谱用于教程演示，修改不会保存。点击 **Add Graph**，选择本地文件夹并授予写权限，然后在该图谱中进行编辑。

### Add Graph 没有打开文件夹选择器

使用支持 File System Access API 的桌面 Chromium 浏览器，并打开 Sealos 的 HTTPS 地址。确认浏览器允许文件和文件夹访问。修改浏览器隐私或权限设置后刷新页面。

### 每次访问都要求文件夹权限

权限持久化取决于浏览器配置、站点数据设置和所选文件夹。为 Sealos 域名允许持续访问，保持同一浏览器配置，并在提示时重新选择图谱文件夹。

### 公网地址返回网关错误

检查 Pod 是否就绪以及启动探针是否通过。在 Canvas 中打开 Pod 日志，确认 Nginx 已成功启动。新建 Ingress 还可能短暂等待 TLS 证书和路由就绪。

### 升级后页面缺少样式或 JavaScript

Ingress 会缓存 JavaScript、CSS 和图片资源 30 天。更换镜像摘要后执行强制刷新，或清理该站点的缓存资源。问题仍存在时，在浏览器网络面板检查资源请求失败项，并查看 Pod 日志。

### Pod 一直 Pending 或反复重启

在 Canvas 中查看 Pod 事件和资源用量。确认命名空间可以调度 `50m` CPU 和 `12Mi` 内存请求，并对比当前镜像需求检查内存限制。模板不需要 PVC，存储绑定错误与 Logseq 无关。

### 获取帮助

- [Logseq 文档](https://docs.logseq.com/)
- [Logseq 论坛](https://discuss.logseq.com/)
- [Logseq GitHub 问题](https://github.com/logseq/logseq/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Logseq 使用 [GNU Affero General Public License v3.0](https://github.com/logseq/logseq/blob/master/LICENSE.md) 许可证。本 Sealos 模板遵循 templates 仓库许可证。
