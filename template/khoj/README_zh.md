# 在 Sealos 上部署和托管 Khoj

Khoj 是开源的 AI 第二大脑，支持文档语义检索、研究与个人助手。本 Sealos 模板运行官方 Khoj 2.0.0-beta.28 服务端，配合 KubeBlocks PostgreSQL 16.4 与 pgvector、持久化存储、HTTPS Ingress 和引导管理员凭据。

![Khoj 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/khoj/website-screenshot.webp)

## 关于 Khoj 托管

Khoj 会索引文档、笔记和其他知识来源，并通过语义检索让这些资料可被快速查找。Web 工作区支持文档上传、自然语言搜索、个人资料设置和可扩展的助手界面。嵌入与重排序模型在本地运行，模型文件缓存在 Pod 卷中；聊天回复可以连接管理员配置的外部或本地模型提供商。

本模板以 `--anonymous-mode` 运行官方 Khoj 服务镜像，能够访问公网 URL 的访客无需终端用户账号即可使用文档搜索、上传和工作区功能。`/server/admin/` 的 Django 管理后台由必填部署输入 `khoj_admin_email` 和 `khoj_admin_password` 保护。广泛分享 URL 前，请限制网络访问或增加带认证的代理。

应用状态分布在两个持久化卷中。Khoj 容器把 1Gi 卷挂载到 `/data`，保存配置、日志和下载的模型缓存。KubeBlocks PostgreSQL 16.4 集群使用自己的 1Gi 卷保存关系数据和 pgvector 向量。模板会在应用启动前创建 `khoj` 数据库并启用 `vector` 扩展。

## 常见使用场景

- **个人知识检索**：上传笔记和文档，通过语义检索查找相关段落。
- **来源驱动的问答助手**：连接 OpenAI 兼容模型或其他受支持的提供商，基于已索引的个人或团队资料进行推理。
- **自托管 AI 工作区**：把文档、嵌入向量、个人设置和助手配置保存在自己控制的 Sealos 命名空间中。
- **多模型实验**：在管理后台切换 OpenAI、Anthropic、Gemini 和 OpenAI 兼容端点。
- **私有文档流程**：在专用基础设施上运行搜索与文档索引，模型缓存在 Pod 重启后继续保留。

## 托管 Khoj 的依赖条件

本模板提供固定版本的 Khoj 应用镜像、内嵌 pgvector 的 KubeBlocks PostgreSQL 16.4 集群、数据库初始化 Job、数据库就绪初始化容器、StatefulSet、两个 ReadWriteOnce 卷、ClusterIP Service、HTTPS 与 WebSocket Ingress 资源，以及 Sealos App 入口。一个命名空间需要容纳两个容器、两个短时初始化工作负载、一个 PostgreSQL 实例，以及共计 2Gi 的持久化存储。

Pod 下载嵌入与重排序模型时需要外发 HTTPS 访问。由于验证集群无法直连上游主机，模板把 Hugging Face 下载地址指向 `https://hf-mirror.com`。聊天推理需要可访问的模型端点；模板不内置 API Key 或聊天模型。匿名模式下公网 HTTPS URL 不需要终端用户账号，`/server/admin/` 需要部署时填写的管理员凭据。

### 部署依赖

