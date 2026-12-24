# Deploy and Host Bowerbird on Sealos

Bowerbird is a self-hosted, local-first research notebook for PDFs, documents, web pages, videos, recordings, and pasted text. It extracts and indexes sources on your own infrastructure, checks every quoted citation against its source, combines SQLite FTS5 keyword search with EmbeddingGemma semantic retrieval, and lets you choose any supported LLM provider for cited answers, reports, and study material.

![Bowerbird GitHub repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/bowerbird/website-screenshot.webp)

## About Hosting Bowerbird

This Sealos template deploys the pinned `ghcr.io/jolovicdev/bowerbird:0.2.1@sha256:0a3e322916ef2fc8ef2db804797d872996ea2faf52bc5c97f41af7bb567b9129` image as one hardened single-replica StatefulSet. A Rust server on port `7477` serves the bundled SvelteKit web application, JSON API, and SSE answer stream from the same origin. A `1Gi` ReadWriteOnce volume mounted at `/data` stores notebooks, source files, notes, conversations, settings, the SQLite index, and models downloaded on first use.

One required `bowerbird_token` input protects the deployment. The token is both the browser sign-in password and the API Bearer token; it must contain at least 16 characters because the server listens on a non-loopback address. A successful browser sign-in issues an HTTP-only, `SameSite=Strict`, `Secure` cookie valid for 30 days. There is no username, public registration, external database, cache, message queue, object storage bucket, or init container.

Live validation on 2026-12-21 covered sign-in, notebook creation, source ingestion, keyword search, opening a cited passage, note creation and autosave, the Settings page, notebook ZIP export, API authentication, and persistence across Pod replacements. The test cluster could not reach `huggingface.co`, so semantic indexing was validated after loading the six pinned EmbeddingGemma files with their expected SHA-256 hashes; ONNX embedding, hybrid search, and resource tuning then completed successfully. Keyword search and all non-LLM notebook workflows remained available without model access.

## Common Use Cases

- **Private research notebook**: Keep PDFs, books, reports, web pages, lecture recordings, and notes in a searchable library that stays on your own cluster.
- **Cited question answering**: Ask questions with any supported LLM provider and inspect the exact source passages behind each checked quotation.
- **Hybrid knowledge search**: Find exact terms with FTS5 BM25 and conceptually related passages with EmbeddingGemma vectors fused by reciprocal rank, without calling a chat model.
- **Study material and reports**: Turn selected sources into flashcards with Anki export, quizzes, mind maps, comparison tables, slide decks, infographics, audio overviews, study guides, briefings, timelines, or FAQs after configuring a model provider.
- **Portable plain-file notebooks**: Keep each notebook as an ordinary folder with Markdown notes, original sources, JSONL chats, TOML metadata, and a rebuildable SQLite index that can be exported as a ZIP archive.

## Dependencies for Bowerbird Hosting

- A Sealos namespace with capacity for one StatefulSet, one container, and one `1Gi` ReadWriteOnce volume. The validated resource profile uses requests of `200m` CPU and `102Mi` memory with limits of `2` CPU and `1024Mi` memory.
- A generated public HTTPS hostname backed by the Sealos wildcard certificate. The root TLS Ingress exposes the web app and API on `https://<app-host>.<Sealos domain>`.
- A secret value for the required `bowerbird_token` input containing at least 16 characters. Store it like a password; it grants full read and write access to every notebook.
- A modern browser for the web interface. Browser sign-in lasts 30 days; API clients can send the same token as `Authorization: Bearer <token>`.
- Outbound HTTPS access to `huggingface.co` when you want automatic first-use download of EmbeddingGemma (about 200 MB) for semantic search, OCR models for scanned PDFs, or local speech models. With unrestricted GitHub access, the embedded worker also downloads OCR assets from GitHub releases on first use.
- Outbound HTTPS access to source websites and YouTube when adding web links or captions. Bowerbird blocks links to private and loopback addresses by default because the template does not enable `--allow-private-links`.
- An LLM provider key or a reachable OpenAI-compatible model server when using answers, overviews, reports, study material, or web research. The default chat model is `deepseek-flash`; local source ingestion, keyword search, semantic search, notes, and ZIP export work without an LLM key.
- Optional outbound access to DuckDuckGo, SearXNG, Brave, Tavily, or Exa when using **Find sources on the web** in the Add sources dialog.

