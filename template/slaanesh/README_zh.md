# 在 Sealos 上部署和托管 Slaanesh

Slaanesh 是一款可自托管的游戏记录与追踪应用，支持管理已玩游戏、正在游玩、待玩清单、心愿单、评分与 CSV 备份，使用 SQLite 存储并支持可选的 IGDB 元数据检索。本 Sealos 模板以单副本 StatefulSet 运行固定摘要的 `ghcr.io/h-quer/slaanesh` 镜像，在 `/usr/src/app/data` 挂载 `1Gi` ReadWriteOnce 卷并通过 HTTPS 对外发布，无需外部数据库。

![Slaanesh 控制台界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/slaanesh/website-screenshot.webp)

## 关于 Slaanesh 托管

Slaanesh 用轻量的单用户 Web 应用替代电子表格和第三方记录平台，内置 WAL 模式 SQLite（`better-sqlite3`）与本地封面目录。用户可在 **Overview**、**Playing**、**Played**、**Backlog** 与 **Wishlist** 视图间整理游戏，按年份和平台统计进度，并随时通过 CSV 导入导出备份。

本模板固定 `ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13`（Node 22 Express + React 19），并将 `/usr/src/app/data` 挂载到 `openebs-backup` 上的 `1Gi` ReadWriteOnce PVC。可选的 `igdb_client_id` 与 `igdb_client_secret` 输入项用于注入 Twitch/IGDB API 凭据以拉取元数据与封面；留空时应用仍可正常启动并展示完整仪表盘，顶部仅提示未配置 IGDB 凭据。

2026-12-24 在 Sealos 命名空间 `ns-pt2kqczm` 的线上验证确认了干净启动日志（`Server running on http://localhost:3000`）、`/` 返回 HTTP `200`、浏览器端 **Overview**、**Playing**、**Played**、**Backlog**、**Wishlist**、**Import**、**Export**、**Settings** 与 **About** 渲染正常，且在调优后的 `2` CPU / `128Mi` 规格下零 CFS 节流（`48.5MiB` 内存、零 OOM、零重启）。

## 常见使用场景

- **个人游戏清单管理**：追踪正在游玩、已通关、待玩和心愿单中的游戏。
- **通关与评分统计**：按年份、平台、完成状态和评分查看游戏库统计图表。
- **可移植的 CSV 本地档案**：数据保存在本地 SQLite 中，支持一键 CSV 导入导出。
- **IGDB 自动刮削**：配置专用 Twitch/IGDB API 凭据即可自动获取简介、类型、发售日期和封面。

## Slaanesh 托管依赖

