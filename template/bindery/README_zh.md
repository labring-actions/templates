# 在 Sealos 上部署和托管 Bindery

Bindery 是自托管电子书与漫画转换器，可监控上传目录，使用 kepubify 把 EPUB 转为 Kobo 可读的 KEPUB，并使用 Kindle Comic Converter（KCC）转换漫画压缩包。本 Sealos 模板运行官方 Bindery 4.3.2 镜像，配套 6 个持久化卷、公网 HTTPS WebUI、自动生成的下载链接和实测资源规格。

![Bindery GitHub 项目主页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/bindery/website-screenshot.webp)

截图使用官方 GitHub 项目主页作为项目入口。

## 关于 Bindery 托管

Bindery 在 `5000` 端口提供 Flask WebUI，包含文件拖放区、处理状态、实时日志、文件浏览器、KCC 设备配置、kepubify 设置和可选 Apprise 通知。后台线程每 10 秒轮询 `/Books_in`、`/Comics_in` 和 `/Comics_raw`，等待文件稳定后，把成功输出移动到 `/Books_out` 或 `/Comics_out`。

本模板创建 1 个 Bindery StatefulSet、6 个 1Gi ReadWriteOnce 卷、ClusterIP Service、根 HTTPS Ingress 和 Sealos App 入口。各个卷分别保存应用配置、任务历史、书籍源文件、转换后书籍、漫画源文件、漫画输出和原始图片目录。Pod 替换后，任务历史和转换下载文件仍然保留。

上游 WebUI 无账号系统。任何能访问公网地址的用户都可以上传文件、修改转换设置和下载输出。请在可信网络中使用该地址，在入口前增加访问控制，或在临时验证结束后删除应用。

## 常见使用场景

- **Kobo 书库准备**：把 EPUB 转为带 Kobo 布局与阅读增强的 KEPUB。
- **Kindle 与电子阅读器漫画转换**：应用 KCC 设备配置、分页、裁边、色彩校正和漫画页序。
- **家庭媒体流水线**：为多个阅读器和设备配置提供统一的浏览器上传与下载页面。
- **NAS 或家庭服务器替代方案**：把监控目录、转换历史和输出文件保存在 Sealos 持久化卷中。
- **自动通知流程**：把转换成功或失败事件发送到 ntfy、Discord、Slack、Telegram、邮件或其他 Apprise 目标。

## Bindery 托管依赖

模板提供 Bindery StatefulSet、6 个持久化卷声明、Service、HTTPS Ingress、App 入口、探针和安全上下文。你需要在 Sealos 中准备一个命名空间，配额至少覆盖 1 个 Pod、`4` CPU、`256Mi` 内存和 `6Gi` 持久化存储。

官方镜像内置 kepubify 与 KCC。转换在本地完成，无需外部账号、API Key 或数据库。可选的 Apprise 通知需要访问对应通知服务。

### 部署依赖

