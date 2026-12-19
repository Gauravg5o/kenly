# Architectural Decisions

This document records key technical decisions and trade-offs in Kenly.

## 1. Same-Origin API Proxy for Cloudflare + Render Deployment

### Context

Kenly's frontend runs on Cloudflare (Workers/Pages via `@opennextjs/cloudflare`) and its Express API runs on Render. Those services live on different sites (for example `app.kenly.io` vs `kenly-api.onrender.com`, or `*.pages.dev` vs `*.onrender.com`).

Session tokens (`kenly_access_token`, `kenly_refresh_token`) are stored in `httpOnly` cookies, and CSRF protection uses a readable `kenly_csrf_token` cookie paired with an `X-CSRF-Token` request header.

If the browser calls the Render backend directly across sites:

- `SameSite=Lax` cookies are omitted on cross-site `fetch` requests (`POST`/`PUT`/`PATCH`/`DELETE` and credentialed XHR/fetch).
- Switching to `SameSite=None; Secure` still fails in browsers that block third-party cookies by default (Safari ITP, Firefox ETP, privacy-hardened Chrome) and prevents `document.cookie` on the frontend origin from reading `kenly_csrf_token` set on the backend domain.

### Decision

Route all browser API traffic through a same-origin catch-all Next.js App Router Route Handler at `frontend/src/app/api/v1/[...path]/route.ts`, forwarding requests server-to-server to `BACKEND_ORIGIN` (`/api/v1/*`).

- Frontend `apiClient.ts` sends requests to relative `/api/v1/*` paths with `credentials: 'same-origin'`.
- Cookies keep `sameSite: 'lax'` and omit `Domain` so the browser binds them as first-party cookies on the frontend host.
- Backend sets `secure: true` whenever `NODE_ENV === 'production'` and `FRONTEND_ORIGIN` uses `https://`.
- The proxy forwards safe request headers (`cookie`, `content-type`, `accept`, `origin`, `x-csrf-token`, forwarding headers) and replays every `Set-Cookie` header individually using `headers.getSetCookie()`.
- Backend keeps `CORS` restricted to `FRONTEND_ORIGIN` and `csrfProtectionMiddleware` active as defense-in-depth.

### Why a Route Handler instead of `next.config.ts` `rewrites()`

- **Runtime configuration**: `next.config.ts` `rewrites()` evaluates environment variables at build time, whereas the Route Handler reads `BACKEND_ORIGIN` at request runtime from Cloudflare Workers environment bindings or Node `process.env`.
- **Multi-cookie preservation**: Replaying `headers.getSetCookie()` guarantees multiple `Set-Cookie` headers (`kenly_access_token`, `kenly_refresh_token`, `kenly_csrf_token`) are never collapsed or rewritten incorrectly.
- **Streaming compatibility**: Returning `upstreamResponse.body` directly keeps SSE responses (Phase 3 chat streaming) unbuffered through `@opennextjs/cloudflare`.

### Trade-offs

- **Extra network hop**: Every API call hops Browser -> Cloudflare Worker -> Render instead of Browser -> Render directly, adding minor edge-to-origin latency.
- **Request/response handling**: Large file uploads and SSE streams pass through the Worker; uploads must stay within Worker body/memory limits (enforced via backend upload size validation in Phase 2).
- **Origin header dependency**: Mutations forwarded through the proxy preserve the browser `Origin` header, so backend `FRONTEND_ORIGIN` must match the public frontend URL exactly.

## 2. Real Client IP Forwarding and Express `trust proxy`

### Context

Because API calls pass through `Browser -> Cloudflare Worker -> Render Edge Proxy -> Express`, a naive `X-Forwarded-For` forward or `trust proxy = 1` causes Express `req.ip` (and `express-rate-limit`) to resolve to the Cloudflare Worker's egress IP instead of the end user's IP. That would cause one user hitting rate limits to lock out unrelated users sharing the same edge proxy.

### Decision

