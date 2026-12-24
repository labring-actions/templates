# 在 Sealos 上部署和托管 OneSearch

OneSearch 是面向本地和网络文件的自托管全文本搜索服务。它从文档、笔记、照片、音频和视频中提取内容与元数据，并通过 Web 界面、REST API 和 CLI 提供搜索。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 OneSearch 1.9.0，提供三块持久卷和 HTTPS 访问入口。

![OneSearch 文档](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/onesearch/website-screenshot.webp)

## 关于托管 OneSearch

OneSearch 在单个容器内组合 FastAPI 后端、React Web 界面、SQLite 元数据数据库和托管的 Meilisearch 索引。Web 界面支持按来源和文件类型筛选、渲染与原始文档预览、定时扫描、用户角色、审计日志以及仅限搜索的 API 令牌。

模板运行官方 `ghcr.io/demigodmode/onesearch:1.9.0` 镜像，使用 UID 和 GID `1000`。三块 1Gi ReadWriteOnce 卷分别保存 `/app/data` 的应用数据库、`/app/meili_data` 的 Meilisearch 索引和 `/data` 的索引源文件。托管的 Meilisearch 数据库使用 `/app/meili_data/ms`，把卷根目录及其 `lost+found` 目录隔离在索引路径之外。

首次访问会进入设置向导并创建管理员账号。来源路径使用容器内视图，因此通过 `kubectl cp`、初始化容器或额外挂载放入 `/data` 的文件在索引后即可搜索。

## 常见使用场景

- **个人知识库**：索引家庭实验室中的 Markdown 笔记、文本文件、PDF 和 Office 文档。
- **NAS 文档搜索**：挂载只读网络共享，在一个界面中搜索文件内容和名称。
- **媒体库编目**：在大型照片、RAW、音频和视频集合中搜索元数据。
- **团队文档门户**：创建成员账号、分配管理员角色并查看审计事件。
- **研究资料归档**：设置定时扫描、保持增量索引更新，并在批量导入后重建索引。
- **API 集成**：为脚本、仪表盘和内部工具签发仅限搜索的令牌。

## OneSearch 托管依赖

模板包含 OneSearch 应用、其托管的 Meilisearch 进程、三块持久卷、Service、HTTPS Ingress 和 Sealos App 入口。SQLite 与 Meilisearch 运行在同一个 Pod 内，因此部署无需外部数据库、缓存或对象存储。

### 部署依赖

