# L4D2 QQ Bot

Query Left 4 Dead 2 servers from a QQ group. View current maps, players and server status, then manage your server list from a web configuration page.

[简体中文](README_zh.md) · [Project documentation](https://github.com/LaoYutang/l4d2-qq-bot/blob/v0.2.6/docs/deployment.md)

## Deploy on Sealos

1. Create a bot on the QQ Open Platform and make it available to the intended group. Use a dedicated QQ AppID for this deployment, and do not run two active instances with the same AppID.
2. In the Sealos deployment form, enter the QQ bot AppID, AppSecret, and a strong single-line password for the web configuration page. Deploy the template.
3. Open the HTTPS address from Sealos and sign in with the web password.
4. In the QQ group, send `获取群ID` (mention the bot if required) and add the returned Group OpenID and at least one server to the configuration page. Save, then send `综合查询` to verify it responds. For admin features, use `获取用户ID` and add the returned Member OpenID. Numeric QQ group/account numbers are not OpenIDs.

This template runs one replica of `laoyutang/l4d2-qq-bot:0.2.6` with 0.1 CPU, 128 MiB RAM and a 1 GiB persistent volume mounted at `/app/data`. Keep the volume when updating or restarting. Back up your configuration before deleting an instance. Never publish real credentials or a production configuration.

If the bot cannot connect, check your QQ bot permissions, test group and any applicable QQ IP allowlist. If only game queries fail, check whether the game server's UDP query port is reachable from your Sealos region.
