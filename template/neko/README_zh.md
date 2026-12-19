# 在 Sealos 上部署和托管 Neko

Neko 是一个自托管的虚拟 Firefox 浏览器，通过低延迟 WebRTC 串流完整 Linux 桌面与浏览器会话。

![Neko 官网概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/neko/website-screenshot.webp)

## 关于 Neko 托管

此 Sealos 模板将固定版本 `ghcr.io/m1k1o/neko/firefox:3.2.0` 镜像部署为一个单副本 StatefulSet，并带有持久化 Firefox 配置文件和 `/dev/shm` 卷。该栈包含带 NAT 地址重写启动脚本和 Firefox 策略的应用 ConfigMap、用于同步集群分配 UDP NodePort 的网络 ConfigMap 与一次性 `network` Job、RBAC 资源、NodePort Service、支持 WebSocket 的公网 HTTPS Ingress、`openebs-backup` 上的两个 `1Gi` ReadWriteOnce 卷，以及一个 Sealos App 入口。

访问由两个必填部署输入控制：`admin_password` 和 `user_password`。在公网登录界面输入显示名称和管理员密码即可获得管理员权限，输入普通用户密码则以标准成员身份加入。2026-12-20 的线上验证确认 `/health` 返回 `200` 且响应体为 `true`，匿名访问 `/api/whoami` 返回 HTTP `401`，管理员登录、普通用户登录、控制权交接、`1920x1080@30` WebRTC 串流以及通过远程地址栏访问 `iana.org` 和 `example.com` 均正常。

模板在 Neko 启动前将生成的公网主机解析为全部返回的 IPv4 地址，并作为字面 IP 目标导出到 `NEKO_WEBRTC_NAT1TO1`。最终资源配置为 Neko 容器请求 `200m` CPU / `102Mi` 内存、上限 `2` CPU / `1024Mi` 内存；全新实例的 169.4 秒采样记录到 CFS 限流 `26/1691`（`1.54%`，最后 60 秒窗口为 `0.17%`）、当前内存峰值 `647.52MiB`（匿名内存 `524.79MiB`）、零 OOM、零重启和零 Ready 抖动。替换 Pod 后，两个持久化卷中的 `places.sqlite` 元数据与标记文件均保留，重新登录后 WebRTC 串流恢复，并重新打开了之前的 Firefox 页面。

## 常见使用场景

- **协作浏览与排障**：与队友、支持人员或客户共享真实 Firefox 会话，由一名参与者持有鼠标和键盘控制权。
- **观影派对与交互演示**：将服务端浏览器的音视频串流给多名参与者，并在不同演示者之间交接控制权。
- **隐私隔离的虚拟浏览器**：将 Cookie、下载内容和浏览活动保留在服务端持久化配置中，减少客户端设备上的会话残留。
- **内部 Web 工具跳板**：发布隔离的 Firefox 环境，用于访问内部仪表盘，同时减少客户端会话暴露。
- **临时浏览器工作区**：使用一次性会话，或为可重复的测试与演示浏览器保留专用配置文件卷。

## Neko 托管依赖

- 一个能够运行单副本 StatefulSet 的 Sealos 工作区：Neko 请求 `200m` CPU / `102Mi` 内存、上限 `2` CPU / `1024Mi` 内存，并在 `openebs-backup` 上使用两个 `1Gi` ReadWriteOnce 卷。
- 两个互不相同且非空的部署输入：`admin_password` 用于管理员角色，`user_password` 用于普通成员。模板不提供默认凭据。
- 一个支持 WebSocket 升级的公网 HTTPS 主机名，用于信令与屏幕串流；每个客户端浏览器还需要能够通过出站 UDP 访问集群分配的 `webrtc-udp` NodePort。
- 一个支持 WebRTC 且能够访问生成公网 URL 的浏览器。HTTP 流量通过带 TLS 终止的 Ingress；媒体流通过 UDP 直接连接 Service NodePort。
- 一次性 `network` Job 需要读取和修改应用 Service 与 StatefulSet，并在安装过程中删除一次应用 Pod。模板会创建所需的 ServiceAccount、Role 和 RoleBinding。
- 不需要外部数据库、Redis、消息队列、对象存储 Bucket 或 LLM 供应商。应用将 Firefox 配置和共享内存保存在两个持久化卷上。

