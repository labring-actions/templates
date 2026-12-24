# 在 Sealos 上部署和托管 Flatnotes

Flatnotes 是一款自托管笔记应用，把每篇笔记都保存为同一个扁平目录下的纯 Markdown 文件。它提供全文搜索、标签、双链、附件和专注编辑器，无需数据库。本 Sealos 模板运行 Flatnotes 5.5.5，启用密码认证并挂载 1Gi 持久卷。

![Flatnotes  Web 界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/flatnotes/website-screenshot.webp)

## 关于 Flatnotes 托管

Flatnotes 以一个 StatefulSet 和单个 Python 容器运行。Web 服务监听 `8080` 端口，笔记保存在 `/data`，搜索索引保存在 `/data/.flatnotes`。文件系统是唯一的数据存储，因此部署不需要数据库、缓存或后台任务。

模板使用部署时填写的用户名和密码启用密码认证，并生成 64 位随机密钥用于签发 JWT 会话。所有笔记始终是可读的 Markdown 文件，可以直接从持久卷复制出来，或用任意文本编辑器打开。

实测资源配置为：requests `100m` CPU、`12Mi` 内存，limits `1` CPU、`128Mi` 内存。`500m` CPU 限制下冷启动出现 CFS 限流，`1` CPU 档位启动时限流周期为零，运行内存稳定在 `51Mi` 左右。

## 常见使用场景

- **个人知识库**：把日记、会议记录和研究资料放进可搜索的 Markdown 库。
- **轻量文档站**：维护内部运行手册和项目笔记，无需部署完整 Wiki 栈。
- **可迁移笔记归档**：用纯文件保存内容，应用之外仍可直接阅读和编辑。
- **小团队共享笔记本**：为小团队提供带认证、标签和全文搜索的统一空间。
- **图文笔记**：通过内置附件接口在笔记中加入图片和文件。

## Flatnotes 托管依赖

- 一个至少具备 128Mi 内存和 1Gi 持久存储的 Sealos 工作空间。
- 用于访问 Web 界面的浏览器。
- 一个 Flatnotes 账号的用户名和密码。
- 无需外部数据库、Redis、对象存储或 SMTP 服务。

### 部署依赖

