# 在 Sealos 上部署和托管 Who Contacts

Who Contacts 是一款无状态 CardDAV（`vCard` v3 与 v4）网页客户端，用于浏览、编辑、导入和导出托管在 Radicale、Baikal、Nextcloud 等 CardDAV 服务上的联系人。本 Sealos 模板以单副本无状态 Deployment 运行固定摘要的 `ghcr.io/h-quer/who_contacts` 镜像，通过 HTTPS 对外暴露，无需数据库或持久化卷。

![Who Contacts 界面截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/who-contacts/website-screenshot.webp)

## 关于 Who Contacts 托管

Who Contacts 填补了现代浏览器端 CardDAV 客户端的空白。相比成熟的 CalDAV 网页工具，许多自托管用户仍依赖手机或桌面软件管理联系人。Who Contacts 以无状态 Express + React 代理形式运行，使用内存随机 AES-256-GCM 密钥加密会话凭据，并将 vCard 请求直接转发至目标 CardDAV 服务器。

本模板固定 `ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20`（Node 20），通过 ClusterIP Service 与 Sealos TLS Ingress 暴露 `3000` 端口。可选的 `carddav_url` 输入项用于在登录弹窗中预填 CardDAV 服务器地址。应用完全无状态，不需要 PVC 或外部数据库。

2026-12-24 在 Sealos 命名空间 `ns-pt2kqczm` 的线上验证确认了干净启动（`Server running on http://localhost:3000`）、`/` 返回 HTTP `200`、浏览器正常渲染主界面与 **Sign In** 登录弹窗，以及在调优后的 `2` CPU / `128Mi` 规格下零 CFS 节流（`37.7MiB` 内存、零 OOM、零重启）。由于本次验证未提供外部 CardDAV 账号，未测试登录后的联系人同步。

## 常见使用场景

- **Radicale 或 Baikal 网页端**：无需安装桌面软件即可在浏览器查看和编辑 CardDAV 地址簿。
- **vCard 批量导入导出**：直接在网页导入 `.vcf` 文件或导出备份。
- **无状态多服务入口**：团队成员可连接各自 CardDAV 地址，服务端零持久化留存联系人数据。
- **CalDAV 互补组件**：与 AgenDAV、Nextcloud 或 Baikal 配合构成完整网页端个人信息管理。

## Who Contacts 托管依赖

- 支持单副本 Deployment、一个 ClusterIP Service 与一个 TLS Ingress 的 Sealos 命名空间。
- 集群出网可访问的外部 CardDAV 服务器（Radicale、Baikal、Nextcloud 或 iCloud CardDAV）及有效账号密码。
- 现代桌面或移动浏览器。

### 部署依赖