No external PostgreSQL, MySQL, MongoDB, Redis, Kafka, object storage, SMTP, or message broker is required.

### Deployment Dependencies

- [Bowerbird GitHub repository](https://github.com/jolovicdev/bowerbird) — Official project home, source code, release history, and issue tracker; Bowerbird does not publish a separate product website.
- [Bowerbird v0.2.1 source tree](https://github.com/jolovicdev/bowerbird/tree/v0.2.1) — Pinned upstream revision corresponding to commit `b11862031f3ae88233aadb03c5b40bba006d8ec0`.
- [Bowerbird upstream README](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md) — Product overview, feature guide, privacy model, data layout, and local development instructions.
- [Run with Docker guide](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md#run-with-docker) — Official single-container deployment with `127.0.0.1:7477`, `BOWERBIRD_TOKEN`, and the `/data` volume.
- [Official Dockerfile](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/Dockerfile) — Multi-stage Node.js UI build, Rust server build, and Debian runtime image for `amd64` and `arm64`.
- [Bowerbird container images](https://github.com/jolovicdev/bowerbird/pkgs/container/bowerbird) — Published GHCR image tags and digests.
- [Bowerbird releases](https://github.com/jolovicdev/bowerbird/releases) — Versioned release notes and supported desktop and server distributions.
- [Architecture documentation](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/ARCHITECTURE.md) — Notebook storage, extraction, indexing, retrieval, citations, and server design.
- [Third-party notices](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/THIRD_PARTY_NOTICES.md) — PDFium, ONNX Runtime, whisper.cpp, fonts, model licenses, and Gemma terms.
- [MIT license](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/LICENSE) — Full upstream open-source license text.
- [Bowerbird issues](https://github.com/jolovicdev/bowerbird/issues) — Upstream support, bug reports, and feature requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/bowerbird`)**: Declares the `Bowerbird` title, GitHub project URL, author `Dušan Jolović`, bilingual descriptions, template logo, GitHub screenshot, bilingual README links, the `ai` and `tool` categories, generated `app_name` and `app_host` defaults, and the required `bowerbird_token` password input.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It runs without init containers and uses UID/GID `1000:1000` with `fsGroup: 1000`.
- **Application container (`${{ defaults.app_name }}`)**: Starts with `tini` running `/app/bowerbird-server --addr 0.0.0.0:7477 --ui /app/ui`. The image contains the Rust server, built SvelteKit static UI, PDFium, ONNX Runtime, whisper.cpp, and bundled license assets. It serves `/` for the UI, `/api/*` for JSON endpoints, and `/api/notebooks/{slug}/ask` for streamed SSE answers.
- **Persistent volume claim (`vn-data-${{ defaults.app_name }}-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/data`. It stores notebooks under `/data/notebooks`, settings at `/data/settings.toml`, models under `/data/bowerbird/models`, and temporary files through `TMPDIR=/data` because the root filesystem is read-only.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes port `80` and forwards it to the named `http` container port `7477`.
- **TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to Service port `80`, uses `${{ SEALOS_CERT_SECRET_NAME }}`, redirects HTTP to HTTPS, declares the standard `32m` `proxy-body-size` annotation, disables proxy and request buffering for SSE streaming, sets 300-second proxy read and send timeouts, and caches JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Bowerbird` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One StatefulSet, one application container, one `1Gi` ReadWriteOnce volume, one ClusterIP Service, one root TLS Ingress, and one App entry. The template has no separate database, cache, ObjectStorageBucket, init container, Job, CronJob, HPA, ConfigMap, or custom Secret resource.

**Configuration:**

- **Pinned image**: The container uses `ghcr.io/jolovicdev/bowerbird:0.2.1@sha256:0a3e322916ef2fc8ef2db804797d872996ea2faf52bc5c97f41af7bb567b9129`, built from upstream tag `v0.2.1` at commit `b11862031f3ae88233aadb03c5b40bba006d8ec0`. Upstream publishes Linux images for `amd64` and `arm64`.
- **Generated names and public origin**: `app_name` and `app_host` default to `bowerbird-${{ random(8) }}`. The Ingress host, TLS host, and App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **HTTP port and public routes**: The container listens on `0.0.0.0:7477`, and the Service maps port `80` to `7477`. The browser application is served at `/`, Settings at `/settings`, and each notebook at `/n/<slug>`. The JSON API lives under `/api`, including `/api/login`, `/api/notebooks`, `/api/notebooks/<slug>/sources/*`, `/api/notebooks/<slug>/search`, `/api/notebooks/<slug>/notes`, `/api/notebooks/<slug>/export`, and `/api/settings`.
- **Health probes**: Startup, readiness, and liveness probes all issue HTTP `GET /` on named port `http`. Startup checks run every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 6; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Required authentication input**: `bowerbird_token` is a required password input and maps to `BOWERBIRD_TOKEN`. The server refuses to start on a non-loopback address when the token contains fewer than 16 characters. The token is simultaneously the web sign-in password and the API Bearer token.
- **Sign-in session**: `POST /api/login` with `{"password":"<bowerbird_token>"}` returns HTTP `204` and sets `bowerbird_session` with `Path=/api`, `Max-Age=2592000`, `HttpOnly`, `SameSite=Strict`, and `Secure` when behind the HTTPS Ingress. The cookie stores a SHA-256-derived session value, so changing the token invalidates every existing browser session.
- **API authentication**: Every `/api/*` request except `/api/login` requires either the `bowerbird_session` cookie or `Authorization: Bearer <bowerbird_token>`. Missing or incorrect credentials return HTTP `401`; the sign-in endpoint serializes attempts and delays wrong passwords by one second.
- **Persisted paths and environment**: `BOWERBIRD_HOME=/data/notebooks`, `BOWERBIRD_CONFIG=/data/settings.toml`, `XDG_DATA_HOME=/data`, `HOME=/data`, and `TMPDIR=/data` keep all writable state on the `1Gi` claim while the root filesystem stays read-only.
- **Notebook layout**: Each notebook is a plain folder under `/data/notebooks/<slug>` containing `notebook.toml`, `sources/`, `notes/<id>.md`, `chats/<id>.jsonl`, `studio/<id>.json`, `guide.json`, and `.bowerbird/index.sqlite`. The SQLite index is a cache rebuilt when missing or created by another index version; original sources and notes remain portable files.
- **Search and embedding pipeline**: Source extraction produces passages indexed in SQLite FTS5 with BM25. A background worker loads EmbeddingGemma, computes normalized vectors in batches of eight, and stores them in the same SQLite index. Search fuses keyword and vector ranks by weighted reciprocal rank and needs no LLM call.
- **Local model downloads**: EmbeddingGemma 4-bit (about 200 MB, including a 193 MB weights file) downloads on the first source into `/data/bowerbird/models/embeddinggemma` from a pinned Hugging Face revision and is checked against recorded SHA-256 hashes. OCR models download into the same model directory on the first scanned PDF: about 12 MB for Latin and 8 to 16 MB more for each other script. Whisper transcription and Kokoro voice models download when recordings or audio overviews are first used. Automatic downloads require outbound HTTPS to Hugging Face or GitHub as documented by upstream.
- **LLM and search settings**: The default chat model is `deepseek-flash`. Settings accepts any `genai`-supported provider, a prefixed model name such as `groq::model-name`, an optional helper model, thinking levels, reusable profiles, and an OpenAI-compatible server such as Ollama, LM Studio, or llama.cpp. Provider keys and settings are stored in `/data/settings.toml`; `DEEPSEEK_API_KEY` and equivalent environment variables are also recognized by upstream. The web search selector supports DuckDuckGo, SearXNG, Brave, Tavily, and Exa, and the OCR selector covers Latin, Cyrillic, Chinese/Japanese/English, Korean, Arabic, Devanagari, Greek, Thai, Tamil, and Telugu scripts.
- **Source ingestion and limits**: Upstream accepts PDF, Word (`.docx`), EPUB, Markdown, plain text, web pages, YouTube captions, audio/video recordings (including MP3, M4A, WAV, MP4, MOV, and MKV), folders, and ZIP archives. The application accepts up to 200 MB per request and rejects larger bodies with HTTP `413`. The template declares the required `32m` `nginx.ingress.kubernetes.io/proxy-body-size` annotation; on clusters whose ingress enforces that annotation, raise it (for example to `210m` to cover the 200 MB application limit) when importing a single file above 32 MB. Scanned PDFs use local PP-OCRv5 and recordings use local Whisper once their models are available.
- **Runtime security**: The Pod sets `automountServiceAccountToken: false`, `terminationGracePeriodSeconds: 30`, non-root UID/GID `1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, drops all Linux capabilities, and enforces `readOnlyRootFilesystem: true`.
- **First-boot behavior**: The server starts with an empty notebook library and serves the sign-in page. No notebook, user, API key, or model is pre-seeded. The token supplied at deployment is required before the first request to the UI or API succeeds.
- **Timezone**: The template sets no custom timezone variable; the container follows UTC and logs with UTC timestamps.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bowerbird container (`${{ defaults.app_name }}`) | 200m | 2 | 102Mi | 1024Mi | One `1Gi` ReadWriteOnce claim on `openebs-backup`, mounted at `/data` |

Live tuning on 2026-12-21 used container cgroup metrics from `/sys/fs/cgroup/cpu.stat`, `memory.current`, and `memory.events` across fresh StatefulSet rollouts. The initial `500m / 256Mi` tier crashed with `OOMKilled` (exit code `137`) while loading EmbeddingGemma, and the next tier, `500m / 512Mi`, also terminated with `OOMKilled` at a `511.51Mi` memory peak with a restart count of `2`. The `500m / 1024Mi` tier completed cold start and semantic indexing of a 10-chunk notebook but peaked at `0.5065` CPU cores (`101.3%`) with `57/265` throttled CFS periods (`21.51%`), exceeding both CPU acceptance limits. The `1` CPU / `1024Mi` tier peaked at `1.0174` cores (`101.7%`) with `10/245` throttled periods (`4.08%`). The final `2` CPU / `1024Mi` tier recorded 64 samples over 105.06 seconds after a fresh rollout: CPU peaked at `1.1783` cores (`58.92%`), CFS throttling stayed at `0/242` periods (`0.0%`), memory peaked at `943.71Mi`, and the Pod recorded zero OOM kills, zero restarts, continuous readiness, and successful login, notebook creation, 10-chunk embedding, semantic search, note creation, and ZIP export.

## Why Deploy Bowerbird on Sealos?

- **One-click deployment**: Create the StatefulSet, persistent volume, Service, TLS Ingress, and App entry from one reviewable Sealos template.
- **Local-first private data**: Notebooks, originals, notes, chats, search indexes, API keys, and models remain on a persistent volume inside your own cluster.
- **Hybrid retrieval without an LLM**: SQLite FTS5 keyword search and EmbeddingGemma vector search work inside the Pod; an external chat model is optional for research search.
- **Provider flexibility**: Choose DeepSeek, OpenAI, Anthropic, Gemini, Groq, OpenRouter, Ollama, or another compatible provider and switch presets from Settings or per notebook.
- **Checked citations**: Answers quote source passages, and Bowerbird verifies each quotation against the cited passage before presenting it.
- **Portable notebooks**: Each notebook is a plain folder plus a rebuildable SQLite cache, and the UI exports a ZIP archive containing sources, notes, metadata, and BibTeX references.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirects, the standard `32m` Ingress body annotation, and buffering disabled for streamed answers.
- **Kubernetes-native operations**: Inspect the StatefulSet, Pod, Service, Ingress, and PVC in Canvas and adjust resources through native Kubernetes controls.
- **Measured resource baseline**: Start from the validated `200m / 102Mi` requests and `2` CPU / `1024Mi` limits that keep EmbeddingGemma cold starts below 70% CPU with zero CFS throttling and zero OOM kills.
- **Pay-as-you-go scaling**: Increase CPU or memory through Canvas resource cards when notebooks, OCR, transcription, or model usage grows.
- **Canvas, AI dialog, and resource cards**: Review topology, logs, events, and resource health in one workspace and apply targeted changes there.
- **Open-source control**: Run an MIT-licensed research notebook on infrastructure you control while keeping your files and keys private.

## Deployment Guide

1. Open the [Bowerbird template](https://sealos.io/products/app-store/bowerbird) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. Enter a strong `bowerbird_token` of at least 16 characters and store it securely; the deployment cannot start with a shorter token. Pulling the pinned image, binding the `1Gi` volume, and passing all probes typically takes 2-3 minutes.
3. Open Canvas after deployment and confirm the StatefulSet is `1/1 Ready`, the Bowerbird Pod is `Running` with zero restarts, the `vn-data-<app-name>-0` PVC is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect the startup logs and confirm the public entry responds:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
curl -fsSI "https://<app-host>.<Sealos domain>/"
```

The server logs `Listening on 0.0.0.0:7477 without TLS. Anyone who can reach it and has the token can read your notebooks.` followed by `Bowerbird is running at http://0.0.0.0:7477/. Sign in with BOWERBIRD_TOKEN.` The root URL returns the sign-in HTML page.

5. Open `https://<app-host>.<Sealos domain>/` in a browser. Enter the exact `bowerbird_token` value on the **Sign in** page and click **Sign in**. There is no username or default account. The browser keeps a secure session for 30 days.
6. Click **New notebook**, enter a name, and click **Create**. The notebook opens at `/n/<slug>` with an empty Contents sidebar.
7. Click **+ Add a source**. Choose one of the local file/folder controls, open **Paste text** and provide a title and body, add one or more web/YouTube links, or use **Find sources on the web** after configuring a search backend. Live validation added a titled pasted source, which appeared as source `A` with 4 indexed chunks.
8. Wait for keyword indexing to finish. The Contents panel shows the source and its chunk count immediately after extraction. When EmbeddingGemma is available, a status line shows the search-model download and vector progress and then disappears after all passages are indexed.
9. Click **Search** or press `Ctrl+K`, enter a query, and inspect results across passages, notes, and chats. Live validation searched for `Kubernetes persistent storage`, returned two matching passages from source `A`, and opened the first passage with the query highlighted.
10. Optionally click **+ New note**, enter a title and Markdown body, and confirm the **Saved** status. Live validation created `Verification Summary`; the notebook, source, and note remained present after multiple Pod replacements.
11. To export the current notebook, click **Export > ZIP**. Live validation downloaded `sealos-verification.zip`, containing `notebook.toml`, `sources/`, `notes/`, and `references.bib`. **Export > BibTeX** downloads the bibliography separately.
12. To enable LLM answers, open **Settings**, keep `deepseek-flash` or enter another model/provider, paste the provider API key or set a reachable **Your own server** URL, and click **Test model and key**. Optional helper models, thinking level, saved profiles, web search backend, and OCR script are configured on the same page.
13. For semantic search on a new installation, allow HTTPS access to `huggingface.co` so the first source can download the pinned EmbeddingGemma files into `/data/bowerbird/models/embeddinggemma`. If your network blocks Hugging Face, see the Troubleshooting section; keyword search and notes remain functional.
14. Before deleting the Instance, export each notebook as a ZIP archive and copy any needed files from `/data`. Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App, and derived PVC.

## Using Bowerbird

### Login and Access

Bowerbird uses one deployment-wide token instead of user accounts. The required `bowerbird_token` input supplies the only credential; it must contain at least 16 characters and is shared by all users with access to the deployment.

1. Open `https://<app-host>.<Sealos domain>/`. An unauthenticated browser is shown **Sign in · Bowerbird** with a single **Password** field.
2. Enter the `bowerbird_token` value exactly and click **Sign in**. The server verifies the password with constant-time comparison, returns HTTP `204`, and sets the 30-day `bowerbird_session` cookie with `Path=/api`, `HttpOnly`, `SameSite=Strict`, and `Secure` behind the HTTPS Ingress.
3. The browser redirects to the notebook library. No username, email address, registration flow, or default credential exists.
4. API clients can use either the cookie or a Bearer header:

```bash
curl -fsS "https://<app-host>.<Sealos domain>/api/notebooks" \
  -H "Authorization: Bearer <bowerbird_token>"
```

Requests without valid credentials return HTTP `401` with `Missing or wrong access token.` There is no password reset email. To rotate or recover the credential, update `BOWERBIRD_TOKEN` to a new value of at least 16 characters and restart the Pod; every existing 30-day browser session becomes invalid immediately. Clearing site data in a browser removes that browser's cookie. Because the token grants full access to every notebook, keep it out of screenshots, logs, chat messages, and public repositories.

### Notebooks, Sources, and Search

The library page lists every notebook folder in `/data/notebooks`. **New notebook** creates a folder and opens `/n/<slug>`, where the sidebar shows sources, study tools, and notes, and the main area shows the source reader, search pane, or note editor.

- **Add sources**: Drag files onto the page or use **Add a source** for local files, folders, pasted text, single links, bulk links, or web research. Upstream supports PDF, Word, EPUB, Markdown, plain text, web pages, YouTube captions, audio/video, and ZIP archives. The application accepts uploads up to 200 MB per request. The template declares the standard `32m` `proxy-body-size` annotation; raise it (for example to `210m`) if your cluster's ingress enforces it and you import a single file larger than 32 MB.
- **Extraction and indexing**: Bowerbird stores the original under `sources/`, extracts text with page boundaries and a heading tree, splits passages at section boundaries, and builds the SQLite FTS5 index. Scanned PDFs and recordings are processed in the background with OCR or Whisper once their local models are present.
- **Keyword and semantic search**: FTS5 BM25 results are available as soon as indexing finishes. When EmbeddingGemma is ready, background vectors are blended with keyword ranks by weighted reciprocal rank. The search pane searches passages, notes, and conversations without calling a language model, and a toggle includes switched-off sources.
- **Source controls**: Each source has a letter such as `A`, a title, a chunk count, and an enable/disable switch. You can rename or remove a source; removing it updates the notebook's `notebook.toml` and index. Source identifiers derive from content hashes so adding identical content again is deduplicated.
- **Citations and notes**: Answers quote passages using labels such as `A12`; Bowerbird verifies each quote against the cited source and marks unverified claims. Use **+ New note** to edit Markdown with headings, lists, bold, italic, and quotes. Notes save automatically, can be searched, and can be added back as a source.
- **Notebook export**: **Export > ZIP** builds a portable notebook archive containing `notebook.toml`, original sources, Markdown notes, and `references.bib`. **Export > BibTeX** downloads the bibliography alone.

### Study Material, Reports, and Web Research

The sidebar exposes study and reporting tools alongside sources and notes. These model-backed workflows require a working LLM configuration in Settings:

- **Study sets**: Flashcards with optional Anki export, quizzes, mind maps, comparison tables, slide decks (PPTX), infographics, and audio overviews.
- **Reports**: Study guides, briefings, timelines, FAQs, or custom reports written into notes with checked citations.
- **Web research**: **Find sources on the web** sends research queries to the configured backend (DuckDuckGo, SearXNG, Brave, Tavily, or Exa) and adds selected results as sources.
- **Settings**: The default answer model is `deepseek-flash`. Enter a provider API key or a self-hosted OpenAI-compatible server, optionally set a helper model for query translation, Deep search outlines, and web research, choose thinking level, and save reusable profiles. The **Test model and key** action sends one short message.

Without an LLM key, Bowerbird shows `Couldn't write an overview. No API key for DeepSeek. Add one in Settings.` and still supports source ingestion, keyword search, notes, semantic indexing, and exports. To use Ollama on another computer, enter its reachable URL under **Your own server** and expose it with `OLLAMA_HOST=0.0.0.0`; `localhost` inside the container refers to the Bowerbird Pod itself.

### Persistence and Data Layout

All persistent state lives on the `1Gi` `vn-data` claim mounted at `/data`:

- `/data/notebooks/<slug>/notebook.toml`: notebook title, answer style, and ordered sources with letters.
- `/data/notebooks/<slug>/sources/`: original uploaded or fetched files, OCR text, transcripts, and extracted assets.
- `/data/notebooks/<slug>/notes/<id>.md`: Markdown notes.
- `/data/notebooks/<slug>/chats/<id>.jsonl`: saved conversations with citations.
- `/data/notebooks/<slug>/studio/<id>.json`: flashcards, quizzes, and other generated study sets.
- `/data/notebooks/<slug>/guide.json`: generated overview and suggested questions.
- `/data/notebooks/<slug>/.bowerbird/index.sqlite`: FTS5 index and passage vectors, rebuilt when missing or from another index version.
- `/data/settings.toml`: chat model, provider keys, helper model, profiles, web search backend, and OCR script.
- `/data/bowerbird/models/`: downloaded EmbeddingGemma, OCR, transcription, and voice models.

Live validation confirmed that the notebook, pasted source, and `Verification Summary` note survived repeated Pod replacements at the same persistent volume. Copying a notebook folder backs up its sources, notes, chats, and metadata; the index cache recreates itself. Use **Export > ZIP** for a portable notebook archive, and snapshot the full `/data` volume when you need a complete instance backup including settings and downloaded models.

## Scaling

The StatefulSet is intentionally fixed to one replica by `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. Notebook folders, the embedded SQLite index with vectors, and the ReadWriteOnce `/data` claim are local to one Pod; running multiple replicas would require shared storage locking, shared session and index coordination, and a redesign beyond this template. No HorizontalPodAutoscaler is included.

Scale vertically through Canvas resource cards or by editing the StatefulSet resources, changing one dimension at a time and waiting for the replacement Pod. The validated starting profile is:

- **CPU**: request `200m`, limit `2`.
- **Memory**: request `102Mi`, limit `1024Mi`.

Keep at least `1024Mi` memory when EmbeddingGemma semantic search is enabled; `256Mi` and `512Mi` both produced real `OOMKilled` restarts during model loading. Keep `2` CPU for semantic indexing or concurrent users; `500m` and `1` CPU exceeded the 70% peak CPU acceptance threshold on embedding workloads. After changing resources, verify login, a source addition that triggers embedding, search, note saving, zero OOM kills, zero readiness flaps, CPU peak below 70% of the limit, and CFS throttling below 10% over at least 60 seconds.

The initial `1Gi` volume holds notebooks plus the roughly 209 MB EmbeddingGemma model and leaves room for a personal low-load library. Expand the PVC when you add large PDFs, long recordings, OCR scripts, or speech models; if `openebs-backup` supports online expansion, update the claim and then restart the Pod. If the storage class cannot expand in place, back up `/data`, recreate the claim with a larger size, restore the files, and repoint the StatefulSet.

## Troubleshooting

### Pod Is OOMKilled on the First Source

**Symptom:** Adding the first source causes the Pod to restart and `kubectl describe pod` shows `OOMKilled`, exit code `137`, or restart count increases while ONNX Runtime loads EmbeddingGemma.

**Cause and fix:** The initial `256Mi` and `512Mi` tiers are too small for the quantized 300M-parameter embedding model and ONNX Runtime working set. Raise the memory limit to `1024Mi` and use `2` CPU with `200m / 102Mi` requests. Check current cgroup usage and OOM events:

```bash
kubectl -n <namespace> exec <app-name>-0 -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

### Search by Meaning Is Off or the Model Download Fails

**Symptom:** Under Sources, the UI reports `Search by meaning is off: Couldn't download onnx/model_q4.onnx: error sending request for url (https://huggingface.co/...)` or `Search by meaning is off: ... The search model failed to load.` Keyword search continues to work.

**Cause and fix:** Bowerbird v0.2.1 downloads the pinned EmbeddingGemma graph, external weights, tokenizer, and configuration files from `huggingface.co` on the first source and verifies their SHA-256 values. Confirm the namespace can resolve and reach `huggingface.co` and its CDN over HTTPS. In a network that blocks Hugging Face, preload the six upstream files from commit `5090578d9565bb06545b4552f76e6bc2c93e4a66` into `/data/bowerbird/models/embeddinggemma` with their exact relative paths and hashes, then restart the Pod or reopen the notebook so the background worker retries. The files are `onnx/model_q4.onnx`, `onnx/model_q4.onnx_data`, `tokenizer.json`, `config.json`, `special_tokens_map.json`, and `tokenizer_config.json`. The model occupies about 209 MB on the volume.

### Overview, Answers, Reports, or Study Material Fail with a Missing API Key

**Symptom:** The notebook shows `Couldn't write an overview. No API key for DeepSeek. Add one in Settings.` or asking a question returns a provider error.

**Cause and fix:** Source ingestion, local search, notes, and exports do not call an LLM, while overviews, answers, reports, study sets, and web research do. Open **Settings**, select a supported model, and paste the matching provider key or configure a reachable OpenAI-compatible server under **Your own server**. Click **Test model and key** to confirm connectivity. For Ollama on another machine, bind it with `OLLAMA_HOST=0.0.0.0` and enter a URL reachable from the Pod.

### Sign-In Fails or Existing Sessions Stop Working

**Symptom:** `/api/login` returns HTTP `401`, the Pod exits with code `2`, or every browser must sign in again.

**Cause and fix:** The only credential is `bowerbird_token`. The server rejects tokens shorter than 16 characters when bound to `0.0.0.0:7477`; supply a compliant value. Verify that the browser or API uses the exact token, without trailing whitespace. Changing `BOWERBIRD_TOKEN` changes the derived session hash and invalidates all existing cookies immediately; sign in again with the new value. Clear stale cookies for the host if the browser keeps sending an obsolete session.

### Upload Fails or the Persistent Volume Fills

**Symptom:** A file upload returns an error, the page stalls, or Pod logs report no space left on `/data`.

**Cause and fix:** Upstream limits one upload request to 200 MB and returns HTTP `413` above that limit. The template declares the required `32m` `nginx.ingress.kubernetes.io/proxy-body-size` annotation; if your cluster's ingress enforces it and a large file returns HTTP `413`, raise the annotation (for example to `210m` to cover the 200 MB application limit) or split the file before importing. The `1Gi` volume is shared by notebooks, originals, OCR and transcription outputs, the SQLite index, settings, and models; the EmbeddingGemma cache alone uses about 209 MB. Remove unused notebooks or expand the PVC, and verify free space with `kubectl -n <namespace> exec <app-name>-0 -- df -h /data`.

### Pod Fails to Start, Site Is Unreachable, or Private Links Are Refused

**Symptom:** The Pod is in `CrashLoopBackOff`, the generated HTTPS URL returns a gateway error, or adding a URL fails for a private address.

**Cause and fix:** First check `kubectl -n <namespace> describe pod <app-name>-0` and logs for token validation errors, image pull errors, or PVC binding failures. Ensure `bowerbird_token` has at least 16 characters, the `1Gi` PVC is `Bound`, and the Service selects the Pod. Bowerbird intentionally refuses links to loopback, private, and link-local addresses because the template does not pass `--allow-private-links`; upload local files directly or expose the target on a public HTTPS URL. For additional help, consult the [Bowerbird repository](https://github.com/jolovicdev/bowerbird), [upstream README](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md), and [issue tracker](https://github.com/jolovicdev/bowerbird/issues).

## License

Bowerbird is released under the [MIT License](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/LICENSE). The image bundles third-party components including PDFium, ONNX Runtime, whisper.cpp, Literata, and open-source Rust and npm packages; the [THIRD_PARTY_NOTICES.md](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/THIRD_PARTY_NOTICES.md) file and `licenses/` directory in the image list their terms. EmbeddingGemma model files downloaded at runtime are covered by the Gemma Terms of Use referenced in those notices.