1. **Proxy IP extraction (`frontend/src/lib/apiProxy.ts`)**: `buildUpstreamHeaders` resolves the client IP in priority order: Cloudflare's authoritative `cf-connecting-ip`, then `x-real-ip`, then the leftmost entry of `x-forwarded-for`. When `cf-connecting-ip` is present, any client-supplied `x-forwarded-for` is overwritten so clients cannot spoof their IP before reaching Express.
2. **Express `trust proxy = 2` (`TRUST_PROXY_HOPS = 2` in `backend/src/config/constants.ts`)**:
   - Hop 1 is Render's edge reverse proxy (which appends the Cloudflare Worker egress IP to `X-Forwarded-For`).
   - Hop 2 is our Cloudflare same-origin API proxy (which sets `X-Forwarded-For: <clientIp>`).
   - With `trust proxy = 2`, Express strips both trusted hops from the right and resolves `req.ip` to `<clientIp>` in production (`203.0.113.10, 172.64.0.1` -> `203.0.113.10`) and locally when only 1 hop is present (`203.0.113.10` -> `203.0.113.10`).

### Trade-offs

- **Numeric hop count vs IP CIDR allow-list**: Using `TRUST_PROXY_HOPS = 2` avoids maintaining dynamic Cloudflare/Render IP lists in application config, at the cost of assuming direct Render URL access is blocked from unauthenticated callers (closed by the `X-Proxy-Secret` check below).

## 3. Shared Proxy Secret (`X-Proxy-Secret`) Between Cloudflare Proxy and Render

### Context (Render Direct-Access Threat)

Render assigns every backend service a public `*.onrender.com` URL. Even though browser traffic routes through the Cloudflare same-origin proxy, an attacker who discovers the Render URL can send requests directly to Render, bypassing Cloudflare entirely:

- **Client IP & rate-limit spoofing**: With `TRUST_PROXY_HOPS = 2`, Render adds only 1 hop for a direct caller, so a forged `X-Forwarded-For` header from an attacker hitting Render directly would be trusted by Express `req.ip` and bypass per-IP rate limiting.
- **Edge protection bypass**: Attackers could hit `/api/v1/*` directly without passing through Cloudflare's WAF, DDoS filtering, or `cf-connecting-ip` normalization.

### Decision

Require a server-only shared secret (`PROXY_SHARED_SECRET`, minimum 32 characters, validated by Zod in both `frontend/src/lib/env.ts` and `backend/src/config/env.ts`) on all proxied backend traffic:

1. **Frontend proxy (`frontend/src/lib/apiProxy.ts`)**: `buildUpstreamHeaders` sets `x-proxy-secret` to `PROXY_SHARED_SECRET` on every forwarded request, overwriting any client-supplied `x-proxy-secret` header.
2. **Backend middleware (`backend/src/middleware/proxySecret.middleware.ts`)**: Mounted at `/api/v1` before JSON body parsing, CSRF checks, and route handlers. It verifies `x-proxy-secret` using constant-time `timingSafeTokenMatch` (`crypto.timingSafeEqual`) and rejects missing or mismatched requests with `403 PROXY_SECRET_INVALID`.
3. **Health check exemption**: `/api/v1/health` is explicitly exempt so Render's platform health probes succeed without carrying the secret.

### Trade-offs

- **Shared secret rotation**: Both Cloudflare Workers secrets and Render environment variables must be updated together when rotating `PROXY_SHARED_SECRET`.
- **Application-layer vs network-layer enforcement**: The Express process still receives direct TCP connections to Render and drops unauthorized ones at middleware; adding Render private networking or Cloudflare mTLS in front of Render remains an optional infrastructure upgrade later.

## 4. In-Process Sequential Background Ingestion (`sourceText` + Startup Recovery)

### Context

Document uploads (`POST /api/v1/documents`) must return `202 Accepted` immediately while chunking and Gemini embedding run asynchronously. Running many documents concurrently on free-tier Gemini quotas (`100` RPM / `30,000` TPM, metered per embedded item in `batchEmbedContents`) causes rapid `429` failures, and storing raw uploaded PDFs requires external object storage.

### Decision

