# Deploy and Host Ladder on Sealos

Ladder is a self-hosted HTTP proxy for testing paywalls, crawler behavior, request headers, and content delivery rules against websites you own or are authorized to test. This Sealos template runs Ladder 0.0.23 with Basic Authentication and a remotely managed ruleset.

![Ladder website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ladder/website-screenshot.webp)

## About Hosting Ladder

Ladder is a Go HTTP proxy with a small browser form and REST-style endpoints. It fetches a target URL, applies optional request and response modifications, and returns the resulting page. Rules can remove or rewrite headers, inject code, change URLs, and load domain-specific behavior from a YAML ruleset.

This template runs one stateless Deployment on port `8080`. A ClusterIP Service, HTTPS Ingress, and Sealos App entry expose the proxy through a managed public hostname. The Deployment has no persistent volume, so rules and application state come from the image and the configured remote ruleset.

Basic Authentication protects the public proxy. The deployment input sets `USERPASS` in `username:password` form, and the generated default password is shown in the template input. Keep authentication enabled on every public instance.

## Common Use Cases

- **Paywall QA**: Test how a paywall behaves across browser and crawler user agents on a site you operate.
- **Crawler Diagnostics**: Compare rendered HTML, headers, and client-specific responses during crawler integration tests.
- **Header Research**: Inspect how a site responds to user-agent, referrer, and forwarded-address changes.
- **Content Delivery Testing**: Validate CDN, cache, CORS, and security-header behavior across client profiles.
- **Ruleset Development**: Apply domain-specific response rules and verify the output in a repeatable proxy environment.

## Dependencies for Ladder Hosting

The template includes one Ladder Deployment, a ClusterIP Service, an HTTPS Ingress, an App entry, and a startup fetch of the default Ladder ruleset. A browser and the Basic Authentication credentials are the client-side requirements.

### Deployment Dependencies

