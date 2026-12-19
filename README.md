# Kenly

Kenly is a multi-tenant RAG (Retrieval-Augmented Generation) chatbot SaaS built with a strict TypeScript monorepo architecture. Workspaces can upload PDF and text documents, index them into MongoDB Atlas Vector Search using Gemini embeddings, and ask grounded questions with real-time Server-Sent Events (SSE) streaming and source citations.

Live demo: `<LIVE_DEMO_URL>`

## Features

- **Authentication with refresh-token rotation**: Argon2id password hashing, short-lived JWT access tokens and rotating refresh tokens stored in `httpOnly`, `sameSite=lax` cookies, reuse detection, and double-submit CSRF protection.
- **Workspaces with tenant isolation**: Every database query for documents, chunks, conversations, and messages is scoped by `workspaceId`, backed by integration tests verifying cross-tenant isolation.
- **Document ingestion**: Multipart PDF and TXT upload validated by magic bytes, text extraction limits, paragraph/sentence-aware token chunking (~500 tokens, ~50 overlap), sequential background processing with startup recovery, status tracking (`pending`, `processing`, `ready`, `failed`), and retry on failure.
- **Gemini embeddings**: Configurable `gemini-embedding-001` embeddings (768 dimensions) with batching, exponential backoff on rate limits, and `x-goog-api-key` header authentication.
- **Atlas Vector Search**: Pre-filtered `$vectorSearch` queries scoped by `workspaceId` (`ObjectId`) returning top-k relevant chunks and similarity scores.
- **Streaming chat with citations**: Context-grounded prompt construction that treats retrieved text as untrusted data (`<context_chunk>` delimiter isolation), streams responses over SSE via Gemini `gemini-2.5-flash` through the same-origin proxy, and persists conversation history with source citations.

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js App)"] -->|"Same-origin HTTPS + Cookies + CSRF"| CF["Cloudflare Workers (OpenNext + /api/v1 Proxy)"]
  CF -->|"HTTPS + X-Proxy-Secret + X-Forwarded-For"| Render["Render Node Web Service (Express + Pino)"]
  Render -->|"Mongoose + $vectorSearch"| Atlas["MongoDB Atlas"]
  Render -->|"Embeddings + SSE Chat"| Gemini["Google Gemini API"]
