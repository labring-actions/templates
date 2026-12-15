# Autotouch Webhook Starter

## 应用概览

[Autotouch Webhook Starter](https://github.com/Autotouch-AI/autotouch-webhook-starter) 是一款轻量、零运行时依赖的 TypeScript Webhook 接收与 B2B 线索/企业同步服务，面向 [Autotouch AI](https://www.autotouch.ai) REST API。

它支持接收表单与 CRM Webhook（扁平或嵌套 JSON 负载），自动规范化联系人与企业域名，支持可选的 HMAC-SHA256 签名校验，并在 `/` 提供内置状态面板与测试工具，在 `/api/health` 提供健康检查接口。

## 在 Sealos 上部署

在 Sealos 应用商店打开此模板，按需填写 `autotouch_api_key` 与 `webhook_signing_secret`，然后点击 **部署**。

如果首次部署时将 `autotouch_api_key` 留空，服务将以 **Dry-Run 预览模式** 启动，可直接通过状态面板验证 Webhook 负载。

## 配置说明

| 名称 | 说明 | 必填 | 默认值 |
|------|------|------|--------|
| `autotouch_api_key` | Autotouch 开发者 API Key（留空则进入 Dry-Run 预览模式） | 否 | _(空)_ |
| `autotouch_api_base_url` | Autotouch AI REST API 地址 | 否 | `https://app.autotouch.ai/api` |
| `webhook_signing_secret` | 可选的 HMAC-SHA256 Webhook 签名密钥 | 否 | _(空)_ |
| `sync_companies` | 是否自动查找并创建企业记录（`true` / `false`） | 否 | `true` |

## 官方链接

- 官网：https://www.autotouch.ai
- 源码：https://github.com/Autotouch-AI/autotouch-webhook-starter
- 文档：https://www.autotouch.ai/docs/api/quickstart
