# 在 Sealos 上部署和托管 DeepTutor

DeepTutor 是一个开源、自托管的 AI 学习工作区，整合个性化 AI 辅导、知识库检索、可视化讲解、笔记本、任务看板和多人管理。本 Sealos 模板以单容器方式运行 DeepTutor v1.7.7，提供持久化存储、HTTPS 访问和首个注册用户自动成为管理员的流程。

![DeepTutor 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/deeptutor/website-screenshot.webp)

## 关于托管 DeepTutor

DeepTutor 为学习者、教师和团队提供一个浏览器工作区，用于开展辅导对话、引导式学习、基于来源的知识库检索、协作笔记本、日历、任务板和学习进度管理。用户可以配置自己偏好的模型供应商，在 Explain、Solve、Practice、Plan 和 Research 等模式之间切换，并让不同学习工作区彼此隔离。

本模板创建一个 StatefulSet，运行 DeepTutor 官方内置前后端的镜像。容器在 supervisor 下启动监听 `3782` 端口的 Next.js 前端和监听 `8001` 端口的 FastAPI 后端。前端通过同源代理把 `/api/*` 和 `/ws/*` 转发到本地后端，因此浏览器只需要访问一个公网 HTTPS 入口。`prepare-auth` init 容器会在应用启动前初始化认证配置。

所有应用状态都保存在挂载到 `/app/data` 的 1Gi PersistentVolumeClaim 中，包括账号记录、哈希后的凭据、自动生成的 JWT 签名密钥、管理员和各用户设置、聊天历史、笔记本、知识库、记忆和 Partner 数据。首个在 `/register` 注册的账号成为管理员，模板不预置管理员密码。后续账号由管理员在 `/admin/users` 创建。

## 常见使用场景

- **个性化自学**：使用 Explain、Solve、Practice、Plan 和 Research 模式，与 AI 导师一起学习主题。
- **基于来源的学习**：把课程笔记、论文和文档上传到知识库，在学习过程中检索带引用的上下文。
- **教学与辅导**：为小班课或一对一家教整理笔记本、学习路径、题库和学习资料。
- **团队知识工作区**：启用多用户访问，隔离每位用户的资源，由管理员统一分配模型、知识库和 Skill 权限。
- **学习规划与笔记**：在 Kanban 任务板跟踪任务，在日历安排复习，在笔记本中编写结构化笔记。
- **私有 AI 部署**：把账号数据、设置、对话和学习资料保存在自己的 Sealos 命名空间内。

## 托管 DeepTutor 的依赖

模板提供 DeepTutor 应用镜像、认证初始化、持久化存储、健康探针、ClusterIP Service、根路径 HTTPS Ingress、自动生成的公网主机名和 Sealos App 入口。命名空间需要容纳一个 StatefulSet Pod 和一个 init 容器，声明限额为 `500m` CPU 和 `512Mi` 内存，以及 `1Gi` 持久化存储。

聊天、Embedding、知识库索引、语音、搜索和其他 AI 能力需要在 **Settings → Models & services** 中配置模型或服务凭据。模板不包含供应商 API Key。未配置可用语言模型时，Web 界面、账号管理、笔记本、任务板、日历和设置仍可使用，聊天和生成功能会显示配置提示。

DeepTutor 以前后端合一的单容器运行。本模板不需要外部数据库、Redis、对象存储或消息队列。用户浏览器必须能够访问公网入口，Pod 必须能够访问你配置的外部模型端点。

### 部署依赖

