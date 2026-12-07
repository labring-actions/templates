# 在 Sealos 上部署和托管 SiYuan

SiYuan 是隐私优先的自托管知识工作空间，提供块级引用、Markdown 编辑、数据库、搜索和本地文件存储。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 SiYuan 3.8.12，提供持久化工作区卷和 HTTPS 访问入口。

![SiYuan 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/siyuan/website-screenshot.webp)

## 关于托管 SiYuan

SiYuan 把工作区保存为磁盘上的笔记集合。浏览器客户端连接 Go 内核，由内核提供编辑器、建立块级索引、处理引用，并把每个文档写入挂载的工作区。

本模板在端口 `6806` 上运行官方 `b3log/siyuan:v3.8.12` 镜像，创建一个 StatefulSet、一个 1Gi ReadWriteOnce 工作区卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。镜像入口脚本以 root 启动，准备工作区所有权，再把内核进程切换到 UID 和 GID `1000`。

`access_auth_code` 输入用于保护 Web 工作区。对 `/` 的未认证请求会跳转到锁屏页面，`/api/system/version` 保持可用并承担健康检查。解锁后，浏览器获得应用会话，可以编辑文档、搜索块级内容，并在 Pod 替换后重新打开工作区。

## 常见使用场景

- **个人知识库**：把笔记、每日记录、参考资料和项目材料放进同一个链接化工作区。
- **技术文档**：编写带块级引用、代码块、表格和公式的 Markdown 文档。
- **研究数据库**：为阅读清单、联系人、任务和项目台账建立结构化属性视图。
- **本地优先管理**：把笔记保存为持久化 SiYuan 工作区中的文件，并直接备份卷数据。
- **闪卡与复习流程**：把内容块转换为间隔重复卡片，并在浏览器中复习。
- **远程记录**：从笔记本、平板和其他可信设备访问同一个 HTTPS 工作区。

## SiYuan 托管依赖

模板包含一个 SiYuan StatefulSet、一个 1Gi 工作区卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。该部署使用本地持久化存储，无需 PostgreSQL、Redis 或外部对象存储。

### 部署依赖

