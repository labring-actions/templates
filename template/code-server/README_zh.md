# 在 Sealos 上部署和托管 code-server

code-server 在浏览器中运行完整的 VS Code 开发环境并提供持久化工作区卷。此 Sealos 模板部署 code-server 4.128.0，内置密码认证、`/home/coder` 持久化存储与自动 HTTPS 访问。

![code-server 截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/code-server/website-screenshot.webp)

## 关于托管 code-server

code-server 在 `8080` 端口提供浏览器端 VS Code Web IDE，支持集成终端、代码编辑、扩展插件和语言服务器。托管在 Sealos 上后，你可以通过任意浏览器直接访问带持久化存储的云端开发工作区。

本模板运行一个单副本 StatefulSet，使用固定版本的 `codercom/code-server:4.128.0` 镜像，通过 `volumeClaimTemplates` 将 1Gi 持久卷挂载到 `/home/coder`，并配套 `8080` 端口 ClusterIP Service、Sealos HTTPS Ingress 以及桌面应用入口。容器以非 root 用户（UID/GID `1000`）运行，启用 `RuntimeDefault` seccomp 并移除全部 Linux Capabilities。

## 常见使用场景

- **浏览器云端 IDE**：在任意设备的浏览器中编辑代码、查看 diff 并运行集成终端。
- **持久化远程工作区**：将代码仓库、VS Code 配置与插件保存在 `/home/coder` 持久卷中，重启不丢失。
- **统一开发环境**：用一个公网 HTTPS 地址和密码快速为教学、演示或新成员提供一致的编码环境。
- **轻量运维开发台**：通过受密码保护的 Web IDE 执行日常脚本编辑与项目排查。

## code-server 托管依赖

本模板自包含 code-server StatefulSet、持久卷声明模板、Service、HTTPS Ingress 与 Sealos App 入口，无需外部数据库依赖。

### 部署依赖

