# 在 Sealos 上部署和托管 llama.cpp

llama.cpp 是面向 GGUF 语言模型的高效 C/C++ 推理引擎。本 Sealos 模板以 CPU 运行 llama.cpp 服务，内置 Qwen2.5-0.5B-Instruct Q4_K_M 模型、Llama Chat 聊天界面、OpenAI 兼容 API、持久化模型卷和公网 HTTPS 地址。

![llama.cpp 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/llamacpp/website-screenshot.webp)

## 关于 llama.cpp 托管

llama.cpp 加载本地 GGUF 模型，通过轻量 HTTP 服务提供文本生成。内置的 Llama Chat 界面在浏览器中提供对话、消息历史、文件附件、系统消息、模型选择和响应统计。服务同时在 `/v1` 下提供 OpenAI 兼容路由，脚本、编辑器、编码 Agent 和 SDK 客户端都可以把该部署作为本地推理端点。

本模板以单个 StatefulSet 运行官方 `ghcr.io/ggml-org/llama.cpp:server-b12921` 镜像。首次启动时，初始化容器从 ModelScope 下载 `qwen2.5-0.5b-instruct-q4_k_m.gguf` 到挂载在 `/models` 的 1Gi 卷。服务使用 2048 token 上下文和两个推理线程加载模型。ClusterIP Service 发布 `80` 端口，Sealos Ingress 通过 HTTPS 开放应用。

容器以 UID 和 GID `1000` 运行，并挂载可写的模型卷。健康检查使用 `/health`，`/v1/models` 返回 API 客户端所需的准确模型标识符。聊天界面和 API 接受匿名请求，便于在私有工作区内快速开始使用。

## 常见使用场景

- **私有聊天沙盒**：通过内置 Llama Chat 界面测试提示词和对话。
- **OpenAI 兼容开发**：让编码 Agent、编辑器、SDK 和脚本连接本地 `/v1` 端点。
- **提示词与 Agent 原型**：先用紧凑的 CPU 模型验证工具链和工作流，再迁移到更大规模的部署。
- **低资源推理**：在没有 GPU 的环境中运行小型量化模型。
- **工作坊演示**：为每位参与者或每个团队提供带公网 HTTPS 地址的临时模型端点。

## llama.cpp 托管依赖

模板包含 llama.cpp StatefulSet、模型下载初始化容器、持久化模型卷、Service、HTTPS Ingress 和 Sealos 应用入口。聊天界面只需要浏览器。API 客户端需要生成的 HTTPS 地址，以及 `/v1/models` 返回的模型标识符。

首次部署需要从 `ghcr.io` 拉取服务镜像，并从 `modelscope.cn` 下载 468MiB 模型文件。Pod 申请 1Gi 持久存储，并使用经过验证的 1 CPU 上限配置。

### 部署依赖