### 部署依赖

- [Neko 官方网站](https://neko.m1k1o.net/) — 产品概览、支持的浏览器、使用场景与社区链接。
- [Neko 快速开始](https://neko.m1k1o.net/docs/v3/quick-start) — 服务器配置建议、Docker 安装与首次连接指南。
- [Neko Docker 镜像](https://neko.m1k1o.net/docs/v3/installation/docker-images) — Firefox 镜像变体、共享内存说明与镜像 flavor。
- [Neko 配置参考](https://neko.m1k1o.net/docs/v3/configuration) — 桌面、采集、会话与成员相关环境变量。
- [Neko 身份认证](https://neko.m1k1o.net/docs/v3/configuration/authentication) — 成员配置、控制权限以及密码或文件型成员提供者。
- [Neko WebRTC 配置](https://neko.m1k1o.net/docs/v3/configuration/webrtc) — ICE Lite、ICE Trickle、ICE 服务器与 NAT 地址映射设置。
- [Neko 反向代理设置](https://neko.m1k1o.net/docs/v3/reverse-proxy-setup) — Neko 部署的 WebSocket 与 HTTP 代理指南。
- [Neko GitHub 仓库](https://github.com/m1k1o/neko) — 源代码、示例、Issue 与发布历史。
- [Neko v3.2.0 发布页](https://github.com/m1k1o/neko/releases/tag/v3.2.0) — 与模板固定 Firefox 镜像对应的发布版本。
- [GHCR 上的 Firefox 镜像](https://github.com/m1k1o/neko/pkgs/container/neko%2Ffirefox) — StatefulSet 使用的已发布容器镜像包。
- [Neko 许可证](https://github.com/m1k1o/neko/blob/master/LICENSE) — Apache License 2.0。

## 实现细节

**架构组件：**

- **Template CR（`Template/neko`）**：声明 `Neko` 标题、官方网站 `https://neko.m1k1o.net/`、GitHub 仓库、中英文描述、Logo、官网截图、中英文 README 链接、`tool` 分类、生成的 `app_name` 与 `app_host` 默认值，以及必填输入 `admin_password` 和 `user_password`。
- **RBAC 资源（`${{ defaults.app_name }}`）**：创建 ServiceAccount、Role 与 RoleBinding，允许一次性网络 Job 仅对应用 Service 和 StatefulSet 执行 `get` 与 `patch`，并仅删除 Pod `${{ defaults.app_name }}-0`。
- **应用 ConfigMap（`${{ defaults.app_name }}`）**：保存 `neko-start.sh` 启动脚本和 Firefox `policies.json`。启动脚本通过 `getent ahostsv4` 解析 `NEKO_PUBLIC_HOST`，去重后导出为 `NEKO_WEBRTC_NAT1TO1`，再执行 `/usr/bin/supervisord -c /etc/neko/supervisord.conf`。Firefox 策略禁用遥测、Firefox Accounts、Pocket、隐私浏览、安全模式、配置文件导入/刷新、更新检查、密码保存和退出清理，同时保留会话恢复，并配置安装 uBlock Origin 与 SponsorBlock。
- **网络 ConfigMap（`${{ defaults.app_name }}-network`）**：包含 `allocate-port.sh`，该脚本等待 Service 与 StatefulSet 出现，读取集群分配的 UDP NodePort，验证其为 `1-65535` 的数字端口，修改 Service 的 UDP `port`、`targetPort`、`nodePort` 以及 StatefulSet 的 `NEKO_WEBRTC_UDPMUX` 值和容器端口，校验五个字段一致后删除 Pod `${{ defaults.app_name }}-0`，使其以最终端口重新创建。
- **网络 Job（`${{ defaults.app_name }}-network`）**：使用 `bitnamilegacy/kubectl:1.28.9` 的一次性 `batch/v1` Job，以应用 ServiceAccount 运行 `allocate-port.sh`。它设置 `backoffLimit: 3`、`activeDeadlineSeconds: 600` 和 `ttlSecondsAfterFinished: 600`。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，`revisionHistoryLimit: 1`，Launchpad 最小与最大副本注记固定为 `1`，`serviceName` 与生成的 app 名称一致，使用 `RuntimeDefault` seccomp、`fsGroup: 1000`、Pod 身份 `0:0` 以便 supervisord 启动并降权子进程，并设置 30 秒终止宽限期。应用 Pod 关闭 ServiceAccount Token 自动挂载。
- **Neko Firefox 容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/m1k1o/neko/firefox:3.2.0@sha256:415730ef9e3c35d850fdbbb95aa150cb9eda0b9c260c61d1974fb3af39cb71c3`，并设置 `allowPrivilegeEscalation: false`。它通过 supervisord 启动虚拟 X 显示、openbox、PulseAudio、Firefox 与 Neko 服务。它初始监听 TCP `8080` 提供 HTTP/WebSocket 信令，并监听 UDP `59000` 提供 WebRTC 媒体；随后网络 Job 会把 Service 和 Pod 同步为集群分配的 NodePort。
- **持久化卷声明（`vn-devvn-shm`、`vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default`）**：两个 `1Gi` ReadWriteOnce 声明使用 `openebs-backup`，分别挂载到 `/dev/shm` 和 `/home/neko/.mozilla/firefox/profile.default`。声明带有路径注记，便于平台显示挂载用途；它们在 Pod 替换后保留共享内存文件、Firefox 历史、Cookie、偏好和会话状态。
- **应用 Service（`${{ defaults.app_name }}`）**：NodePort Service 暴露 TCP `8080` 用于 HTTP 与 WebSocket 流量，并暴露分配的 UDP NodePort 用于 WebRTC 媒体。`webrtc-udp` 的 `port`、`targetPort` 和 `nodePort` 在 Neko 重建前完成同步。
- **公网 Ingress（`${{ defaults.app_name }}`）**：使用平台证书 Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 TLS 重定向、`32m` 请求体、3600 秒代理读写超时，以及根路径到 Service 端口 `8080` 的 WebSocket 后端协议。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建一个名为 `Neko` 的 `link` App，`displayType: normal`，使用生成的 HTTPS URL，可从 Launchpad、Desktop 或 Canvas 打开。
- **运行时清单**：一个 StatefulSet（单容器）、两个 ConfigMap、两个 `1Gi` PVC、一个 Service、一个 Ingress、一个 Job、一个 ServiceAccount、一个 Role、一个 RoleBinding 和一个 App 入口。模板不创建 Secret、数据库、缓存、初始化容器、CronJob 或对象存储 Bucket。

**配置：**

- **固定镜像与入口**：`ghcr.io/m1k1o/neko/firefox:3.2.0@sha256:415730ef9e3c35d850fdbbb95aa150cb9eda0b9c260c61d1974fb3af39cb71c3`，`imagePullPolicy: IfNotPresent`。容器命令为 `/bin/sh -c "exec /bin/sh /usr/local/bin/neko-start.sh"`；脚本解析 NAT 地址后 exec supervisord。
- **生成名称与 URL**：`app_name` 和 `app_host` 均默认使用 `neko-${{ random(8) }}`。`NEKO_PUBLIC_HOST`、Ingress 规则、App URL 与公网入口均使用 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **必填凭据输入**：`admin_password` 映射到 `NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD`，授予管理员角色；`user_password` 映射到 `NEKO_MEMBER_MULTIUSER_USER_PASSWORD`，授予普通用户角色。两个输入均为必填字符串，没有默认值。它们直接写入 StatefulSet 环境变量，模板不会渲染单独的 Secret 资源。
- **桌面、采集与端口**：`NEKO_DESKTOP_SCREEN=1920x1080@30` 设置虚拟显示尺寸与帧率。HTTP 监听 TCP `8080`；WebRTC 媒体使用由 `NEKO_WEBRTC_UDPMUX` 控制的单个 UDP 端口，初始为 `59000`，随后由网络 Job 修改为分配的 UDP NodePort。验证部署分配了 `30245`，日志记录 `udpmux=30245`、`tcpmux=0` 与 `icelite=true`。
- **NAT 映射与 ICE**：`NEKO_WEBRTC_ICELITE=1` 启用 ICE Lite。启动脚本把 `NEKO_PUBLIC_HOST` 解析为全部 IPv4 地址，并导出为去重、逗号分隔的 `NEKO_WEBRTC_NAT1TO1` 值。线上日志显示生成主机解析为五个 IPv4 地址，Neko 为 WebRTC 广播全部五个地址。Neko 不暴露 TCP mux 端口（`tcpmux=0`），因此媒体依赖客户端到分配 NodePort 的 UDP 连通性。
- **公网路由**：Ingress 将 HTTPS 根路径 `/` 转发到 NodePort Service，再转至 Pod 内 TCP `8080`。WebSocket 信令复用同一 HTTPS 主机。网络 Job 直接在集群上暴露 UDP NodePort 供 WebRTC ICE 流量使用。未认证的 `GET /health` 返回 HTTP `200` 和响应体 `true`；匿名 `GET /api/whoami` 返回 HTTP `401` 与 `{"code":401,"message":"Unauthorized"}`。
- **健康探针**：启动、就绪与存活探针均调用 `http` 端口上的 `GET /health`。启动探针每 5 秒执行一次，超时 3 秒，失败阈值为 `60`；就绪探针每 10 秒执行一次，超时 3 秒，阈值为 `3`；存活探针每 20 秒执行一次，超时 3 秒，阈值为 `3`。
- **持久化路径**：`vn-devvn-shm` 将 `1Gi` 挂载到 `/dev/shm`；`vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default` 将 `1Gi` 挂载到 `/home/neko/.mozilla/firefox/profile.default`。两者均使用 `ReadWriteOnce` 与 `openebs-backup`。Firefox 配置文件保存 `places.sqlite`、`cookies.sqlite`、`prefs.js`、会话与下载文件；`/dev/shm` 保存浏览器和桌面使用的共享内存段。
- **Firefox 策略配置**：`policies.json` 以只读方式挂载到 `/usr/lib/firefox/distribution/policies.json`。它禁用 Firefox Accounts、遥测、Pocket、隐私浏览、安全模式、配置文件导入与刷新、内置更新与扩展更新、密码管理器提示和默认书签；允许 `Pages` 书签链接指向 IPLeak、YouTube 和 Google；恢复上一次会话；并强制安装 uBlock Origin 与 SponsorBlock，同时阻止其他扩展。
- **运行时安全**：Pod 使用 `RuntimeDefault` seccomp、`fsGroup: 1000` 与 `OnRootMismatch`、`allowPrivilegeEscalation: false`，且不添加 Linux capabilities。Pod 以 UID/GID `0:0` 运行，因为 supervisord 需要以 root 启动 X 显示和 PulseAudio 服务，然后将应用进程降权到 UID/GID `1000`。这会在 dry-run 验证中产生预期内的 PodSecurity restricted 配置警告。
- **RBAC 与一次性网络同步**：网络 Job 挂载 `allocate-port.sh`，并以应用 ServiceAccount 运行。它最多等待 Service 与 StatefulSet 120 秒，验证 UDP NodePort，修改 Service 与 StatefulSet，并删除一次 Pod。Job 完成后，由于 `ttlSecondsAfterFinished`，其 Pod 和 Job 会保留 600 秒。
- **时区与日志**：模板不设置 `TZ` 变量，因此容器日志使用镜像默认时区。Neko 会记录 legacy configuration 提示，并运行由 supervisord 管理的 Xorg、openbox、PulseAudio、Firefox 和 Neko 进程。PulseAudio D-Bus 警告、缺少 `update-desktop-database` 辅助程序、Xorg 用户命名空间警告与 mDNS 发现超时属于验证中观察到的环境告警；未出现 5xx、OOM 事件或致命错误。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Neko Firefox 容器（`${{ defaults.app_name }}`） | 200m | 2 | 102Mi | 1024Mi | 在 `openebs-backup` 上使用两个 `1Gi` ReadWriteOnce 声明，挂载到 `/dev/shm` 与 `/home/neko/.mozilla/firefox/profile.default` |
| `${{ defaults.app_name }}-network` Job 容器（`network`） | 50m | 500m | 12Mi | 128Mi | 无 |

2026-12-20 的资源调优排除了 `500m` CPU 上限（CFS 限流 `98.84%`，采样 CPU 峰值 `0.7016` 核）与 `1` CPU 上限（限流 `21.28%`，平均 `0.7995` 核，峰值 `1.4634` 核）。最终 `2` CPU / `1024Mi` 配置在 240 秒采样中通过：限流 `9/2400`（`0.37%`，最后 60 秒窗口为 `0%`）、当前内存峰值 `646.49MiB`（匿名内存 `524.15MiB`）、零 OOM、零重启和零 Ready 抖动。使用最终模板的全新实例 169.4 秒确认采样记录到 CFS 限流 `26/1691`（`1.54%`，最后 60 秒窗口为 `0.17%`）、当前内存峰值 `647.52MiB`（匿名内存 `524.79MiB`）、最后 60 秒 CPU 峰值采样 `1.3906` 核、零 OOM、零重启和零 Ready 抖动。请求与上限匹配 Sealos 资源阶梯中的 `2` CPU / `1024Mi` 档位组合。

## 为什么在 Sealos 上部署 Neko？

Sealos 提供运行自托管虚拟浏览器所需的计算、持久化存储、公网网络与运维界面：

- **一键部署**：通过一个模板创建 StatefulSet、持久化卷、ConfigMap、网络端口同步 Job、RBAC、Service、TLS Ingress 和 App 入口，无需手动串联 Kubernetes 对象。
- **托管 Kubernetes 基础**：在 Canvas 中查看 Pod、PVC、Job 日志、Service 端口、Ingress、探针与资源使用情况，工作负载直接运行在 Sealos Kubernetes 上。
- **持久化浏览器配置**：将 Firefox 历史、Cookie、偏好、会话和下载内容保存在专用 `1Gi` 卷上，并将 `/dev/shm` 放在另一个卷上，使 Pod 替换后两者都能保留。
- **自动 HTTPS 与 WebSocket 路由**：获得带 WebSocket 代理与长连接超时的托管 TLS 主机名，无需自行维护反向代理。
- **动态 WebRTC UDP 暴露**：在提供媒体流量前，自动将集群分配的 NodePort 同步到 Service、`NEKO_WEBRTC_UDPMUX` 与容器端口。
- **按量付费资源**：从经过验证的 `200m`/`102Mi` 请求与 `2`/`1024Mi` 上限配置起步，在 Canvas 中观察限流与内存，并按真实浏览负载调整。
- **Canvas、AI 对话框与资源卡片**：通过 Sealos 桌面工作区可视化操作应用、检查日志与拓扑，并调整资源或存储。
- **自托管控制权**：在你掌控的基础设施上运行 Apache-2.0 许可的 Neko，使用自己的密码、网络边界与持久化配置数据。

## 部署指南

1. 打开 [Neko 模板](https://sealos.io/products/app-store/neko) 并点击 **Deploy Now**。
2. 为必填输入 `admin_password` 和 `user_password` 设置两个不同且强度足够的密码。保留生成的 `app_name` 与 `app_host`（也可自定义），然后提交部署。
3. 拉取 Firefox 镜像、绑定两个 PVC、网络 Job 同步 UDP NodePort，以及 StatefulSet Pod 就绪后，典型部署会在 2-3 分钟内完成。打开 Canvas，检查 StatefulSet、Pod、ConfigMap、PVC、Service、Ingress、`network` Job 与 App 入口。
4. 等待 `<app-name>-0` 显示 `1/1 Running` 且重启次数为零、两个应用 PVC 均为 `Bound`、`<app-name>-network` 为 `Complete`。确认动态端口同步和公网健康端点：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap,job | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-network --tail=20
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos 域名>/health
```

网络 Job 输出 `Neko WebRTC UDP NodePort: <port>`，Service 中 `webrtc-udp` 列出相同 UDP 端口，`/health` 返回 HTTP `200` 与响应体 `true`。

5. 在支持 WebRTC 的浏览器中打开 `https://<app-host>.<Sealos 域名>/`。输入显示名称和 `admin_password`，点击 **CONNECT**，等待 `1920x1080` 远程桌面视频出现。
6. 点击 **Request Controls** 获取鼠标与键盘控制权，然后通过远程 Firefox 地址栏打开网站，确认视频、指针、键盘和滚动正常响应。登出后使用普通用户密码重新连接，确认非管理员角色。

## 登录与访问

Neko 根据输入的密码决定角色；显示名称是可见标签，无需唯一，也无需预先注册。模板不存在用户数据库、注册流程或默认账号，因为两个密码输入在部署时均为必填。

1. **打开公网 URL**：访问 `https://<app-host>.<Sealos 域名>/`。初始表单显示 `PLEASE LOG IN`、`Enter your display name` 与 `Password` 输入框，以及 `CONNECT` 按钮。
2. **管理员登录**：输入任意显示名称（例如 `admin`）和部署值 `admin_password`，点击 `CONNECT`。连接后侧栏会显示 `You are logged in as an admin`，控制栏提供房间与控制锁定操作。
3. **普通成员登录**：在 Settings 中登出，然后输入显示名称和部署值 `user_password`。普通成员可以连接、观看串流，并点击 `Request Controls` 从其他成员手中取得鼠标与键盘控制权。
4. **取得控制权**：点击 `Request Controls`。按钮会变为 `Release Controls`，并出现 `You took the controls` 提示，确认控制权已取得。点击 `Release Controls` 将控制权归还房间。
5. **凭据来源与轮换**：密码仅来自 `admin_password` 与 `user_password` 部署输入，分别映射到 `NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD` 和 `NEKO_MEMBER_MULTIUSER_USER_PASSWORD`。如需更换密码，应更新部署输入并在保留相同 PVC 的情况下滚动 StatefulSet；界面不提供密码重置或邮件找回流程。
6. **Pod 替换后的会话恢复**：Neko 将会话保存在内存中。Pod 被替换或重启后，现有客户端会收到带 `connection shutdown` 或 `session not found` 的 `Disconnected` 对话框；关闭提示后重新输入显示名称与密码，持久化的 Firefox 配置文件会恢复之前打开的标签页。

## 使用 Neko

### 远程 Firefox 与 WebRTC 串流

点击 `CONNECT` 后，Neko 客户端显示虚拟桌面串流。线上验证测得 `video.readyState=4`、分辨率 `1920x1080` 且正在播放。服务端通过 `ximagesrc` 采集 X 显示，并以镜像默认采集管线使用 VP8 编码 `1920x1080@30` 视频。点击视频区域可聚焦远程指针；持有控制权时，鼠标点击、滚轮滚动、键盘输入和 Firefox 地址栏（`Ctrl+L`）均可通过 WebRTC 数据通道工作。

### 控制权、房间锁定与角色

管理员可以看到 `Lock Controls` 和 `Lock Room` 操作，并请求或释放控制权。普通成员看到 `Controls Unlocked` 与 `Room Unlocked` 状态提示，并在房间允许时申请控制权。只有持有控制权的成员会向 Firefox 发送指针和键盘输入；其他已连接成员观看串流并使用聊天与侧栏界面。交接给其他参与者时使用 `Release Controls`，在 Settings 中使用 `LOG OUT` 结束会话。

### NAT 解析与动态 UDP NodePort

`neko-start.sh` 包装脚本在容器启动时把 `NEKO_PUBLIC_HOST` 解析为 IPv4 地址，并导出为 `NEKO_WEBRTC_NAT1TO1`。这样可以避免 WebRTC 引擎因地址重写映射中出现主机名而报错，并广播全部集群公网 IPv4。`network` Job 从 Service 读取集群分配的 UDP NodePort，把 Service 和 StatefulSet 都修改为该端口，然后删除初始 Pod，使新 Pod 以 `NEKO_WEBRTC_UDPMUX=<port>` 和匹配的容器端口启动。线上验证中分配端口在不同部署间发生变化（`49116`、`49775` 与 `30245`），最终 Job 日志与 Service、Pod 配置保持一致。

### 配置文件、共享内存与 Pod 替换

Firefox 配置位于 `vn-homevn-nekovn-mozillavn-firefoxvn-profilevn-default` 卷的 `/home/neko/.mozilla/firefox/profile.default`；共享内存位于 `vn-devvn-shm` 卷的 `/dev/shm`。验证时先在两个卷中写入标记文件，并记录 `places.sqlite` 的 inode、修改时间与大小，然后删除 `<app-name>-0`；StatefulSet 创建新 Pod 后，所有值保持不变，WebRTC 客户端重新登录后恢复串流，Firefox 也从上次会话重新打开了 `https://www.iana.org/domains/root`。

## 存储与持久化

模板在 `openebs-backup` 上为每个部署创建两个 `1Gi` ReadWriteOnce 声明，总计 `2Gi`。Firefox 配置文件卷保存浏览历史、Cookie、偏好、扩展数据、下载内容与当前会话；`/dev/shm` 卷保存 Xorg、Firefox 与媒体工具使用的共享内存文件。Pod 替换会保留两个卷及其内容。

活跃 Neko 会话、控制权归属与运行中的浏览器进程状态保存在内存中，Pod 重启时会重置。持久化配置数据会在重启后保留；删除应用 Instance、StatefulSet PVC 或命名空间会移除已保存的配置与共享内存数据。备份时应同时备份两个卷，以获得一致的浏览器状态副本。模板不创建数据库、Redis 或对象存储 Bucket。

## 扩缩容

此模板仅支持一个 StatefulSet 副本。`spec.replicas`、`deploy.cloud.sealos.io/minReplicas` 与 `deploy.cloud.sealos.io/maxReplicas` 均固定为 `1`，原因是 Neko 将房间会话与控制权保存在内存中，每个 Pod 使用独立的 ReadWriteOnce Firefox 配置卷与 `/dev/shm` 卷，且部署后运行的网络 Job 只同步一个 Service 端口对与一个 StatefulSet。不要将 StatefulSet 扩容到超过一个副本；需要独立房间、配置文件或容量边界时，请部署另一个 Neko 应用实例。

可通过 Canvas 资源卡片或修改 StatefulSet 资源并滚动 Pod 来纵向扩容。经验证的最小配置为：Neko 请求 `200m` CPU / `102Mi` 内存、上限 `2` CPU / `1024Mi` 内存；网络 Job 请求 `50m` / `12Mi`、上限 `500m` / `128Mi`。调优时应保持请求与上限使用匹配的 Sealos 资源阶梯组合，每次只调整一个资源维度，并重复执行登录、WebRTC 连接、页面导航、Pod 替换和 60 秒稳定性采样。更复杂的网站、更长的会话或更高的 `NEKO_DESKTOP_SCREEN` 帧率需要更多 CPU 与内存；上游快速开始建议 `1280x720@30` 使用 `4` 核与 `3GB` 内存，更高性能配置使用 `6-8` 核与 `4GB` 内存。

两个 PVC 起始容量均为 `1Gi`。如需扩容存储，应按照 `openebs-backup` 存储类支持的方式扩展两个声明，或使用更大的声明模板重新创建应用并迁移配置文件数据。调整容量或迁移前先备份配置文件卷；应避免写满 `/dev/shm` 或配置文件卷，因为任一存储耗尽都会影响浏览器稳定性。

## 故障排查

### WebRTC 视频断开、保持黑屏或显示 `connection shutdown`

媒体流使用 UDP 连接集群分配的 `webrtc-udp` NodePort，信令则通过 HTTPS Ingress 使用 TCP/WebSocket。确认 Job 已同步 Service 与 Pod，Pod 以相同的 `NEKO_WEBRTC_UDPMUX` 启动，且客户端可以向该端口发送出站 UDP。

```bash
kubectl -n <namespace> get svc <app-name> -o jsonpath='{.spec.ports}'
kubectl -n <namespace> logs job/<app-name>-network --tail=20
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300 | grep -E 'webrtc starting|nat1to1|udpmux|neko ready'
```

日志应显示 `udpmux=<port>`、由字面 IP 组成的 `nat1to1` 列表以及 `neko ready`。由于模板设置 `NEKO_WEBRTC_ICELITE=1` 且未暴露 TCP mux 端口（`tcpmux=0`），阻止高位 UDP 端口的客户端网络会无法建立媒体连接。请允许出站 UDP 访问 Service NodePort，或部署在具备 UDP 可达性的网络中。

### 登录失败、显示 `session not found` 或无法申请控制权

密码来自 `admin_password` 与 `user_password`；两个输入均为必填且没有默认值。登录异常时检查 Pod 环境变量，并确保两个值互不相同。Pod 替换会清空内存会话，因此已连接的客户端会收到 `connection shutdown` 或 `session not found`；点击 `OK`，重新输入显示名称与密码，然后点击 `CONNECT`。

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD")].value}'
kubectl -n <namespace> describe pod <app-name>-0
```

如果控制按钮不可用，请确认顶部栏中的房间与控制权均已解锁，并点击 `Request Controls`。管理员可以为所有用户锁定控制权或房间；普通成员申请控制权前需要先释放或解锁。若需要修改遗忘的密码，请在保留相同 `app_name` 与 PVC 的情况下重新部署或更新输入并滚动 StatefulSet。

### Pod 出现 OOMKilled、重启，或高负载下视频卡顿

已验证的 `2` CPU / `1024Mi` 内存上限能够承载线上 WebRTC 串流与多网站导航，但复杂页面、大量打开的标签页、长会话或更高采集分辨率会增加 CPU 编码与 Firefox 内存占用。检查事件、资源使用和日志，确认是否存在 OOMKilled、就绪失败或高 CFS 限流。

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --previous --tail=300
```

在 Sealos 资源阶梯的下一档同时提高 CPU 与内存，然后重复登录、WebRTC 串流、多页面导航和 60 秒稳定性采样。若需降低编码负载，可降低 `NEKO_DESKTOP_SCREEN` 配置的帧率或分辨率。需要多个隔离房间时，应部署另一个模板实例，而不是增加副本数。

### Pod 启动时崩溃循环，或网络 Job 超时

启动时 `neko-start.sh` 必须把 `NEKO_PUBLIC_HOST` 解析为至少一个 IPv4 地址，否则会以 `Unable to resolve` 退出。Neko v3.2.0 的 `NEKO_WEBRTC_NAT1TO1` 同样要求字面 IP 地址，在该变量中填写主机名会触发 `invalid address rewrite mapping` 错误。请在 Pod 内检查 DNS 解析，并确认 `NEKO_PUBLIC_HOST` 与 Ingress 主机一致。

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> get job,pod | grep <app-name>-network
```

`network` Job 最多等待 Service 与 StatefulSet 120 秒，然后验证 UDP NodePort 位于 `1-65535`。如果 Job 日志出现 RBAC 错误或无法修改资源，请确认 `<app-name>` ServiceAccount、Role 与 RoleBinding 存在，且 Job 使用 `serviceAccountName: <app-name>`。修复原因后重新运行 Job 或重新部署模板。

### 重启后 Firefox 配置或会话变化消失

确认两个 PVC 均为 `Bound`，且 Pod 从预期声明挂载 `/home/neko/.mozilla/firefox/profile.default` 与 `/dev/shm`。即使模板策略关闭了退出清理，删除 StatefulSet PVC 或应用 Instance 仍会移除持久化 Firefox 配置。

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> get pod <app-name>-0 \
  -o jsonpath='{range .spec.volumes[*]}{.name}{"\n"}{end}'
```

如果配置文件写入失败，请确认 Pod 已 Ready、卷未写满，且 Pod 安全上下文仍保留 `fsGroup: 1000`。轮换密码、调整资源或重建 Pod 时应保留两个卷；仅在确定要清除浏览器配置与共享内存数据时才删除它们。

### 部署时出现 PodSecurity 或 Ingress API 警告

服务端 dry-run 会报告 restricted PodSecurity 警告，因为 Neko 的 supervisord 以 UID `0:0` 运行 Pod 来启动 Xorg 与 PulseAudio，随后再将服务降权到 UID/GID `1000`；同时平台 Ingress 定义会产生 Ingress deprecated-API 警告。两者均为预期告警；模板没有 dry-run 失败项，并且在 Sealos 上实际部署后 Pod 就绪、公网端点健康。更新模板时请保留 `allowPrivilegeEscalation: false`、`RuntimeDefault` seccomp 与最小 RBAC 规则。

### 获取帮助

- [Neko 故障排查](https://neko.m1k1o.net/docs/v3/troubleshooting)
- [Neko 常见问题](https://neko.m1k1o.net/docs/v3/faq)
- [Neko WebRTC 配置](https://neko.m1k1o.net/docs/v3/configuration/webrtc)
- [Neko 身份认证](https://neko.m1k1o.net/docs/v3/configuration/authentication)
- [Neko GitHub Issue](https://github.com/m1k1o/neko/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Neko 采用 [Apache License 2.0](https://github.com/m1k1o/neko/blob/master/LICENSE) 许可。此 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
