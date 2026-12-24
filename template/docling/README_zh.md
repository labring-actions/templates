# 在 Sealos 上部署和托管 Docling

Docling Serve 是 Docling 的 HTTP 服务和网页调试台。Docling 是 IBM Research 开源的文档转换工具集，可将 PDF、Office 文件、图片、HTML 和结构化文本转换为整洁的 Markdown、JSON 与 HTML，供检索、分析和下游 AI 流程使用。本 Sealos 模板使用固定摘要的 CPU 镜像运行 Docling Serve `1.43.0`，并提供持久化缓存卷、可选私有对象存储与公网 HTTPS 入口。

![Docling 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/docling/website-screenshot.webp)

## 关于 Docling 托管

模板部署一个加固的单副本 StatefulSet，运行 `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`。容器监听 `5001` 端口，在 `/ui/` 提供交互式调试台，在 `/docs` 发布 OpenAPI 文档，并提供同步与异步转换接口。ClusterIP Service、TLS Ingress 与 Sealos App 入口共同发布生成的 HTTPS 地址，App 入口直接打开 `/ui/`。

官方 CPU 镜像在 `/opt/app-root/src/.cache/docling/models` 内置约 `871Mi` 的模型文件，并把 `DOCLING_SERVE_ARTIFACTS_PATH` 指向该目录。启动阶段加载这些内置模型；服务日志会报告 `artifacts_path is set to a valid directory. No model weights will be downloaded at runtime.`。模板把 `1Gi` ReadWriteOnce 卷挂载到 `/models`，为 `HF_HOME=/models/huggingface` 与 `XDG_CACHE_HOME=/models/cache` 提供持久化缓存。启动后实测该卷内约有 `104K` 运行时缓存。

默认部署使用 `enable_s3_storage=false`，通过内联响应或压缩包返回转换结果。设置 `enable_s3_storage=true` 后，模板创建一个私有 Sealos `ObjectStorageBucket`，配置 Docling Serve 的 S3 产物后端，并在 `documents[].artifacts[].uri` 中返回有效期一小时的预签名链接。可选存储桶在 `converted/` 前缀下保存产物。

2026-12-21 的 Sealos 线上验证覆盖了两种存储模式。镜像已缓存时，最终 Pod 在 `20.44` 秒内进入 Ready，`/health`、`/ready`、`/version`、`/docs` 与 `/ui/` 均返回 HTTP `200`，`/api/nope` 返回 `404`。在 `4` CPU / `2048Mi` 档位下，六次文件转换请求全部成功，冷启动与操作阶段峰值 `2.4114` 核（占限额 `60.3%`），CFS 限流 `10/293` 个周期（`3.41%`），零 OOM、零重启。`enable_s3_storage=true` 分支写入的 HTML 与 PDF Markdown 产物与内联输出具有完全一致的 SHA-256 摘要，去掉签名后直接访问对象返回 HTTP `403 AccessDenied`。Docling Serve 没有认证层，公网路由对所有可访问主机名的客户端开放。

## 常见使用场景

- **RAG 数据入库**：将合同、手册、论文与报告转换为 Markdown，同时保留阅读顺序和表格结构。
- **文档数字化**：使用默认流水线中的 OCR 把扫描版 PDF 和图片转换为可检索文本。
- **结构化抽取**：生成 JSON 表示，供后续解析、分类和元数据处理。
- **批量转换**：通过同步与异步接口提交文件或 HTTP 来源，并收集 Markdown、HTML 或 JSON 结果。
- **Agent 工具**：为处理用户上传文件的 AI Agent 提供自托管文档转换接口。
- **内容迁移**：把 Office 文档、HTML 页面和 PDF 的混合归档统一转换为 Markdown 语料库。

## 部署 Docling 的依赖

- 一个具备已通过验证配置配额的 Sealos 工作区：`4` CPU、`2Gi` 内存与 `1Gi` 持久化存储。
- 用于访问 `/ui/` 和 `/docs` 的现代浏览器，或用于 API 调用的 `curl` 与任意 HTTP 客户端。
- 当通过 `/v1/convert/source` 提交远程 URL 时，需要出网访问该目标地址。通过 `/v1/convert/file` 上传本地文件时无需访问外网。
- 无需外部数据库、缓存、消息队列或模型下载服务。CPU 镜像已包含默认 Docling 模型。
- 通过 `enable_s3_storage` 部署输入可选启用私有对象存储，以预签名方式交付转换产物。

