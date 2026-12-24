# 在 Sealos 上部署和托管 Maigret

Maigret 是一款开源 OSINT 工具，可根据用户名检查数千个网站、提取公开账号资料，并以关系图展示账号线索。本 Sealos 模板将官方 Maigret 0.6.7 Web 镜像作为单个 StatefulSet 部署，提供持久化的设置与站点数据、HTTPS 访问入口，以及可下载的 CSV、NDJSON、PDF 和 HTML 报告。

![Maigret 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/maigret/website-screenshot.webp)

## 关于 Maigret 托管

Maigret 可在 `10,000+` 个受支持站点上检查用户名，提取可获得的账号标识，在发现新用户名或 ID 时执行递归检索，并以实时进度图、合并关系图和按用户名生成的报告呈现结果。经验证的版本使用包含 `28,458` 个站点的数据库，Fast check 模式默认检查排名前 `500` 的站点，Full check 模式会扩展到完整数据库。

本模板在容器端口 `5000` 上部署官方 `soxoj/maigret:web` 镜像，通过 ClusterIP Service 和启用 TLS 的根路径 Ingress 提供访问。挂载到 `/data` 的 1Gi ReadWriteOnce 持久卷用于保存 `web_settings.json`、位于 `/data/.maigret/data.json` 的自动更新站点数据库、上传文件、可选 Cookie，以及本地 PDF 占位图片。生成的 `flask_secret_key` 用于签名浏览器会话和 CSRF 令牌。

Maigret 没有内置用户账号或登录页面。任何能够访问公网 URL 的访客都可以发起检索、查看历史、下载报告并修改设置。在分享 URL 前，请通过外部身份认证代理或网络限制控制访问，并仅保存符合部署访问边界要求的调查数据。

## 常见使用场景

- **用户名发现**：检查指定用户名在社交网络、论坛、开发者站点和小众社区中的公开账号分布。
- **OSINT 调查**：将公开资料链接和提取到的标识汇总到同一张关系图，并导出结构化报告用于调查归档。
- **安全与品牌监测**：调查账号仿冒、用户名复用或意外暴露在第三方服务上的账号。
- **分析人员工作区**：在自托管环境中持久保存自定义超时、标签、排除标签、站点列表和代理设置。
- **经代理的私有检索**：在设置中配置 HTTP/SOCKS 代理、Tor 网关或 I2P 网关，将请求转发到目标站点。
- **报告交付**：在替换 Pod 前下载 CSV、NDJSON JSON、PDF 和 HTML 报告，用于复核或归档。

## 托管 Maigret 的依赖条件

本模板提供 Maigret 应用镜像、启动 ConfigMap、持久卷、健康探针、ClusterIP Service、HTTPS Ingress、生成的公网主机名和 Sealos App 入口。每个命名空间需要为一个 StatefulSet Pod 预留 `2` CPU 和 `1024Mi` 内存上限对应的容量，以及 `1Gi` 持久存储。应用无需外部数据库、Redis、对象存储、消息队列或 AI 服务。

Pod 需要出站互联网访问，以从 GitHub 更新站点数据库并检查目标站点。受限的出站网络、DNS 过滤或站点侧的 WAF 可能使部分站点返回 `Unknown`；在需要时可在设置中配置可访问的代理。浏览器需要能够通过 HTTPS 访问生成的 Ingress URL。

### 部署依赖

