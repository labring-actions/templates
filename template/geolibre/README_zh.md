# 在 Sealos 上部署和托管 GeoLibre

GeoLibre 是基于浏览器的云原生 GIS 工作区，用于可视化、探索、分析、转换和导出地理空间数据。本 Sealos 模板运行官方 GeoLibre 容器，包含 nginx、内置 Python 转换 sidecar、HTTP Basic Auth、1Gi 转换工作区、公网 HTTPS 地址和实测资源规格。

![GeoLibre 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/geolibre/website-screenshot.webp)

## 关于 GeoLibre 托管

GeoLibre 将 React 与 TypeScript 浏览器界面，与 MapLibre GL JS、deck.gl、DuckDB-WASM Spatial、Turf.js、行星底图、3D 渲染器、图层编辑、属性表、空间 SQL 和云原生数据读取能力组合在一起。用户可以从现代浏览器打开 Web 界面，使用 GeoJSON、GeoParquet、FlatGeobuf、PMTiles、COG、Zarr、STAC、ArcGIS 以及 WMS 或 XYZ 服务。

本模板创建 1 个 GeoLibre StatefulSet、1 个 ClusterIP Service、1 个挂载到 `/data` 的 1Gi ReadWriteOnce 卷、1 个根路径 HTTPS Ingress 和 1 个 Sealos App 入口。同一个容器在 `80` 端口运行 nginx，在 `127.0.0.1:8765` 运行内部 Python sidecar；nginx 通过同源 `/sidecar` 路由开放 sidecar。1Gi 卷用作服务端转换工作区和输出位置。

该部署使用本地项目存储。项目文件和浏览器端编辑内容保存在用户浏览器配置中，`/data` 保存服务端转换任务使用的文件。项目分享、实时协作和 GeoLens 在该部署中关闭，每个安装实例都是自包含的浏览器 GIS，并使用一份共享访问凭证。

## 常见使用场景

- **Web GIS 工作区**：从浏览器检查矢量、栅格、表格、点云和云原生空间数据集。
- **现场与课堂访问**：向笔记本电脑、平板、教室屏幕和现场设备发布统一的 GIS 工作区。
- **数据转换**：把 CSV、GeoJSON、Shapefile、GeoPackage、FlatGeobuf、PMTiles 和栅格输入转换为适合 Web 使用的成果。
- **空间分析**：使用图层工具、空间 SQL、地形分析、模型构建器，以及 GeoPandas 或 Whitebox sidecar 引擎。
- **私有数据审阅**：在应用前放置共享 Basic Auth 访问门，并让服务端转换文件保留在命名空间内。
- **项目制作**：构建地图、设置图层样式、检查属性，并导出本地项目文件用于复用或版本管理。

## GeoLibre 托管依赖

模板提供 GeoLibre StatefulSet、nginx、内置 Python 转换 sidecar、Basic Auth 配置、`/data` 转换工作区、Service、HTTPS Ingress、App 入口、健康探针，以及实测 CPU 与内存规格。Sealos 命名空间需要容纳 1 个 Pod，最高 `2` CPU、`512Mi` 内存和 `1Gi` 持久化存储。

GeoLibre 会从浏览器加载公共底图，并可能请求外部地理空间服务。核心地图显示、本地文件导入、浏览器端分析和内置转换路由无需数据库或应用账户。ArcGIS、Google Earth Engine、商业 STAC 目录或需要认证的栅格服务需要各自的上游凭证和网络访问。

### 部署依赖