- 支持单副本 StatefulSet、`openebs-backup` 上 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service 与一个 TLS Ingress 的 Sealos 命名空间。
- 如需自动检索 IGDB 游戏元数据与封面，需要可选的 Twitch/IGDB API 凭据（`IGDB_CLIENT_ID` 与 `IGDB_CLIENT_SECRET`），可参考 [IGDB API 创建指引](https://api-docs.igdb.com/#account-creation)。
- 现代桌面或移动浏览器。

### 部署依赖

- [Slaanesh GitHub 仓库](https://github.com/h-quer/Slaanesh) — 源码、Docker Compose 说明、截图与 Issue。
- [官方 docker-compose.yml](https://github.com/h-quer/Slaanesh/blob/main/docker-compose.yml) — 上游端口（`3000`）、环境变量与 `/usr/src/app/data` 卷契约。
- [IGDB API 文档](https://api-docs.igdb.com/#account-creation) — 可选 `IGDB_CLIENT_ID` 与 `IGDB_CLIENT_SECRET` 的申请指引。
- [GPL-3.0 许可证](https://github.com/h-quer/Slaanesh/blob/main/LICENSE) — 上游开源许可证。
- [Sealos 文档](https://sealos.io/docs) — 应用商店、Canvas、Kubernetes、存储与网络指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/slaanesh`）**：声明标题、仓库地址、作者 `h-quer`、中英文描述与 README 链接、`512x512` PNG 图标、仪表盘截图、`game` 和 `tool` 分类、生成的 `app_name`/`app_host`，以及可选 `igdb_client_id`、`igdb_client_secret` 输入项。
- **StatefulSet（`${{ defaults.app_name }}`）**：固定单副本（`minReplicas: "1"`、`maxReplicas: "1"`、`revisionHistoryLimit: 1`），设置 `automountServiceAccountToken: false`、`fsGroup: 1000` 与 `fsGroupChangePolicy: OnRootMismatch`。
- **应用容器（`${{ defaults.app_name }}`）**：运行 `ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13`，监听 `3000` 端口并提供 React SPA 与 Express REST API。
- **持久化卷（`vn-usrvn-srcvn-appvn-data`）**：在 `openebs-backup` 上请求 `1Gi` ReadWriteOnce PVC，挂载至 `/usr/src/app/data`，保存 `slaanesh.db`（SQLite WAL）与 `covers/` 封面目录。
- **ClusterIP Service 与 TLS Ingress（`${{ defaults.app_name }}`）**：将 Service `80` 端口映射至容器 `3000` 端口，并通过受管 TLS 证书发布 `https://<app-host>.<Sealos 域名>`（`32m` 请求体上限）。

**配置：**

- **镜像与标签**：`ghcr.io/h-quer/slaanesh@sha256:3e54d6021282316e6574a503c74a32830160d647518f4536d5abda82aabccb13`（修订号 `c5f13cd1a5f78cdde17b446f66668b5fe0a468bc`），设置 `imagePullPolicy: IfNotPresent`。
- **端口与路由**：容器端口 `3000` 映射至 Service `80` 与 TLS Ingress `/`。HTTP `GET /` 返回 `200`；前端路由走 SPA 回退。
- **可选输入项**：`igdb_client_id`（`IGDB_CLIENT_ID`，默认 `''`）与 `igdb_client_secret`（`IGDB_CLIENT_SECRET`，默认 `''`）。留空即可启动，填写后启用元数据搜索。
- **环境变量**：`NODE_ENV=production` 与 `PORT=3000`。
- **持久化与健康探针**：`/usr/src/app/data`（`1Gi` ReadWriteOnce）保存 `slaanesh.db` 与 `covers/`。启动、就绪与存活探针请求 `http` 端口（`3000`）上的 `GET /`。
- **首次启动行为**：在空 `/usr/src/app/data` 卷首次启动时，Slaanesh 会以 WAL 模式初始化 `slaanesh.db` 并创建 `/usr/src/app/data/covers`。缺少 IGDB 凭据仅显示提示横幅，不会阻止启动。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | --- |
| Slaanesh 主容器（`${{ defaults.app_name }}`） | 200m | 2 | 12Mi | 128Mi | `/usr/src/app/data` 的 `1Gi` ReadWriteOnce |

2026-12-24 在 `ns-pt2kqczm` 的线上调优显示，`200m / 256Mi` 节流 `60/84`（`71.4%`），`500m / 128Mi` 节流 `14/66`（`21.2%`），`1 / 128Mi` 节流 `9/40`（`22.5%`）。升至 `2` CPU / `128Mi` 内存（请求 `200m / 12Mi`）后记录到 `0/32` 节流周期、`48.5MiB` 内存占用、零 OOM、零重启。

## 为什么在 Sealos 上部署 Slaanesh？

- **一键部署**：通过单个模板创建 StatefulSet、`1Gi` 持久化卷、Service 与 HTTPS Ingress。
- **Kubernetes 基础能力**：在 Canvas 或 `kubectl` 中查看 Pod、PVC、日志与事件。
- **按量使用资源**：采用实测的 `2` CPU / `128Mi` 规格（请求 `200m / 12Mi`）。
- **持久化存储**：SQLite 数据库与封面图片在 Pod 重建后完整保留。
- **公网 HTTPS**：由 Sealos Ingress 自动完成 TLS 证书管理。
- **Canvas 运维**：直观更新 `IGDB_CLIENT_ID` 与 `IGDB_CLIENT_SECRET` 或重启实例。
- **Sealos AI 对话**：使用内置助手排查日志、事件与存储状态。
- **资源卡片**：在控制台按需调整 CPU、内存与卷容量。

## 部署指南

1. 打开 [Slaanesh 模板](https://sealos.io/products/app-store/slaanesh) 并点击 **Deploy Now**。
2. 保留或自定义 `app_name` 与 `app_host`。可按需填写 `igdb_client_id` 与 `igdb_client_secret` 启用 IGDB 搜索，也可留空后在 Canvas 补充。部署通常在 2-3 分钟内完成。
3. 打开 Canvas，确认 StatefulSet 为 `1/1 Ready`、`vn-usrvn-srcvn-appvn-data-<app-name>-0` 为 `Bound`，Pod 重启次数为 0。
4. 验证公网地址返回 HTTP `200`：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "https://<app-host>.<Sealos 域名>/"
```

5. 在浏览器打开 `https://<app-host>.<Sealos 域名>/` 即可访问 **Overview**、**Playing**、**Played**、**Backlog**、**Wishlist**，或导入 CSV 档案。
6. 验证完成后删除测试 Instance 与保留的 PVC。

## 访问与认证

Slaanesh 内置无登录体系，不提供注册表单、默认管理员账号或密码找回流程。打开 `https://<app-host>.<Sealos 域名>/` 即可直接进入应用。如需在共享网络中保护个人记录，请在前端叠加外部认证代理或访问控制。

## 使用 Slaanesh

- **Overview**：查看游戏总数、通关次数、平台分布与按年份汇总图表。
- **分类视图**：在 **Playing**、**Played**、**Backlog** 与 **Wishlist** 间切换。
- **IGDB 搜索与封面**：配置 `IGDB_CLIENT_ID` 与 `IGDB_CLIENT_SECRET` 后，点击 **Indulge** 搜索并添加游戏。
- **CSV 导入与导出**：点击顶部 **Import** 与 **Export** 在卷外定期备份数据。

## 扩缩容

Slaanesh 固定为单副本（`replicas: 1`、`minReplicas: "1"`、`maxReplicas: "1"`）。由于应用在 `1Gi` `ReadWriteOnce` 卷上运行本地 SQLite（WAL 模式），多副本无法安全共享数据库文件。

请在 Canvas 中通过 StatefulSet 资源卡片纵向扩缩容。当前实测基线为请求 `200m / 12Mi`、上限 `2` CPU / `128Mi`。导入大型游戏库或缓存大量封面时，建议将内存调整至 `256Mi` 并在 Canvas 中扩容 `vn-usrvn-srcvn-appvn-data` PVC。

## 故障排查

### 顶部显示 "IGDB API credentials missing"

**现象：** 页面顶部显示 `Warning: IGDB API credentials missing. Indulgence is restricted.`

**原因与处理：** Slaanesh 检索游戏元数据需要 Twitch/IGDB 凭据。请按 [IGDB 文档](https://api-docs.igdb.com/#account-creation) 创建专用 Twitch 应用，将 `IGDB_CLIENT_ID` 与 `IGDB_CLIENT_SECRET` 写入 Canvas 环境变量并重启 Pod。

### SQLite 权限报错或数据库损坏提示

**现象：** 启动日志提示 `/usr/src/app/data/slaanesh.db` 只读或无写入权限。

**原因与处理：** 确认 PVC 处于 `Bound` 状态且 StatefulSet Pod 已设置 `fsGroup: 1000`。若数据库因异常关机损坏，可通过最近一次 CSV 导出恢复记录。

上游缺陷反馈请提交至 [h-quer/Slaanesh Issues](https://github.com/h-quer/Slaanesh/issues)。平台问题请参阅 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Slaanesh 采用 [GPL-3.0](https://github.com/h-quer/Slaanesh/blob/main/LICENSE) 许可证。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证。