- [llama.cpp 官网](https://llama.app/) - 产品介绍和桌面应用
- [llama.cpp 仓库](https://github.com/ggml-org/llama.cpp) - 源代码和发布记录
- [llama.cpp Docker 指南](https://github.com/ggml-org/llama.cpp/blob/b12921/docs/docker.md) - 容器镜像和服务启动方式
- [llama.cpp 服务文档](https://github.com/ggml-org/llama.cpp/blob/b12921/tools/server/README.md) - HTTP 路由和服务参数
- [llama.cpp 容器镜像](https://github.com/ggml-org/llama.cpp/pkgs/container/llama.cpp) - 本模板使用的官方 GHCR 镜像
- [Qwen2.5-0.5B-Instruct GGUF](https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF) - 模型来源和量化文件

## 实现细节

**架构组件：**

- **llama.cpp StatefulSet**：单副本运行 `ghcr.io/ggml-org/llama.cpp:server-b12921`，服务监听 `8080` 端口。
- **模型下载初始化容器**：`curlimages/curl:8.16.0` 在最终模型文件缺失或为空时，将 GGUF 文件下载到 `/models`。
- **模型卷**：1Gi ReadWriteOnce 卷挂载到 `/models`，保存 468MiB 模型和临时下载副本。
- **Service**：ClusterIP 的 `80` 端口转发到 llama.cpp HTTP 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，支持 32Mi 请求体、300 秒代理超时和静态资源缓存。
- **Llama Chat 界面**：服务在根路径提供内置聊天界面。
- **应用入口**：从 Sealos 桌面打开 llama.cpp 公网地址。

**配置：**

- **镜像**：`ghcr.io/ggml-org/llama.cpp:server-b12921`
- **模型**：`qwen2.5-0.5b-instruct-q4_k_m.gguf`，约 468MiB
- **模型来源**：`https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF`
- **API 模型标识符**：`/models/qwen2.5-0.5b-instruct-q4_k_m.gguf`
- **容器端口**：`8080`
- **公网路由**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 的 `/`
- **上下文长度**：`2048` token
- **推理线程**：`2`
- **认证**：聊天界面和 API 接受匿名访问
- **持久化**：`/models` 挂载 1Gi 卷
- **健康检查**：针对 `/health` 的 HTTP 启动、就绪和存活探针
- **运行用户**：UID 和 GID `1000`，非 root，禁用权限提升并移除全部 Linux capabilities
- **首次启动**：先下载模型，再启动服务；下载文件在 Pod 重启后继续保留

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| llama.cpp 服务 | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| 模型下载初始化容器 | 50m | 500m | 12Mi | 128Mi | 共享 1Gi |

该配置通过冷启动、模型下载、`/health`、`/v1/models`、OpenAI 兼容聊天请求和完整的 Llama Chat 界面对话验证，重启次数为零。验证期间模型下载约 39 秒，加载约 1.2 秒，服务工作内存约 132Mi。

## 为什么在 Sealos 上部署 llama.cpp？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 llama.cpp 可以获得：

- **一键推理服务**：通过一个模板创建服务、模型下载、存储、Service 和 HTTPS 路由。
- **OpenAI 兼容 API**：让现有客户端直接连接生成的 `/v1` 端点。
- **内置聊天界面**：直接使用 Llama Chat，无需另外部署前端。
- **持久化模型缓存**：下载的 GGUF 文件在 Pod 重启和重新调度后继续保留。
- **自动 HTTPS**：自动获得托管公网域名和 TLS 证书。
- **运维可视化**：从 Canvas 或 Sealos AI 对话查看 StatefulSet、初始化容器、Pod 日志、存储卷和资源用量。

## 部署指南

1. 打开 [llama.cpp 模板](https://sealos.io/products/app-store/llamacpp) 并点击 **Deploy Now**。
2. 检查自动生成的应用名称和公网域名，确认 1Gi 存储方案后提交部署。
3. 等待部署完成，通常需要 2-3 分钟。首次启动会先下载 468MiB 模型，再启动服务；使用 Canvas 跟踪初始化容器、Pod 和存储卷状态。
4. 打开公网地址。Llama Chat 界面加载后会自动选择 Qwen2.5 0.5B 模型。
5. 输入提示词并发送，响应统计会显示 token 数量与生成速度。
6. 使用同一地址的 `/v1` API 前缀连接 OpenAI 兼容客户端。

## 访问方式与 API 使用

模板将根路径发布为 Llama Chat 聊天界面。访问公开地址即可直接使用，无需账户、密码或 API Key。API 基础地址为 `https://<generated-host>/v1`。

```bash
export LLAMA_URL="https://<generated-host>"

curl --fail "$LLAMA_URL/health"
curl --fail "$LLAMA_URL/v1/models"

curl --fail "$LLAMA_URL/v1/chat/completions" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "/models/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    "messages": [{"role": "user", "content": "解释什么是 GGUF 文件。"}],
    "max_tokens": 128
  }'
```

模型标识符来自 `/v1/models`，包含 `/models/` 路径。OpenAI SDK 客户端使用同一标识符：

```python
from openai import OpenAI

client = OpenAI(base_url="https://<generated-host>/v1", api_key="unused")
response = client.chat.completions.create(
    model="/models/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    messages=[{"role": "user", "content": "用一句简短的话问候。"}],
)
print(response.choices[0].message.content)
```

服务允许跨域请求和匿名 API 调用。端点需要共享给可信环境之外的用户时，请在工作区或网关层限制访问。

## 扩缩容

llama.cpp 以单副本运行。模型卷使用 ReadWriteOnce 访问模式，每个副本都会加载一份独立模型。提高 CPU 上限可以降低提示词处理和生成延迟，使用更大上下文或更大模型时可以提高内存上限。当前配置使用 1 CPU 和 1Gi 内存运行 0.5B Q4 模型。

更换为更大的 GGUF 文件时，需要同步更新初始化容器中的模型 URL、服务参数中的模型路径，并把 1Gi 卷扩大到足以容纳最终文件和临时下载副本。线程数量应与可用 CPU 上限匹配。需要更高并发时，先提高 CPU 配额，再增加副本，并且只在存储类支持所需访问模式时让副本共享模型卷。

## 故障排查

### Pod 一直停留在模型下载初始化容器

检查初始化容器日志中访问 `modelscope.cn` 时的 DNS、TLS 或 HTTP 错误。确认命名空间具备出站 HTTPS 访问和 1Gi 可用存储。下载失败时模型卷中没有最终文件，重启 Pod 即可重新下载。

### 启动期间公网地址返回 HTTP 502 或 503

服务需要等待模型下载和加载完成，然后才能通过就绪检查。等待启动探针完成并查看 Pod 日志。新卷上的模型下载和首次加载通常会在几分钟内完成。

### API 报告找不到模型

使用 `/v1/models` 返回的准确标识符。本模板的标识符为 `/models/qwen2.5-0.5b-instruct-q4_k_m.gguf`。更新客户端请求后重试。

### 长提示词或长对话导致请求失败

模板设置 2048 token 上下文。新建对话或缩短提示词即可。增大 `--ctx-size` 会提高内存用量，可能需要同步提高内存上限。

### Pod 重启或达到内存上限

在资源卡片中提高内存上限，并检查 Pod 事件中的 OOM 终止记录。更大模型、更长上下文和更多并发请求都会超过验证期间约 132Mi 的工作内存。

### 响应速度较慢

当前部署使用 CPU 和两个推理线程。提高 CPU 上限，并让线程数量保持在可用 CPU 配额内。延迟要求超过紧凑 CPU 配置时，适合使用更大模型或 GPU 部署。

### 任何获得地址的人都能访问端点

模板启用匿名聊天和 API 访问。请在工作区、Ingress 或网关层限制公网路由，或为每个可信受众部署独立实例。

### 获取帮助

- [llama.cpp 服务文档](https://github.com/ggml-org/llama.cpp/blob/b12921/tools/server/README.md)
- [llama.cpp GitHub Issues](https://github.com/ggml-org/llama.cpp/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

llama.cpp 基于 [MIT License](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE) 发布。Qwen2.5-0.5B-Instruct 基于 [Apache License 2.0](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/main/LICENSE) 发布。本 Sealos 模板遵循 templates 仓库许可证。