- [Who Contacts GitHub 仓库](https://github.com/h-quer/Who_Contacts) — 源码、截图、CardDAV 兼容性说明与 Issue。
- [官方 docker-compose.yml](https://github.com/h-quer/Who_Contacts/blob/main/docker-compose.yml) — 上游端口（`3000`）、`CARDDAV_URL`、`COLOR_SCHEME` 与无状态契约。
- [GPL-3.0 许可证](https://github.com/h-quer/Who_Contacts/blob/main/LICENSE) — 上游开源许可证。
- [Sealos 文档](https://sealos.io/docs) — 应用商店、Canvas、Kubernetes、存储与网络指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/who-contacts`）**：声明标题、仓库地址、作者 `h-quer`、中英文描述与 README 链接、`512x512` PNG 图标、界面截图、`tool` 分类、生成的 `app_name`/`app_host`，以及可选 `carddav_url` 输入项。
- **Deployment（`${{ defaults.app_name }}`）**：单副本无状态部署（`minReplicas: "1"`、`maxReplicas: "1"`、`revisionHistoryLimit: 1`、`automountServiceAccountToken: false`）。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20`，监听 `3000` 端口。
- **ClusterIP Service 与 TLS Ingress（`${{ defaults.app_name }}`）**：将 Service `80` 端口映射至容器 `3000` 端口，通过受管 TLS 发布 `https://<app-host>.<Sealos 域名>`（`32m` 请求体上限）。
- **应用入口（`${{ defaults.app_name }}`）**：从 Sealos 桌面直接打开 `https://<app-host>.<Sealos 域名>`。

**配置：**

- **镜像与标签**：`ghcr.io/h-quer/who_contacts@sha256:ecf78b3f8146772c08edb8d0fcb34b42f0473874cf27025522d1c9cb3f661c20`，设置 `imagePullPolicy: IfNotPresent`。
- **端口与路由**：容器端口 `3000` 映射至 Service `80` 与 TLS Ingress `/`。HTTP `GET /` 返回 `200`。
- **可选输入项**：`carddav_url`（`CARDDAV_URL`，默认 `''`），设定登录流程默认的 CardDAV 服务器地址。
- **环境变量**：`NODE_ENV=production`、`PORT=3000`、`COLOR_SCHEME=system`。
- **持久化与健康探针**：完全无状态（无 PVC）。启动、就绪与存活探针请求 `http` 端口（`3000`）上的 `GET /`。
- **首次启动行为**：进程启动时生成内存随机 AES-256-GCM 密钥用于加密会话 Cookie，并立即可提供网页与登录弹窗。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | --- |
| Who Contacts 主容器（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | 无状态（无 PVC） |

2026-12-24 在 `ns-pt2kqczm` 的线上调优显示，`200m / 256Mi` 节流 `62/110`（`56.4%`）。升至 `2` CPU / `128Mi` 内存（请求 `200m / 12Mi`）后记录到 `0/39` 节流周期、`37.7MiB` 内存占用、零 OOM、零重启。

## 为什么在 Sealos 上部署 Who Contacts？

- **一键部署**：一次点击创建无状态 Deployment、Service、TLS Ingress 与应用入口。
- **Kubernetes 基础能力**：在 Canvas 或 `kubectl` 中原生查看 Pod、Deployment、日志与事件。
- **按量使用资源**：请求 `200m / 12Mi`，使用实测 `2` CPU / `128Mi` 上限。
- **零持久化隐私**：联系人数据始终只保存在外部 CardDAV 服务器中。
- **公网 HTTPS**：由 Sealos 自动管理 TLS 证书，保障凭据输入安全。
- **Canvas 运维**：可视化更新 `CARDDAV_URL` 或重启实例。
- **Sealos AI 对话**：使用内置助手排查日志、事件与连通性。
- **资源卡片**：在控制台直接调整 CPU 与内存上限。

## 部署指南

1. 打开 [Who Contacts 模板](https://sealos.io/products/app-store/who-contacts) 并点击 **Deploy Now**。
2. 保留或自定义 `app_name` 与 `app_host`，按需填写 `carddav_url`（例如 `https://dav.example.com`）。部署通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 Deployment 为 `1/1 Ready` 且重启次数为 0，Ingress 正常运行。
4. 验证公网地址返回 HTTP `200`：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "https://<app-host>.<Sealos 域名>/"
```

5. 打开 `https://<app-host>.<Sealos 域名>/`，输入你的 CardDAV 用户名与密码登录。
6. 验证完成后删除测试 Instance。

## 登录与访问

- **访问入口**：`https://<app-host>.<Sealos 域名>/`。
- **凭据来源**：Who Contacts 不保存本地账号，无默认密码，直接使用目标 CardDAV 服务器的用户名和密码登录。
- **首次登录步骤**：打开页面，填写 CardDAV 用户名和密码（可按需勾选 90 天记住登录），点击 **Sign In**。
- **密码找回**：请在后端 CardDAV 服务（Radicale、Baikal、Nextcloud 等）侧重置密码。重启 Pod 会重新生成内存会话密钥并退出当前浏览器会话。

## 扩缩容

Who Contacts 完全无状态，默认固定为 `1` 副本（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）。由于会话 Cookie 由进程内随机密钥（`crypto.randomBytes(32)`）加密，在无会话粘性的情况下保持单副本可避免跨 Pod 失效。

在 Canvas 的 Deployment 资源卡片上调整 CPU 和内存。当前实测基线为请求 `200m / 12Mi`、上限 `2` CPU / `128Mi`。如需频繁导入导出大型 `.vcf` 文件（Express 上限 `50mb`），建议将内存调整至 `256Mi`。

## 故障排查

### 登录失败或无法连接 CardDAV 服务器

**现象：** 提交凭据后提示认证失败或连接错误。

**原因与处理：** 确认 `CARDDAV_URL` 指向集群可访问的 HTTPS CardDAV 地址，并在上游服务验证账号密码；启用两步验证的服务通常需要使用应用专用密码。

### Pod 重启后需要重新登录

**现象：** 即使勾选了「Remember me (90 days)」，重启后仍要求重新登录。

**原因与处理：** Who Contacts 每次启动都会在内存生成新的 `SESSION_SECRET`。这是无状态设计的预期行为，重新输入 CardDAV 凭据即可登录。

上游问题请提交至 [h-quer/Who_Contacts Issues](https://github.com/h-quer/Who_Contacts/issues)。平台问题请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Who Contacts 采用 [GPL-3.0](https://github.com/h-quer/Who_Contacts/blob/main/LICENSE) 许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