- [Coder 官网](https://coder.com/) - 产品主页与生态文档
- [code-server 官方文档](https://coder.com/docs/code-server) - 配置说明、认证方式与硬件规格要求
- [code-server GitHub 仓库](https://github.com/coder/code-server) - 源代码与版本发布记录
- [code-server 容器镜像](https://hub.docker.com/r/codercom/code-server) - 本模板使用的官方 Docker 镜像

## 实现细节

**架构组件：**

- **code-server StatefulSet**：单副本运行 `codercom/code-server:4.128.0`（`sha256:bd4a3a022ff016954bf9ae6ea0bce6c7eef96a69da4d2fe34552638f32d4820c`），以 `/usr/bin/dumb-init /usr/bin/code-server --bind-addr 0.0.0.0:8080 .` 监听 `8080` 端口。
- **持久化工作区卷**：1Gi ReadWriteOnce `volumeClaimTemplates`（`vn-homevn-coder`），挂载于 `/home/coder`，保存代码、配置与插件数据。
- **Service**：ClusterIP Service，将 `8080` 端口转发到 StatefulSet Pod。
- **Ingress**：Sealos 托管的 HTTPS 域名，配置兼容 WebSocket 的 nginx 注解、32m 请求体上限和 300 秒读写超时。
- **App 入口**：从 Sealos 桌面直接打开 code-server 公网地址。

**配置：**

- **镜像**：`codercom/code-server:4.128.0@sha256:bd4a3a022ff016954bf9ae6ea0bce6c7eef96a69da4d2fe34552638f32d4820c`
- **容器端口**：`8080`（`http`）
- **时区**：`TZ=Asia/Shanghai`（模板默认值）
- **认证输入项**：`PASSWORD`（部署必填参数，直接注入容器 `PASSWORD` 环境变量）
- **持久化**：`/home/coder` 挂载 1Gi ReadWriteOnce 持久卷
- **健康探针**：对 `8080` 端口 `/healthz` 配置启动、就绪与存活 HTTP 探针
- **运行用户**：非 root 用户 `UID 1000` / `GID 1000`，配合 `fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| code-server | 200m | 2 | 204Mi | 2048Mi | 1Gi |

在 Sealos Cloud 线上实测通过了冷启动、密码登录、打开 TypeScript 工作区、集成终端执行命令及 60 秒稳定性观察，Pod 重启次数为 0；在 2 核 / 2048Mi 规格下内存稳定在约 761Mi（原 512Mi 易触发 OOMKilled，1 核 / 1024Mi 打开单个 TS 项目即升至 878Mi 且出现明显 CPU 节流）。

## 为什么在 Sealos 上部署 code-server？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将应用部署、网络、持久化存储与运维统一在同一界面。在 Sealos 上部署 code-server 可获得：

- **一键部署**：无需手写 Kubernetes 清单即可启动可用的 VS Code 云端工作区。
- **按量计费**：仅为实际占用的 CPU、内存和存储资源付费。
- **自动公网 HTTPS**：自动分配公网域名与 TLS 证书，开箱支持 WebSocket 连接。
- **持久化存储**：容器重启或升降配后仍完整保留 `/home/coder` 下的代码与配置。
- **Canvas 与 AI 对话运维**：通过 Sealos Canvas 资源卡片或 AI 对话直接查看日志、执行终端命令与调整规格。

## 部署指南

1. 打开 [code-server 模板](https://sealos.cn/products/app-store/code-server)，点击 **立即部署**（Deploy Now）。
2. 设置用于 Web 登录的强密码 `PASSWORD`，确认默认资源规格（`2` 核 CPU / `2048Mi` 内存）。
3. 等待 2-3 分钟完成部署，随后在 Sealos Canvas 中查看 StatefulSet 状态与资源卡片。
4. 从 Canvas 或 Sealos 桌面应用图标打开自动生成的公网 HTTPS 地址。

## 登录与访问

code-server 采用由部署参数 `PASSWORD` 控制的单密码认证，无需额外用户名或注册步骤：

1. 打开部署生成的公网 HTTPS 地址（`https://<app_host>.<domain>`）。
2. 在登录页输入部署表单中填写的 `PASSWORD` 并提交。
3. 进入 VS Code 工作台后，将代码仓库与文件存放在 `/home/coder` 目录中，确保写入持久卷。
4. **密码修改与找回**：忘记密码或需要轮换密码时，在 Sealos Canvas 中打开该应用卡片，修改 `PASSWORD` 环境变量并重启 StatefulSet 即可生效。

## 扩缩容

由于 `/home/coder` 挂载的是 `ReadWriteOnce` 持久卷，code-server 需保持 `1` 个副本运行。处理大型仓库、编译构建或运行较重语言服务器（Rust、Java、C++ 或大型 TypeScript 项目）时，可在 Sealos Canvas 的资源卡片中纵向提升 CPU 与内存规格，并在存储面板中按需扩容 `/home/coder` 持久卷容量。

## 故障排查

### 登录提示密码错误

在 Sealos Canvas 中核对 StatefulSet 的 `PASSWORD` 环境变量值，如需变更请更新后重启 Pod，使 code-server 重新读取 `$PASSWORD`。

### 编译或语言服务器索引时出现 OOMKilled

运行大型依赖安装、打包构建或多个语言服务器时内存可能超过默认 `2048Mi` 上限。请在 Sealos Canvas 中将内存限制上调至 `4096Mi` 或更高并重启应用。

### 重启后工作区文件消失

确认代码与文件均保存在 `/home/coder` 目录内。保存在该目录之外的文件位于临时容器文件系统，Pod 重启后会被清空。

### 获取帮助

- [code-server 常见问题与文档](https://coder.com/docs/code-server/FAQ)
- [code-server GitHub Issues](https://github.com/coder/code-server/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 code-server 采用 MIT 许可证开源。
