# 在 Sealos 上部署和托管 Docling

Docling Serve 是 Docling 的 HTTP 服务和网页调试台。Docling 是 IBM Research 开源的文件转换工具集，可将 PDF、Office 文件、图片、HTML 和结构化文本转换为整洁的 Markdown、JSON 或 HTML，供检索、分析和下游 AI 流程使用。本 Sealos 模板使用 CPU 镜像运行 Docling Serve 1.43.0，提供持久化模型缓存、可选的 Sealos 对象存储和公网 HTTPS 入口。

![Docling 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/docling/website-screenshot.webp)

## 托管说明

Docling Serve 以单个 StatefulSet 运行官方镜像 `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`。HTTP 服务监听 `5001` 端口，在 `/ui` 提供交互式调试台，在 `/docs` 发布 OpenAPI 页面，并提供同步与异步转换接口。应用卡片直接打开调试台。

默认部署使用 `enable_s3_storage=false`，以内联响应或压缩包返回转换结果。设置 `enable_s3_storage=true` 后，模板创建私有 Sealos `ObjectStorageBucket`，配置官方 S3 产物存储后端，并允许客户端请求预签名下载链接。这样可把较大的转换产物移出 API 响应，同时维持短时有效的结果交付。

文档模型缓存在挂载到 `/models` 的 1Gi 卷上。`DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` 会在启动阶段加载版面分析、表格结构和 OCR 模型，因此首次启动需要从 Hugging Face 下载模型权重，后续重启复用该卷。最终 Sealos 验证中，镜像已存在时 Pod 约 15 秒进入 Ready，`3` CPU 上限下转换一个小型 HTML 文档耗时 `0.007` 秒，转换两页 PDF 耗时 `1.77` 秒。

内存是主要限制。实测 Pod 在模型加载后稳定占用约 `1388Mi`，转换期间峰值达到 `1473.6Mi`。`1024Mi` 上限在转换复杂 PDF 时被 OOMKilled，因此测试采用的配置为 `2048Mi` 上限。Docling Serve 没有内置认证，公网接口会接受任何知道主机名的用户的转换请求。

## 常见使用场景

- **RAG 数据入库**：把合同、手册、论文和报告转换为保留阅读顺序与表格结构的 Markdown。
- **文档数字化**：借助默认开启的 OCR 将扫描版 PDF 和图片转换为可检索文本。
- **结构化抽取**：生成文档的 JSON 表示，供后续解析、分类和元数据处理。
- **批量转换**：一次提交多个 HTTP 或文件来源，通过同一套 API 收集 Markdown、HTML 或 JSON 结果。
- **Agent 工具**：为 AI Agent 提供自托管的用户文档转换接口。
- **内容迁移**：把 Office 文件、HTML 页面和 PDF 混合归档统一为 Markdown 语料库。

## 部署依赖

- 具备 `3` CPU、`2Gi` 内存和 `1Gi` 持久化存储的 Sealos 工作区，以匹配已验证配置。
- 首次启动时访问 Hugging Face 的出网能力，用于把模型下载到 `/models`。
- 通过 `/v1/convert/source` 提交 URL 时访问目标地址的出网能力，或通过 `/v1/convert/file` 提交本地文件。
- 用于 `/ui` 调试台的浏览器，以及用于 API 的 `curl` 或任意 HTTP 客户端。
- 该单节点配置不需要外部数据库或缓存。可通过 `enable_s3_storage` 部署输入选择是否使用对象存储。

### 部署相关链接