- [SiYuan 官网](https://b3log.org/siyuan/en/) - 产品介绍、下载和定价
- [SiYuan GitHub 仓库](https://github.com/siyuan-note/siyuan) - 源代码、问题跟踪和版本说明
- [Docker 托管指南](https://github.com/siyuan-note/siyuan/blob/master/README.md#docker-hosting) - 官方工作区、入口脚本和访问码配置
- [SiYuan 容器镜像](https://hub.docker.com/r/b3log/siyuan) - 已发布镜像标签和平台版本
- [SiYuan 版本发布](https://github.com/siyuan-note/siyuan/releases) - 版本历史和变更记录
- [SiYuan 用户指南](https://b3log.org/siyuan/en/guide/) - 编辑器、块、数据库和同步文档

## 实现细节

**架构组件：**

- **SiYuan StatefulSet**：一个副本，运行 `b3log/siyuan:v3.8.12`，容器端口为 `6806`。
- **工作区卷**：1Gi ReadWriteOnce 卷挂载到 `/siyuan/workspace`，保存笔记本、资源、配置和本地搜索数据库。
- **SiYuan 内核**：提供浏览器应用、块索引、文档 API、搜索和可选同步配置。
- **Service**：ClusterIP 端口 `80` 转发到 SiYuan HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、更大的请求头、300 秒代理超时和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 SiYuan 工作区。

**配置：**

- **镜像**：`b3log/siyuan:v3.8.12`
- **Web 端口**：`6806`
- **Service 端口**：`80`
- **访问控制**：必填输入 `access_auth_code`，默认生成 24 字符，并通过 `SIYUAN_ACCESS_AUTH_CODE` 传入
- **工作区**：通过 `SIYUAN_WORKSPACE_PATH` 和 `serve --workspace` 参数设置为 `/siyuan/workspace`
- **运行身份**：官方入口脚本把内核从 root 切换到 PUID 和 PGID `1000`
- **时区**：`Asia/Shanghai`
- **持久化存储**：一个 1Gi ReadWriteOnce 工作区卷
- **临时存储**：请求 1Gi、限制 2Gi，用于镜像层、入口脚本所有权调整和运行时临时文件
- **健康检查**：对 `/api/system/version` 执行 HTTP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| SiYuan | 50m | 500m | 25Mi | 256Mi | 1Gi 工作区 |

该配置通过访问码登录、文档编辑、全局搜索，以及 Pod 完整替换后文档与会话保持，重启次数为零。运行期间资源稳定在约 `7m` CPU 和 `112Mi` 内存。256Mi 内存上限为块索引和多个浏览器标签页留出空间；面对超大工作区或大量插件时可以提高上限。

## 为什么在 Sealos 上部署 SiYuan？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 SiYuan 可以获得：

- **一键部署**：把 StatefulSet、Service、Ingress、持久化工作区和 App 入口作为一套应用启动。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖整个工作区。
- **持久化工作区存储**：把笔记本和资源保存在专用持久卷中，Pod 替换后继续可用。
- **托管访问控制**：通过部署输入生成工作区访问码，并在环境变量中轮换。
- **浏览器编辑**：从任意带现代浏览器的可信设备访问同一个工作区。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **简洁更新流程**：通过更新的 SiYuan 镜像标签重建，工作区卷保持不变。

## 部署指南

1. 打开 [SiYuan 模板](https://sealos.io/products/app-store/siyuan) 并点击 **Deploy Now**。
2. 保留自动生成的 `access_auth_code`，或替换为强值并记录首次解锁凭据。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，在 SiYuan 锁屏页面输入访问码。
5. 选择已有笔记本，打开文档并添加一个内容块，确认编辑正常。
6. 使用顶部搜索入口查询新内容，再到工作区菜单配置主题或可选同步。

## 登录与访问

首次访问会在浏览器中跳转到 `/check-auth`。输入 `access_auth_code` 提供的值，模板会把它传给 `SIYUAN_ACCESS_AUTH_CODE`。访问码正确后进入笔记本工作区并创建应用会话。更换环境值或使用新工作区重建实例后，需要重新解锁。

`/api/system/version` 是公开端点，返回当前内核版本，因此用作探针。工作区和文档 API 需要已解锁会话。访问码具备完整工作区权限，请把它视为管理员凭据，并把 Sealos 命名空间访问权限限制给可信运维人员。

## 扩缩容

SiYuan 使用一个 StatefulSet，内核面向一个工作区目录写入，卷使用 ReadWriteOnce 访问模式。多个浏览器可以共享同一个副本，不同团队适合使用独立实例和独立卷。

索引大型工作区、渲染大量内容或保持多个标签页打开时，可以在 StatefulSet 资源卡中调整 CPU 或内存。存储类支持在线扩容时，可以通过 Sealos 存储界面扩展工作区卷，并在调整容量前完成备份。第二副本需要共享写入存储和协调的内核状态，因此本模板采用纵向扩容。

## 故障排查

### 锁屏页面提示访问码错误

检查 StatefulSet 环境中的 `SIYUAN_ACCESS_AUTH_CODE`，并与部署输入保持一致。修改后等待滚动更新完成，再使用新值打开一个干净的浏览器标签页。

### Pod 因临时存储被驱逐

官方入口脚本会调整 `/opt/siyuan` 和 `/home/siyuan` 的所有权，容器还会保留运行时临时数据。模板请求 1Gi、限制 2Gi 临时存储。安装大量插件或处理超大资源前，可以提高该限制。

### 启动过程一直停留在健康检查

打开 `/api/system/version`，并检查 Pod 日志中的内核数据库或证书初始化错误。确认工作区 PVC 已 Bound，且 UID 和 GID `1000` 可以写入。首次启动可能重建块索引，请等待 5 分钟启动窗口完成。

### Pod 替换后公网地址返回 503

等待 StatefulSet 显示 `1/1 Ready`，然后刷新页面。Pod 替换期间 Ingress 会移除旧端点，新内核需要几秒恢复工作区数据库，Service 才会有健康后端。

### 更新后文档丢失

确认 StatefulSet 仍把 `vn-siyuanvn-workspace` 挂载到 `/siyuan/workspace`，并确认原 PVC 仍为 Bound。删除 Instance 或工作区卷会移除笔记本数据。重建应用前请创建卷快照或文件级备份。

### 获取帮助

- [Docker 托管指南](https://github.com/siyuan-note/siyuan/blob/master/README.md#docker-hosting)
- [SiYuan 用户指南](https://b3log.org/siyuan/en/guide/)
- [SiYuan GitHub 问题](https://github.com/siyuan-note/siyuan/issues)

## 许可证

SiYuan 使用 GNU Affero General Public License v3.0。源代码仓库包含完整许可证文本和第三方声明。