- [Maigret 官方网站](https://maigret.app/) - 项目概览、文档入口和报告示例
- [Maigret 文档](https://maigret.readthedocs.io/) - 用户指南、功能、设置和命令参考
- [快速入门指南](https://maigret.readthedocs.io/en/latest/quick-start.html) - 开始使用用户名检索
- [安装指南](https://maigret.readthedocs.io/en/latest/installation.html) - Python、Docker 和可选 PDF 依赖配置
- [设置文档](https://maigret.readthedocs.io/en/latest/settings.html) - 超时、站点选择、代理选项和数据库自动更新
- [Docker 与 Web 界面指南](https://github.com/soxoj/maigret/blob/aad74efc0a18bbd42374bc66f0e2e3f2e7ea6cd2/README.md#docker) - 官方 `soxoj/maigret:web` 启动命令和 Web 界面说明
- [Dockerfile 源码](https://github.com/soxoj/maigret/blob/aad74efc0a18bbd42374bc66f0e2e3f2e7ea6cd2/Dockerfile) - Web 镜像入口、端口 `5000` 和运行时依赖
- [Maigret GitHub 仓库](https://github.com/soxoj/maigret) - 源码、发布版本、问题跟踪和贡献指南
- [Maigret 故障排查指南](https://github.com/soxoj/maigret/blob/main/TROUBLESHOOTING.md) - 上游关于站点拦截、代理和超时的诊断说明
- [Maigret GitHub Issues](https://github.com/soxoj/maigret/issues) - 上游缺陷反馈和技术支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Maigret StatefulSet**：一个副本，在容器端口 `5000/tcp` 上运行官方 `soxoj/maigret:web` 镜像。该容器作为主业务工作负载，通过挂载的启动脚本启动 Web 界面。
- **启动 ConfigMap**：名称为 `${{ defaults.app_name }}`，包含单个键 `vn-optvn-maigretvn-startvn-sh`，通过 `subPath` 挂载到 `/opt/maigret/start.sh`。脚本配置日志过滤、准备本地 PDF 占位图，并以 `--web 5000` 调用官方 `maigret.maigret:run` Web 入口。
- **持久化数据卷**：一个名为 `vn-data`、容量 1Gi 的 ReadWriteOnce 卷，挂载到 `/data`。该卷保存 `/data/web_settings.json`、位于 `/data/.maigret/data.json` 的站点数据库、`/data/.maigret/blank.png`、`/data/uploads` 下的上传文件，以及可选的 `/data/cookies.txt` Cookie 文件。
- **应用 Service**：ClusterIP Service 暴露 `80/tcp` 端口，并将流量转发到容器的 `http` 端口 `5000/tcp`，供 Ingress 和健康探针使用。
- **根路径 Ingress**：通过 TLS 为 `/` 发布 `https://<app_host>.<Sealos domain>`，启用 `32m` 请求体上限、64k 请求头与代理缓冲区、300 秒代理读写超时，以及静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接对象会在 Launchpad 和 Desktop 中打开生成的 HTTPS URL。
- **安全上下文**：Pod 以 UID 和 GID `1000` 运行，设置 `fsGroup: 1000`、`RuntimeDefault` seccomp，禁用权限提升，丢弃全部 Linux capabilities，并关闭 ServiceAccount Token 自动挂载。

**配置：**

- **应用镜像**：`soxoj/maigret@sha256:0fbae2f3b9b16ff781a6dca5364aa9d9b2a98585856c6247419df587753854ce`，即官方 Maigret 0.6.7 Web 镜像。
- **生成默认值**：`app_name` 和 `app_host` 使用 `maigret-<random>`；`flask_secret_key` 生成随机 64 字符值。模板没有必填部署输入。
- **端口与路由**：Maigret 监听 `5000/tcp`，Service 端口 `80/tcp` 经根路径 Ingress 转发到这里。Web 界面使用 `/`、`/api/sites`、`/api/scan`、`/live/<job-id>`、`/results/<session>`、`/history` 和 `/reports/<path>`。
- **公网 URL 与访问模式**：Ingress 主机和 App 入口使用 `https://<app_host>.<Sealos domain>`。官方 Web 界面不提供内置身份认证，因此在没有外部网关限制的情况下，任何能够访问该 URL 的访客都可以使用。
- **持久化**：`/data` 是 1Gi ReadWriteOnce 卷。设置和自动更新的站点数据库可在 Pod 替换后保留；`/tmp/maigret_reports` 下的报告和内存中的任务历史会在 Pod 替换后丢失。请在替换 Pod 前复制报告。
- **数据库更新**：启动时会检查自动更新的站点数据库，并将结果保存到 `/data/.maigret/data.json`。经验证的首次启动下载了 `28,458` 个站点；更新源不可达时，Maigret 会回退到镜像内置数据库。
- **检索默认值**：Fast check 使用排名前 `500` 的站点，Full check 使用完整的 `28,458` 站点数据库。设置默认包含 `10` 秒请求超时、`500` 个站点上限、标签与国家过滤、显式站点列表、HTTP/SOCKS 代理字段、Tor 与 I2P 代理字段，以及用户名排列、递归检索、信息提取和域名检查开关。
- **环境变量**：`TZ=Asia/Shanghai`、`HOME=/data`、`FLASK_HOST=0.0.0.0`、`PORT=5000`、来自生成默认值的 `FLASK_SECRET_KEY` 和 `PYTHONUNBUFFERED=1`。容器工作目录为 `/data`，因此相对路径的设置和 Cookie 文件保存在持久卷上。
- **健康探针**：启动、就绪和存活探针均向 `5000` 端口发送 HTTP `GET /`。启动探针周期为 5 秒并允许 5 分钟冷启动；就绪探针每 `10` 秒检查一次；存活探针每 `30` 秒检查一次。
- **运行日志治理**：启动包装脚本会降低 Werkzeug 访问日志、`maigret.sites` 的重复站点覆盖提示，以及已经在检索结果中表现为 `Unknown` 行的单站点 `403` 或超时告警。应用自身错误仍会保留，便于诊断。
- **PDF 图片处理**：启动包装脚本将上游空白 PNG 复制到 `/data/.maigret/blank.png`，并让 PDF 报告图片解析统一使用该本地占位图。PDF 报告会保留完整文本和结果表格，同时避免对第三方头像发起出站请求；CSV、NDJSON JSON 和 HTML 报告继续可用。
- **Ingress 限制**：请求体上限为 `32m`，启用 TLS 重定向，关闭代理缓冲以流式传输扫描进度，并将读写超时设为 300 秒以支持长时间扫描。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maigret 容器 | 200m | 2 | 102Mi | 1024Mi | `/data` 挂载 1Gi |

Sealos 线上验证中，`500m` CPU 档位在 `129/190` 个 CFS 周期出现节流（`67.9%`），`1` CPU 档位在 `85/304` 个周期出现节流（`28.0%`）。最终的 `2` CPU 与 `1024Mi` 档位完成了默认 Fast check、关系图与结果页检查、四类报告下载和 70 秒稳定观察，期间 CFS 节流周期为 0，CPU 峰值 `1.02` 核（占上限 `51%`），内存峰值 `486.9Mi`，稳定观察阶段内存保持在 `464.3Mi` 至 `464.8Mi`，重启次数为 0。`512Mi` 档位在为 `65` 条命中结果生成 PDF 报告时被 OOMKilled，因此 `1024Mi` 是经验证的内存下限。

## 为什么在 Sealos 上部署 Maigret？

- **一键部署 Web 应用**：通过单个模板创建 ConfigMap、StatefulSet、持久卷、Service、HTTPS Ingress 和 App 入口。
- **托管公网 HTTPS**：直接获得 Sealos 域名和证书，无需单独运维反向代理。
- **持久保存数据库与设置**：在 Pod 替换后继续保留 `/data` 上的站点数据库下载和 Web 偏好设置。
- **经过实测的资源档位**：以记录的节流、内存和 OOM 数据为依据选择起始 CPU 与内存配置。
- **Kubernetes 可观测性**：通过 Canvas 或 Sealos AI 对话查看 Pod、StatefulSet、Service、Ingress、ConfigMap、PVC、事件和日志。
- **按量付费的弹性容量**：在并发量或数据规模增长时，直接通过资源卡片调整 CPU、内存和存储。
- **灵活的出站代理**：在目标站点拦截数据中心 IP 时，可在设置中配置 HTTP/SOCKS、Tor 或 I2P 代理。
- **数据自主可控**：将调查设置、Cookie 和报告保存在自己掌控的命名空间中。
- **快速升级**：替换镜像或重启 Pod 时继续保留 `/data` 和现有站点数据库。

## 部署指南

1. 打开 [Maigret 模板](https://sealos.io/products/app-store/maigret) 并点击 **Deploy Now**。
2. 保留生成的应用名称和公网主机名，或填写自定义的有效名称，然后提交部署。部署时无需填写凭据或 API Key。
3. 典型部署耗时 2-3 分钟；首次启动还会下载站点数据库，拉取镜像期间可能更久。打开 Canvas 查看 ConfigMap、StatefulSet、Pod、Service、Ingress 和 PVC。
4. 等待 Maigret Pod 进入 `1/1 Running` 状态。
5. 在浏览器中打开 `https://<app-host>`。Maigret Web Interface 会直接显示，没有登录表单。
6. 输入用户名（例如 `octocat`），保持 **Fast check (500 sites)**，然后点击 **Start Search**。
7. 在 Live Results 页面观察已检查和已命中数量。当状态显示 `Completed` 后，点击 **Analyze** 打开结果页。
8. 展开个人报告区域，下载 CSV、JSON、PDF 和 HTML 报告，然后打开 **History** 确认本次会话已记录。
9. 在执行更大规模检索前，打开 **Settings** 调整超时、站点上限、标签、站点列表或代理设置。
10. 在向更大范围用户分享 URL 之前，通过外部身份认证代理或网络策略限制访问。

## 访问与首次登录

公网入口为 `https://<app-host>`。Maigret 不提供内置账号系统、用户名、密码或首次用户设置流程。任何能够访问该 URL 的访客都可以打开检索页面、查看 `/history`、下载 `/reports/<path>` 下的文件，并通过设置保存修改。

首次使用步骤：

1. 打开 `https://<app-host>`。
2. 确认页面显示 **Maigret Web Interface** 标题和检索表单。
3. 输入用户名并点击 **Start Search**。
4. 等待 Live Results 页面显示 `Completed`，然后点击 **Analyze**。
5. 打开 **Settings**，根据网络环境配置代理、超时、标签或站点列表。

由于应用不保存用户凭据，因此没有密码找回流程。访问控制需要在平台或网络层实现：使用带身份认证的反向代理、IP 白名单、私有网络路由或命名空间级策略。模板生成 `FLASK_SECRET_KEY` 用于会话和 CSRF 保护，更改该值会使现有浏览器会话失效。

## 使用 Maigret

- **Fast check**：默认检查排名前 `500` 的站点，适合快速完成常规用户名检索。
- **Full check**：检查完整站点数据库（经验证数据库为 `28,458` 个站点），耗时可能明显增加。
- **Live results**：在扫描过程中显示已检查进度、命中数量和交互式关系图。
- **Search results**：列出命中账号，并提供按用户名生成的 CSV、JSON、PDF、HTML 报告及合并关系图。
- **History**：列出当前 Pod 生命周期内保存在内存中的已完成任务。
- **Settings**：将超时、站点上限、标签、排除标签、站点列表、HTTP/SOCKS 代理、Tor 代理、I2P 代理、用户名排列、递归检索、信息提取和域名检查保存到 `/data/web_settings.json`。
- **报告格式**：CSV 为每个已检查站点提供一行数据；JSON 为按行分隔的 NDJSON；PDF 包含完整结果文本和本地占位图；HTML 提供带原始资料链接的丰富浏览器报告。

经验证流程使用默认 Fast check 检索 `octocat`。界面排队检查 `510` 个站点，完成 `424` 次检查，并报告 `65` 条命中资料，其中包括位于 `https://github.com/octocat` 的 `GitHub`。点击 **Analyze** 后成功加载合并关系图和个人报告；CSV、JSON、PDF 和 HTML 下载均返回 HTTP `200`，PDF 以 `%PDF-` 开头，NDJSON 文件解析出 `80` 个对象，`/history` 页面列出了本次会话。请求不存在的静态资源返回 HTTP `404`。

## 扩缩容

本模板运行一个 StatefulSet 副本。检索任务、实时进度流和 `/history` 记录保存在 Pod 内存中，报告写入 `/tmp/maigret_reports`，站点数据库和设置保存在 ReadWriteOnce 的 `/data` 持久卷上。除非先在模板之外增加共享任务状态、共享报告存储和协调基础设施，否则请保持 `replicas` 为 `1`。

可通过 Maigret StatefulSet 的资源卡片调整 CPU 和内存。经验证的档位使用 `200m` CPU 请求、`2` CPU 上限、`102Mi` 内存请求和 `1024Mi` 内存上限。更高并发、针对完整数据库的 Full check、多个同时在线用户或超大报告场景，可以考虑将上限提升到 `3` 或 `4` CPU 与 `2048Mi` 内存。提高上限时请按照 Sealos 资源阶梯同步调整请求值。

`/data` 卷初始容量为 1Gi，用于保存设置、Cookie、上传文件、PDF 占位图和自动更新的站点数据库（经验证运行中约为 9.9MB）。保存更大的 Cookie 文件、上传文件或额外数据集时，请扩展卷容量。在替换或扩容卷前备份 `/data`；由于报告和内存历史位于 `/data` 之外，需要单独导出保存。

## 故障排查

### Pod 在 Full check 或生成 PDF 报告时被 OOMKilled

经验证的 `512Mi` 内存上限在为 `65` 条命中资料生成 PDF 报告时被 OOMKilled。`1024Mi` 档位完成了相同流程，未发生重启，内存稳定在约 `464Mi`。请将内存上限提升到至少 `1024Mi`，在设置中降低站点上限，或在执行 Full check 前先用 Fast check 完成常规检索。

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-name>-0 --tail=120
```

### 大量站点返回 Unknown 或扫描耗时数分钟

Maigret 会将远端 `403`、`429`、超时和验证码挑战响应记录为 CSV 与 NDJSON 中的 `Unknown`。Fast check 可以在部分受限站点等待超时的同时完成数百个站点检查。打开 **Settings**，在 **Proxy** 中配置可用 HTTP/SOCKS 代理，或调整超时与站点过滤；Tor 和 I2P 网关同样需要能从 Pod 访问。请检查容器出站连通性，并参考上游故障排查指南。

```bash
kubectl exec -n <namespace> <app-name>-0 -- python -c "import requests; print(requests.get('https://github.com/octocat', timeout=10).status_code)"
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'warning|error|timeout|403|proxy'
```

### 替换 Pod 后报告或 History 消失

Maigret 将生成的报告写入 `/tmp/maigret_reports`，并将 `/history` 索引保存在 Python 内存中。Pod 重启后两者都会清空。请在删除或重建 Pod 前下载 CSV、JSON、PDF 或 HTML 文件。位于 `/data/web_settings.json` 的设置和位于 `/data/.maigret/data.json` 的站点数据库会保存在持久卷上。

```bash
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /data/web_settings.json /data/.maigret/data.json
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /tmp/maigret_reports 2>/dev/null || true
```

### 设置中的站点选择器较慢或 `/api/sites` 需要数秒

站点选择器会按需从完整的 `28,458` 站点数据库加载名称和主 URL。在线上验证中，`/api/sites` 返回 HTTP `200` 和 `56,501` 个条目，耗时约 `9` 秒。该延迟属于预期行为；请等待请求完成，并避免并发重复刷新。将延迟视为故障之前，请确认 Pod 已就绪且仍有 CPU 余量。

```bash
curl -sS -o /dev/null -w '%{http_code} %{time_total}s\n' "https://<app-host>/api/sites"
kubectl get pod -n <namespace> <app-name>-0 -o wide
```

### 公网 URL 无需密码即可打开

这是上游 Maigret Web 界面的行为。本模板未增加账号系统或内置凭据。在分享部署前，请在 Ingress 前增加身份认证反向代理、网络白名单或私有网络边界；仅在需要轮换会话时，通过模板默认值或工作负载环境变量修改生成的 `flask_secret_key`。

```bash
kubectl get ingress,svc,pod -n <namespace> | grep <app-name>
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A20 'env:'
```

### 获取帮助

- [Maigret 文档](https://maigret.readthedocs.io/)
- [设置文档](https://maigret.readthedocs.io/en/latest/settings.html)
- [Maigret 故障排查指南](https://github.com/soxoj/maigret/blob/main/TROUBLESHOOTING.md)
- [Maigret GitHub Issues](https://github.com/soxoj/maigret/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Maigret 使用 [MIT License](https://github.com/soxoj/maigret/blob/main/LICENSE) 授权。请仅在合法且获得授权的范围内使用该工具，并遵守所在司法辖区的隐私与数据保护法规。