- [Docling 官网](https://www.docling.ai/)：产品介绍与托管服务
- [Docling 文档](https://docling-project.github.io/docling/)：支持格式、转换选项与 Python API
- [Docling Serve 仓库](https://github.com/docling-project/docling-serve)：服务源码、配置与 API 用法
- [Docling Serve API 用法](https://github.com/docling-project/docling-serve/blob/main/docs/usage.md)：接口示例与请求体
- [Docling Serve CPU 镜像](https://github.com/docling-project/docling-serve/pkgs/container/docling-serve-cpu)：模板使用的容器镜像
- [Docling 模型](https://huggingface.co/ds4sd/docling-models)：版面分析与表格结构模型权重

## 实现细节

**架构组件：**

- **Template CR（`Template/docling`）**：定义 Docling 元数据、中英文描述、官方链接、图标、截图、README 链接、自动生成的 `app_name` 与 `app_host`，以及可选的 `enable_s3_storage` 布尔输入。
- **Docling Serve StatefulSet（`${{ defaults.app_name }}`）**：固定单副本，设置 `revisionHistoryLimit: 1`，`serviceName` 与工作负载一致，Launchpad 最小和最大副本数均为 `1`。Pod 禁用 ServiceAccount token 挂载，以 UID/GID `1001:1001` 和 `fsGroup: 1001` 运行，使用 `fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp，禁用提权并移除全部 Linux capabilities。
- **Docling Serve 容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`，监听名为 `http` 的 `5001/tcp` 端口，提供 `/ui`、`/docs`、`/health`、`/ready`、`/version` 与转换 API。
- **模型卷（`vn-models`）**：1Gi ReadWriteOnce 卷声明模板，标注 `path: /models` 并挂载到 `/models`。卷内保存 `/models/huggingface` 下的 Hugging Face 模型权重和 `/models/cache` 下的运行时缓存。
- **可选私有对象存储**：`enable_s3_storage=true` 时，模板创建与应用同名的私有 `ObjectStorageBucket`，并配置 Docling Serve 托管 S3 产物后端。容器从 `object-storage-key` 读取租户端点与凭据，从生成的 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` 读取桶名。
- **默认本地模式 ConfigMap（`${{ defaults.app_name }}-storage-mode`）**：`enable_s3_storage=false` 时创建；主容器同时收到 `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=false`，通过内联响应或压缩包返回结果。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露名为 `http` 的 `80/tcp` 端口并转发到容器 `5001/tcp`，`app` 与 `cloud.sealos.io/app-deploy-manager` 标签保持一致。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：发布 `https://<app_host>.<Sealos 域名>`，启用 TLS 与 HTTP 到 HTTPS 重定向，允许 `32Mi` 请求体，使用 64k 请求与代理缓冲区，配置 300 秒代理读写超时，并把常见脚本、样式和图片资源缓存 30 天。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：从 Launchpad 与桌面打开 `https://<应用域名>/ui/`。
- **运行资源清单**：模板生成 Template CR、可选的 `ObjectStorageBucket` 和本地模式 ConfigMap、一个 StatefulSet、一个 Service、一个 Ingress 与一个 App 入口。模板不创建外部数据库、缓存、Job、边车容器或额外公网服务。

**配置：**

- **镜像与端口**：`ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`，使用 `imagePullPolicy: IfNotPresent`、命名端口 `http` 和 `UVICORN_PORT=5001`。固定摘要保证每次发布都解析到已验证的版本。
- **公开入口**：`/ui/` 是交互式调试台，`/docs` 是 OpenAPI 页面，`/health` 与 `/ready` 是健康端点，`/version` 返回 Docling Serve `1.43.0` 及 Docling 组件版本。
- **转换接口**：`POST /v1/convert/file`、`POST /v1/convert/source` 及其 `/async` 版本接收 multipart 或 JSON 请求。Ingress 允许最大 `32Mi` 的文件上传。
- **结果目标**：`enable_s3_storage=false` 使用本地内联或压缩包流程，并拒绝 `presigned_url` 目标。`enable_s3_storage=true` 启用 `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=true`、`s3` 后端、`us-east-1` 区域、托管桶、外部端点、访问密钥和私有密钥。转换产物获得短时签名下载链接，并使用 `converted/` 键前缀。
- **模型缓存与启动**：设置 `HF_HOME=/models/huggingface`、`XDG_CACHE_HOME=/models/cache`，`/models` 为 1Gi ReadWriteOnce 卷，`DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` 在服务流量前预热默认流水线。
- **日志与时区**：设置 `TZ=Asia/Shanghai`；`PYTHONWARNINGS` 过滤转换稀疏 HTML 与 PDF 页面时已知的 NumPy 空切片警告，保持服务日志整洁。
- **健康探针**：启动与存活探针调用 `GET /health`，就绪探针调用 `GET /ready`。启动探针周期 5 秒、超时 5 秒、失败阈值 `120`（10 分钟）；就绪探针周期 10 秒、超时 5 秒、阈值 `3`；存活探针周期 20 秒、超时 5 秒、阈值 `3`。
- **安全上下文**：Pod 要求非 root UID/GID `1001:1001`、`fsGroup: 1001`、`RuntimeDefault` seccomp、禁用提权、移除全部 Linux capabilities，并禁用 ServiceAccount token。
- **首次启动行为**：创建模型卷，下载所需模型权重，在 `5001` 端口启动 Uvicorn，并公开 UI 与 API。跨重启和升级保留 `/models`，避免再次下载模型。
- **存储切换**：修改 `enable_s3_storage` 后通过一次新部署生效。内联响应与短时压缩包不会自动迁移到新启用的存储桶。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Docling Serve | 300m | 3 | 204Mi | 2048Mi | 1Gi |

2026-12-17 的 Sealos 线上验证冷启动了 StatefulSet，检查 `/health`、`/ready`、`/version`、缺失路由 404、HTML 转换与两页 PDF 转换，随后观察 60 秒稳定性窗口。`500m` CPU 档位记录 `51.3%` CFS 限流；`1` CPU 档位峰值为 `1.096` 核、限流 `19.46%`；`2` CPU 档位峰值为 `1.578` 核（占限额 `78.9%`）、限流 `9.32%`，两档均超过 70% CPU 使用上限。最终 `3` CPU / `2048Mi` 档位完成相同检查，CPU 峰值 `1.065` 核（占限额 `35.5%`），CFS 限流为 `17/313` 个周期（`5.43%`），内存峰值 `1473.6Mi`，零 OOM、零重启、零就绪抖动且日志干净。请求按 Sealos 资源阶梯映射为 `300m` CPU 与 `204Mi` 内存。`1024Mi` 内存上限不足以处理复杂 PDF，因此验证后的最低档保留 `2048Mi`。

2026-12-19 的第二次 65 秒低负载验证部署了固定摘要的 `v1.43.0` 镜像，检查公网健康接口、UI、API 文档、HTML 转换、PDF 转换与缺失路由响应，记录 CPU 峰值 `1.347` 核（占 `3` CPU 限额的 `44.9%`）、CFS 限流 `17/236` 个周期（`7.2%`）、工作内存峰值 `1568.2Mi`，零 OOM、零重启、持续就绪且应用日志干净。

## 为什么在 Sealos 上部署 Docling？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，用一个界面提供 Docling Serve 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、模型卷、Service、Ingress 和应用入口。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，调试台与 API 共用该入口。
- **持久化模型缓存**：把已下载模型保存在独立卷上，重启后跳过重复下载。
- **资源可控**：在资源卡片上为大 PDF 提高 CPU、为 OCR 页面提高内存，无需修改模板。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、事件和内存使用。
- **按量付费**：以较低 CPU 起步，同时保留文档转换所需的内存余量。

## 部署指南

1. 打开 [Docling 模板](https://sealos.io/products/app-store/docling) 并点击 **Deploy Now**。
2. 确认自动生成的应用名和域名，保留 1Gi 模型卷；仅在需要预签名产物下载时启用 `enable_s3_storage`。
3. 典型部署在 2-3 分钟内完成。首次镜像拉取和模型下载可能更久；在 Canvas 中查看 StatefulSet、Pod、PVC、Service、Ingress、应用入口与可选存储桶。
4. 等待 Docling Serve Pod 显示 `1/1 Running`、`vn-models` PVC 显示 `Bound`，并确认重启次数保持为零。
5. 查看容器日志，确认应用启动完成、Uvicorn 监听 `5001` 端口，且没有持续出现的 traceback 或警告。
6. 打开应用卡片或 `https://<应用域名>/ui/`，上传一个小型 HTML 或 PDF 文件，选择 Markdown 并确认转换后的文本正常显示。
7. 在同一域名调用 `GET /health`、`GET /ready` 与 `GET /version`，确认返回 HTTP 200 和版本 `1.43.0`。
8. 启用对象存储时，提交 `target_type=presigned_url`，在 `url_expires_at` 前下载返回产物，并确认去除签名参数的同一对象返回 HTTP 403。
9. 验证完成后删除临时测试文件与不再使用的部署。

## 使用网页调试台

打开 `https://<应用域名>/ui` 并使用上传面板。调试台把文件发送到 `/v1/convert/file`，显示转换进度，并渲染 Markdown、JSON 或 HTML 结果。OCR 默认开启，扫描版 PDF 无需额外配置即可得到文本。`/docs` 的 OpenAPI 页面列出全部选项，包括页码范围、表格模式和 OCR 预设。

## 使用转换 API

基础地址为 `https://<应用域名>`。通过 URL 转换公开文档：

```bash
BASE=https://<应用域名>

curl -sS -X POST "$BASE/v1/convert/source" \
  -H 'Content-Type: application/json' \
  -d '{
    "http_sources": [
      {"url": "https://arxiv.org/pdf/2206.01062"}
    ],
    "options": {"to_formats": ["md"]}
  }' > result.json
```

响应中的 `document.md_content` 字段包含转换后的 Markdown，同时返回耗时与置信度信息。通过 multipart 接口转换上传文件：

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" > manual.json
```

Sealos 线上检查已为上传的 HTML 与两页 PDF 返回 `document.md_content`，并确认未知路由返回 HTTP 404。长任务可改用异步接口 `/v1/convert/source/async` 和 `/v1/convert/file/async`，轮询 `/v1/status/poll/{task_id}` 并读取 `/v1/result/{task_id}`。Ingress 的读写超时为 300 秒，覆盖当前资源档位下的大部分同步转换。

启用 `enable_s3_storage=true` 后，可请求 `presigned_url` 目标：

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" \
  -F "target_type=presigned_url" > presigned.json
```

响应在 `documents[].artifacts[].uri` 中返回短时签名链接，并提供 `url_expires_at`。S3 验证中，下载对象与同一文档的内联输出具有相同 SHA-256 摘要，去掉签名后直接访问桶对象的请求返回 HTTP 403 `AccessDenied`。默认的 `enable_s3_storage=false` 模式以内联响应或压缩包返回结果，并拒绝 `presigned_url`；小型文档可使用本地目标，或启用对象存储后重新部署。

## 存储与持久化

Docling 把 Hugging Face 缓存写入 `/models/huggingface`，把运行时缓存写入 `/models/cache`。StatefulSet 通过名为 `vn-models` 的 `volumeClaimTemplates` 条目把 1Gi 卷挂载到 `/models`。该卷应在部署生命周期内保持绑定；新建空卷会触发完整的模型重新下载。

该卷保存模型权重和缓存文件。默认本地结果模式通过 HTTP 响应或短时压缩包返回转换结果，模板将这些结果作为临时交付内容。启用 `enable_s3_storage=true` 后，指定的转换产物会写入私有 Sealos `ObjectStorageBucket` 的 `converted/` 前缀，并通过预签名链接交付。存储桶使用 Sealos `ObjectStorageBucket` 资源及其对象存储配额。跨重启保留 `vn-models` 卷；删除该卷会触发模型重新下载。需要扩大模型缓存时，可使用支持扩容的存储类扩展卷声明，或停止 StatefulSet、创建更大的替换卷、复制 `/models` 内容，再启动工作负载。

## 扩缩容

本模板运行单副本，因为 Docling Serve 将模型加载到进程内存并写入共享缓存。模板把 Launchpad 最小和最大副本数固定为 `1`，并把 `serviceName`、Service 和 Ingress 绑定到同一工作负载。可通过提高 CPU 上限加快大体积或图片型 PDF 的转换，通过提高内存上限处理 OCR 密集的页面。测试档位为 `3` CPU 和 `2048Mi` 内存，请求为 `300m / 204Mi`；每次按 Sealos 资源阶梯提高一档，并重新执行冷启动、HTML 与 PDF 转换、日志检查、OOM 检查和 60 秒稳定性验证。

需要更高吞吐时，可部署多个独立实例并在客户端分发任务，或通过异步接口排队。多个副本共享一个 ReadWriteOnce 卷的部署方式不受支持。模型卷初始容量为 `1Gi`，加载更大模型集时可扩展；结果保留策略由可选存储桶或客户端管理，默认本地结果有效期很短。升级镜像前应等待或取消运行中的任务并保留 `/models` 卷。回滚对象存储时，应在客户端不再需要签名目标之前保留存储桶 Secret 与其中的对象。

## 故障排查

### Pod 长时间停留在启动阶段

检查 Pod 事件、PVC 状态、镜像拉取进度与日志：

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

首次启动会把版面分析、表格结构和 OCR 权重下载到 `/models`，网络较慢时需要数分钟。启动探针允许最多 10 分钟（5 秒周期、120 次失败）后触发首次重启。确认 `vn-models` 已 `Bound`，并确认 Pod 可以访问 Hugging Face。

### Pod 被 OOMKilled

`1024Mi` 上限在转换复杂 PDF 时被终止。日常使用保留 `2048Mi` 上限，超大扫描件或高分辨率 OCR 可提高到 `4096Mi`。在 Pod 事件中确认终止原因。

### 上传返回 HTTP 413

Ingress 将请求体限制为 32Mi。可压缩 PDF、按页码范围拆分，或为当前部署提高 `nginx.ingress.kubernetes.io/proxy-body-size` 注解。

### `/ui` 返回重定向或 404

使用带斜杠的路径 `/ui/`。应用卡片已指向正确路径；此版本的裸路径 `/ui` 会返回重定向。

### 转换速度慢

检查实时 CPU 与内存使用、重启原因和 cgroup 计数：

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

测试的 `3` CPU 上限在 `1.77` 秒内完成两页 PDF，CPU 峰值 `1.065` 核，CFS 限流 `5.43%`。`2` CPU 档位超过 70% 使用上限，`1` CPU 与 `500m` 档位的限流更高。并发批次或数百页 PDF 可把 CPU 上限提高到 `4` 或更高，内存保持 `2048Mi` 以上。服务预热后可避免重复加载模型；重启后的首次请求总会更慢。

### S3 产物下载失败

确认部署时设置了 `enable_s3_storage=true`，私有 `ObjectStorageBucket` 已存在，且 `object-storage-key` 与 `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` 均可读取。服务需要同时取得存储桶、外部端点、区域、访问密钥与私有密钥。存储关闭时请求 `presigned_url` 会返回 HTTP 422；可改用内联或压缩包结果，或启用对象存储后重新部署。请在 `url_expires_at` 前下载签名 `uri`，保持查询参数完整；直接访问未签名原始对象时会得到 HTTP 403。

### 公网接口可被任何人访问

Docling Serve 没有内置认证。可把部署放在可信网络中、在前面增加认证反向代理、通过白名单限制 Ingress，或在转换任务完成后删除实例。

### 获取帮助

- [Docling 文档](https://docling-project.github.io/docling/)
- [Docling Serve 问题反馈](https://github.com/docling-project/docling-serve/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Docling 与 Docling Serve 采用 [MIT 许可证](https://github.com/docling-project/docling-serve/blob/main/LICENSE)。本 Sealos 模板遵循 templates 仓库的许可证。