### 部署相关链接

- [Docling 官网](https://www.docling.ai/)：产品介绍、基准测试与托管服务
- [Docling 文档](https://docling-project.github.io/docling/)：支持格式、转换选项与 Python API
- [Docling Serve 仓库](https://github.com/docling-project/docling-serve)：服务源码、配置与 API 实现
- [Docling Serve API 用法](https://github.com/docling-project/docling-serve/blob/main/docs/usage.md)：接口示例与请求体
- [Docling Serve CPU 镜像](https://github.com/docling-project/docling-serve/pkgs/container/docling-serve-cpu)：模板使用的固定摘要容器镜像
- [Docling 模型](https://huggingface.co/ds4sd/docling-models)：版面分析与表格结构的上游模型参考
- [Docling Serve 发布记录](https://github.com/docling-project/docling-serve/releases)：版本历史与发布说明

## 实现细节

**架构组件：**

- **Template CR（`Template/docling`）**：声明 Docling 标题、官网、GitHub 仓库、作者 `Sealos`、中英文描述与 README 链接、图标、截图、`ai` 与 `tool` 分类、自动生成的 `app_name` 与 `app_host`，以及可选布尔输入 `enable_s3_storage`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}`。Pod 禁用 ServiceAccount token 挂载，以 UID/GID `1001:1001`、`fsGroup: 1001` 和 `fsGroupChangePolicy: OnRootMismatch` 运行，并启用 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 Docling Serve CPU 镜像，监听命名端口 `http`（`5001/tcp`），提供 `/ui/`、`/docs`、`/health`、`/ready`、`/version` 与转换接口。
- **持久化缓存卷（`vn-models`）**：`1Gi` ReadWriteOnce 卷声明，挂载到 `/models`，并标注 `path: /models`。卷内保存 `/models/huggingface` 与 `/models/cache` 下的运行时缓存；默认模型文件保存在镜像层中。
- **可选私有对象存储**：`enable_s3_storage=true` 时，模板创建名为 `${{ defaults.app_name }}` 的私有 `ObjectStorageBucket`，并配置 Docling Serve 的 S3 产物后端。容器从 `object-storage-key` 读取共享端点与凭据，从 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` 读取生成的桶名。
- **本地模式 ConfigMap（`${{ defaults.app_name }}-storage-mode`）**：`enable_s3_storage=false` 时创建，设置 `storageMode: local`；容器同时收到 `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=false`。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 `80/tcp` 端口并转发到容器 `5001/tcp`，同时设置一致的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<Sealos 域名>`，把 HTTP 重定向到 HTTPS，允许 `32Mi` 请求体，使用 `64k` 客户端与代理缓冲区，配置 `300` 秒代理读写超时，并缓存 JS、CSS、GIF、JPEG 与 PNG 资源 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Docling`、`displayType: normal` 的 `link` App，并打开 `https://<app_host>.<Sealos 域名>/ui/`。
- **运行资源清单**：一个 StatefulSet、一个应用容器、一个 `1Gi` 卷声明、一个 ClusterIP Service、一个 TLS Ingress 与一个 App 入口。默认分支还创建一个本地模式 ConfigMap；S3 分支创建一个 `ObjectStorageBucket`。模板不创建外部数据库、缓存、Job、边车容器或额外公网 Service。

**配置：**

- **镜像与端口**：`ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`，使用 `imagePullPolicy: IfNotPresent`、`DOCLING_SERVE_ENABLE_UI=1`，并使用镜像默认的 `0.0.0.0:5001` 监听端口。Service 把 `80` 映射到命名端口 `http`。
- **内置模型与缓存**：镜像设置 `DOCLING_SERVE_ARTIFACTS_PATH=/opt/app-root/src/.cache/docling/models`，内置约 `871Mi` 默认模型。`DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` 在启动阶段加载这些模型。模板把 `HF_HOME=/models/huggingface` 与 `XDG_CACHE_HOME=/models/cache` 指向 `1Gi` 的 `/models` 卷。
- **公开入口**：`/ui/` 以 HTTP `200` 提供调试台；裸路径 `/ui` 返回重定向（`307` 到 `/ui/`）；`/docs` 提供 OpenAPI；`/health` 与 `/ready` 报告健康状态；`/version` 返回组件元数据。
- **版本元数据**：线上 `/version` 返回 `docling-serve` `1.43.0`、`docling-jobkit` `3.11.0`、`docling` `2.159.0`、`docling-core` `2.110.0`、`docling-ibm-models` `4.0.5`、`docling-parse` `7.29.1` 与 Python `cpython-314 (3.14.10)`。
- **转换路由**：`POST /v1/convert/file`、`POST /v1/convert/source`、`/v1/convert/file/async` 与 `/v1/convert/source/async` 接收转换任务。Ingress 请求体上限为 `32Mi`。
- **本地结果模式（`enable_s3_storage=false`）**：内联转换在 JSON 响应中返回 `document.md_content`，并支持压缩包输出。请求 `target_type=presigned_url` 时返回 HTTP `422`，响应为 `Presigned URL target requires artifact storage to be configured and enabled on the server.`。
- **S3 结果模式（`enable_s3_storage=true`）**：设置 `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=true`、`DOCLING_SERVE_ARTIFACT_STORAGE_BACKEND=s3`、区域 `us-east-1`、来自 `object-storage-key.external` 的端点、来自 `object-storage-key-<namespace>-<app>` 的桶名以及匹配的访问密钥与私有密钥。预签名响应返回 `documents[].artifacts[].uri` 与 `url_expires_at`；实测 URL 带有 `X-Amz-Expires=3600`，并指向私有桶中的 `converted/default/<date>/<uuid>/<hash>/<filename>.md` 对象。
- **日志与时区**：设置 `TZ=Asia/Shanghai`；`PYTHONWARNINGS` 过滤已知的 NumPy 空切片警告，验证日志中没有 traceback、OOM 或持续重复的错误行。
- **健康探针**：启动与存活探针调用 `GET /health`，就绪探针调用 `GET /ready`。启动探针周期 `5` 秒、超时 `5` 秒、失败阈值 `120`（`10` 分钟）；就绪探针周期 `10` 秒、超时 `5` 秒、阈值 `3`；存活探针周期 `20` 秒、超时 `5` 秒、阈值 `3`。
- **安全上下文**：非 root UID/GID `1001:1001`、`fsGroup: 1001`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`，移除全部 Linux capabilities，并设置 `automountServiceAccountToken: false`。
- **部署输入**：`enable_s3_storage` 是非必填布尔输入，默认值 `false`。`false` 分支创建本地模式 ConfigMap，并以内联或压缩包返回结果；`true` 分支创建私有 `ObjectStorageBucket` 并启用预签名产物链接。
- **首次启动行为**：容器在 `5001` 端口启动 Uvicorn，将内置模型加载到内存，绑定 `1Gi` 的 `/models` 卷，并开放 UI 与 API。官方镜像自带全部默认模型权重，该卷负责跨重启持久化运行时缓存。
- **存储切换**：修改 `enable_s3_storage` 会对一次新部署生效。切换前以内联或压缩包形式返回的结果会保留在客户端或历史响应中，模板不会自动迁移产物。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Docling Serve（`${{ defaults.app_name }}`） | 400m | 4 | 204Mi | 2048Mi | `/models` 上的 1Gi ReadWriteOnce |

2026-12-21 的资源调优使用全新 StatefulSet 滚动更新、真实 HTML 与 PDF 转换以及容器 cgroup 采样。`2` CPU / `200m` 请求档位峰值达到 `2.0473` 核（占限额 `102.4%`），CFS 限流 `93/464` 个周期（`20.04%`），内存 `2047.66Mi`，超过 CPU 与限流两项验收阈值。`3` CPU / `300m` 请求档位峰值为 `2.6668` 核（`88.9%`），CFS 限流 `51/516` 个周期（`9.88%`），内存 `1955.44Mi`，超过 `70%` CPU 使用上限。

最终 `4` CPU / `400m`、`2048Mi` 档位通过全部检查。在已缓存镜像的节点上，一次干净的冷启动在 `20.44` 秒内进入 Ready；冷启动与操作阶段采样记录峰值 `2.4114` 核（`60.3%`）、CFS 限流 `10/293` 个周期（`3.41%`）、内存 `1629.75Mi`，覆盖 `/health`、`/ready`、`/version`、`/docs`、`/ui/`、一次 `404` 和六次 HTML/PDF 转换，全程零 OOM、零重启。随后 `65.02` 秒、`30` 个样本的稳定性窗口记录峰值 `0.0206` 核、内存 `1492.27Mi`、CFS 限流 `0/173`、持续 Ready 且零重启。第二次 `4` CPU 验证峰值 `2.7007` 核（`67.5%`），CFS 限流 `9/474` 个周期（`1.9%`），内存 `1737.71Mi`，同样处于阈值内。`enable_s3_storage=true` 分支在 `65.52` 秒、`30` 个样本的窗口内峰值 `2.5391` 核（`63.5%`）、CFS 限流 `6/235` 个周期（`2.55%`）、内存 `1700.49Mi`，持续 Ready 且零重启。

请求按 Sealos 资源阶梯映射为 `400m` CPU 与 `204Mi` 内存，对应 `4` CPU / `2048Mi` 上限。早期 `1024Mi` 上限在转换复杂 PDF 时出现 `OOMKilled`，因此 2026-12-21 的全部验证保持 `2048Mi`，并记录零 OOM。

## 为什么在 Sealos 上部署 Docling？

- **一键部署**：通过一个可审查模板创建 StatefulSet、应用容器、持久化缓存卷、Service、TLS Ingress 与 App 入口。
- **内置 AI 模型与持久化缓存**：镜像提供默认版面分析、表格与 OCR 模型，`1Gi` 卷在 Pod 替换后保留运行时 Hugging Face 与 XDG 缓存。
- **可选私有对象存储**：启用 `enable_s3_storage` 后添加一个私有 Sealos `ObjectStorageBucket` 与一小时预签名下载链接，无需部署 MinIO。
- **自动 HTTPS**：获得由平台管理的公网主机名与 TLS 证书，同时服务调试台、API 文档与转换接口。
- **经实测的资源基线**：从已验证的 `400m / 204Mi` 请求与 `4` CPU / `2048Mi` 上限起步，CPU 使用率低于 `70%`，CFS 限流低于 `10%`。
- **资源与存储可控**：通过 Canvas 资源卡片调整 CPU、内存与 `1Gi` 缓存卷，适应文档体积和并发增长。
- **Kubernetes 原生运维**：使用 Canvas、`kubectl` 与 Sealos AI 对话检查 StatefulSet、Pod、Service、Ingress、PVC、ConfigMap 或存储桶。
- **按量付费基础设施**：在 Sealos 工作区内自托管文档转换服务，并按需扩展 CPU、内存与对象存储。

## 部署指南

1. 打开 [Docling 模板](https://sealos.io/products/app-store/docling) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。保留 `1Gi` 缓存卷；当客户端需要预签名产物链接时启用 `enable_s3_storage`。
3. 镜像已缓存时，典型部署在 2-3 分钟内完成。首次拉取镜像可能增加数分钟；2026-12-21 的验证在新节点拉取镜像约耗时 `3.5` 分钟，镜像就绪后约 `20` 秒进入 Ready。打开 Canvas 查看 StatefulSet、Pod、PVC、Service、Ingress、App 入口与可选存储桶。
4. 等待 Docling Serve Pod 显示 `1/1 Running`、`vn-models` PVC 显示 `Bound`，并确认重启次数保持为零。
5. 查看容器日志，确认服务在 `5001` 端口启动、报告内置 artifacts 路径，且没有持续出现的 traceback 或警告：

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

6. 打开 App 卡片或 `https://<app-host>.<Sealos 域名>/ui/`。调试台会直接打开，不显示登录界面。上传一个小型 HTML 或 PDF 文件，选择 Markdown，并确认转换后的文本正常渲染。
7. 调用公网健康与元数据接口，确认返回预期状态码：

```bash
BASE="https://<app-host>.<Sealos 域名>"
curl -fsS "$BASE/health"
curl -fsS "$BASE/ready"
curl -fsS "$BASE/version"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/nope"
```

验证结果为 `/health`、`/ready`、`/version`、`/docs` 与 `/ui/` 返回 `200`，裸路径 `/ui` 返回 `307`，`/api/nope` 返回 `404`。

8. 当 `enable_s3_storage=true` 时，提交带 `target_type=presigned_url` 的请求，在 `url_expires_at` 前下载返回产物，并确认去掉签名后的对象 URL 返回 HTTP `403`。
9. 验证完成后删除临时测试文件、存储桶与不再使用的部署。

## 访问与认证

Docling Serve 不提供用户账户、登录表单、API Key、默认凭据、注册流程或密码找回。

- **网页入口**：打开 App 卡片或 `https://<app-host>.<Sealos 域名>/ui/`。首次访问直接显示转换调试台。
- **API 入口**：使用 `https://<app-host>.<Sealos 域名>` 作为基础地址，访问 `/health`、`/ready`、`/version`、`/docs` 与 `/v1/convert/*`。
- **凭据来源**：模板不注入用户名、密码或访问令牌。任何可访问公网主机名的客户端都能提交转换请求。
- **访问控制**：可通过 Ingress 白名单、认证反向代理限制访问，或在完成转换工作后删除实例。

## 使用网页调试台

打开 `https://<app-host>.<Sealos 域名>/ui/`，在上传面板中选择文件。调试台会把文件发送到 `/v1/convert/file`，显示转换进度，并渲染 Markdown、JSON 或 HTML 结果。默认流水线支持 OCR，可为扫描版 PDF 提取文本。`/docs` 的 OpenAPI 页面列出页码范围、表格设置、OCR 预设、输出格式与 `target_type` 等转换选项。

已验证版本对裸路径 `/ui` 返回 HTTP `307`，对 `/ui/` 返回 HTTP `200`；书签与配置应使用带斜杠的路径。

## 使用转换 API

API 基础地址为 `https://<app-host>.<Sealos 域名>`。通过 multipart 接口转换上传文件：

```bash
BASE="https://<app-host>.<Sealos 域名>"

curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" > manual.json
```

内联响应在 `document.md_content` 中包含转换后的 Markdown，同时返回 `status`、`processing_time`、耗时与置信度元数据。线上验证转换了一个小型 HTML 文档与一个两页 PDF，均返回 HTTP `200`，并在 `document.md_content` 中返回 Markdown；`/api/nope` 返回 HTTP `404`。

通过 JSON 接口转换公开 URL：

```bash
curl -sS -X POST "$BASE/v1/convert/source" \
  -H 'Content-Type: application/json' \
  -d '{
    "http_sources": [
      {"url": "https://arxiv.org/pdf/2206.01062"}
    ],
    "options": {"to_formats": ["md"]}
  }' > result.json
```

长任务可调用 `/v1/convert/source/async` 或 `/v1/convert/file/async`，轮询 `/v1/status/poll/{task_id}`，并读取 `/v1/result/{task_id}`。Ingress 的读写超时为 `300` 秒。

当 `enable_s3_storage=true` 时，请求预签名产物：

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" \
  -F "target_type=presigned_url" > presigned.json
```

响应在 `documents[].artifacts[].uri` 中返回签名对象 URL，并提供 `url_expires_at`。线上验证中，通过该 URL 下载的 HTML 与 PDF Markdown 产物与对应内联 `document.md_content` 逐字节一致：

- HTML 产物：`179` 字节，SHA-256 `bd779a1fdecb09ab86f3a02be911639006be224fc97f81d3d60980e4a71b60fe`
- PDF 产物：`70` 字节，SHA-256 `33d50c2f6cccaaf46e790ea749f6e0bee7dc1a120a702a7ac5e8bdb58f4d6317`

去除产物 URL 的查询参数后直接请求原始对象，返回 HTTP `403` 与 `<Code>AccessDenied</Code>`。被测版本的预签名 URL 带有 `X-Amz-Expires=3600`。

当 `enable_s3_storage=false` 时，请求 `target_type=presigned_url` 返回 HTTP `422`：

```json
{"detail":"Presigned URL target requires artifact storage to be configured and enabled on the server."}
```

## 持久化存储与对象存储

- **镜像内置模型**：Docker 镜像在 `/opt/app-root/src/.cache/docling/models` 包含约 `871Mi` 模型文件，并把 `DOCLING_SERVE_ARTIFACTS_PATH` 指向该目录。这些文件随镜像提供，无需单独下载模型。
- **`vn-models` 缓存卷**：StatefulSet 把 `1Gi` ReadWriteOnce 卷挂载到 `/models`。`HF_HOME=/models/huggingface` 与 `XDG_CACHE_HOME=/models/cache` 将运行时缓存写入该卷；线上启动后卷内约有 `104K` 缓存。
- **重启与升级行为**：在 Pod 替换和镜像升级期间保留 `vn-models` 卷，以延续运行时缓存。新卷从空缓存开始，镜像内置模型仍可直接使用。
- **本地结果模式**：结果通过 JSON 响应或短时压缩包返回，并保持临时状态。请在请求结束后保存需要长期保留的转换产物。
- **私有 S3 存储桶**：启用 `enable_s3_storage=true` 后，完成的产物写入 `converted/default/<date>/<uuid>/<hash>/<filename>` 路径。预签名下载链接在一小时后过期；未签名直连返回 HTTP `403 AccessDenied`。
- **删除行为**：删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 入口、`vn-models` PVC 与生成的 `ObjectStorageBucket`。删除部署前请先导出重要转换产物。

## 扩缩容

本模板固定运行单副本，因为 Docling Serve 会把模型流水线加载到进程内存，并绑定一个 ReadWriteOnce 缓存卷。StatefulSet 把 Launchpad 最小与最大副本数固定为 `1`，Service 与 Ingress 路由到该工作负载。

可通过 Canvas 资源卡片或 StatefulSet 资源字段纵向调整，每次只改变一个维度并等待 Pod 替换。已验证的起始配置为请求 `400m` CPU 与 `204Mi` 内存，上限 `4` CPU 与 `2048Mi` 内存。`2` CPU 档位峰值 `2.0473` 核且 CFS 限流 `20.04%`；`3` CPU 档位峰值 `2.6668` 核（`88.9%`），超过 `70%` 使用上限。转换负载应保留 `4` CPU；处理超大扫描件或高分辨率 OCR 时可把内存提高到 `4096Mi`。每次资源变更后，重新执行冷启动、HTML 与 PDF 转换、日志检查、OOM 检查与 60 秒稳定性采样。

需要更高吞吐时，可通过异步接口排队，由本地 worker 顺序处理；也可部署多个独立实例并在客户端分发流量。多个副本共享一个 ReadWriteOnce `/models` 卷的方案不受支持。

`1Gi` 缓存卷保存运行时缓存；缓存增长时可通过 StorageClass 扩容。若 StorageClass 不支持在线扩容，可停止 StatefulSet、创建并挂载更大的替换卷、复制 `/models` 内容，然后重启工作负载。启用 `enable_s3_storage=true` 后对象存储独立增长，可通过 Sealos 对象存储配额与客户端流程管理桶和对象生命周期。

## 故障排查

### Pod 停留在 ContainerCreating 或启动阶段

**现象：** Pod 长时间处于 `ContainerCreating`、启动期间重启，或无法通过启动探针。

**原因与处理：** 新节点需要从 GHCR 拉取较大的 CPU 镜像；2026-12-21 的实测拉取约耗时 `3.5` 分钟。随后确认 `vn-models` PVC 为 `Bound`，并检查事件与日志：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300
kubectl -n <namespace> get pvc,svc,endpoints | grep <app-name>
```

默认模型位于镜像的 `/opt/app-root/src/.cache/docling/models`；启动日志会报告 artifacts 路径并加载这些文件。启动探针允许最长 `10` 分钟（`5` 秒周期、`120` 次失败）。

### 滚动更新后立即返回 HTTP 503

**现象：** 容器报告 Ready 后，`/health`、`/ready`、`/version`、`/docs` 或 `/ui/` 短暂返回 HTTP `503`，随后恢复为 `200`。

**原因与处理：** Kubernetes Endpoints 传播可能比新 Pod 的 Ready 状态稍慢。确认 Pod 与 Service endpoints 已就绪，等待一至两秒后重试：

```bash
kubectl -n <namespace> get pod,svc,endpoints | grep <app-name>
curl -i "https://<app-host>.<Sealos 域名>/ready"
```

若 `503` 持续存在，应检查 endpoint 是否缺失、Pod 是否未就绪，以及 Service selector 是否匹配。

### Pod 被 OOMKilled

**现象：** 重启次数增加，`kubectl describe pod` 显示 `OOMKilled` 或退出码 `137`，转换请求在执行期间失败。

**原因与处理：** 早期使用 `1024Mi` 上限的验证在转换复杂 PDF 时被终止。日常使用保留 `2048Mi`；大型扫描件与高分辨率 OCR 可使用 `4096Mi`。确认终止原因与当前 cgroup 内存：

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

2026-12-21 的 `4` CPU 配置在 S3 分支记录 `1700.49Mi` 峰值，并在 `2048Mi` 上限下保持零 OOM。

### 上传返回 HTTP 413

**现象：** `POST /v1/convert/file` 返回 HTTP `413 Request Entity Too Large`。

**原因与处理：** Ingress 设置 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`。可压缩文件、使用页码范围拆分，或为更大文档提高 Ingress 注解值。

### `/ui` 返回重定向或 404

**现象：** 打开 `/ui` 时发生重定向，或保存的链接无法访问。

**原因与处理：** 使用带斜杠的 `/ui/`。该版本对裸路径 `/ui` 返回 HTTP `307`，对 `/ui/` 返回 HTTP `200`。模板的 App 入口已直接指向 `/ui/`。

### 转换缓慢或 CPU 被限流

**现象：** HTML 或 PDF 转换需数秒，重复请求时延迟上升，或 cgroup 指标显示限流。

**原因与处理：** 检查实时资源与计数器：

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current'
```

`2` CPU 档位峰值 `2.0473` 核（`102.4%`），CFS 限流 `20.04%`；`3` CPU 档位峰值 `2.6668` 核（`88.9%`）。已验证的 `4` CPU 档位在干净的本地验证中峰值 `2.4114` 核（`60.3%`）、限流 `3.41%`，在 S3 验证中峰值 `2.5391` 核（`63.5%`）、限流 `2.55%`。并发批次或长 PDF 可把 CPU 提高到 `4` 以上，并保持 `2048Mi` 以上内存。

### S3 产物下载失败

**现象：** 预签名请求返回 `422`、下载返回 `403`、签名 URL 过期，或 S3 分支无法写入产物。

**原因与处理：** 确认部署使用 `enable_s3_storage=true`、私有 `ObjectStorageBucket` 已存在，并且 `object-storage-key` 与 `object-storage-key-<namespace>-<app>` 均可读取。容器需要同时取得桶名、外部端点、区域、访问密钥与私有密钥。本地部署对 `presigned_url` 返回 HTTP `422`；可使用内联输出，或启用对象存储后重新部署。请在 `url_expires_at` 前下载签名 `uri`（被测版本为一小时），并保持完整查询参数。直接请求未签名原始对象会返回 HTTP `403 AccessDenied`。

### 公网入口对所有用户开放

**现象：** 任何知道主机名的用户都能打开 `/ui/` 或调用转换 API。

**原因与处理：** Docling Serve 没有内置认证。可通过 Ingress 白名单、认证反向代理或可信网络限制访问，也可在转换工作完成后删除实例。

### 获取帮助

- [Docling 文档](https://docling-project.github.io/docling/)
- [Docling Serve 问题反馈](https://github.com/docling-project/docling-serve/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Docling 与 Docling Serve 采用 [MIT 许可证](https://github.com/docling-project/docling-serve/blob/main/LICENSE)。本 Sealos 模板遵循 templates 仓库的许可证。
