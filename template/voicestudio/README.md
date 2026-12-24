# Deploy and Host VoiceStudio on Sealos

VoiceStudio is a self-hosted, local-first AI voice studio for voice cloning, voice design, transcription, dictation, video dubbing, and audiobook narration. This Sealos template runs the pinned CPU `0.6.2` image as one StatefulSet with persistent application data, preloaded AudioSeal watermark assets, a public HTTPS endpoint, and a required administrator API key.

![VoiceStudio official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/voicestudio/website-screenshot.webp)

## About Hosting VoiceStudio

The deployment creates one single-replica VoiceStudio StatefulSet, one `cache-audioseal` init container, one ConfigMap, one `1Gi` ReadWriteOnce claim mounted at `/data`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The FastAPI backend listens on port `3900` and serves the browser studio, setup wizard, model manager, local API, and OpenAI-compatible speech endpoints from the same origin. The official Docker Compose file is the runtime source for the image, port, data directory, health check, and server-mode authentication behavior.

The template includes two deliberate hosting additions beyond the upstream container entrypoint. A required `omni_api_key` input is injected as `OMNIVOICE_API_KEY` so every non-loopback browser session and API call is authenticated, and a `cache-audioseal` init container downloads and SHA-256 verifies the AudioSeal generator and detector checkpoints into `/data/cache/audioseal` before startup. The official OmniVoice model (`k2-fsa/OmniVoice`) remains an in-app installation: the first deployment downloads about `2.4GiB` of model weights into `/models/huggingface`, and users must review and accept its model license before synthesis. `/models` is part of the container writable layer, so Pod replacement clears the model cache and a quick in-app reinstall is required.

Live Sealos validation confirmed that the Pod became Ready and served `/health` on the CPU-only `8` CPU / `8192Mi` profile, the API key login flow created an HTTP-only browser session, a two-step setup accepted the model terms and installed OmniVoice, and both clone and voice-design synthesis produced valid 24kHz mono WAV files. Downloads matched the generated files byte for byte, AudioSeal detection returned `is_watermarked=true` with confidence `1.0`, project and voice-profile records survived Pod replacement, and `/data` persisted while `/models` had to be reinstalled.

## Common Use Cases

- **Local voice cloning**: Create a reusable voice profile from a short reference recording and synthesize new speech without uploading audio to a third-party service.
- **Text-to-speech voice design**: Describe speaker attributes such as gender, age, pitch, style, and accent to generate speech with no reference clip.
- **Audiobooks and long-form narration**: Use the studio, chapters, queue, and local models to produce long-form voice output on your own infrastructure.
- **Video dubbing and transcription**: Combine speech synthesis, transcription, translation engines, and timeline editing in one private workspace.
- **Dictation and accessibility**: Use the browser workspace for voice notes and browser-managed microphone input over the template's HTTPS hostname.
- **Automation and agent integration**: Call the authenticated local API for speech generation, watermark detection, model management, and project workflows.

## Dependencies for VoiceStudio Hosting

- A Sealos workspace able to schedule one StatefulSet replica with the validated `8` CPU and `8192Mi` memory limit profile.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass for `/data`; increase capacity or clean generated outputs when storing more than small test libraries.
- At least `6Gi` of ephemeral storage headroom for the container layer, the `3.04GiB` OmniVoice cache under `/models/huggingface`, temporary downloads, and runtime files.
- Outbound HTTPS access to `hf-mirror.com` during first start, during a new model download, and whenever `/models` is recreated after a Pod replacement. The initial AudioSeal preload downloads about `89MiB` of verified checkpoints.
- A required `omni_api_key` secret supplied at deployment time. Use a long random value with no whitespace; a 43-character URL-safe token generated with `python3 -c 'import secrets; print(secrets.token_urlsafe(32))'` is recommended.
- A modern browser for the studio UI. Local microphone recording uses browser permissions over the managed HTTPS endpoint; uploading an existing WAV, MP3, or M4A file requires no microphone.
- Optional `HF_TOKEN` credentials configured from **Settings → Credentials** for gated models, higher Hugging Face rate limits, or optional speaker diarization. The default OmniVoice model does not require a token in this deployment.
- Optional GPU acceleration is outside this prebuilt template. This template pins the CPU image; GPU deployments require a compatible cluster and the official CUDA or ROCm image variant.