- [Ladder GitHub repository](https://github.com/everywall/ladder) - Product documentation and source code
- [Ladder Docker guide](https://github.com/everywall/ladder#docker) - Official container invocation
- [Ladder Docker Compose](https://github.com/everywall/ladder/blob/main/docker-compose.yaml) - Reference Compose topology
- [Ladder ruleset repository](https://github.com/everywall/ladder-rules) - Default domain rules used at startup
- [Ladder container image](https://github.com/everywall/ladder/pkgs/container/ladder) - Published GHCR image
- [Ladder Helm chart](https://github.com/everywall/ladder/tree/main/helm-chart) - Kubernetes reference deployment

## Implementation Details

**Architecture Components:**

- **Ladder Deployment**: One stateless replica running `ghcr.io/everywall/ladder:v0.0.23` on port `8080`.
- **Rules engine**: Loads a remote YAML ruleset at startup and applies matching request and response modifications.
- **Basic Authentication**: Protects every proxy path through the `USERPASS` deployment input.
- **Service**: ClusterIP port `80` forwards to the Ladder HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, and 30-day static asset caching.
- **App entry**: Opens the Ladder proxy form from the Sealos desktop.
- **No persistent volume**: The Deployment keeps no local state and can be replaced without a volume.

**Configuration:**

- **Image**: `ghcr.io/everywall/ladder:v0.0.23`
- **Web port**: `8080`
- **Service port**: `80`
- **Basic Authentication**: Required input `basic_auth_credentials`, formatted as `username:password`
- **Ruleset**: `RULESET=https://raw.githubusercontent.com/everywall/ladder-rules/main/ruleset.yaml`
- **URL logging**: Disabled with `LOG_URLS=false`
- **Ruleset exposure**: Disabled with `EXPOSE_RULESET=false`; `/ruleset` returns HTTP 403 `Rules Disabled`
- **Domain restrictions**: `ALLOWED_DOMAINS` remains empty, so authentication is the public access boundary
- **Runtime user**: Non-root UID/GID `65532` with all Linux capabilities dropped
- **Persistence**: Stateless Deployment with no PVC
- **Health checks**: TCP startup, readiness, and liveness probes on port `8080`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ladder | 50m | 500m | 25Mi | 256Mi | None |

The profile passed deployment with zero restarts, unauthenticated HTTP 401, authenticated form access, a proxied `https://example.com` page, the `/api/` JSON response, and `/raw/` HTML retrieval. Runtime usage settled near 1m CPU and 5-6Mi memory.

## Why Deploy Ladder on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Ladder on Sealos gives you:

- **One-Click Deployment**: Launch the proxy without assembling a Deployment, Service, Ingress, and authentication layer.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the proxy form and API routes.
- **Access Control**: Require Basic Authentication from the first request and rotate credentials through the deployment input.
- **Managed Runtime**: Run the Go proxy on Kubernetes with health probes and rolling replacement handling.
- **Stateless Operations**: Replace or scale the Deployment without migrating local data.
- **Sealos Operations**: Inspect Pods, logs, traffic behavior, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Ladder template](https://sealos.io/products/app-store/ladder) and click **Deploy Now**.
2. Review the Basic Authentication credential, using `username:password` format, and set a password you control.
3. Wait for deployment to complete, typically in 2-3 minutes. The container downloads the default ruleset during startup.
4. Open the public URL and enter the Basic Authentication credentials in the browser prompt.
5. Enter a test URL in the Ladder form, or append it directly to the proxy host.
6. Use the `/api/` and `/raw/` routes for structured or unmodified HTML responses.

## Login and Access

The public URL shows a browser Basic Authentication prompt with the realm `Restricted`. Use the username and password from `basic_auth_credentials`; the template creates the default as `admin:<generated-password>`.

Change the password by updating the application input and rolling out the Deployment. Removing or changing the input requires the same rollout before the new credential takes effect. Every public proxy route uses this credential, including the form, direct proxy URLs, API, and raw endpoints.

## Using Ladder

- **Proxy form**: Enter a complete URL and submit the form to browse the proxied page.
- **Direct route**: Open `https://<public-host>/https://www.example.com` to proxy a URL through the path.
- **API route**: Call `https://<public-host>/api/https://www.example.com` for a JSON response with the body, request headers, and response headers.
- **Raw route**: Call `https://<public-host>/raw/https://www.example.com` for the unframed response body.
- **Ruleset**: The container loads `RULESET` at startup. Replace the URL with your own YAML ruleset for domain-specific headers, URL rewrites, injections, or FlareSolverr routing.
- **Target restrictions**: Add `ALLOWED_DOMAINS` to limit the targets this proxy accepts. Keep Basic Authentication enabled on public deployments.

## Responsible Use

Ladder is designed for legitimate testing, research, and quality assurance. Use it on websites you own or have explicit permission to test, and follow the target site's terms and applicable law. Many sites apply rate limits, bot detection, or access controls that Ladder cannot change. Test with representative URLs and review the raw response before drawing conclusions about content delivery.

## Scaling

The template runs one stateless replica. Increase replicas when concurrent proxy requests require more capacity; the Deployment holds no session or local data, so each replica can serve any request. Scale CPU and memory from the Sealos resource view, and review memory during large-page or high-concurrency tests.

The public proxy has no persistent storage to expand. Rules and access restrictions come from environment variables and the remote ruleset, so keep those settings consistent across replicas.

## Troubleshooting

### The browser repeatedly asks for a username and password

Enter the credential in `username:password` form without extra spaces. Confirm the deployment input matches the running Pod environment, then restart the Deployment after changing the credential.

### The Pod is Ready but proxied requests fail

Inspect the startup log for ruleset download errors. Allow outbound HTTPS to `raw.githubusercontent.com` when using the default ruleset, or switch `RULESET` to a reachable custom URL.

### A target page returns HTTP 403, a challenge page, or incomplete content

The target site may reject the selected user agent or automated traffic. Try the `/raw/` and `/api/` routes to inspect the response, compare a normal browser request, and test only sites you are authorized to access. Advanced bot protection can block the proxy independently of Ladder.

### `/ruleset` returns HTTP 403

The template sets `EXPOSE_RULESET=false`, which returns `Rules Disabled`. Keep this value for a private proxy, or enable ruleset exposure only when other trusted Ladder instances need the rule set.

### Public traffic reaches unauthorized targets

Set `ALLOWED_DOMAINS` to the domains used by your test plan and rotate the Basic Authentication password. Domain restrictions and authentication work together as the public access boundary.

### A large page or slow upstream times out

The Ingress allows 300 seconds for proxy read and send operations. Raise those annotations for slower authorized targets, and increase the Ladder memory limit when large responses create pressure.

### Getting Help

- [Ladder documentation](https://github.com/everywall/ladder)
- [Ladder ruleset repository](https://github.com/everywall/ladder-rules)
- [Ladder GitHub issues](https://github.com/everywall/ladder/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Ladder is released under the [GNU General Public License v3.0](https://github.com/everywall/ladder/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
