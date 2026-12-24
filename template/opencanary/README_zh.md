# 在 Sealos 上部署和托管 OpenCanary

OpenCanary 是 Thinkst Canary 开源的网络蜜罐，它提供具有说服力的服务诱饵，并在有人与诱饵交互时输出结构化 JSON 事件。本 Sealos 模板将固定摘要的 `0.9.10` 镜像作为单个非 root Deployment 运行，通过自动生成的 HTTPS 入口发布 Synology NAS HTTP 诱饵，并将捕获到的每个请求流式写入 Kubernetes 日志。

![OpenCanary 官方文档首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opencanary/website-screenshot.webp)

## 关于 OpenCanary 托管

上游 OpenCanary 支持 HTTP、HTTPS、FTP、SSH、Telnet、SMB、MySQL、MSSQL、Redis、VNC 和端口扫描等多种协议。一个 Sealos 模板发布一条标准 HTTP Ingress，因此本模板在非特权容器端口 `8080` 上启用带 `nasLogin` Synology DiskStation 外观的 HTTP 模块。Ingress 终止 TLS，并将公网 HTTPS 请求转发到该端口。模板配置中保持关闭其余所有 OpenCanary 协议模块。

模板封装了 `linux/amd64` 镜像 `docker.io/thinkst/opencanary@sha256:3908c4eaebf12d71db222d105f3e11d1aea5fab9ee635de94960ddb7c73551e4`，该镜像基于上游提交 `dedc8e37305d0bc412edbdd9e2bcbd79788a080f`（`0.9.10`）构建。一个 ConfigMap 提供 `/etc/opencanaryd/opencanary.conf`；一个 Deployment 以 UID/GID `65534:65534` 运行镜像内置的 Twisted 入口；一个 ClusterIP Service、一条根路径 TLS Ingress 和一个 Sealos App 入口发布该诱饵。模板不创建数据库、缓存、对象存储桶、Secret、Job 或持久卷。

2026-12-22 的线上验证确认了浏览器正常渲染 NAS 登录页、`/` 到 `/index.html` 的 HTTP `302` 重定向、不支持方法的 HTTP `405`、缺失资源的 HTTP `404`，以及提交凭据后显示的无效登录提示。最终 `2` CPU / `128Mi` 版本在 `3.45` 秒内达到 Ready，并在 `3.66` 秒时返回 HTTP `200`。覆盖两轮操作的 `64.53` 秒 cgroup 窗口记录了 `0.6564` 核冷启动峰值（占限制的 `32.82%`）、Ready 后最高 `0.0411` 核、`47.21Mi` 内存峰值、`0/206` 次 CFS 节流、零 OOM Kill、零重启和零就绪抖动。

由于请求会经过 Sealos Ingress 代理，OpenCanary 在 `src_host` 中记录代理的内部地址。该诱饵适合检测 HTTP 探测和凭据提交尝试；若需将行为归因到原始公网客户端 IP，需要在独立的 Linux 主机上使用主机网络部署。

## 常见使用场景

- **内部 HTTP 诱饵**：发布一个不显眼的 HTTP 地址，模拟 NAS 登录页，并在有人探测或提交凭据时提醒安全团队。
- **侦察行为检测**：捕获针对伪服务的主动 `GET` 请求、User-Agent、公网 Host 请求头和不支持的 HTTP 方法。
- **撞库遥测**：记录提交到受控诱饵的用户名、密码和客户端指纹，供 SIEM 或日志管道关联攻击波次。
- **安全培训与桌面演练**：为防御人员提供真实的自托管目标，用于演练检测工程、告警分诊和日志接入，同时不暴露真实基础设施。
- **检测管道测试**：验证对按需生成的结构化 JSON 安全事件进行日志采集、解析、保留和告警路由的效果。

## OpenCanary 托管依赖