- [Flatnotes 官网](https://flatnotes.io) - 项目主页和在线演示
- [Flatnotes GitHub 仓库](https://github.com/dullage/flatnotes) - 源码与版本发布
- [Docker Hub 镜像](https://hub.docker.com/r/dullage/flatnotes) - 本模板使用的官方镜像
- [环境变量参考](https://github.com/dullage/flatnotes/wiki/Environment-Variables) - 认证、存储和界面设置
- [Docker 安装指南](https://github.com/dullage/flatnotes#self-hosted) - 官方 `docker run` 与 Compose 示例
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Flatnotes StatefulSet**：单副本，运行 FastAPI 服务、编译后的 Web 客户端和 Markdown 索引器，监听 `8080` 端口。
- **应用持久卷**：1Gi 卷挂载到 `/data`，保存 Markdown 笔记、附件和 `.flatnotes` 搜索索引。
- **Service**：ClusterIP 的 `80` 端口转发到 Flatnotes HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 300 秒。
- **App 入口**：打开 `/login` 登录页，认证后进入笔记列表。

**配置：**

- **镜像**：`dullage/flatnotes:v5.5.5`
- **HTTP 端口**：`8080`
- **笔记路径**：`/data`
- **搜索索引**：`/data/.flatnotes`
- **认证方式**：`FLATNOTES_AUTH_TYPE=password`
- **用户名**：`admin_username` 输入值，默认 `admin`
- **密码**：必填输入 `admin_password` 的值
- **会话密钥**：自动生成的 64 位 `FLATNOTES_SECRET_KEY`
- **健康检查**：`GET /health`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flatnotes | 100m | 1 | 12Mi | 128Mi | 1Gi |

以上为实测配置。Pod 达到 Ready 且重启次数为零，配置账号可以登录，笔记创建和搜索均正常，重启 Pod 后全部笔记仍然存在。`1` CPU 限制消除了 `500m` 档位的冷启动限流；动作窗口内内存维持在 `51Mi` 左右。

## 为什么在 Sealos 上部署 Flatnotes？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 Flatnotes 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **纯文件存储**：每篇笔记以 Markdown 形式保存在独立持久卷上。
- **自动 HTTPS**：为编辑器分配托管公网域名和 TLS 证书。
- **资源可控**：随着笔记库增长，在资源卡片中调整 CPU 和内存。
- **数据持久**：Pod 重启和模板更新后笔记仍然保留。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件和资源使用情况。

## 部署指南

1. 打开 [Flatnotes 模板](https://sealos.io/products/app-store/flatnotes)，点击 **Deploy Now**。
2. 填写账号用户名和密码。
3. 确认自动生成的应用名称并开始部署。
4. 等待 2-3 分钟，直到 Pod 就绪且 HTTPS 证书签发完成。
5. 打开 App 卡片，用刚才填写的用户名和密码登录。

### 首次登录

Flatnotes 没有独立安装向导。模板在每次启动时根据 `admin_username` 和 `admin_password` 输入创建唯一账号，首次登录直接使用这组值。后续修改密码时，更新模板输入并重新部署即可；账号由环境变量驱动，不保存在持久卷中。

登录后点击 **New** 创建笔记，按 `/` 聚焦搜索，用标签字段对笔记分组。保存后笔记会立即以 `.md` 文件写入 `/data`。

## 使用 Flatnotes

主界面列出最近修改的笔记，并支持按标题和正文全文搜索。编辑器支持 Markdown 预览、标签、笔记间双链和附件。快捷访问面板可通过 `FLATNOTES_QUICK_ACCESS_TITLE`、`FLATNOTES_QUICK_ACCESS_TERM` 和 `FLATNOTES_QUICK_ACCESS_LIMIT` 调整，模板保持上游默认值。

附件通过 `/api/attachments/<filename>` 提供，文件保存在 `/data/attachments`。搜索结果来自 `/data/.flatnotes` 本地索引，索引缺失时会自动重建。即使有数千篇笔记，部署仍保持单进程和单卷结构。

## 扩缩容

Flatnotes 使用单个可写卷和本地搜索索引，因此模板固定运行一个副本。笔记库很大或并发编辑较多时，可纵向提高内存限制；附件增长时扩容持久卷。CPU 限制主要用于 Markdown 解析、索引更新和附件处理。

横向扩容需要共享存储和共享索引，上游文件系统后端不提供这类能力。读请求较多时，可以保留单写入实例，并在静态资源前增加缓存代理。调整存储大小前先创建卷快照。

## 故障排查

### 登录页拒绝当前凭据

账号在每次启动时由 `FLATNOTES_USERNAME` 和 `FLATNOTES_PASSWORD` 重建，用户名比较不区分大小写。确认当前模板输入后重启 Pod，让新值生效。忘记密码时，设置新的 `admin_password` 并重新部署即可恢复。

### 重新部署后笔记消失

笔记只保存在 `/data` 卷。删除 Instance 会同时删除 StatefulSet 及其 PVC，所有笔记和附件都会丢失。部署存续期间保持卷绑定，并在删除或重建应用前创建快照。

### Pod 日志出现 `/data` 权限错误

容器以 UID `1000` 运行，并设置 `fsGroup: 1000`。若卷由其他所有权策略创建，写入会被拒绝。重新创建 StatefulSet 让 volumeClaimTemplate 应用预期属组，或在启动前修正目录所有权。

### 重启后搜索没有结果

索引缺失或过期时，Flatnotes 会重建 `/data/.flatnotes`。等待日志出现 `Index synchronized` 后重新搜索。只读卷会阻止索引写入，并持续产生索引错误。

### 大附件返回 HTTP 413

Sealos Ingress 默认接受最大 32Mi 的请求体。需要更大文件时，调高模板中的 `nginx.ingress.kubernetes.io/proxy-body-size` 并重新部署。应用本身没有单独的上传上限。

### Pod 因 `OOMKilled` 重启

实测 `128Mi` 限制可以覆盖启动和日常编辑，运行内存约 `51Mi`。超大笔记、大量附件或大索引会提高内存占用。请在资源卡片中提升到下一档内存，并在扩容前保持卷在 1Gi 请求以内。

### 获取帮助

- [Flatnotes Wiki](https://github.com/dullage/flatnotes/wiki)
- [Flatnotes GitHub Issues](https://github.com/dullage/flatnotes/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Flatnotes 采用 [MIT 许可证](https://github.com/dullage/flatnotes/blob/develop/LICENSE)。本模板是独立部署定义，与 Flatnotes 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