- [Bindery GitHub 仓库](https://github.com/jarynclouatre/bindery) - 源码、WebUI 文档和配置参考
- [Bindery v4.3.2 发行版](https://github.com/jarynclouatre/bindery/releases/tag/v4.3.2) - 本模板使用的版本
- [官方 Dockerfile](https://github.com/jarynclouatre/bindery/blob/v4.3.2/Dockerfile) - kepubify、KCC、Python、Gunicorn 和镜像构建定义
- [官方 Docker Compose 文件](https://github.com/jarynclouatre/bindery/blob/v4.3.2/docker-compose.yml) - 端口、卷布局和运行时环境
- [Bindery 容器镜像](https://hub.docker.com/r/dinkeyes/bindery) - 本模板使用的多架构 Docker Hub 镜像
- [Bindery 使用指南](https://github.com/jarynclouatre/bindery#readme) - 文件夹行为、KCC 设置、设备配置、通知和文件浏览器
- [Bindery GitHub Issues](https://github.com/jarynclouatre/bindery/issues) - 上游问题反馈与支持
- [Sealos 文档](https://sealos.io/docs) - Sealos 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Bindery StatefulSet**：1 个副本，包含 1 个应用容器和 6 个 ReadWriteOnce 卷。
- **Bindery 容器**：使用 1 个 worker 在 `5000` 端口运行 Gunicorn，提供 WebUI、上传 API、状态 API、实时日志、文件浏览器和 `/health`。
- **监控线程**：每 10 秒轮询书籍、漫画和原始图片输入目录，执行文件稳定超时检查，并把转换任务加入队列。
- **kepubify worker**：把上传或放入目录的 `.epub` 文件转换为 `.kepub` 输出。
- **KCC worker**：使用选定的设备配置和 KCC 参数转换 `.cbz`、`.cbr`、`.zip`、`.rar` 和 `.pdf` 漫画。
- **`vn-appvn-config`**：1Gi 卷，挂载到 `/app/config`，保存 `settings.json`、`jobs.json`、`converted.json`、`stats.json` 和 `bindery.log`。
- **`vn-booksvn-in`**：1Gi 卷，挂载到 `/Books_in`，保存 EPUB 源文件。
- **`vn-booksvn-out`**：1Gi 卷，挂载到 `/Books_out`，保存转换后的 KEPUB 下载文件。
- **`vn-comicsvn-in`**：1Gi 卷，挂载到 `/Comics_in`，保存漫画压缩包与设备配置目录。
- **`vn-comicsvn-out`**：1Gi 卷，挂载到 `/Comics_out`，保存转换后的漫画输出。
- **`vn-comicsvn-raw`**：1Gi 卷，挂载到 `/Comics_raw`，保存由 Bindery 打包为 CBZ 的图片目录。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的 `5000` 容器端口。
- **根 Ingress**：发布 `https://<app_host>.<Sealos 域名>`，启用 TLS、`32m` 请求体上限、64k 代理缓冲区、300 秒读写超时，以及静态资源 30 天缓存规则。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源从 Sealos Desktop 和 Launchpad 打开生成的 HTTPS 地址。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，以 UID/GID `1000` 和 `fsGroup: 1000` 运行，禁止提权，移除全部 capabilities，并关闭 ServiceAccount token 挂载。

**配置：**

- **镜像**：`dinkeyes/bindery:4.3.2@sha256:0c8b6ec5bba2d2c48432636bb86b613578856ffb271fb68184048cbdadac486a`
- **启动命令**：`/usr/local/bin/gunicorn --workers 1 --bind 0.0.0.0:5000 --timeout 300 --worker-tmp-dir /dev/shm --no-control-socket app:app`
- **运行用户**：UID `1000`、GID `1000`、`fsGroup: 1000`，6 个卷根目录可被应用用户组写入。
- **端口**：容器 `5000`、Service `80/tcp`，公网 HTTPS 经由根 Ingress。
- **公网地址**：`https://<app_host>.<Sealos 域名>`；应用本身无需额外的基础地址或回调变量。
- **模板输入**：无；Bindery 通过 WebUI 在运行时完成配置。
- **监控目录**：`/Books_in`、`/Books_out`、`/Comics_in`、`/Comics_out` 和 `/Comics_raw`。
- **持久化**：6 个路径分别使用 `openebs-backup` 上的 1Gi ReadWriteOnce 声明；配置和任务历史在 Pod 替换后保留。
- **上传行为**：WebUI 先把文件写入隐藏的 `.uploading` 目录，再重命名到监控目录，确保扫描器只看到完整文件。
- **监控模式**：轮询间隔为 10 秒；默认文件稳定超时为 60 秒，可在 Bindery Settings 中修改。
- **上传请求上限**：Sealos Ingress 接受最大 `32m` 的请求；更大文件可通过 `kubectl cp` 直接复制到对应持久化目录。
- **健康检查**：startup、readiness 和 liveness 探针请求 `5000` 端口的 `/health`；startup 为容器初始化保留 5 分钟。
- **时区**：`TZ=Asia/Shanghai`。
- **首次启动**：镜像以空目录启动，创建默认 `settings.json` 值，开始轮询并提供 WebUI，无独立设置或登录步骤。
- **认证**：上游 WebUI 无认证；部署用于非私有环境时，在 Sealos 路由或代理层限制访问。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bindery 容器 | 400m | 4 | 25Mi | 256Mi | `6` 个 ReadWriteOnce PVC，每个 `1Gi` |
| `vn-appvn-config` PVC | - | - | - | - | 1Gi，挂载 `/app/config` |
| `vn-booksvn-in` PVC | - | - | - | - | 1Gi，挂载 `/Books_in` |
| `vn-booksvn-out` PVC | - | - | - | - | 1Gi，挂载 `/Books_out` |
| `vn-comicsvn-in` PVC | - | - | - | - | 1Gi，挂载 `/Comics_in` |
| `vn-comicsvn-out` PVC | - | - | - | - | 1Gi，挂载 `/Comics_out` |
| `vn-comicsvn-raw` PVC | - | - | - | - | 1Gi，挂载 `/Comics_raw` |

Sealos 线上验证覆盖冷启动、EPUB 转换、CBZ 漫画转换、输出下载、Pod 替换和 60 秒代表性操作窗口。两类转换均显示 `SUCCESS`；KEPUB 文件通过压缩包校验，并在 Pod 重启后仍可下载。`128Mi` 在 KCC 转换期间被 OOMKilled，`256Mi` 完成两类转换且重启次数为 0。`500m`、`1`、`2` 和 `3` CPU 限制要么被打满，要么超过 70% 余量目标；`4` CPU 的峰值为 `2.402` 核，即限制的 `60.1%`，平均 CFS 限流周期为 `0.25%`。

## 为什么在 Sealos 上部署 Bindery？

- **一键转换器栈**：用一个模板创建 WebUI、监控线程、KCC 工具链、持久化目录、HTTPS 路由和 App 入口。
- **持久媒体流水线**：设置、历史、源文件和转换下载文件在 Pod 替换后保留。
- **公网 HTTPS 访问**：通过自动生成的 Sealos 证书和域名，从桌面或移动浏览器使用。
- **实测资源规格**：从通过真实 EPUB 与漫画转换的 CPU、内存配置起步。
- **Kubernetes 运维**：从 Canvas 或 Sealos AI 对话查看 Pod、日志、事件、卷和资源卡片。
- **按量计费容量**：通过 StatefulSet 资源卡片提高 CPU 或内存，并独立扩展每个持久化卷。
- **命名空间隔离**：把上传书籍、漫画、输出和任务历史放在独立命名空间中。

## 部署指南

1. 打开 [Bindery 模板](https://sealos.io/products/app-store/bindery)，点击 **立即部署**。
2. 保留生成的应用名称和公网域名。模板无需额外输入。
3. 提交部署。典型部署在 2-3 分钟内完成；部署后打开 Canvas 观察 StatefulSet、6 个卷声明、Service、Ingress 和 Pod。
4. 等待 Bindery Pod 显示 `1/1 Running`，6 个持久化卷声明均显示 `Bound`。
5. 打开 `https://<app-host>`。
6. 把 EPUB 或漫画压缩包拖放到上传区，或点击 **browse** 选择文件。
7. 等待状态行显示 `SUCCESS`，然后在 File Browser 中打开 **Books Out** 或 **Comics Out** 下载输出文件。
8. 在状态表下方的设置卡片中配置设备配置、KCC 参数、kepubify 参数、通知地址和源文件处理方式。

## 访问与安全

入口为 `https://<app-host>`。Bindery 无用户名、密码、设置向导、默认账号或密码恢复流程。任何能访问该地址的访客都可以直接打开 WebUI。

首次使用：

1. 打开公网地址。
2. 把 EPUB、CBZ、CBR、ZIP、RAR 或 PDF 文件拖放到上传区。
3. 等待 Processing Status 行显示 `SUCCESS`。
4. 打开对应输出标签，点击 **Download**。
5. 在设置卡片中选择阅读器配置和转换行为。

请把公网地址视为敏感入口。私有部署时，在 Sealos 或上游代理层增加访问控制，或只在可信网络使用生成地址。验证期间，WebUI 无需凭据即可访问，两类转换均显示 `SUCCESS`，下载端返回有效 KEPUB 压缩包。

## 使用 Bindery

- **上传**：把文件拖放到页面或使用浏览按钮；EPUB 进入 `/Books_in`，漫画格式进入 `/Comics_in` 或选定的设备配置目录。
- **Processing Status**：查看文件名、类型、状态、耗时、源文件与输出大小，并可从失败任务点击 Retry。
- **KCC 设置**：选择精确设备配置、输出格式、漫画页序、分页、裁边、边框、gamma、色彩控制和自定义尺寸。
- **设备配置**：为每台 Kobo、Kindle、reMarkable 或 KCC 支持设备创建独立配置按钮和目录。
- **书籍设置**：配置 KEPUB 扩展名、标点转换、断词、虚拟标题页、全屏修复、自定义 CSS 和查找替换规则。
- **文件浏览器**：在 Books Out 与 Comics Out 之间切换，按日期列出输出文件，并通过 WebUI 下载。
- **通知**：每行填写一个 Apprise URL，并选择成功与失败事件。
- **原始目录**：把图片目录放入 `/Comics_raw`，Bindery 会打包成 CBZ 并加入转换队列。
- **实时日志**：在 WebUI 中查看最近活动和流式转换输出。

已验证 EPUB 从 `1,649` 字节源文件生成 `2,390` 字节 KEPUB。已验证 CBZ 从包含 2 张 `900x1300` JPEG 页面的 `9,753` 字节源文件生成 `101,507` 字节 KEPUB。两个输出压缩包均通过 `unzip -t`，并在 StatefulSet Pod 替换后仍然可用。

## 扩缩容

模板运行 1 个 Bindery 副本。监控线程、任务注册表、设置文件存储和进程内转换队列按单 worker 设计。多个副本会重复扫描并争用同一组 ReadWriteOnce 目录，因此水平扩容需要 ReadWriteMany 共享存储、外部任务队列和协调锁；该配置超出本模板验证范围。

垂直扩容通过 StatefulSet 资源卡片完成。已验证配置使用 `400m` CPU 请求、`4` CPU 限制、`25Mi` 内存请求和 `256Mi` 内存限制。KCC 与 kepubify 在转换期间会并行处理图片；请保留 `4` CPU 限制应对突发负载，并在转换超大或高分辨率漫画前提升内存限制。

6 个卷均从 1Gi 起步。随着任务历史和日志增长，扩展 `/app/config`；5 个源文件与输出目录可从 StatefulSet 卷控制中分别扩展。大型媒体库需要额外存储时，请在确认单副本和 ReadWriteOnce 限制后接入独立存储流程。

请同时备份 `/app/config`、`/Books_in`、`/Books_out`、`/Comics_in`、`/Comics_out` 和 `/Comics_raw`。转换历史与下载文件需要保持同一时间点，才能保留一致的媒体库视图。

## 故障排查

### Pod 以退出码 137 重启

KCC 图片处理超过容器内存限制。从 StatefulSet 资源卡片提高内存限制，并重试失败文件。最终 `256Mi` 配置完成示例 EPUB 和漫画转换，重启次数为 0；`128Mi` 候选在漫画转换期间被 OOMKilled。

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'
```

### 上传返回 HTTP 413

Sealos Ingress 把单次请求限制为 `32m`。请使用更小的压缩包，或把源文件直接复制到对应目录：

```bash
kubectl cp ./book.epub <namespace>/<app-name>-0:/Books_in/book.epub
kubectl cp ./comic.cbz <namespace>/<app-name>-0:/Comics_in/comic.cbz
```

监控线程会在下一轮 10 秒扫描中检测到复制文件。

### 文件长时间停留在队列或没有转换结果

Bindery 在启动任务前等待文件稳定。确认上传已完成，检查文件稳定超时，并查看 Recent Activity 或 Pod 日志：

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

放入 `/Comics_in` 的目录与单个压缩包采用不同处理规则；请对照上游使用指南确认目录结构。

### 转换显示失败

Bindery 会给失败源文件增加 `.failed` 后缀，并在 Processing Status 中提供 **Retry** 按钮。校验压缩包并检查转换日志：

```bash
unzip -t "comic.cbz"
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- ls -la /Comics_in /Comics_out
```

替换损坏压缩包后重试任务。

### 公网 WebUI 可被任意访客访问

上游应用无登录功能。请在 Ingress 或代理层增加访问控制，保持路由私有，或在转换任务完成后删除部署。命名空间应只授权给可信运维人员。

### File Browser 中缺少转换文件

确认任务已进入 `SUCCESS`，然后检查 Pod 内的 `/Books_out` 或 `/Comics_out`。先前 OOM 重启可能留下待恢复的源文件；等待新 Pod 再次扫描目录。

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- find /Books_out /Comics_out -maxdepth 2 -type f -ls
```

### 获取帮助

- [Bindery 使用指南](https://github.com/jarynclouatre/bindery#readme)
- [Bindery GitHub Issues](https://github.com/jarynclouatre/bindery/issues)
- [Bindery Docker Compose 参考](https://github.com/jarynclouatre/bindery/blob/v4.3.2/docker-compose.yml)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Bindery 使用 [MIT License](https://github.com/jarynclouatre/bindery/blob/v4.3.2/LICENSE) 授权。修改、分发或运营该应用前，请阅读上游许可证。