```

For deeper architectural details, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DECISIONS.md](docs/DECISIONS.md), and [ENGINEERING_RULES.md](ENGINEERING_RULES.md).

## Tech Stack

- **Frontend**: Next.js (App Router), React, TypeScript (strict), Tailwind CSS, `@opennextjs/cloudflare`
- **Backend**: Node.js, Express, TypeScript (strict), Zod, Pino, Argon2, JWT, Mongoose
- **Database & Vector Search**: MongoDB Atlas + Atlas Vector Search
- **AI Models**: Google Gemini (`gemini-embedding-001` for embeddings, `gemini-2.5-flash` for chat)
- **Testing & CI**: Vitest, Supertest, `mongodb-memory-server`, ESLint, Prettier, Husky, GitHub Actions

## Key Engineering Decisions

- **Same-origin API proxy**: Because the frontend runs on Cloudflare Workers and the backend runs on Render (different sites), `/api/v1/*` requests are proxied through a Next.js Route Handler. This keeps session cookies first-party (`sameSite=lax`), avoids cross-site cookie blocking, and forwards the client IP from `cf-connecting-ip`.
- **Proxy shared secret (`X-Proxy-Secret`)**: The backend rejects `/api/v1/*` requests (except `/api/v1/health`) lacking a timing-safe matching `X-Proxy-Secret` header, preventing direct bypass of the Cloudflare proxy.
- **SSE pass-through without buffering**: The proxy streams `upstreamResponse.body` directly and sets `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no` on `text/event-stream` responses so Cloudflare does not buffer or compress token deltas.
- **Runtime environment reads on Cloudflare**: `BACKEND_ORIGIN` and `PROXY_SHARED_SECRET` are read per request via `getServerEnv()` inside `force-dynamic` route handlers rather than baked at build time.
- **Strict tenant isolation and prompt-injection defense**: Retrieved chunks are wrapped in `<context_chunk>` delimiters with escaped tags and treated strictly as untrusted data; every repository query requires `workspaceId`.

## Local Setup

1. Install dependencies from the repository root:

   ```bash
   npm ci
   ```

2. Create `backend/.env` from `backend/.env.example` and `frontend/.env.local` from `frontend/.env.local.example`. Generate 32-byte hex secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `PROXY_SHARED_SECRET` (the same `PROXY_SHARED_SECRET` must be set in both files):

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Also set `MONGODB_URI` and `GEMINI_API_KEY` (plus optional `EMBEDDING_*`, `CHAT_*`, and `MAX_DOCUMENTS_PER_WORKSPACE`) in `backend/.env`.

3. Start the backend and frontend in separate terminals:

   ```bash
   npm run dev --workspace=backend
   npm run dev --workspace=frontend
   ```

4. Verify the API is up at `GET http://localhost:3000/api/v1/health` (proxied) or `GET http://localhost:4000/api/v1/health` (direct), then open `http://localhost:3000`.

### MongoDB Atlas Vector Search Setup

Retrieval requires an Atlas Vector Search index on the `chunks` collection (`mongodb-memory-server` does not execute `$vectorSearch`):

1. In MongoDB Atlas, open your cluster -> **Atlas Search** -> **Create Search Index**.
2. Choose **JSON Editor** -> **Atlas Vector Search**, select database `kenly` and collection `chunks`, and name the index `chunks_vector_index`.
3. Paste the following definition (`numDimensions` must match `EMBEDDING_DIMENSIONS`, default `768`):

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "workspaceId"
    }
  ]
}
```

Changing `EMBEDDING_MODEL` or `EMBEDDING_DIMENSIONS` later invalidates existing vectors; re-embed all chunks and recreate `chunks_vector_index` with the updated `numDimensions`.

## Testing and CI

GitHub Actions (`.github/workflows/ci.yml`) runs lint, formatting checks, type-checking, tests, and workspace builds on pull requests to `main`:

```bash
npm run lint
npm run format:check
npm run type-check
npm run test
npm run build
```

## Deployment

### 1. Backend on Render (Node Web Service)

1. In Render, create a new **Web Service** connected to this repository.
2. Set **Root Directory** to `backend` (or keep root and use `--workspace=backend`).
3. Set **Build Command** to `npm ci && npm run build` (if Root Directory is `backend`).
4. Set **Start Command** to `npm run start` (if Root Directory is `backend`). `start` runs `node dist/server.js` directly and reads environment variables from Render without requiring a `.env` file.
5. Set **Health Check Path** to `/api/v1/health`.
6. Add all backend environment variables listed below in the Render dashboard.
7. Ensure MongoDB Atlas Network Access allows connections from Render.

### 2. Frontend on Cloudflare Workers (OpenNext Adapter)

1. In the Cloudflare dashboard (**Workers & Pages -> Workers Builds**), connect this repository (or deploy from CLI after `npx wrangler login`).
2. Set **Root Directory** to `frontend`.
3. Set **Build Command** to `npm run build:cf`.
4. Set **Deploy Command** to `npx opennextjs-cloudflare deploy -- --keep-vars` (`--keep-vars` preserves dashboard-configured environment variables and secrets).
5. In the Cloudflare dashboard under **Settings -> Variables and Secrets**, add `BACKEND_ORIGIN` (your `https://<render-service>.onrender.com` URL) and `PROXY_SHARED_SECRET` (matching Render, stored as a Secret).
6. For SSE streaming (`/api/v1/chat`), the proxy sets `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`, and streams `ReadableStream` directly. Ensure no Page Rules or Cache Rules enable Response Buffering on `/api/v1/*`.

### Environment Variables

#### Backend (Render)

| Variable                      | Purpose                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `NODE_ENV`                    | Runtime mode (`production` on Render; enables secure cookies over HTTPS)            |
| `PORT`                        | HTTP port bound by Express (provided automatically by Render)                       |
| `MONGODB_URI`                 | MongoDB Atlas connection string                                                     |
| `JWT_ACCESS_SECRET`           | Signing key for short-lived JWT access tokens (min 32 chars)                        |
| `JWT_REFRESH_SECRET`          | Signing key for rotating JWT refresh tokens (min 32 chars)                          |
| `FRONTEND_ORIGIN`             | Exact public HTTPS origin of the Cloudflare frontend for CORS and cookie flags      |
| `PROXY_SHARED_SECRET`         | Shared secret checked via timing-safe comparison on `X-Proxy-Secret` (min 32 chars) |
| `LOG_LEVEL`                   | Pino structured log level (`info` recommended in production)                        |
| `GEMINI_API_KEY`              | Google AI Studio API key for embeddings and chat generation                         |
| `EMBEDDING_PROVIDER`          | Embedding provider identifier (`gemini`)                                            |
| `EMBEDDING_MODEL`             | Embedding model name (`gemini-embedding-001`)                                       |
| `EMBEDDING_DIMENSIONS`        | Vector embedding size matching the Atlas Vector Search index (`768`)                |
| `CHAT_PROVIDER`               | Chat provider identifier (`gemini`)                                                 |
| `CHAT_MODEL`                  | Chat model name (`gemini-2.5-flash`)                                                |
| `MAX_DOCUMENTS_PER_WORKSPACE` | Maximum ingested documents allowed per workspace (`20` by default)                  |

#### Frontend (Cloudflare Workers)

| Variable              | Purpose                                                                         |
| --------------------- | ------------------------------------------------------------------------------- |
| `BACKEND_ORIGIN`      | Public HTTPS origin of the Render backend service, read at runtime by the proxy |
| `PROXY_SHARED_SECRET` | Shared secret sent in `X-Proxy-Secret` to the backend, read at runtime          |

## Known Limitations and Future Work

- **Billing and usage limits**: Razorpay test-mode subscription plans and per-workspace quota enforcement are not yet implemented.
- **Embeddable widget**: Standalone `/widget` embeddable chat script for third-party sites is planned.
- **Email verification and password reset**: Transactional email flows for account verification and password reset are planned.
- **Docker packaging**: `Dockerfile` and `docker-compose.yml` for containerized local development and deployment are planned.
- **Background ingestion queue**: Document ingestion currently runs in-process; moving it to a durable queue with object storage is planned for horizontal scaling.