- [GeoLibre 官方网站](https://geolibre.app/) - 产品介绍、在线 Gallery、Demos、用户指南和教程
- [GeoLibre 快速开始指南](https://geolibre.app/getting-started/) - 浏览器、桌面端、Docker、sidecar、认证和开发说明
- [GeoLibre 自托管指南](https://geolibre.app/self-hosting/) - 私有数据部署、容器策略、认证和反向代理说明
- [GeoLibre GitHub 仓库](https://github.com/opengeos/GeoLibre) - 源码、文档、发行版和问题跟踪
- [官方 Dockerfile](https://github.com/opengeos/GeoLibre/blob/main/Dockerfile) - 多阶段 Web 构建、nginx、Python sidecar、运行用户和健康检查
- [官方 Docker Compose 拓扑](https://github.com/opengeos/GeoLibre/blob/main/docker-compose.yml) - Web、API、协作和 PostgreSQL 参考服务
- [已发布 GeoLibre 容器](https://github.com/opengeos/GeoLibre/pkgs/container/geolibre) - 官方 GHCR 镜像包
- [GeoLibre 用户指南](https://geolibre.app/user-guide/interface/) - 界面、地图控制、图层管理、数据导入和工作流
- [GeoLibre 支持格式](https://geolibre.app/tutorials/supported-formats-en/) - 矢量、栅格、表格和云原生格式参考
- [GeoLibre GitHub Issues](https://github.com/opengeos/GeoLibre/issues) - 上游支持和已知问题
- [Sealos 文档](https://sealos.io/docs) - 平台、网络、存储和运维指南

## 实现细节

**架构组件：**

- **GeoLibre StatefulSet**：1 个副本、1 个应用容器和 1 个挂载到 `/data` 的 ReadWriteOnce 卷。
- **应用容器**：在 `80` 端口通过 nginx 提供 GeoLibre Web 构建，并在 `127.0.0.1:8765` 启动内置 Python sidecar。
- **nginx 前端**：提供静态 SPA，对应用和 `/sidecar` 应用 HTTP Basic Auth，保留 `/healthz` 供探针访问，并代理同源转换请求。
- **Python 转换 sidecar**：报告转换能力，在 `/data` 内执行基于文件的 GeoParquet、FlatGeobuf、Shapefile、GeoPackage、PMTiles、COG、矢量、栅格、点云、Whitebox 和 SQL 任务。
- **GeoLibre 浏览器运行时**：使用 MapLibre GL JS 渲染地图，运行浏览器端 DuckDB-WASM 和 WASM 几何操作，在浏览器配置中保存本地项目，并读取受支持的远程数据源。
- **`vn-data` 卷**：`openebs-lvmpv` 上的 1Gi ReadWriteOnce 声明，为 `/data` 下的转换输入和输出提供可写路径。
- **ClusterIP Service**：把公网 Service 的 `80` 端口映射到名为 `http` 的容器端口。
- **根 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，配置 `32m` 请求体上限、64k 代理缓冲区、300 秒读写超时和静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Launchpad 和 Desktop 打开生成的 HTTPS 地址。
- **运行时安全**：Pod 使用 `RuntimeDefault` seccomp 和 `fsGroup: 1000`；镜像以 UID 与 GID 为 `1000` 的非特权 `geolibre` 用户运行。

**配置：**

- **镜像**：`ghcr.io/opengeos/geolibre@sha256:cc7982c588fc9c278a15ebcb0f032f11129b1e9a9c5db1532c3781ad54e66913`
- **端口**：容器 `80/tcp` 对外开放；Python sidecar 监听 `127.0.0.1:8765`，通过 `/sidecar` 访问。
- **认证输入**：`auth_username` 默认是 `admin`；`auth_password` 为必填项。两项都写入 nginx HTTP Basic Auth，并作用于应用和 sidecar 路由。
- **凭证约束**：用户名不能包含冒号、换行符或以井号开头；密码不能包含换行符或回车符。
- **公网 URL**：Ingress 和 App 入口使用 `https://<app_host>.<Sealos 域名>` 和 Sealos 托管 TLS 证书。
- **项目存储**：`GEOLIBRE_PROJECT_STORAGE=local` 把项目文件保存到浏览器存储；用户应从应用导出项目文件用于备份和分享。
- **分享与协作**：`GEOLIBRE_SHARE_URL=off` 移除托管项目分享入口，空 `GEOLIBRE_COLLAB_URL` 关闭实时协作，`GEOLIBRE_GEOLENS_URL=off` 关闭 GeoLens。
- **转换工作区**：`GEOLIBRE_CONVERSION_ROOTS=/data` 把 sidecar 读写范围限制在持久化卷内。
- **持久化**：`/data` 使用 1 个 1Gi ReadWriteOnce 声明；`/var/lib/geolibre/.cache` 保留在容器文件系统中，Pod 替换后重新生成。
- **健康检查**：startup、readiness 和 liveness 探针请求 `http` 端口的未认证 `GET /healthz`；启动窗口为 150 秒。
- **时区**：`TZ=Asia/Shanghai`。
- **Ingress 限制**：请求体上限为 `32m`；边缘使用 64k 请求头与代理缓冲区，以及 300 秒上游超时。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| GeoLibre 应用容器 | 200m | 2 | 51Mi | 512Mi | `/data` 1Gi |
| `vn-data` PVC | - | - | - | - | 1Gi |

Sealos 线上验证要求 Basic Auth：根路径在无凭证时返回 HTTP 401，在配置的用户名和密码下返回 HTTP 200，而 `/healthz` 返回 `ok`。浏览器加载 OpenFreeMap 底图，导入并渲染 GeoJSON 图层，打开属性表，并读取部署诊断信息，错误数为 0。2 万行 CSV 在约 2 秒内生成 2 万个 Hilbert 排序 GeoParquet 要素。CPU 峰值约为 `2` CPU 限制的 `62%`，CFS 节流周期为 `5.2%`；内存稳定在约 `70Mi`。最终 60 秒采样期间 Pod 保持 Ready，重启次数为 0。25 万行压力转换在 `128Mi` 下触发 OOMKilled，因此模板保留 `512Mi` 作为转换余量。

## 为什么在 Sealos 上部署 GeoLibre？

- **一键 Web GIS**：用 1 个模板创建 GeoLibre 界面、转换 sidecar、Basic Auth 访问门、持久化工作区、HTTPS 路由和 App 入口。
- **私有访问控制**：在流量到达应用前，用共享凭证保护 UI 和转换 API。
- **持久化转换工作区**：把 sidecar 输入和生成结果保存在托管卷中，Pod 替换后继续使用。
- **公网 HTTPS 访问**：通过 Sealos 证书和域名，从桌面、平板或现场设备打开工作区。
- **实测资源规格**：采用覆盖认证、地图渲染、GeoJSON 导入、属性审阅和 CSV 转换的验证档位。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、日志、事件、Service、Ingress、PVC 和资源卡片。
- **按量使用容量**：从资源卡片调整 CPU 与内存，并在转换输出增长时扩展 `/data`。
- **命名空间隔离**：把转换文件、Basic Auth 配置和运行时状态放在独立命名空间中。

## 部署指南

1. 打开 [GeoLibre 模板](https://sealos.io/products/app-store/geolibre)，点击 **Deploy Now**。
2. 保留自动生成的应用名和公网 host。
3. 设置 Basic Auth 用户名和强密码。提交部署，通常 2-3 分钟完成启动。
4. 部署后打开 Canvas，等待 GeoLibre Pod 显示 `1/1 Running`，`vn-data` PVC 显示 `Bound`。
5. 打开 `https://<app-host>`。浏览器会在加载 GeoLibre 前弹出 Basic Auth 对话框。
6. 输入部署时填写的用户名和密码。
7. 确认 `https://<app-host>/healthz` 返回 `ok`；该路由按设计允许无 Basic Auth 访问。
8. 在应用中打开 **Diagnostics**，确认部署错误数为 `0`。

## 访问与首次登录

访问入口为 `https://<app-host>`。GeoLibre 对整个安装实例使用一份共享 HTTP Basic Auth 凭证。用户名来自 `auth_username`，默认是 `admin`；密码来自 `auth_password`。GeoLibre 没有独立的应用登录、用户数据库、管理员账户或应用内密码恢复页面。

首次登录：

1. 打开公网 URL，等待浏览器 Basic Auth 对话框。
2. 输入 Sealos 部署表单中填写的准确用户名和密码。
3. 应用加载后，打开图层面板，添加底图或矢量图层。
4. 导入 GeoJSON 文件并打开属性表，确认浏览器读取和渲染正常。
5. 打开 **Diagnostics**，确认底图、部署策略和 sidecar 检查均无错误。
6. 从应用导出项目文件，为本地存储的工作保留备份。

轮换密码时，在 StatefulSet 环境中更新 `GEOLIBRE_AUTH_USER` 和 `GEOLIBRE_AUTH_PASSWORD`，然后重启 Pod。已有浏览器会在下一次请求时要求使用新凭证。

## 使用 GeoLibre

- **地图工作区**：切换底图、平移、缩放、旋转、切换投影，并组合多个图层。
- **添加数据**：导入本地矢量或栅格文件，或添加远程 XYZ、WMS、GeoJSON、FlatGeobuf、PMTiles、COG、Zarr、STAC 和 ArcGIS 服务。
- **图层控制**：调整图层顺序、修改样式、查看元数据、缩放到范围并管理可见性。
- **属性表**：检查要素属性、过滤行并查看所选几何。
- **处理工具**：运行浏览器端矢量操作、地形分析、空间 SQL、Whitebox 工作流和基于模型的工具。
- **转换工具**：把基于文件的转换任务发送到 `/sidecar`，输出文件写入 `/data`。
- **项目**：通过浏览器保存和打开本地项目文件；导出项目 JSON 以进行持久备份。
- **嵌入与分享**：使用本地导出和嵌入方式；本模板关闭托管分享和协作服务。

`/data` 卷是服务端文件工作区。浏览器通过本地上传和下载对话框处理文件，sidecar 需要 `/data` 内的绝对路径。需要预置大型数据集或取回生成结果的运维人员可以使用 `kubectl cp`：

```bash
kubectl cp ./dataset.parquet <namespace>/<app-name>-0:/data/dataset.parquet
kubectl cp <namespace>/<app-name>-0:/data/result.geoparquet ./result.geoparquet
```

## 扩缩容

模板运行 1 个 GeoLibre 副本。应用使用 1 个挂载到 `/data` 的 ReadWriteOnce 卷，项目保存在各浏览器配置中，转换任务在单个 sidecar 进程内运行。水平扩展需要共享项目存储、共享转换工作区、外部任务协调和负载均衡会话模型；该拓扑不在当前测试范围内。

纵向扩容通过 StatefulSet 资源卡片完成。验证配置使用 `200m` CPU 请求、`2` CPU 限制、`51Mi` 内存请求和 `512Mi` 内存限制。执行大型 CSV、矢量、栅格、点云或 PMTiles 转换前应提高内存；`128Mi` 候选被 25 万行 CSV 转换 OOM 终止。多个用户同时操作或大型浏览器端任务增加时，应提高 CPU，并在修改资源后验证启动探针窗口。

`/data` 卷从 1Gi 起步。随着转换输入和输出增长，可通过 PVC 存储控制进行扩展。命名空间升级或迁移前，请把重要项目文件和转换结果复制到命名空间外保存。

## 故障排查

### 浏览器对所有请求返回 HTTP 401

应用和 `/sidecar` 使用 HTTP Basic Auth。确认浏览器提示使用部署时的准确 `auth_username` 与 `auth_password`。检查容器环境变量和日志：

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A2 GEOLIBRE_AUTH
kubectl logs -n <namespace> <app-name>-0 --tail=100
```

日志应包含 `HTTP Basic Auth enabled for user '<name>'`。`/healthz` 始终公开，可用于区分认证失败和应用失败。

### 底图瓦片或远程图层显示空白

GeoLibre 从浏览器加载底图和远程数据请求。确认用户网络能够访问所选提供商、提供商允许来自公网 host 的 HTTPS 或 CORS 请求，并且浏览器扩展或企业代理保留跨域请求。打开 **Diagnostics** 并检查浏览器网络面板。会把 GeoLibre Basic Auth 请求头注入所有跨域图片或瓦片请求的代理可能破坏第三方底图；请把凭证作用范围限制在 GeoLibre 源，或使用浏览器原生认证提示。

### 转换任务因路径或权限失败

sidecar 路径必须是 `/data` 内的绝对路径。确认输入文件存在、输出目录可写，文件所属 UID 或 GID 为 `1000`。该卷使用 `fsGroup: 1000` 和 `fsGroupChangePolicy: OnRootMismatch` 挂载：

```bash
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'id; ls -lah /data'
kubectl logs -n <namespace> <app-name>-0 --tail=200
```

在 `/data` 下复制或创建文件，并保持转换根目录为 `/data`；如需扩大范围，应同时把相同挂载路径加入 StatefulSet 的 `GEOLIBRE_CONVERSION_ROOTS`。

### 大型转换被 OOM 终止

将 GeoLibre 内存限制提高到 `1024Mi` 或更高，然后重启 StatefulSet。最终 `512Mi` 配置完成了 2 万行 CSV 转换，`128Mi` 在 25 万行压力测试中被终止。可通过以下命令查看终止原因：

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
```

数据集远大于浏览器使用场景时，可减小 row group、拆分输入，或选择内存占用更低的转换路径。

### 上传返回 HTTP 413

Sealos Ingress 接受最大 `32m` 的请求体。较大浏览器上传需要提高 Ingress 的 `nginx.ingress.kubernetes.io/proxy-body-size`，并同步提高应用内存。非常大的数据集可直接复制到 `/data`，在转换表单中引用绝对路径。

### 页面返回 HTTP 502 或一直处于启动中

检查 Pod、PVC、事件和最近日志：

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --tail=200
```

等待镜像拉取、nginx 启动和 sidecar 启动完成。启动探针允许 150 秒。PVC 处于 Pending、镜像拉取失败或 Pod 被驱逐时，需要先解决对应的存储或调度事件，再重启 Pod。

### 切换浏览器后项目文件消失

模板使用本地项目存储，项目属于当前浏览器配置和设备。请在 GeoLibre 中使用 **Export** 保存项目 JSON 或其他受支持的导出文件。只有在导出重要项目后才能清除浏览器站点数据。

### 获取帮助

- [GeoLibre 自托管指南](https://geolibre.app/self-hosting/)
- [GeoLibre 快速开始指南](https://geolibre.app/getting-started/)
- [GeoLibre 用户指南](https://geolibre.app/user-guide/interface/)
- [GeoLibre 支持格式](https://geolibre.app/tutorials/supported-formats-en/)
- [GeoLibre GitHub Issues](https://github.com/opengeos/GeoLibre/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

GeoLibre 使用 [MIT License](https://github.com/opengeos/GeoLibre/blob/main/LICENSE) 授权。修改、分发或运营该应用前，请阅读上游许可证和第三方声明。