### Deployment Dependencies

- [VoiceStudio official website](https://voicestudio.sh) - Product overview, editions, and project links.
- [VoiceStudio documentation](https://github.com/debpalash/VoiceStudio/tree/v0.6.2/docs) - Feature guides, engine details, API reference, licensing, and troubleshooting.
- [VoiceStudio GitHub repository](https://github.com/debpalash/VoiceStudio) - Source code, issues, release history, and project documentation.
- [VoiceStudio Docker installation guide](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/install/docker.md) - CPU, CUDA, and ROCm container instructions, environment variables, and server-mode authentication notes.
- [Official Docker Compose file](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/deploy/docker-compose.yml) - Upstream runtime contract for port `3900`, `OMNIVOICE_DATA_DIR`, `HF_HOME`, the API key, and health checks.
- [API authentication guide](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/api-auth.md) - Administrator API key, cookie session exchange, Bearer usage, rate limits, and remote access boundaries.
- [VoiceStudio v0.6.2 release](https://github.com/debpalash/VoiceStudio/releases/tag/v0.6.2) - Release assets and version history corresponding to the pinned image.
- [OmniVoice model card](https://huggingface.co/k2-fsa/OmniVoice) - Model architecture, capabilities, license statements, and upstream terms.
- [VoiceStudio GitHub issues](https://github.com/debpalash/VoiceStudio/issues) - Upstream bug reports and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/voicestudio`)**: Defines the VoiceStudio title, official website, GitHub repository, English and Chinese descriptions, icon, screenshot, README links, `ai` and `tool` categories, generated `app_name` and `app_host` defaults, and the required `omni_api_key` string input.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one fixed replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod sets `automountServiceAccountToken: false`, `terminationGracePeriodSeconds: 30`, and `seccompProfile: RuntimeDefault`.
- **Init container (`cache-audioseal`)**: Runs the pinned Alpine `3.23.3` image before the main container, mounts the same `/data` claim, and executes the ConfigMap-provided shell script. It downloads `generator_base.pth` and `detector_base.pth` from `hf-mirror.com`, verifies their SHA-256 digests, retries transient failures, reuses valid cached files, and writes both checkpoints to `/data/cache/audioseal`. It drops all Linux capabilities and disallows privilege escalation.
- **VoiceStudio main container (`${{ defaults.app_name }}`)**: Runs `docker.io/palashdeb/omnivoice-studio:0.6.2@sha256:004e24632d7ecf18654f4dae8d773ee070a52868dc799cb856dc53744da395d5`, serves the SPA, API, and WebSocket routes on named port `http` at `3900/tcp`, and mounts the `vn-data` claim at `/data`. It runs with the image's default runtime user, drops all Linux capabilities, and disallows privilege escalation.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the `cache-audioseal` preload script under key `vn-optvn-sealosvn-audiosealvn-initvn-sh`, mounted read-only at `/opt/sealos/audioseal-init.sh` in the init container through `subPath`.
- **Persistent volume claim (`vn-data`)**: A `volumeClaimTemplates` entry requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, carries the Sealos `path: /data` and `value: '1'` annotations, and mounts at `/data` for both containers. It holds the SQLite database, voice profiles, generated WAV files, settings, logs, and AudioSeal cache.
- **Temporary model cache (`/models/huggingface`)**: Lives in the container writable layer rather than a PVC. It stores the Hugging Face cache for OmniVoice and optional models; replacing the Pod discards it, so model weights must be installed again after pod recreation.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` on named port `http` and forwards traffic to container port `3900/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, `32m` request body limit, 64k request and proxy buffers, 300-second proxy read and send timeouts, and a 30-day cache rule for scripts, styles, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `VoiceStudio` opens the generated HTTPS root URL from Launchpad, Sealos Desktop, and Canvas; the SPA then routes to the browser login screen.
- **Runtime inventory**: One Template CR, one ConfigMap, one StatefulSet with one init container and one main container, one `1Gi` ReadWriteOnce PVC, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no external database, Redis, object storage bucket, Job, sidecar, or GPU resource.

**Configuration:**

- **Image and port**: The main container is pinned to `docker.io/palashdeb/omnivoice-studio:0.6.2@sha256:004e24632d7ecf18654f4dae8d773ee070a52868dc799cb856dc53744da395d5` with `imagePullPolicy: IfNotPresent`. The init container is pinned to `public.ecr.aws/docker/library/alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659`. VoiceStudio listens on `3900/tcp`; the Service maps `80` to that named port.
- **Required API key**: `omni_api_key` is required and injected as `OMNIVOICE_API_KEY`. It must be non-whitespace and should be a high-entropy secret. The browser exchanges it once at `POST /api/auth/session` for an opaque `ov_session` cookie, while API clients send `Authorization: Bearer <omni_api_key>`.
- **Server mode and hosts**: `OMNIVOICE_SERVER_MODE=1` enables headless server authentication behavior, `OMNIVOICE_ALLOWED_HOSTS=.${{ SEALOS_CLOUD_DOMAIN }}` allows the generated Ingress hostname, and `OMNIVOICE_ANALYTICS_DISABLED=1` disables optional product analytics. `TZ=Asia/Shanghai` sets the container timezone.
- **Data and model paths**: `OMNIVOICE_DATA_DIR=/data`, `AUDIOSEAL_CACHE_DIR=/data/cache`, `HF_HOME=/models/huggingface`, `HF_ENDPOINT=https://hf-mirror.com`, `PYTHONPATH=/app/backend`, and `PYTHONUNBUFFERED=1`. The persistent claim is only `1Gi`; the default OmniVoice cache is kept outside `/data` under `/models/huggingface`.
- **AudioSeal preload**: The init container fetches `generator_base.pth` with SHA-256 `7a845b5fbe9364a63a3909d8ab3fe064d13a76ae4c2e983573e08c69b7b51748` and `detector_base.pth` with SHA-256 `8a78e8a83584113523e161fc599fcab10fd0e94c04d2eb9d2fa1e9ec91ab69d9`. It retries up to six times with linear backoff and fails the Pod if it cannot place verified checkpoints in `/data/cache/audioseal`.
- **Public routes and ports**: `/` serves the login screen and studio SPA. `/health` returns JSON with version `0.6.2`; `/setup/status`, `/setup/preflight`, `/models/install`, `/models/licenses/*`, `/projects`, `/profiles`, `/generate`, `/audio/<id>.wav`, `/watermark/detect`, `/watermark/status`, and the OpenAI-compatible routes require the configured credential except for public shell assets. Unauthenticated protected requests return HTTP `401` with `{"detail":"API key required"}`; authenticated unknown routes return HTTP `404`.
- **Health probes**: Startup and liveness call `GET /health` on port `http`; readiness also calls `GET /health`. Startup runs every 5 seconds with a 5-second timeout and failure threshold `120` (10 minutes), readiness every 10 seconds with threshold `3`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod disables ServiceAccount token automounting, applies `RuntimeDefault` seccomp, disables privilege escalation, and drops all Linux capabilities in both containers. The Pod uses the image runtime users and relies on the mounted `/data` directory for persistent writes.
- **First-boot behavior**: The init container downloads or reuses the AudioSeal checkpoints, the backend starts and exposes the login page and setup APIs, and the first user login opens the setup wizard. The wizard checks system resources, selects model packs, records privacy preferences, and enters the studio. The `k2-fsa/OmniVoice` model must be reviewed, license-accepted, and installed before speech generation.
- **Restart behavior**: `/data` keeps the database, profiles, outputs, preferences, and AudioSeal checkpoints across Pod replacement. `/models` is ephemeral; after a 12-second warm Pod-ready cycle, `/setup/status` reported missing OmniVoice weights and reinstalling the model restored generation.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| `cache-audioseal` init container | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce shared at `/data` |
| VoiceStudio main container | 800m | 8 | 819Mi | 8192Mi | 1Gi ReadWriteOnce at `/data`; 1Gi / 6Gi ephemeral storage for `/models` |

Live Sealos tuning on 2026-12-18 and 2026-12-19 first tested `2` CPU / `4096Mi`, which peaked at `2.3827` cores, `4095.62Mi` memory, and `41.78%` throttled CFS periods, then `4` CPU / `8192Mi`, which peaked at `4.8774` cores and `4509.18Mi` with `19.74%` throttling. Both exceeded the CPU usage ceiling. The final `8` CPU / `8192Mi` profile completed model installation, license acceptance, warmup, clone and design synthesis, WAV downloads, watermark detection, API checks, and browser checks across a `601.64`-second sample (`263` samples). It recorded a `1.8013`-core CPU peak (`22.5%` of the limit), `4520.38Mi` working-memory peak (`55.2%` of the limit), `9` throttled periods out of `5307` (`0.17%`), zero OOM kills, zero restarts, and continuous readiness. Requests follow the Sealos ladder mapping as `800m` CPU and `819Mi` memory.

## Why Deploy VoiceStudio on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing the compute, storage, networking, and operations layer for a private voice studio:

- **One-click deployment**: Create the StatefulSet, AudioSeal init container, persistent claim, Service, ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Run the workload on managed Kubernetes resources and inspect StatefulSet status, Pods, PVCs, events, logs, and Services from Canvas.
- **Automatic public HTTPS**: Receive a certificate-backed hostname for the browser studio, cookie-authenticated APIs, and browser microphone access.
- **Persistent application data**: Keep SQLite records, cloned voice profiles, project state, generated audio, and AudioSeal checkpoints on a dedicated claim.
- **Pay-as-you-go resources**: Start from the measured `800m / 819Mi` request profile and give the CPU-only model the validated `8` CPU and `8192Mi` limits.
- **Canvas and AI dialog**: Review resources and resize CPU, memory, or storage interactively as workloads change.

## Deployment Guide

1. Open the [VoiceStudio template](https://sealos.io/products/app-store/voicestudio) and click **Deploy Now**.
2. Provide a strong random `omni_api_key` with no whitespace, confirm the generated application name and public host, and submit the deployment.
3. A typical deployment completes in 2-3 minutes after the image is available. First image pulls and model downloads can take several minutes; inspect Canvas for the StatefulSet, `cache-audioseal` init container, Pod, `vn-data` PVC, Service, Ingress, and App resources.
4. Wait for the Pod to report `1/1 Running` with zero restarts and for the `vn-data` PVC to report `Bound`. The init container downloads about `89MiB` of AudioSeal checkpoints before the application starts.
5. Open the generated HTTPS address or the App card. Enter the exact `omni_api_key` in the **API key** field and click **Connect**.
6. Follow the first-run wizard: confirm the system check, open **Model packs**, accept the OmniVoice license terms, install `k2-fsa/OmniVoice`, choose privacy preferences, and enter the studio.
7. Open **Settings → Models** and wait for the `2.4GiB` download to finish. Confirm that **VoiceStudio TTS (k2-fsa/OmniVoice)** reports **installed** and that `/models/install/status` has no active jobs before generating speech.
8. Create a short clean voice reference, save a voice profile, generate a clone and a voice-design clip, and download both WAV files. Confirm that `/data/voices`, `/data/outputs`, and `/data/omnivoice.db` exist in the Pod.
9. Open Canvas and inspect the StatefulSet log for repeated errors, OOM events, or restart loops.
10. Delete unused test voices, outputs, and deployments after validation.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>/`. VoiceStudio has no username/password account system, self-service signup, default administrator password, or email password recovery in this server deployment. Authentication uses the required deployment input `omni_api_key`, injected as `OMNIVOICE_API_KEY`.

1. Open the public HTTPS address in a modern browser. The SPA displays a remote-backend API key form before any protected data loads.
2. Paste the exact `omni_api_key` value into **API key** and click **Connect**. The browser submits it once to `POST /api/auth/session` and receives an opaque `ov_session` cookie with HttpOnly, Secure, SameSite=Strict, path `/`, and an eight-hour lifetime. The master key is not stored in browser storage.
3. After login, `GET /api/auth/whoami` reports an `admin_session` principal using the `cookie` transport. A wrong or missing credential returns HTTP `401` with `{"detail":"API key required"}` on protected routes and rejects WebSocket handshakes.
4. API clients bypass the browser exchange and send `Authorization: Bearer <omni_api_key>` directly on HTTPS requests. Use the same credential for `/v1/audio/speech` and other protected routes.
5. To rotate access, update `omni_api_key` in the deployment inputs or redeploy with a new value. Backend restart and key rotation invalidate existing sessions. There is no account-recovery flow; store the API key in a password manager before deployment.

## Using VoiceStudio

### First-run setup and model installation

The first authenticated visit opens a four-step wizard: **System check**, **Model packs**, **Privacy**, and **Enter studio**. The system check verifies Python, memory, free space, Hugging Face cache writability, GPU fallback, and outbound connectivity to `hf-mirror.com`. The validated CPU host reported a warning for GPU acceleration, which is expected on CPU nodes, and a passing preflight for `/models/huggingface` with more than `270GiB` free.

Under **Model packs**, review the OmniVoice license, accept the exact disclosure, and install `k2-fsa/OmniVoice`. The installed footprint was about `3.04GiB` in `/models/huggingface`, including the `3,267,470,260`-byte model payload. After installation, the backend can warm the model through `POST /setup/warmup`; live validation moved the model from loading to ready in about 4 seconds. The model manager also exposes optional ASR, dictation, diarization, translation, and LLM packs, each with its own size and license terms.

### Voice cloning and voice design

After entering the studio, open **Voice → Clone** to manage saved voices and upload or record a reference clip. A saved clone stores its reference WAV under `/data/voices`; generating speech with that profile produced a `3.02`-second, `145,004`-byte, 24kHz mono WAV in `23.06` seconds on the validated CPU profile. The downloaded `/audio/<id>.wav` matched the generated file's SHA-256 digest.

Open **Voice → Design** to create a voice from speaker attributes with no reference clip. The UI and API accept attributes such as `female, young adult, moderate pitch, american accent`, plus `whisper` as the base OmniVoice style. A design generation produced a `3.13`-second, `150,284`-byte WAV in `15.34` seconds, and the downloaded file again matched the generated WAV byte for byte. The generation response exposes metadata in `X-Audio-Id`, `X-Audio-Path`, `X-Audio-Duration`, `X-Gen-Time`, `X-Seed`, and `X-OmniVoice-Routing` headers.

Saved voices, project records, and outputs remain available after Pod replacement. Creating a project through `POST /projects` with a JSON `state` object and renaming it through `PATCH /projects/<id>` both persisted in `/data/omnivoice.db`. The browser **Projects**, **Voice profiles**, and **History** views loaded the persisted records after re-authentication.

### Audio watermarking

AudioSeal is enabled by default (`invisible_enabled=true`, `audioseal_available=true`, `visible_audio_enabled=false`, `visible_video_enabled=true`). Every generated WAV is processed through the watermark path. Validate a file with multipart `POST /watermark/detect` or inspect `GET /watermark/status`:

```bash
BASE=https://<app-host>.<Sealos domain>
TOKEN=<omni_api_key>

curl -sS "$BASE/watermark/status" \
  -H "Authorization: Bearer $TOKEN"

curl -sS -X POST "$BASE/watermark/detect" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@generated.wav;type=audio/wav"
```

In live validation, both a cloned-voice WAV and a voice-design WAV returned `is_watermarked=true`, `confidence=1.0`, `is_omnivoice=true`, `source="VoiceStudio"`, and the decoded 16-bit message. If `generator_base.pth` or `detector_base.pth` is missing or fails verification, the init container stops before the app starts so signed assets are not silently omitted.

### API access

Protected API routes accept the administrator key directly as a Bearer token over the managed HTTPS endpoint. The health route is public for probes:

```bash
BASE=https://<app-host>.<Sealos domain>
TOKEN=<omni_api_key>

curl -fsS "$BASE/health"
curl -fsS "$BASE/setup/status" -H "Authorization: Bearer $TOKEN"
curl -fsS "$BASE/profiles" -H "Authorization: Bearer $TOKEN"
curl -fsS "$BASE/projects" -H "Authorization: Bearer $TOKEN"
```

Generate speech from a saved clone profile or from voice-design instructions with multipart `POST /generate`. The downloaded audio is served from `/audio/<audio-id>.wav`:

```bash
curl -sS -X POST "$BASE/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -F "text=Hello from a self-hosted AI voice studio." \
  -F "profile_id=<voice-profile-id>" \
  -F "effect_preset=raw" \
  --output generated.wav

curl -sS -X POST "$BASE/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -F "text=Designing a clear voice for a private workspace." \
  -F "instruct=female, young adult, moderate pitch, american accent" \
  -F "effect_preset=raw" \
  --output designed.wav
```

The browser cookie session can call the studio APIs after sending the exact same-origin `Origin` and `X-VoiceStudio-CSRF: 1` headers on mutations. Direct API clients should use the Bearer header because no browser CORS preflight is required.

## Storage and Persistence

The `vn-data` claim is a `1Gi` ReadWriteOnce volume mounted at `/data`. It stores `/data/omnivoice.db`, `/data/voices`, `/data/outputs`, `/data/prefs.json`, `/data/omnivoice.log`, and `/data/cache/audioseal`. A validation run with two voice profiles, three generated WAV files, and project metadata used about `90.9MiB` of the claim, leaving `866.6MiB` free; the AudioSeal files alone account for about `89MiB`.

The OmniVoice weights are stored under `/models/huggingface`, outside the persistent claim. That directory carries the `3.04GiB` model cache and uses the main container's `ephemeral-storage` request of `1Gi` and limit of `6Gi`. Deleting and recreating the Pod cleared `/models` and caused `/setup/status` to report the model missing, while `/data` retained the SQLite database, voice profiles, generated outputs, and AudioSeal checkpoints. Reinstalling `k2-fsa/OmniVoice` from the Model packs page restored the cache and model functionality.

Keep `/data` for authoritative state and treat `/models` as a replaceable cache. For a cold backup, stop or scale the StatefulSet to zero, archive `/data`, and restart; model weights can be downloaded again. To grow storage, expand `vn-data` if the StorageClass supports volume expansion, or provision a larger claim and copy /data before starting VoiceStudio against the same application name. Avoid filling `/data`; delete unneeded outputs or keep generated audio outside the claim for large libraries.

## Scaling

This template intentionally fixes VoiceStudio to one replica with `spec.replicas: 1` and matching Launchpad min/max annotations. The app uses a ReadWriteOnce volume and a local SQLite database, so multiple replicas cannot safely share the same `/data` claim or model cache. Scale vertically by changing CPU, memory, or storage while keeping one replica.

Use the Sealos resource card or `kubectl set resources statefulset/<app-name>` and move one Sealos ladder step at a time. The validated baseline is `800m / 819Mi` requests and `8` CPU / `8192Mi` limits, with `1Gi / 6Gi` ephemeral storage for the model layer. CPU-only OmniVoice inference is compute-bound: `2` CPU / `4096Mi` recorded `41.78%` CFS throttling and `4` CPU / `8192Mi` recorded `19.74%`, while `8` CPU / `8192Mi` recorded `0.17%` and no OOM kills. For larger batches, more languages, or concurrent API requests, raise CPU and memory one step at a time and repeat a cold start, synthesis, log review, OOM check, and 60-second stability window.

For higher throughput, deploy additional independent instances instead of adding replicas to one StatefulSet, or move to a cluster-backed deployment with a GPU node and the official CUDA or ROCm image. The template exposes no horizontal autoscaler. The Ingress allows 300-second proxy read and send timeouts for long synthesis requests, and the Service remains a single ClusterIP target on port `80`.

## Troubleshooting

### The browser returns to the API key screen or APIs return HTTP 401

Confirm that the value entered in **API key** or sent as `Authorization: Bearer <key>` exactly matches the deployment input `omni_api_key`, including case and any punctuation. A missing or wrong key returns HTTP `401` with `{"detail":"API key required"}`. Browser sessions expire after eight hours and are also invalidated by a backend restart or key rotation. Re-enter the key after a Pod replacement. If the key is lost, update the deployment input and redeploy; there is no account recovery or password-reset flow.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="OMNIVOICE_API_KEY")].value}'
```

Never paste the master key into a public issue or ticket. Rotate it by redeploying with a new random value and reconnecting the browser.

### Model weights disappear after a Pod restart

`/models/huggingface` is a temporary container path, so replacing the Pod deletes the `3.04GiB` OmniVoice cache. The persistent `/data` claim keeps the database, profiles, outputs, and AudioSeal files, but `/setup/status` reports `models_ready=false` and lists `k2-fsa/OmniVoice` as missing. Open **Model packs** and install OmniVoice again, or call `POST /models/install` with `{"repo_id":"k2-fsa/OmniVoice"}`.

`/setup/status` can report `models_ready=true` as soon as install metadata is written, before all bytes finish downloading. Monitor `GET /models/install/status` until `jobs` is empty and wait for the Model packs progress to complete before generating. An interrupted download resumes or retries on the next install; do not start a second install for the same model while one is active.

### The app reports critically low disk space

VoiceStudio displays a warning when `/data` has less than `10GiB` free. On this template the claim is `1Gi`, so the storage page shows a critical warning even though the actual `3.04GiB` model cache lives on `/models` and the host has ample space. Preflight checks `/models/huggingface` for download capacity, while `/system/diagnose` checks `/data`. Keep at least a few hundred MiB free on `/data`, delete unneeded outputs or voices, or expand the claim before storing large durations or libraries. If generation fails during download, confirm both `/models` and `/data` have free space.

### Generation is slow, throttled, or OOMKilled

CPU-only neural TTS needs multiple cores and several gigabytes of memory. The `2` CPU / `4096Mi` tier exceeded its CPU limit and throttled `41.78%` of CFS periods; `4` CPU / `8192Mi` still throttled `19.74%`. Restore `8` CPU / `8192Mi` for reliable synthesis, and raise memory first if the Pod is OOMKilled during model load or long jobs. Confirm the Pod events and cgroup counters:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> top pod <pod-name>
kubectl -n <namespace> exec <pod-name> -c <app-name> -- sh -lc 'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.events'
```

The first generation after model load is slower than warm requests. Live validation measured `23.06` seconds for a cloned 3-second sentence and `15.34` seconds for a 3-second design clip on CPU. Use the queue for multiple takes and avoid forcing concurrent generations above the measured `8` CPU ceiling.

### Remote diagnostics return HTTP 403

`GET /system/diagnose` is a host-diagnostics endpoint restricted to loopback or a direct administrator API key. A browser `ov_session` cookie receives HTTP `403 {"detail":"loopback origin or admin API key required"}`, while `GET /api/settings/diagnostics` succeeds with the browser `ov_session` cookie in `0.6.2` (HTTP `200`). Use the Bearer key from a trusted terminal, inspect logs through Canvas, or query the Pod directly for host-level diagnostics.

### AudioSeal watermarking is unavailable

Check the init container log and the two checkpoint files:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c cache-audioseal --tail=200
kubectl -n <namespace> exec <pod-name> -c <app-name> -- ls -l /data/cache/audioseal
```

The init container must download both `generator_base.pth` and `detector_base.pth` and verify their SHA-256 digests. If egress to `hf-mirror.com` is blocked or `/data` is full, the init container retries six times and fails the Pod. After the files are present, confirm `/watermark/status` reports `audioseal_available=true` and `invisible_enabled=true`. The app can continue without watermarking if AudioSeal fails to load at runtime, so verify detection results after any storage or upgrade change.

### The Pod logs report Sortformer not found

Periodic `services.diarization_runtime Sortformer model not found ... LocalEntryNotFoundError` messages are informational on a fresh CPU install. Sortformer is an optional speaker-diarization model, not part of the required OmniVoice TTS pack, and does not affect clone synthesis, voice design, downloads, or watermark detection. Install and accept a supported diarization model from Model packs only if you need speaker separation; otherwise ignore these informational lines and verify that no `ERROR` or `Traceback` entries are accumulating for actual requests.

### Getting Help

- [VoiceStudio documentation](https://github.com/debpalash/VoiceStudio/tree/v0.6.2/docs)
- [VoiceStudio Docker guide](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/install/docker.md)
- [VoiceStudio GitHub issues](https://github.com/debpalash/VoiceStudio/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

VoiceStudio application code is licensed under the [GNU Affero General Public License v3.0 only](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE) (`AGPL-3.0-only`). The bundled `omnivoice` Python package is separately licensed under [Apache License 2.0](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE-NOTICE.md). Downloaded model weights are not covered by the application license.

The default `k2-fsa/OmniVoice` model card states that its pre-trained weights are non-commercial (`CC-BY-NC`, version unspecified) and its audio tokenizer carries separate Higgs Audio 2 and Meta Llama 3 terms. Review the [OmniVoice model card](https://huggingface.co/k2-fsa/OmniVoice), the [VoiceStudio license notice](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE-NOTICE.md), and the in-app model license disclosure before commercial deployment or redistribution. Each optional model carries its own terms. This Sealos template is distributed under the templates repository license.