- 一个位于 `linux/amd64` 节点上的 Sealos 命名空间，可容纳一个单副本 Deployment、一个 ConfigMap、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。已验证的规格为请求 `200m` CPU 和 `12Mi` 内存，限制为 `2` CPU 和 `128Mi` 内存。
- 不需要持久卷、数据库、Redis、KubeBlocks Cluster、ObjectStorageBucket 或 Secret。配置保存在模板 ConfigMap 中，事件流输出到 stdout。
- 用于验证的浏览器或 `curl`。线上验证使用 Chromium 与 ego-browser，以及 `curl 8.7.1`。
- 没有必填部署输入。`app_name` 和 `app_host` 均默认为 `opencanary-${{ random(8) }}`。
- 可选集群日志采集组件（例如 Fluent Bit、Vector 或平台日志服务），用于在单个 Pod 生命周期之外保留事件或送入 SIEM。模板本身只写控制台日志。
- HTTP 诱饵不需要出站网络访问。如需扩展上游 webhook、HPFeeds 或 Correlator 集成，可自行扩展 ConfigMap 和网络策略。

### 部署依赖

- [OpenCanary 官方网站](https://opencanary.org/) — 重定向到持续维护的英文文档。
- [OpenCanary 文档](https://opencanary.readthedocs.io/en/latest/) — 安装、配置、服务配置集和告警指南。
- [OpenCanary GitHub 仓库](https://github.com/thinkst/opencanary) — 源代码、发布版本、Issue 和贡献文档。
- [固定提交上的 OpenCanary README](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/README.md) — 配置位置、模块启用、告警和 Docker 说明。
- [官方 Dockerfile.latest](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/Dockerfile.latest) — 包含已安装 Twisted 虚拟环境的 Python 3.10 Bookworm 镜像。
- [官方 Docker Compose 文件](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/docker-compose.yml) — 上游单服务主机网络参考配置。
- [默认示例配置](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/data/.opencanary.conf) — 模板 ConfigMap 所依据的模块开关、外观和日志结构。
- [Docker Hub 镜像](https://hub.docker.com/r/thinkst/opencanary) — 已在固定摘要上验证的 `linux/amd64` 发布镜像。
- [OpenCanary Wiki](https://github.com/thinkst/opencanary/wiki) — 上游维护的 Docker、Samba 与运维说明。
- [OpenCanary GitHub Issues](https://github.com/thinkst/opencanary/issues) — 上游缺陷报告与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络与资源操作指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/opencanary`）**：声明 OpenCanary 标题、`https://opencanary.org` 官网、`thinkst/opencanary` 仓库、作者 `Thinkst Canary`、双语描述与 README 链接、PNG 图标、文档截图、`monitor` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值。
- **ConfigMap（`${{ defaults.app_name }}`）**：以由路径派生的键 `vn-etcvn-opencanarydvn-opencanaryvn-conf` 保存完整 JSON 配置，并以只读方式挂载到 `/etc/opencanaryd/opencanary.conf`。
- **Deployment（`${{ defaults.app_name }}`）**：运行一个副本，设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 和 `terminationGracePeriodSeconds: 30`。禁用 ServiceAccount Token 挂载，以非 root UID/GID `65534:65534`（`nobody:nogroup`）运行，并启用 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：通过 `/opencanary/.venv/bin/twistd -noy /opencanary/.venv/bin/opencanary.tac --pidfile /tmp/opencanaryd.pid` 运行固定摘要的 OpenCanary 镜像。监听命名端口 `http`（`8080`），丢弃全部 Linux 能力，并禁止权限提升。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露名为 `http` 的 TCP 端口 `80`，并转发到容器端口 `http`（`8080`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体、64k 缓冲、四组 128k 大请求头缓冲、300 秒代理读写超时，以及常见图片、JavaScript 和 CSS 资源的 30 天静态缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `OpenCanary` 的 `link` 类型 App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **运行时清单**：一个 Deployment、一个应用容器、一个 ConfigMap、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。模板不创建 StatefulSet、PVC、Secret、Job、CronJob、边车容器、数据库集群、ObjectStorageBucket 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：`docker.io/thinkst/opencanary@sha256:3908c4eaebf12d71db222d105f3e11d1aea5fab9ee635de94960ddb7c73551e4`，`imagePullPolicy: IfNotPresent`。Docker Hub 为该镜像发布 `latest` 和基于提交的标签；该摘要固定上游提交 `dedc8e37305d0bc412edbdd9e2bcbd79788a080f` 对应的 `0.9.10`。该镜像仅支持 `linux/amd64`。
- **生成名称**：`app_name` 与 `app_host` 均默认为 `opencanary-${{ random(8) }}`。ConfigMap、Deployment、Service、Ingress 与 App 共用 `${{ defaults.app_name }}`，Ingress 主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **运行时命令与用户**：上游 `opencanaryd` 包装脚本会调用 `sudo` 并写入 `/var/run/opencanaryd.pid`；本模板以 UID/GID `65534` 直接调用已安装的 Twisted 入口，将 PID 文件改为 `/tmp/opencanaryd.pid`，并绑定非特权端口 `8080`。容器文件系统对该 PID 文件保持可写，ConfigMap 挂载和所有镜像目录对进程保持只读。
- **OpenCanary 配置**：ConfigMap 将 `device.node_id` 设为 `opencanary`，启用 `http.enabled`，将 `http.port` 设为 `8080`、`http.skin` 设为 `nasLogin`、`http.banner` 设为 `Apache/2.2.22 (Ubuntu)`，启用 `http.log_unimplemented_method_requests`，并关闭 `ftp.enabled`、`https.enabled`、`mongodb.enabled` 和 `portscan.enabled`。
- **日志行为**：`logger.class` 为 `PyLogger`，配置一个名为 `console`、输出到 `ext://sys.stdout` 的 `logging.StreamHandler`，格式为 `%(message)s`。事件以 JSON 行显示在容器日志中；模板不配置文件处理器、webhook、HPFeeds 客户端或外部 Correlator。
- **事件结构**：每条结构化事件包含 `node_id`、`logtype`、`local_time`、`local_time_adjusted`、`utc_time`、`src_host`、`src_port`、`dst_host`、`dst_port` 和 `logdata`。`logtype: 3000` 记录 HTTP `GET`；`logtype: 3001` 记录提交的用户名和密码；`logtype: 3002` 记录返回 `405` 的不支持 HTTP 方法。
- **公网端口与路由**：TLS Ingress 在 `/` 发布 HTTPS 端口 `443`。已验证响应包括 `GET /` → `302`（`location: /index.html`）、`GET /index.html` → `200`（标题为 `Synology RackStation` 的 NAS 登录页）、`POST /index.html` → `200`（显示无效账户消息）、`PUT /index.html` → `405`，以及缺失静态路径 → `404`。CSS、JavaScript、图片和 Roboto 字体等静态资源同样返回 `200`。
- **健康探针**：启动、就绪和存活探针均使用端口 `http` 上的 `tcpSocket`。启动探针每 2 秒执行、超时 1 秒、失败阈值 15；就绪探针每 10 秒执行、超时 2 秒、阈值 3；存活探针每 30 秒执行、超时 2 秒、阈值 3。TCP 探针检查监听端口，同时不会向蜜罐日志写入合成 `GET` 事件。
- **Ingress 行为**：HTTP 请求重定向到 HTTPS。Ingress 接受最高 `32m` 的请求体，设置 300 秒代理读写超时和 64k 客户端/代理缓冲，增加 64k 请求头缓冲与四组 128k 大请求头缓冲，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg` 和 `.png` 响应添加 30 天缓存。
- **持久化与首次启动**：模板没有 PVC，也不写入事件文件。每个 Pod 启动时读取 ConfigMap、启动 HTTP 监听器并将事件输出到 stdout。修改 ConfigMap 后需要滚动更新 Deployment 才能生效；事件只能根据集群日志配置保留。
- **账户与认证**：OpenCanary 不提供管理控制台、用户账户、注册流程、默认密码或密码找回。页面上的登录表单是 `nasLogin` 诱饵的一部分，会记录每次提交且不会授予访问权限。
- **安全上下文**：Pod 以非 root UID/GID `65534:65534` 运行，使用 `fsGroup: 65534` 和 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，禁止挂载 ServiceAccount Token，丢弃全部 Linux 能力，并设置 `allowPrivilegeEscalation: false`。挂载的 ConfigMap 为只读。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenCanary HTTP 蜜罐（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | 无；配置来自只读 ConfigMap，事件输出到 stdout |

2026-12-22 的资源调优使用全新 Pod 滚动更新、两轮代表性 HTTP 操作和容器 cgroup 采样。`500m` 档峰值达到 `0.5032` 核（`100.65%`），累计 CFS 节流为 `32/222`（`14.41%`）。`1` CPU 档峰值为 `0.8397` 核（`83.97%`），超过 `70%` 余量上限。最终 `2` CPU / `128Mi` 配置在 `3.45` 秒内完成冷启动，`3.66` 秒时返回 HTTP `200`，CPU 峰值为 `0.6564` 核（`32.82%`），Ready 后保持不高于 `0.0411` 核（`2.06%`），记录 `0/206` 次 CFS 节流，内存峰值为 `47.21Mi`，在 `64.53` 秒内通过全部 12 项操作，零 OOM Kill、零重启和零就绪抖动。`200m` CPU 与 `12Mi` 内存请求遵循 `2` CPU / `128Mi` 限制对应的 Sealos 阶梯。

## 为什么在 Sealos 上部署 OpenCanary？

- **一键 HTTP 诱饵**：通过一份可审查的模板创建 Deployment、ConfigMap、Service、TLS Ingress 和 App 卡片，并生成 HTTPS 地址。
- **结构化安全事件**：每次页面访问、提交的凭据对和不支持方法都会通过上游 `PyLogger` 控制台处理器输出为可解析 JSON。
- **无持久化架构**：诱饵不需要数据库、缓存或 PVC，可在保留模板配置的情况下随时重建。
- **加固运行时**：以非 root UID/GID `65534` 运行，丢弃全部能力，禁止权限提升，并省略 ServiceAccount Token 与 Secret。
- **Kubernetes 基础能力**：可通过 Canvas、`kubectl` 和 Sealos AI 对话检查 Deployment、Pod、Service、Ingress、事件与日志。
- **按量付费控制**：在 Canvas 中调整 CPU 和内存资源卡片，并使用现有集群日志栈采集日志。
- **实测基线**：从通过冷启动余量和 60 秒稳定性检查的 `200m` / `12Mi` 请求与 `2` CPU / `128Mi` 限制起步。
- **开源可控**：在自有基础设施上运行 BSD-3-Clause 蜜罐，并按部署需求扩展 ConfigMap 以接入上游文件、webhook、socket 或 Correlator 告警。

## 部署指南

1. 打开 [OpenCanary 模板](https://sealos.io/products/app-store/opencanary) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。模板不要求输入，也没有数据库或存储选项。拉取固定 `linux/amd64` 镜像并通过探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 Deployment 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零，Service、Ingress、ConfigMap 和 App 入口均已创建。预期不会出现 PVC 或 Secret。
4. 检查生成的公网入口和容器日志：

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress,configmap | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "$BASE/"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/index.html"
```

预期结果为 HTTP `302` 且重定向目标为 `/index.html`，NAS 登录页返回 HTTP `200`。启动日志包含 `Using config file: /etc/opencanaryd/opencanary.conf`、`CanaryHttpServiceSite starting on 8080` 和 `Canary running!!! (OpenCanary version 0.9.10)`。
5. 在浏览器中打开 App 卡片或 `https://<app-host>.<Sealos domain>/`。根地址重定向到 `/index.html`，页面渲染带英文字段和 **Sign in** 按钮的 Synology DiskStation 登录页。
6. 输入 `admin` 与 `not-a-real-password` 等无害测试值并点击 **Sign in**。页面返回 `The account or password is invalid. Please try again.`。该响应确认诱饵正常工作；OpenCanary 不会认证任何用户。
7. 验证不支持的方法和缺失路径：

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$BASE/index.html"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/unique-missing-canary-asset.txt"
```

预期结果分别为 HTTP `405` 和 HTTP `404`。
8. 检查结构化事件日志：

```bash
kubectl -n <namespace> logs deployment/<app-name> --tail=200 | grep '"logtype"'
```

应能看到页面访问对应的 `logtype: 3000`、提交测试凭据对应的 `logtype: 3001`，以及 `PUT` 请求对应的 `logtype: 3002`。提交的用户名和密码会以明文出现在 `logdata` 中。
9. 当事件需要在 Pod 替换后继续保留时，将集群日志采集器接入 Pod stdout 流。模板不创建 PVC，因此日志导出和保留由集群日志栈负责。
10. 使用结束后删除 Instance。Deployment、Pod、ConfigMap、Service、Ingress 和 App 入口会一并删除，不留下任何卷。

## 访问与验证蜜罐

公网入口为 `https://<app-host>.<Sealos domain>/`，它会重定向到 `/index.html` 并显示伪造的 Synology RackStation 登录页。OpenCanary 不提供真实管理员账户、注册流程、默认凭据、控制面板或密码找回流程。页面上提交的每个用户名和密码都会被拒绝，并记录为事件。

1. 在浏览器中打开生成的 URL，确认标题为 `Synology RackStation`，页面显示 **Sign in**。
2. 提交 `admin` 与 `not-a-real-password` 等无害占位凭据。界面会显示 `The account or password is invalid. Please try again.`，同时 Pod 日志会记录包含 `USERNAME`、`PASSWORD`、`USERAGENT`、`HOSTNAME` 和 `PATH` 的 `logtype: 3001` 事件。
3. 使用 `kubectl -n <namespace> logs deployment/<app-name> --tail=200` 检查运维证据。启动行确认配置路径和端口；后续 JSON 行显示每次交互，Twisted 访问行显示对应的请求摘要。
4. 为持久保留和告警配置向 SIEM 或日志平台发送日志。由于模板没有 PVC，Pod 替换后旧容器日志流会在旧 Pod 被移除后丢失。
5. 仅在 JSON 有效时编辑 ConfigMap，然后重启 Deployment 以应用更改：

```bash
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

切勿向该诱饵提交真实用户凭据、API Key 或可复用密码。上游 HTTP 模块会将捕获值以明文写入日志。

## 日志与事件参考

模板配置了带控制台 `StreamHandler` 和 `%(message)s` 格式器的 `PyLogger`。每条事件是 stdout 上的一行 JSON 对象，并与 Twisted 启动和访问日志并列输出。典型捕获事件如下：

```json
{"dst_host":"10.x.x.x","dst_port":8080,"local_time":"2026-12-21 20:30:35.474812","local_time_adjusted":"2026-12-22 04:30:35.474833","logdata":{"HOSTNAME":"opencanary-<suffix>.<domain>","PASSWORD":"<submitted-value>","PATH":"/index.html","SKIN":"nasLogin","USERAGENT":"curl/8.7.1","USERNAME":"admin"},"logtype":3001,"node_id":"opencanary","src_host":"10.x.x.x","src_port":32922,"utc_time":"2026-12-21 20:30:35.474829"}
```

- **`logtype: 3000`**：对登录资源的受支持 `GET` 请求；`logdata` 包含 `SKIN`、`HOSTNAME`、`PATH` 和 `USERAGENT`。
- **`logtype: 3001`**：提交的登录表单；`logdata` 增加按原样接收的 `USERNAME` 和 `PASSWORD`。
- **`logtype: 3002`**：不支持的方法（`PUT`、`DELETE`、`PATCH`、`HEAD`、`CONNECT` 或 `TRACE`）；响应为 HTTP `405`，`logdata` 包含 `REQUEST_TYPE`。
- **Twisted 访问行**：每个请求还会生成类似 `"10.x.x.x" - - "GET /index.html HTTP/1.1" 200 10210` 的格式。这些行确认 HTTP 状态和响应大小，但不包含 JSON 事件字段。
- **缺失静态路径**：线上验证中，对不存在资源的请求返回 HTTP `404`，同时产生 Twisted 访问行，不产生结构化 OpenCanary 事件。
- **保留与导出**：Kubernetes 按集群日志配置保留容器 stdout。使用 Fluent Bit、Vector、Promtail 或平台采集器把 `app=<app-name>` 日志转发到 SIEM，应用保留策略，并针对 `logtype` 值配置告警。模板不写本地日志文件，也不在 Pod 内提供日志轮转。

## HTTP 暴露与网络限制

本模板仅通过一条 Sealos Ingress 发布 HTTP 诱饵。Ingress 在端口 `443` 接收公网 HTTPS 流量，使用平台通配证书终止 TLS，并通过内部 HTTP 连接 Pod。因此客户端看到 HTTPS 和 HTTP/2，而 OpenCanary 在端口 `8080` 接收普通 HTTP。

上游说明指出，由于容器需要主机级网络可见性，Docker 镜像在启用 `network_mode: host` 的 Linux 主机上效果最准确。在 Sealos Pod 经 Ingress 暴露时，TCP 对端是内部 Envoy/Ingress 代理。线上验证中，`src_host` 值为每次请求可能变化的 `10.x.x.x` 集群地址，`dst_host` 为 Pod IP，`HOSTNAME` 保留公网 Host 请求头。此外，外部 `server` 响应头为 `istio-envoy`，因为平台网关会设置该头，而 HTML、CSS 与登录表单仍正常渲染 Synology 诱饵。

如果需要真实客户端源地址、FTP/SSH/Telnet 或其他协议监听、原始数据包捕获或精确 Banner 响应头，请在独立的 Linux 主机上使用主机网络并直接暴露端口运行 OpenCanary，超出本 HTTP-only Sealos 模板的范围。在 Sealos 内，可将该部署作为 HTTP 蜜罐使用，通过集群日志获取请求路径、方法、请求头、提交凭据和时间等遥测。

生成的公网 URL 可被互联网扫描器发现。它充当诱饵目标，不能作为访问控制边界，也不得托管真实凭据、个人数据或生产端点。请预期持续存在的扫描器噪声，监控日志量，并限制对日志管道的访问，因为捕获的凭据属于敏感数据。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"` 和 `spec.replicas: 1` 固定一个副本。HTTP 诱饵是无状态的：每个副本读取相同 ConfigMap 并提供相同登录页。可通过 Canvas 或编辑 Deployment 副本数启用多个副本，Service 会在副本间均衡 HTTP 连接。每个副本输出各自的 stdout 流，因此需要聚合共享 `app=<app-name>` 标签的 Pod 日志才能查看完整事件历史。对于个人和小团队使用，单副本可保持日志连续性更简单。

已验证的资源下限为请求 `200m` CPU 和 `12Mi` 内存，限制 `2` CPU 和 `128Mi` 内存。线上验证中，`500m` 与 `1` CPU 均因 Python 和 Twisted 启动峰值超过限制的 `70%` 而未通过冷启动 CPU 余量检查。面对更重的扫描突发或更多并发连接时，可沿 Sealos 阶梯逐级提高 CPU 或内存，触发一次全新滚动更新，重复代表性 `GET`/`POST`/`405` 检查，并至少观测 60 秒，确保零 OOM Kill、零重启、CPU 低于限制的 `70%` 且 CFS 节流低于 `10%`。负载恢复正常后，可恢复已验证规格。

应用没有可扩容的 PVC。存储增长发生在集群日志后端和 SIEM 中，随着事件累积，需在这些系统中应用索引保留、归档或采样策略。当团队需要独立的诱饵、日志或配置集时，可部署多个独立的 OpenCanary 实例。

## 故障排查

### Pod 因 PID 文件只读错误进入 CrashLoopBackOff

**症状：** Pod 反复重启，日志显示 `OSError: [Errno 30] Read-only file system: '/opencanary/twistd.pid'` 或创建 PID 文件时的权限错误。

**原因与修复：** Twisted 即使在非守护模式下也会写入 PID 文件。以 UID/GID `65534` 运行时无法写入 `/opencanary`，因此本模板传入 `--pidfile /tmp/opencanaryd.pid`，并保持容器文件系统对 `/tmp` 可写。确认 Deployment 中保留这两个参数；除非同时提供可写的 `/tmp` 卷，否则不要启用 `readOnlyRootFilesystem: true`。检查 Pod 状态和日志：

```bash
kubectl -n <namespace> get deployment,pod | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

### 公网 URL 返回 502、503 或连接错误

**症状：** 浏览器或 `curl` 从网关收到 `502` 或 `503`，或在 Pod 存在时公网 URL 仍无法加载。

**原因与修复：** 确认 Deployment 为 `1/1 Ready`、Pod 为 `Running`，Service 暴露端口 `80` 且目标端口为 `http`（`8080`），Ingress 主机和 TLS Secret 与生成值一致。替换 Pod 后，请等待 Service Endpoint 更新完成再执行 curl 检查：

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

如果日志显示 `CanaryHttpServiceSite starting on 8080` 且 Pod 已 Ready，说明监听器已启动。滚动更新后立即出现的短暂 `503` 通常会在 Endpoint 传播完成后消失。

### 日志中没有结构化事件

**症状：** 浏览器能加载页面，但 `grep '"logtype"'` 没有输出，或只显示启动日志。

**原因与修复：** 在访问 `/` 或提交表单之前先开启实时日志 `kubectl -n <namespace> logs -f deployment/<app-name>`。确认 ConfigMap 包含 `"http.enabled": true`、`"http.port": 8080` 和一个 `console` 处理器。Kubernetes TCP 探针会有意不产生 HTTP 事件，因此空闲期间日志静默属于预期行为。访问缺失静态资源的请求也只产生 Twisted 访问行。如果配置文件 JSON 格式错误，启动会提前退出并显示 `Failed to decode json`；修正 JSON 后重启滚动更新。

### ConfigMap 更改未生效

**症状：** ConfigMap 已显示新设置，但请求行为仍沿用旧配置。

**原因与修复：** OpenCanary 只在进程启动时读取一次 `/etc/opencanaryd/opencanary.conf`。每次修改 ConfigMap 后都需重启 Deployment，并确认日志行 `Using config file: /etc/opencanaryd/opencanary.conf`：

```bash
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

保持 ConfigMap 为有效 JSON，并继续通过现有只读 subPath 挂载该文件，确保文件路径不变。

### `src_host` 显示 10.x 地址且 `server` 显示 `istio-envoy`

**症状：** 捕获事件列出 `src_host: 10.x.x.x` 而非公网客户端地址，响应头显示 `server: istio-envoy` 和 `HTTP/2`，而非 OpenCanary Banner。

**原因与修复：** Sealos 通过 Envoy/Ingress 代理路由公网流量，该代理成为 TCP 对端并设置外部 server 头。OpenCanary 的 HTTP 模块从 `transport.getPeer()` 记录传输对端，不读取 `X-Forwarded-For`。该行为在本模板中属于预期。若需要准确源地址、原始协议覆盖或原始 Banner 响应头，请在独立 Linux 主机上使用主机网络并直接暴露端口。

### 日志快速增长或包含敏感凭据

**症状：** 容器日志或 SIEM 被扫描器事件填满，提交的密码以明文 JSON 行出现。

**原因与修复：** 公网扫描流量会持续访问诱饵 URL，且 `logtype: 3001` 按设计记录提交的用户名和密码。限制对集群日志和 SIEM 的访问，在日志平台启用保留和轮转，并只转发检测规则需要的字段。验证时使用占位凭据，切勿输入真实生产密码。

### 非 amd64 节点出现 ImagePullBackOff

**症状：** Pod 持续 Pending，或在 ARM 节点的事件中报告 `ImagePullBackOff` 与 `exec format error`。

**原因与修复：** 为本模板验证的 `thinkst/opencanary` 发布摘要仅支持 `linux/amd64`。请将模板调度到 `amd64` 节点池，或基于上游 `Dockerfile.latest` 构建多架构镜像并更新固定摘要。使用 `kubectl -n <namespace> get pod -l app=<app-name> -o wide` 和 `kubectl get nodes -o wide` 确认节点架构。

如需上游帮助，请参阅 [OpenCanary 文档](https://opencanary.readthedocs.io/en/latest/)、[OpenCanary Wiki](https://github.com/thinkst/opencanary/wiki)、[GitHub Issues](https://github.com/thinkst/opencanary/issues) 和 [Sealos 文档](https://sealos.io/docs)。

## 许可证

OpenCanary 采用 [BSD 3-Clause License](https://github.com/thinkst/opencanary/blob/dedc8e37305d0bc412edbdd9e2bcbd79788a080f/LICENSE)，版权归 Thinkst Applied Research 2018 所有。容器镜像包含 Python 3.10、Debian 软件包、Twisted 和其他 Python 依赖，各自遵循相应许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