- [Khoj 官网](https://khoj.dev) - 产品介绍、云应用、Agent 和功能文档
- [Khoj 文档](https://docs.khoj.dev) - 安装、功能、配置和管理指南
- [自托管安装指南](https://docs.khoj.dev/get-started/setup) - 官方安装与部署说明
- [管理员指南](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/documentation/docs/advanced/admin.md) - 管理后台登录、AI 模型 API、聊天模型和搜索模型配置
- [官方 Docker Compose 文件](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/docker-compose.yml) - 本模板采用的镜像、端口、环境变量、卷和启动参数
- [Khoj GitHub 仓库](https://github.com/khoj-ai/khoj) - 源码、发布版本、Issue 和贡献指南
- [Khoj 2.0.0-beta.28 发布版本](https://github.com/khoj-ai/khoj/releases/tag/2.0.0-beta.28) - 本模板固定的上游版本
- [Khoj 容器包](https://github.com/khoj-ai/khoj/pkgs/container/khoj) - 已发布的服务镜像标签和摘要
- [Khoj GitHub Issue](https://github.com/khoj-ai/khoj/issues) - 上游缺陷报告和技术支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Khoj StatefulSet**：单副本运行官方服务镜像，容器端口为 `42110/tcp`。容器以 UID 和 GID `1000` 运行，启用 `RuntimeDefault` seccomp，禁用提权、丢弃全部 capabilities，并关闭 ServiceAccount Token 挂载。
- **`wait-for-database` 初始化容器**：等待 KubeBlocks 集群内的 `khoj` 数据库启用 `vector` 扩展，随后允许应用容器启动。
- **`pg-init` Job**：连接托管 PostgreSQL 集群，在数据库不存在时创建 `khoj`，并安装 `vector` 扩展。数据库未就绪时会持续重试，完成后正常退出。
- **KubeBlocks PostgreSQL 16.4 集群**：单实例 PostgreSQL，启用 `KB_EMBEDDED_PGVECTOR=on`，使用 1Gi ReadWriteOnce 数据卷，连接凭据保存在自动生成的 `${{ defaults.app_name }}-pg-conn-credential` Secret 中。
- **应用持久化卷**：名为 `vn-data` 的 1Gi ReadWriteOnce 声明挂载到 `/data`，保存 `/data/.khoj/`、Khoj 日志、Hugging Face 缓存和 sentence-transformer 模型文件。
- **应用 Service**：ClusterIP Service 发布端口 `80/tcp`，转发到容器的 `http` 端口 `42110/tcp`。
- **根 Ingress**：通过 `/` 发布 `https://<app_host>.<Sealos domain>`，启用 TLS、`32m` 请求体上限、64k 缓冲、禁用代理缓冲、300 秒超时和 30 天静态资源缓存。
- **WebSocket Ingress**：在同一主机上发布 `/api/chat/ws`，配置 WebSocket 协议注解和 3600 秒代理超时，支持长连接助手会话。
- **Sealos App 入口**：一个 `app.sealos.io/v1` 链接从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。

**配置：**

- **应用镜像**：`ghcr.io/khoj-ai/khoj:2.0.0-beta.28@sha256:eb2e44669df44b51cb206b394dc0a00c782ac152dda02c97c9e3dac3d643dbb4`。
- **生成默认值**：`app_name` 与 `app_host` 使用 `khoj-<random>`；`django_secret_key` 生成随机 64 字符密钥。
- **必填输入**：`khoj_admin_email` 和 `khoj_admin_password` 分别写入 `KHOJ_ADMIN_EMAIL` 与 `KHOJ_ADMIN_PASSWORD`。Khoj 仅在首次启动且不存在 staff 用户时创建管理员。
- **启动参数**：`--host=0.0.0.0`、`--port=42110`、`--anonymous-mode`、`--non-interactive` 和 `--log-file=/data/.khoj/khoj.log`。
- **模型下载设置**：`HF_ENDPOINT=https://hf-mirror.com`、`HF_HOME=/data/.cache/huggingface` 和 `SENTENCE_TRANSFORMERS_HOME=/data/.cache/torch/sentence_transformers`。
- **运行时环境**：`TZ=Asia/Shanghai`、`HOME=/data`、`PYTHONUNBUFFERED=1`、`KHOJ_DEBUG=False` 和 `KHOJ_TELEMETRY_DISABLE=True`。
- **公网主机设置**：`KHOJ_DOMAIN` 和 `KHOJ_ALLOWED_DOMAIN` 使用生成的 `app_host` 加 Sealos 云域名，使 Django CSRF 和主机校验与公网 Ingress 保持一致。
- **数据库连接**：`POSTGRES_DB=khoj`；`POSTGRES_HOST`、`POSTGRES_PORT`、`POSTGRES_USER` 和 `POSTGRES_PASSWORD` 从 KubeBlocks 连接 Secret 读取。
- **持久化**：`/data` 是 1Gi ReadWriteOnce 卷。PostgreSQL 集群另有 1Gi 卷，用于数据库文件和向量索引。
- **端口与路由**：Khoj 监听 `42110/tcp`；Service 端口 `80/tcp` 承载根 Ingress 和 `/api/chat/ws` WebSocket Ingress。公网 URL 为 `https://<app-host>`。
- **健康探针**：启动、就绪和存活探针请求 `http` 端口上的 `/api/health`，并带上公网 `Host` 请求头。启动探针最多等待 450 秒，容纳镜像启动和首次模型准备。
- **认证行为**：匿名访客无需登录即可使用 Web 工作区。`/server/admin/` 使用 Django 认证，管理员由部署输入创建。
- **首次启动行为**：PostgreSQL 集群启动，`pg-init` Job 创建数据库和扩展，初始化容器等待 pgvector 就绪，随后 Khoj 创建初始管理员并下载默认嵌入与重排序模型。
- **聊天模型配置**：模板不注入提供商 API Key。使用模型聊天前，需要在 `/server/admin/` 中添加 AI Model API、Chat Model Option 和 Server Chat Settings。
- **Ingress 限制**：接受最大 `32m` 上传，启用 TLS 重定向，关闭代理缓冲以支持流式响应，静态资源缓存 30 天，WebSocket 连接允许 3600 秒。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Khoj 容器 | 100m | 1 | 102Mi | 1024Mi | `/data` 1Gi |
| `wait-for-database` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| `pg-init` Job 容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| KubeBlocks PostgreSQL 容器 | 50m | 500m | 51Mi | 512Mi | `/var/lib/postgresql/data` 1Gi |

Sealos 线上验证显示，`500m` CPU 限制在冷启动阶段对 `226/336` 个 CFS 周期发生节流（`67.3%`），因此 `1` CPU 是实测下限。`512Mi` 内存限制在加载模型阶段被 OOMKilled；`1024Mi` 档位完成了冷启动、管理员登录、两次文档上传、语义检索和 60 秒稳定性窗口，重启次数为零。操作窗口内 CPU 峰值为 `663m`，工作集内存峰值为 `958Mi`，CFS 节流比例为 `6.86%`；最终稳定性窗口的工作集内存稳定在约 `992Mi`，节流周期和 OOM kill 均为零。

## 为什么在 Sealos 上部署 Khoj？

- **一键创建完整栈**：从一个模板创建 Khoj StatefulSet、内嵌 pgvector 的 KubeBlocks PostgreSQL、初始化 Job、持久化卷、Service、HTTPS Ingress、WebSocket 路由和 App 入口。
- **托管公网 HTTPS**：直接获得 Sealos 域名和证书，无需额外维护反向代理。
- **持久化嵌入与设置**：在 Pod 替换后保留已下载模型、日志、个人设置和数据库状态。
- **经过实测的资源档位**：当前 CPU 和内存限制经过冷启动、管理员登录、文档上传、语义检索和稳定性窗口验证。
- **Kubernetes 运维能力**：通过 Canvas 或 Sealos AI 对话框检查 PostgreSQL 集群、Job、初始化容器、StatefulSet、Pod、Service、Ingress 和 PVC。
- **按量使用容量**：模型缓存或文档集合增长时，可以在资源卡中调整 CPU、内存和存储。
- **灵活的模型后端**：在管理后台添加托管模型或 OpenAI 兼容提供商，同时把文档索引保存在自己控制的基础设施中。
- **便于升级**：替换应用镜像时保留 `/data` 和 PostgreSQL 集群卷。

## 部署指南

1. 打开 [Khoj 模板](https://sealos.io/products/app-store/khoj) 并点击 **Deploy Now**。
2. 保留生成的应用程序名称和公网主机名，输入有效的管理员邮箱和至少 12 位字符的密码，然后提交部署。
3. 典型部署时间约 2-3 分钟；首次拉取镜像和下载初始模型可能更久。可在 Canvas 中观察 PostgreSQL 集群、`pg-init` Job、StatefulSet、Pod、Service、Ingress 和 PVC。
4. 等待 KubeBlocks PostgreSQL 集群进入 `Running`，`pg-init` Job 完成，Khoj Pod 显示 `1/1 Running`。
5. 打开 `https://<app-host>`。Khoj Web 工作区以匿名模式打开，无需终端用户登录。
6. 等待首次启动完成默认嵌入和重排序模型加载，然后上传文档并测试语义检索。
7. 打开 `https://<app-host>/server/admin/`，使用第 2 步填写的管理员邮箱和密码登录。
8. 在 **AI Model API** 中添加 OpenAI、Anthropic、Gemini 或 OpenAI 兼容提供商的 API Key 和基础 URL。在 **Chat Model Options** 中添加模型，再在 **Server Chat Settings** 中设置默认模型。
9. 在 `/server/admin/database/searchmodelconfig/` 检查持久化的模型，并在分享 URL 前确认匿名访问的适用范围。

## 访问与首次登录

公网入口为 `https://<app-host>`。模板以 `--anonymous-mode` 运行 Khoj，因此能够访问该 URL 的普通访客无需用户账号即可打开工作区、上传文档、执行语义检索和更新个人设置。系统没有终端用户注册流程，也没有默认终端用户凭据。

管理员入口为 `https://<app-host>/server/admin/`。管理员凭据来自必填部署输入 `khoj_admin_email` 和 `khoj_admin_password`，分别注入为 `KHOJ_ADMIN_EMAIL` 和 `KHOJ_ADMIN_PASSWORD`。

首次管理员登录：

1. 打开 `https://<app-host>/server/admin/`。
2. 使用 `khoj_admin_email` 填写的邮箱作为用户名。
3. 输入 `khoj_admin_password` 填写的密码。
4. 打开 **AI Model API** 配置模型提供商，打开 **Chat Model Options** 注册可访问的聊天模型。
5. 打开 **Server Chat Settings** 选择服务端默认聊天模型。
6. 打开 **Search Model Configs** 确认本地下载的嵌入与重排序模型。

Khoj 仅在首次启动且数据库中不存在 staff 用户时创建管理员。首次启动后修改部署输入不会覆盖已有管理员密码。需要轮换密码时，可以在 Pod 内使用 Django 的 `changepassword` 管理命令更新用户，或者在可以接受重新初始化时重建数据库。请把 `/data` 和 PostgreSQL 卷视为敏感凭据存储并妥善保护。

向受信范围之外的群体分享 URL 前，请在 Ingress 前增加带认证的反向代理或网络策略。匿名模式会主动向能够访问公网端点的访客开放文档上传、语义检索和工作区设置。

## 使用 Khoj

- **文档与搜索**：在 Web 工作区上传笔记或文件，等待索引完成，再在搜索界面执行语义查询。
- **个人资料设置**：在设置页面更新显示名称和其他工作区偏好；个人资料修改保存在 PostgreSQL 中。
- **管理后台模型配置**：在 `/server/admin/` 管理提供商凭据、聊天模型、服务端默认模型以及嵌入和重排序模型。
- **模型缓存查看**：验证实例下载了 `thenlper/gte-small` 嵌入模型和 `mixedbread-ai/mxbai-rerank-xsmall-v1` 重排序模型，缓存位于 `/data/.cache/`。
- **健康端点**：服务端就绪后，`GET /api/health` 返回 HTTP `200`，可同时用于探针和外部检查。
- **WebSocket 聊天路由**：`/api/chat/ws` 通过独立 WebSocket Ingress 发布，用于流式助手能力。

已验证流程上传了两份带有唯一标记的 Markdown 笔记，随后通过语义检索找到对应的 `lighthouse-742` 和 `harbor-908` 条目。流程保存了名称为 `Sealos QA` 的个人资料并在刷新后确认保留，使用部署生成的管理员凭据登录 `/server/admin/`，确认默认嵌入与重排序模型，并检查 Pod 日志没有持续错误或 traceback。

## 扩缩容

本模板运行一个 Khoj StatefulSet 副本，连接一个 KubeBlocks PostgreSQL 实例，并使用一个 ReadWriteOnce 数据卷和一个 ReadWriteOnce 应用卷。Khoj 使用 `/data` 下的本地模型缓存、后台索引任务和服务器端会话。当前拓扑请保持 StatefulSet 为 `1` 个副本；增加副本需要共享资源存储、共享会话处理，以及经过设计的 KubeBlocks 复制或高可用方案。

可以在 Khoj StatefulSet 资源卡中调整 CPU 和内存。实测档位使用 `100m` CPU 请求、`1` CPU 限制、`102Mi` 内存请求和 `1024Mi` 内存限制。上传大文档集合或同时执行多个索引任务前提高内存，多用户并发搜索或聊天时提高 CPU。资源调整应遵循 Sealos 资源阶梯。

应用卷初始容量为 1Gi，保存模型缓存、日志和 Khoj 状态；更大的嵌入模型需要在下载前准备额外空间。KubeBlocks PostgreSQL 卷同样从 1Gi 开始，保存 `khoj` 数据库、文档元数据、个人资料、对话和向量索引。模型规模、文档数量或聊天历史增长时，扩展对应声明，并在替换 Pod 时保留这些卷。

## 故障排查

### Pod 因 `PermissionError: '~'` 退出或无法写入日志文件

当进程以非 root 用户运行时，Khoj 默认日志路径会把 `~` 当作字面目录，线上验证中因此出现启动权限错误。模板传入 `--log-file=/data/.khoj/khoj.log`，把日志保存在可写的持久化卷中：

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'permission|log|traceback'
kubectl exec -n <namespace> <app-name>-0 -- ls -ld /data /data/.khoj
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
```

确认 `vn-data` PVC 已 Bound、`fsGroup` 安全上下文保持完整，并且启动参数仍包含 `--log-file=/data/.khoj/khoj.log`。

### 模型下载卡住或启动长时间停留在加载状态

验证集群无法访问 `huggingface.co`，导致初始嵌入模型下载阻塞。模板将 `HF_ENDPOINT` 设置为 `https://hf-mirror.com`，并把下载文件缓存到 `/data/.cache`。可以从容器内检查连通性并查看启动日志：

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=200 | grep -i -E 'huggingface|sentence|model|download|timeout|error'
kubectl exec -n <namespace> <app-name>-0 -- python -c "import urllib.request; print(urllib.request.urlopen('https://hf-mirror.com', timeout=10).status)"
kubectl exec -n <namespace> <app-name>-0 -- du -sh /data/.cache 2>/dev/null || true
```

确认 StatefulSet 中存在 `HF_ENDPOINT`、Pod 可通过 HTTPS 访问镜像站，并且 `/data` 有可用空间。首次启动需要下载镜像和模型文件，可能需要数分钟；启动探针预留了 450 秒。

### 管理员登录失败并出现 CSRF、主机或 Cookie 错误

当配置域名与浏览器地址不一致时，Django 会拒绝管理后台请求。模板把 `KHOJ_DOMAIN` 和 `KHOJ_ALLOWED_DOMAIN` 设置为生成的公网主机：

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A4 -E 'KHOJ_DOMAIN|KHOJ_ALLOWED_DOMAIN'
kubectl get ingress -n <namespace> -l app=<app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'csrf|host|origin|cookie|400|403'
```

请打开完全一致的 `https://<app-host>` 地址，清除生成域名的旧 Cookie，并确保 `KHOJ_DOMAIN` 与 Ingress 主机匹配。若首次启动后修改过管理员密码，部署输入仍保留初始值；可以在 Pod 内使用 Django 的 `changepassword` 命令重置账号。

### Pod 在首次启动或搜索时被 OOMKilled 或发生 CPU 节流

`512Mi` 内存限制在 Khoj 加载模型时触发 OOMKilled，`500m` CPU 限制在冷启动阶段对 `67.3%` 的 CFS 周期发生节流。模板使用 `1` CPU 和 `1024Mi` 作为经过验证的基础档位。准备使用更大模型配置、服务多个并发用户或处理较大文档集合前，请提高内存限制：

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl describe pod -n <namespace> <app-name>-0 | grep -i -E 'oom|throttl|memory|cpu'
```

在 Khoj StatefulSet 资源卡中调整 CPU 和内存，然后重启 Pod。变更后确认 `/data` 与 PostgreSQL 集群均为 Ready。

### 公网 URL 打开后没有用户登录框

这是 `--anonymous-mode` 的预期行为。能够访问 URL 的访客可以上传文档和搜索已索引内容，`/server/admin/` 仍要求管理员凭据。向受信用户之外开放前，请增加带认证的反向代理、IP 白名单、私有网络路由或命名空间网络策略。

```bash
kubectl get pod,statefulset,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'anonymous|admin|forbidden|unauthorized'
```

### 获取帮助

- [Khoj 文档](https://docs.khoj.dev)
- [自托管安装指南](https://docs.khoj.dev/get-started/setup)
- [管理员指南](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/documentation/docs/advanced/admin.md)
- [Khoj GitHub Issue](https://github.com/khoj-ai/khoj/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Khoj 使用 [GNU Affero General Public License v3.0](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/LICENSE) 许可证。分发或运营该服务前，请核对上游许可证、模型许可证和第三方 API 条款。