- Validate file magic bytes, extract text synchronously (with `MAX_PDF_PAGES = 100` and `EXTRACTION_TIMEOUT_MS = 15000`), and store `sourceText` on `Document` (`select: false`).
- Enqueue ingestion jobs onto an in-process sequential FIFO queue (`ingestion.service.ts`) so one document is embedded at a time, batching `10` chunks per `:batchEmbedContents` request with pacing and exponential backoff.
- Clear `sourceText` (`$unset`) as soon as a document reaches `ready`, keeping it only while `pending` or `failed` so `POST /api/v1/documents/:id/retry` works without object storage.
- On server startup (`server.ts`), mark any document stuck in `processing` as `failed` so users can retry after a crash or deploy.

### Trade-offs & Future Migration

- **Single-instance durability**: An in-process queue and `sourceText` field avoid Redis/BullMQ and S3/R2 infrastructure in Phase 2, at the cost of interrupting in-flight jobs on restart (mitigated by startup recovery) and keeping extracted text in MongoDB until `ready`. Moving to an external durable job queue and object storage (R2/S3) is a clean drop-in replacement behind `uploadAndQueueDocument` and `retryFailedDocument`.

## 5. Token-Aware Chunking (`js-tiktoken` Approximation)

### Context

Kenly chunks documents to `~500` tokens with `~50` token overlap before embedding with `gemini-embedding-001` (input cap `2,048` tokens).

### Decision

Use `js-tiktoken` (`cl100k_base`) locally to measure token counts and split along paragraph (`\n\n`) -> sentence -> token boundaries without making remote tokenizer API calls per paragraph.

### Trade-offs

- `cl100k_base` is an approximation of Gemini's SentencePiece tokenizer (typically within ~10–15% for English prose and code). Because target chunk size is `500` tokens—less than a quarter of `gemini-embedding-001`'s `2,048`-token limit—small tokenizer variance cannot exceed the model limit while keeping chunking fast, deterministic, and offline-testable.

## 6. 768-Dimension Embeddings via Matryoshka Representation Learning (MRL)

### Context

`gemini-embedding-001` outputs `3,072` dimensions by default, which consumes 4x more RAM and storage in MongoDB Atlas Vector Search (a significant constraint on Atlas M0 free-tier clusters).

### Decision

Default `EMBEDDING_DIMENSIONS` to `768` (configurable `128..3072` via env) using Gemini's `outputDimensionality` parameter, and L2-normalize any vector returned below `3,072` dimensions before saving or querying (per Gemini API docs, truncated MRL vectors are not pre-normalized).

### Trade-offs

- Reduces vector storage and index memory by 4x with minimal retrieval quality loss. Changing `EMBEDDING_MODEL` or `EMBEDDING_DIMENSIONS` later requires re-embedding all stored chunks and recreating the Atlas Vector Search index with matching `numDimensions`.

## 7. Streaming Chat via SSE and Gemini `gemini-2.5-flash`

### Context

Chat answers must stream token-by-token through the Cloudflare Next.js same-origin proxy (`frontend/src/app/api/v1/[...path]/route.ts`), support user cancellation (`Stop`), attach source citations, and treat retrieved document text as untrusted data.

### Decision

- **Provider & Model (`ChatProvider`)**: Implement `GeminiChatProvider` using `gemini-2.5-flash` (configurable via `CHAT_PROVIDER` and `CHAT_MODEL`) against `:streamGenerateContent?alt=sse` with `x-goog-api-key` header auth and `429`/`5xx` retry before stream start.
- **SSE Event Protocol**: `POST /api/v1/chat` streams `conversation`, `token`, `citations`, `done`, and `error` events over `text/event-stream` (`X-Accel-Buffering: no`). The Next.js proxy returns `upstreamResponse.body` directly without buffering.
- **Prompt-Injection Mitigation & Persistence**: Retrieved chunks are wrapped in `<context_chunk>` delimiters (with nested `<context_chunk>` tags escaped) and paired with a system instruction to ignore directives inside retrieved data. When zero chunks match, the service streams a deterministic insufficient-context response without calling the LLM. Both user and assistant messages (with citations) are persisted in MongoDB scoped by `workspaceId`.

### Trade-offs

- **Dedicated chat rate limit**: `POST /api/v1/chat` enforces a separate `30` requests / 15-minute window to protect Gemini free-tier RPM/TPM quotas independently of document polling.
- **Partial stream on Stop**: Aborting mid-stream stops token delivery immediately and persists whatever partial reply was generated so conversation history remains coherent.
