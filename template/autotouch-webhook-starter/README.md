# Autotouch Webhook Starter

## Overview

[Autotouch Webhook Starter](https://github.com/Autotouch-AI/autotouch-webhook-starter) is a lightweight, zero-runtime-dependency TypeScript inbound webhook receiver and B2B lead/company sync service for [Autotouch AI](https://www.autotouch.ai).

It accepts flat JSON form payloads and nested CRM payloads, normalizes contact and company domains, supports optional HMAC-SHA256 signature verification, and syncs leads and companies idempotently to the Autotouch AI REST API.

This Sealos template deploys `ghcr.io/autotouch-ai/autotouch-webhook-starter:0.1.0` with a built-in status dashboard at `/` and JSON health check at `/api/health`.

## Deploy on Sealos

Open this template in the Sealos App Store, optionally provide your `autotouch_api_key` and `webhook_signing_secret`, and click **Deploy**.

If `autotouch_api_key` is left blank on first deploy, the service boots in **Dry-Run Preview** mode so you can inspect configuration and send test webhooks from the dashboard immediately.

## Configuration

| Name | Description | Required | Default |
|------|-------------|----------|---------|
| `autotouch_api_key` | Scoped Autotouch Developer API key (`leads:read`, `leads:write`, `companies:read`, `companies:write`). Leave blank for dry-run preview mode. | No | _(empty)_ |
| `autotouch_api_base_url` | Autotouch AI REST API base URL | No | `https://app.autotouch.ai/api` |
| `webhook_signing_secret` | Optional HMAC-SHA256 secret for `X-Autotouch-Signature` / `X-Webhook-Signature` verification | No | _(empty)_ |
| `sync_companies` | Automatically look up and create company records (`true` / `false`) | No | `true` |

## Official Links

- Website: https://www.autotouch.ai
- Source: https://github.com/Autotouch-AI/autotouch-webhook-starter
- Documentation: https://www.autotouch.ai/docs/api/quickstart