- [DeepTutor 官方网站](https://deeptutor.info) - 产品概览、功能指南、文档和社区链接
- [DeepTutor 文档](https://deeptutor.info/docs) - 入门、自托管、配置和用户指南
- [Docker 部署指南](https://deeptutor.info/docs/self-hosting/docker/) - 官方容器用法、卷、端口、反向代理和升级说明
- [多用户部署指南](https://deeptutor.info/docs/self-hosting/multi-user/) - 认证配置、首个用户管理员流程、账号授权和工作区布局
- [DeepTutor GitHub 仓库](https://github.com/HKUDS/DeepTutor) - 源码、Release、Issue 和贡献指南
- [DeepTutor v1.7.7 Release](https://github.com/HKUDS/DeepTutor/releases/tag/v1.7.7) - 本模板使用的上游版本
- [官方预构建 GHCR Compose 文件](https://github.com/HKUDS/DeepTutor/blob/v1.7.7/docker-compose.ghcr.yml) - 官方容器拓扑、数据卷、端口映射和工作区设置
- [DeepTutor 容器镜像仓库](https://github.com/HKUDS/DeepTutor/pkgs/container/deeptutor) - 已发布的应用镜像标签和摘要
- [DeepTutor 故障排查指南](https://deeptutor.info/docs/self-hosting/troubleshooting/) - 端口、模型供应商、知识库、认证和 Docker 的上游诊断说明
- [DeepTutor GitHub Issue](https://github.com/HKUDS/DeepTutor/issues) - 上游缺陷报告与支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **DeepTutor StatefulSet**：一个副本运行 `ghcr.io/hkuds/deeptutor:1.7.7`，Next.js 前端监听 `3782/tcp`，FastAPI 后端监听 `8001/tcp`；浏览器通过前端代理访问 `/api/*` 和 `/ws/*`。
- **`prepare-auth` init 容器**：使用 `busybox:1.37.0` 创建 `/app/data/user/settings`，并且只在认证文件不存在时从 ConfigMap 复制初始 `auth.json`。这样首次启动即可启用多用户认证，同时保留持久化卷中后续产生的账号和权限变更。
- **认证初始化 ConfigMap**：保存供 init 容器使用的 `vn-bootstrapvn-authvn-json` 文件，启用认证、安全 Cookie 和 24 小时 Token 有效期，不预置密码哈希。
- **持久化数据卷**：一个 1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存设置、`system/auth/users.json`、自动生成的 `auth_secret`、各用户的聊天和笔记本数据库、知识库、记忆和 Partner 数据。
- **应用 Service**：ClusterIP Service 暴露 `80/tcp`，并转发到容器的 `http` 端口 `3782/tcp`，供公网入口和内部健康检查使用。
- **根路径 Ingress**：为 `/` 发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体限制、64k 请求头和代理缓冲区、300 秒代理超时以及静态资源 30 天缓存。
- **Sealos App 入口**：通过 `app.sealos.io/v1` 链接从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **安全上下文**：Pod 以 UID 和 GID `1000` 运行，设置 `fsGroup: 1000`、`RuntimeDefault` seccomp，禁用权限提升、丢弃全部 Linux 能力，并禁用 ServiceAccount Token 挂载。

**配置：**

- **应用镜像**：`ghcr.io/hkuds/deeptutor:1.7.7@sha256:288c5a731cfbeed951a5676101372ef076db789cd1858e1ced6e9b84086af594`。
- **生成的默认值**：`app_name` 和 `app_host` 使用 `deeptutor-<random>`；部署时不需要填写模板输入。
- **端口与路由**：Next.js 监听 `3782/tcp`，由 Service 的 `80/tcp` 和根路径 Ingress 对外发布。FastAPI 在 Pod 内监听 `8001/tcp`，通过前端代理和健康探针访问。
- **公网地址**：Ingress 主机和 App 入口使用 `https://<app_host>.<Sealos 域名>`。容器内部已经代理 API 和 WebSocket 流量，因此不需要单独配置公网 API Base。
- **认证初始化**：仅在缺失时创建 `/app/data/user/settings/auth.json`，内容启用 `enabled: true`、`cookie_secure: true`、`token_expire_hours: 24`，保持 `password_hash` 为空，并设置 `private_login_hosts: []`。
- **首个管理员**：首个在 `/register` 注册的账号自动成为 `admin`，存在管理员后 `/register` 自动关闭。模板不预置默认管理员密码。
- **新增用户**：管理员登录后打开 `/admin/users`，可以创建 Standard、Learner 或 Custom 账号、批量导入用户，并管理资源授权和共享书籍权限。
- **持久化**：`/app/data` 是 1Gi ReadWriteOnce 卷，保存用户与系统设置、`data/system/auth/auth_secret`、`data/system/auth/users.json`、各用户工作区、知识库、记忆和 Partner 数据，账号和内容在 Pod 重建后保留。
- **健康检查**：startup 和 readiness 探针请求端口 `8001` 的 `/health/ready`，liveness 探针请求 `/health/live`。startup 探针为冷启动预留五分钟。
- **模型供应商配置**：语言模型、Embedding、搜索、语音和多模态供应商在 **Settings → Models & services** 中配置，凭据保存在持久化卷中。
- **运行时设置**：容器设置 `TZ=Asia/Shanghai`，Web 界面可以分别切换界面语言和回复语言。
- **Ingress 限制**：请求体上限为 `32m`，代理读写超时为 300 秒，支持流式响应和 WebSocket 连接。
- **运行时日志行为**：未配置 LLM 时，后端会记录一条非致命警告，提示当前没有可用 LLM 模型，然后继续启动。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| DeepTutor 容器 | 50m | 500m | 51Mi | 512Mi | `/app/data` 1Gi |
| `prepare-auth` init 容器 | 50m | 500m | 12Mi | 128Mi | 共享 `/app/data` 卷 |

Sealos 线上验证使用 `500m` CPU 和 `512Mi` 内存档位完成冷启动、首个用户注册、登录、任务板和笔记本写入、页面导航以及 60 秒稳定性观察。工作负载保持 Ready，重启次数为 0，CPU 采样低于 `229m`，内存在 `208Mi` 至 `234Mi` 之间。`256Mi` 对照档位在冷启动时达到 `223Mi` 内存和 `427m` CPU，因此 `512Mi` 是经过验证的可靠最低档位。

## 为什么在 Sealos 上部署 DeepTutor？

- **一键学习工作区**：通过一个模板创建 DeepTutor StatefulSet、认证初始化、持久化卷、Service、HTTPS Ingress 和 App 入口。
- **内置首个管理员流程**：首次通过公开注册创建管理员，随后在 `/admin/users` 管理用户和权限。
- **持久化学习数据**：把账号、加密凭据、笔记本、知识库、聊天历史和设置保存在同一个命名空间卷中。
- **公网 HTTPS 访问**：直接使用 Sealos 生成的证书和域名，无需单独管理反向代理。
- **私有 AI 工作区**：把应用状态和配置的模型凭据保留在自己的命名空间内。
- **实测资源画像**：初始 CPU 和内存经过注册、登录、内容写入、页面导航和稳定性观察验证。
- **Kubernetes 运维能力**：可从 Canvas 或 Sealos AI 对话框检查 StatefulSet、Pod、init 日志、Service、Ingress、ConfigMap、PVC 和应用日志。
- **按量付费容量**：通过资源卡片调整工作负载资源，并随着知识库、笔记本和用户历史增长扩展持久化存储。
- **升级友好的持久化**：替换镜像或 Pod 时可以保留 `/app/data` 和现有账号。

## 部署指南

1. 打开 [DeepTutor 模板](https://sealos.io/products/app-store/deeptutor)，点击 **Deploy Now**。
2. 保留自动生成的应用名和公网主机名，然后提交部署。部署时不需要填写模型凭据或管理员密码。
3. 典型部署在 2-3 分钟内完成；首次部署在拉取数百 MB 镜像时可能需要更久。打开 Canvas 查看 StatefulSet、init 容器、Pod、Service、Ingress、ConfigMap 和 PVC。
4. 等待 DeepTutor Pod 显示 `1/1 Running`。
5. 打开 `https://<app-host>/register` 创建首个账号。该账号成为管理员，同时关闭公开注册。
6. 在 `/login` 登录，确认进入学习工作区，然后在 **Task Board** 创建任务、在 **Notebook** 创建页面，验证写入和持久化。
7. 打开 **Settings → Models & services**，为聊天和知识库流程配置 LLM 与 Embedding 供应商。
8. 打开 `/admin/users` 添加其他用户，并分配模型、知识库、Skill 和书籍访问权限。

## 访问与首次登录

公网入口为 `https://<app-host>`，注册页为 `/register`，登录页为 `/login`。模板通过持久化的 `auth.json` 启用认证，但不预置管理员账号或密码。首个完成注册的账号成为管理员。

首次登录步骤：

1. 打开 `https://<app-host>/register`。
2. 输入邮箱或用户名，以及至少八位的密码，并再次确认密码。
3. 点击 **Create account**。首个账号获得管理员权限，页面跳转到 `/login`。
4. 使用同一账号登录，工作区会打开到 `/chat`。
5. 使用聊天、Embedding 或知识库索引前，先进入 **Settings → Models & services** 配置模型供应商。
6. 打开 `https://<app-host>/admin/users`，确认该账号角色为 `Admin`，并可以继续添加用户。
7. 使用侧边栏中的 **Task Board**、**Notebook**、**Calendar** 和 **Knowledge Center** 确认内容保存到工作区。

模板未配置邮件投递或自助密码找回。管理员在 `/admin/users` 管理账号和角色。若唯一管理员失去访问权限，请从备份恢复 `/app/data/system/auth/` 状态，或按照上游多用户恢复步骤处理；更换 PVC 会得到全新实例，下一次注册将成为管理员。

## 使用 DeepTutor

- **聊天与学习模式**：创建对话并选择 Explain、Solve、Practice、Plan 或 Research，控制辅导方式。
- **Knowledge Center**：创建知识库、添加文档、管理检索引擎，并为学习选择有来源依据的资料。
- **笔记本**：创建关联页面、编写 Markdown 笔记、导入文档，并在之后重新打开查看。
- **任务板**：在 To do、In progress 和 Done 列之间整理任务，并归档已完成卡片。
- **日历**：安排学习计划并查看即将到来的任务和学习活动。
- **资源与搜索**：浏览聊天历史、收藏、学习日志、题库和知识库。
- **Partner 与个性化设置**：配置 Agent、语言、外观、附件、对话行为和学习偏好。
- **管理员功能**：在管理员页面管理用户、角色、资源授权、共享书籍和审计活动。
- **模型与服务**：在 Settings 中配置 LLM、任务模型、Embedding 模型、搜索、语音、图像和视频供应商。

本次验证完成了首个管理员注册、登录、创建任务板卡片、创建并编辑笔记本页面、刷新确认持久化、打开 `/admin/users`，并测试了主要工作区路由和缺失静态资源处理，未出现持续运行时错误。

## 扩缩容

模板运行一个 StatefulSet 副本。DeepTutor 将运行时状态保存在 `/app/data` 下的本地 JSON 文件、SQLite 风格用户数据库和工作区内容中，该目录挂载 ReadWriteOnce 卷。官方多用户指南还依赖单进程锁完成首个管理员提升。除非先将共享状态外置并评估多 Worker 协调，否则保持单副本。

可以在 DeepTutor 工作负载资源卡片上纵向扩容。实测配置使用 `50m` CPU 请求、`500m` CPU 限制、`51Mi` 内存请求和 `512Mi` 内存限制。索引大量文档、同时使用多个模型供应商或服务多个并发学习者前，可以把内存提升到 `1024Mi` 或更高，并把 CPU 提升到 `1` 或更高，以应对更重的导入和并发浏览器会话。`prepare-auth` init 容器应保持兼容的 CPU 和内存档位。

应用卷初始为 1Gi。随着账号、笔记本、知识库、聊天历史、记忆和上传文档增长，应扩展该卷。备份时同时保留 `/app/data` 与 `data/system/auth/auth_secret`，确保账号和会话可恢复。需要横向扩容时，请先根据上游部署文档评估 PostgreSQL/Redis 和共享存储要求，再改变单写入模型。

## 故障排查

### Pod 停留在 `Init`，或 `/register` 返回 HTTP 404

`prepare-auth` init 容器只在 `/app/data/user/settings/auth.json` 缺失时创建该文件。检查 init 日志、PersistentVolumeClaim 状态和已渲染的 ConfigMap：

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 -c prepare-auth --tail=80
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/user/settings/auth.json
```

如果管理员已经存在，`/register` 会按设计关闭，请求可能重定向或提示无法注册。请到 `/login` 登录，并在 `/admin/users` 添加账号。`/app/data` 卷缺失或不可写会阻止初始化；请重建卷或检查节点事件后再重试。

### 聊天提示没有可用模型，或知识库创建按钮保持禁用

DeepTutor 可以在没有聊天和 Embedding 凭据时启动，并记录 `No active LLM model is configured` 等非致命警告。打开 **Settings → Models & services**，添加语言模型和 Embedding 模型，保存供应商配置并刷新页面。在可用 Embedding 模型出现前，**Knowledge Center** 的 **Create** 按钮会保持禁用。

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'LLM|embedding|model'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/user/settings/
```

确认供应商 Base URL、模型名称和 API Key，然后在 Settings 中运行连接测试。如果使用外部供应商，请确认 Pod 可以解析并访问对应端点。

### Pod 在冷启动期间重启或变慢

经过验证的最低档位是 `500m` CPU 和 `512Mi` 内存。`256Mi` 限值在冷启动采样中使用了 `223Mi` 内存和 `427m` CPU，余量不足。重试首次加载或索引工作负载前，将内存提升到 `512Mi` 或 `1024Mi`，并将 CPU 提升到 `1`。

```bash
kubectl top pod -n <namespace> <app-name>-0
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount}{"\n"}'
kubectl describe pod -n <namespace> <app-name>-0 | tail -n 60
```

首次拉取镜像也可能需要几分钟。保留 startup 探针的五分钟窗口，并在调整探针前确认镜像摘要和镜像仓库连通性。

### 登录成功但浏览器返回 `/login`，或 API 请求返回 HTTP 401

由于 Sealos 通过 HTTPS 提供应用，模板设置 `cookie_secure: true`。确认正在使用生成的 HTTPS 主机名，检查 `auth_secret` 与 `auth.json`，并在后端日志中查看认证错误：

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'auth|401|token'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/system/auth/
```

如果数据卷被替换，旧 Token 和账号会消失，下一次新注册的账号成为管理员。若应用前面还有负责 TLS 终止的代理，请保留原始 HTTPS 主机和 Cookie 策略。

### 应用可以访问，但首个用户不是管理员

检查 `/app/data/system/auth/users.json`，确认首个账号具有 `"role": "admin"`。上游多用户指南记录了该检查和手工修复方法；修复认证状态时保持 Pod 为单副本。使用 `/admin/users` 创建或提升其他账号，并检查 `Admin` 角色列。

### 公网页面返回 HTTP 502 或超时

首次启动时，镜像、Python 运行时和 FastAPI 应用初始化期间，前后端可能尚未开始监听。等待 Ready 后检查 StatefulSet、Service、Ingress 和日志：

```bash
kubectl get statefulset,pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=120
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -n 30
```

确认 Ingress 主机与生成的 `app_host` 一致，且 Pod 内的 Service 目标端口 `3782` 可访问。如果后端 Ready 而代理失败，请检查前端日志中的 `Next.js` 启动消息，并确认 Pod 没有耗尽内存。

### 获取帮助

- [DeepTutor 文档](https://deeptutor.info/docs)
- [Docker 运维指南](https://deeptutor.info/docs/self-hosting/docker/)
- [多用户部署指南](https://deeptutor.info/docs/self-hosting/multi-user/)
- [DeepTutor 故障排查](https://deeptutor.info/docs/self-hosting/troubleshooting/)
- [DeepTutor GitHub Issue](https://github.com/HKUDS/DeepTutor/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

DeepTutor 使用 [Apache License 2.0](https://github.com/HKUDS/DeepTutor/blob/v1.7.7/LICENSE) 许可证。修改、分发或运营该应用前，请阅读上游许可证。