- [OneSearch 文档](https://onesearch.readthedocs.io/en/latest/) - 产品概览、用户指南、API 和管理参考
- [OneSearch 安装指南](https://onesearch.readthedocs.io/en/latest/getting-started/installation/) - 前置条件和 Docker 安装步骤
- [OneSearch GitHub 仓库](https://github.com/demigodmode/OneSearch) - 源代码、问题跟踪和版本历史
- [官方 Docker Compose 文件](https://github.com/demigodmode/OneSearch/blob/main/docker-compose.yml) - 服务布局和环境变量参考
- [OneSearch 版本发布](https://github.com/demigodmode/OneSearch/releases) - 已发布版本和更新日志
- [Meilisearch](https://www.meilisearch.com/) - OneSearch 内置的全文本搜索引擎

## 实现细节

**架构组件：**

- **OneSearch StatefulSet**：一个副本，运行 `ghcr.io/demigodmode/onesearch:1.9.0`，容器端口为 `8000`。
- **应用卷**：1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存 SQLite 数据库、来源配置、用户、会话和 API 令牌。
- **索引卷**：1Gi ReadWriteOnce 卷挂载到 `/app/meili_data`，保存托管的 Meilisearch 数据库和转储。
- **来源卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 OneSearch 要索引的文件。
- **Service**：ClusterIP 端口 `80` 转发到 OneSearch HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 `32m` 请求体上限、64k 请求头和代理缓冲，以及 300 秒代理超时。
- **App 入口**：Sealos 桌面中指向公网 HTTPS 地址的快捷方式。

**配置：**

- **镜像**：`ghcr.io/demigodmode/onesearch:1.9.0`
- **容器端口**：`8000`；Service 端口 `80`
- **托管搜索引擎**：`ONESEARCH_MANAGED_MEILI=true` 在容器内启动 Meilisearch。
- **Meilisearch 密钥**：`MEILI_MASTER_KEY` 从 `defaults.meili_master_key` 获取随机 32 位值。
- **索引路径**：`ONESEARCH_MEILI_DB_PATH=/app/meili_data/ms` 把数据库与卷根目录隔离。
- **允许的来源根路径**：`ALLOWED_SOURCE_PATHS=/data` 把来源选择限制在来源卷内。
- **运行身份**：`PUID=1000`、`PGID=1000`，应用文件由上游 `onesearch` 用户持有。
- **调度器**：`SCHEDULER_ENABLED=true`，并设置 `SCHEDULE_TIMEZONE=Asia/Shanghai` 和 `TZ=Asia/Shanghai`。
- **健康检查**：启动、就绪和存活探针调用 `/api/health`。
- **认证**：设置向导创建首位管理员；会话基于 JWT，默认 24 小时后过期。
- **文件限制**：文本文件默认 10MB，PDF 和 Office 文件默认 50MB，图片、EPUB 和漫画默认 100MB。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 临时存储 | 持久存储 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OneSearch | 100m | 1 | 102Mi | 1024Mi | 1Gi / 2Gi | 3 × 1Gi |

线上验证覆盖首次管理员创建、包含 1,502 个文档（含一个 9.4MB 文件）的来源、全文本搜索、文档预览，以及保留会话、来源配置和索引的 Pod 替换。全量重建索引的内存峰值接近 `370Mi`，容器重启次数为零。1 CPU 和 1024Mi 的资源档位面向个人资料库；大型资料库应按上游建议把内存提升到 4GB。

## 为什么在 Sealos 上部署 OneSearch？

- **一键部署**：把 StatefulSet、三块持久卷、Service、Ingress 和 App 入口作为一套应用启动。
- **托管 HTTPS**：为 Web 界面和 API 提供公网 TLS 域名。
- **持久化存储**：在 Pod 替换后继续保留应用数据库、搜索索引和来源文件。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **弹性资源**：随着资料库增长，在 StatefulSet 资源卡中调整 CPU 和内存。
- **按量付费**：只为部署使用的计算和存储资源付费。

## 部署指南

1. 打开 [OneSearch 模板](https://sealos.io/products/app-store/onesearch) 并点击 **Deploy Now**。
2. 保留生成的应用名称和域名，然后确认部署。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，在设置向导中填写用户名和至少 8 位的密码。
5. 打开 **Settings > Sources**，选择 **Add Source**，把根路径设置为 `/data`，并添加 `**/*.md, **/*.pdf, **/*.txt` 等包含规则。
6. 使用下方命令把文件复制到 `/data`，然后对该来源执行 **Reindex**。

```bash
POD=$(kubectl get pod -n <namespace> -l app=<app-name> -o jsonpath='{.items[0].metadata.name}')
kubectl cp ./documents "${POD}:/data/documents"
kubectl exec -n <namespace> "${POD}" -- chown -R 1000:1000 /data/documents
```

## 登录与访问

首次访问公网地址会打开 `/setup`。在那里创建的第一个账号成为管理员；模板不生成默认密码。用户名长度为 3 到 50 个字符，密码至少 8 个字符。设置完成后，登录页面位于 `/login`。

管理员管理来源、用户、代理、索引设置和审计日志。成员可以搜索、预览和下载文档。所有用户搜索同一组文档；1.9.0 版本暂不提供按来源的访问控制。

API 令牌在 Account 页面创建，仅授予搜索权限。会话令牌默认有效 24 小时，并保存在浏览器中。

如果唯一的管理员密码丢失，可在 Pod 内重置：

```bash
kubectl exec -it <pod-name> -n <namespace> -- onesearch-admin reset-password <username>
```

该命令会输出临时密码，并让该用户已有会话失效。用户下次登录时必须设置新密码。

## 添加索引源与搜索

来源是容器内可见的目录。使用本模板时，把来源文件放在 `/data` 下，并使用 `/data/documents` 或 `/data/notes` 等路径。文件必须对 UID `1000` 和 GID `1000` 可读；上方 `kubectl cp` 示例会在复制后应用该所有权。

包含规则接受逗号分隔的 glob，例如 `**/*.md, **/*.pdf`。排除规则可跳过 `**/.git/**` 和 `**/node_modules/**` 等目录。增量重建处理变更和新文件、移除已删除文件，并保留索引的其他部分。全量重建会清空并重建来源索引，适合在修改提取器设置或修复索引后使用。

扫描可手动执行、跟随全局默认值，或使用每个来源的间隔与 cron 表达式。Status 页面显示已索引文件数量和最近的失败记录。

## 扩缩容

OneSearch 以单个 StatefulSet 副本运行，因为 SQLite 和内置 Meilisearch 使用 ReadWriteOnce 卷。多个用户和 API 客户端可以共享该副本。每个独立资料库应运行单独的 OneSearch 实例。

在索引大型文档、扫描网络存储或处理大量并发搜索时，从 StatefulSet 资源卡增加 CPU 或内存。默认 1 CPU 和 1024Mi 内存上限适合个人资料库；大型集合应向上游建议的 4GB 内存靠拢。存储类支持在线扩容时，可通过 Sealos 存储界面扩展三块卷。

水平扩容需要外部共享存储、共享 SQLite 写入端和共享 Meilisearch 集群。本模板定位为垂直扩容的单写入端部署。

## 故障排查

### 首次启动时 Meilisearch 报告未知数据库

新卷的根目录包含 `lost+found`。Meilisearch 把数据路径下的每个目录都视为数据库，因此指向卷根目录会产生未知数据库错误。本模板设置 `ONESEARCH_MEILI_DB_PATH=/app/meili_data/ms`，把索引放在专用子目录中。自定义部署时请保留该环境变量。

### 文件因过大而被跳过

OneSearch 默认把文本文件限制为 10MB、PDF 和 Office 文件限制为 50MB、图片、EPUB 和漫画限制为 100MB。可在 **Settings > Indexing** 中提高对应限制，或设置 `MAX_TEXT_FILE_SIZE_MB` 等变量，然后执行全量重建。Ingress 接受最大 `32m` 的请求体；通过 Web 界面上传更大文件前，请先提高 `proxy-body-size`。

### 来源没有返回文件或出现权限错误

确认根路径使用 `/data` 下的容器内视图，并确认文件对 UID 和 GID `1000` 可读。执行 `chown -R 1000:1000 /data/<directory>`，然后重建该来源的索引。通过宿主机路径或其他 Pod 直接写入 PVC 的文件也需要相同的所有权。

### 替换文件后搜索结果仍旧

对受影响的来源执行增量重建。文件大小和修改时间保持不变，或提取器设置发生变化时，请使用全量重建。

### 管理员密码未知

按登录章节的说明，在 Pod 内运行 `onesearch-admin reset-password <username>`。该命令适用于管理员和成员，并把重置记录写入审计日志。

### 资源调整后 Pod 无法启动

检查 Pod 事件中是否出现 OOM kill，并确认内存上限不低于实测的 `370Mi` 重建峰值。先把 StatefulSet 恢复到模板资源档位，启动 Pod 后再逐步提高限制。

### 获取帮助

- [OneSearch 故障排查指南](https://onesearch.readthedocs.io/en/latest/administration/troubleshooting/)
- [OneSearch GitHub 问题](https://github.com/demigodmode/OneSearch/issues)
- [OneSearch 文档](https://onesearch.readthedocs.io/en/latest/)

## 许可证

OneSearch 使用 GNU Affero General Public License v3.0 许可证。仓库包含完整许可证文本和第三方声明。
