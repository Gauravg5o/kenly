# Kenly

Kenly is a multi-tenant retrieval-augmented generation (RAG) chatbot SaaS. Each workspace operates as an isolated tenant where teams upload documentation and answer user questions with source citations.

## Current Status

- **Phase 1 (Foundation)**: Complete. Includes monorepo tooling, strict TypeScript configuration, ESLint/Prettier/Husky, Zod-validated environment configuration, Pino logging, centralized error handling, MongoDB models (`Workspace`, `User`, `RefreshToken`), cookie-based JWT auth with refresh token rotation, same-origin API proxy, and auth/proxy integration tests.
- **Phase 2 (RAG Core)**: Complete. Includes PDF/TXT upload with magic-byte validation, text extraction limits, token-aware chunking (~500 tokens, ~50 overlap), Gemini `gemini-embedding-001` embeddings (768 dims, batching, retry/backoff), sequential background ingestion with startup recovery, MongoDB Atlas Vector Search retrieval scoped by `workspaceId`, and the Documents management UI.
- **Phase 3 (Chat MVP)**: Complete. Includes `Conversation` and `Message` models, `ChatProvider` with Gemini `gemini-2.5-flash` SSE streaming, prompt-injection delimiter isolation, `POST /api/v1/chat` with citations and dedicated rate limiting, conversation CRUD endpoints, and the `/chat` UI with stop/streaming support.
- **Phases 4–7**: Planned (embeddable widget and billing, security hardening, production readiness, Docker/CI).

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, `@opennextjs/cloudflare`
- **Backend**: Node.js 22, Express, TypeScript (strict), Mongoose, Zod, Argon2id, JWT, Pino, Helmet, `express-rate-limit`
- **Database**: MongoDB / MongoDB Atlas
- **Testing & Tooling**: Vitest, Supertest, `mongodb-memory-server`, ESLint 9, Prettier, Husky, `lint-staged`

## Repository Structure

```text
kenly/
├── backend/                # Express API (routes -> controllers -> services -> repositories -> models)
├── frontend/               # Next.js App Router UI and same-origin /api/v1/* proxy
├── docs/                   # Architecture and decision records
├── ENGINEERING_RULES.md    # Repository coding, testing, and git standards
├── eslint.config.mjs       # Shared ESLint flat configuration
├── tsconfig.base.json      # Shared strict TypeScript compiler options
└── package.json            # npm workspaces root scripts
```

## Local Setup

### Prerequisites

- Node.js 22+
- npm 10+
- MongoDB running locally (or a MongoDB Atlas connection URI)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment files

Copy the example environment files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Generate a 32-byte hex shared secret for `PROXY_SHARED_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set the same generated value for `PROXY_SHARED_SECRET` in both `backend/.env` and `frontend/.env.local`. Also configure `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (distinct 32+ char strings), and `GEMINI_API_KEY` (plus optional `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`, `CHAT_PROVIDER`, `CHAT_MODEL`, and `MAX_DOCUMENTS_PER_WORKSPACE`) in `backend/.env`.

### 3. Run the development servers

Start the backend and frontend in separate terminals:

```bash
npm run dev --workspace=backend
npm run dev --workspace=frontend
```

The frontend listens on `http://localhost:3000` and proxies `/api/v1/*` requests to the backend on `http://localhost:4000`.

## Running Locally

- Ensure MongoDB is reachable at `MONGODB_URI` in `backend/.env`, and that `backend/.env` and `frontend/.env.local` share the same `PROXY_SHARED_SECRET`.
- In development, `npm run dev --workspace=backend` loads `backend/.env` automatically via `tsx watch --env-file=.env src/server.ts`, and `npm run dev --workspace=frontend` loads `frontend/.env.local`.
- In production, `npm run start --workspace=backend` (`node dist/server.js`) reads environment variables directly from the host process without requiring a `.env` file.
- Verify the API is up at `GET http://localhost:3000/api/v1/health` (proxied) or `GET http://localhost:4000/api/v1/health` (direct), then open `http://localhost:3000` in your browser.

## MongoDB Atlas Vector Search Setup

Retrieval (`POST /api/v1/retrieval/search`) requires a MongoDB Atlas Vector Search index on the `chunks` collection (`mongodb-memory-server` does not execute `$vectorSearch`).

1. In MongoDB Atlas, open your cluster -> **Atlas Search** -> **Create Search Index**.
2. Choose **JSON Editor** -> **Atlas Vector Search**, select database `kenly` and collection `chunks`, and name the index `chunks_vector_index`.
3. Paste the following definition (ensure `numDimensions` matches `EMBEDDING_DIMENSIONS` in `backend/.env`, default `768`):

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

**Important**: Changing `EMBEDDING_MODEL` or `EMBEDDING_DIMENSIONS` later invalidates existing vectors. You must re-embed all chunks and recreate `chunks_vector_index` with the updated `numDimensions`.

### Manual Atlas Smoke Test

1. Sign up or sign in at `http://localhost:3000` and open `/documents`.
2. Upload a `.txt` or `.pdf` file and wait for its status badge to reach `Ready`.
3. Verify retrieval through the proxy using your session cookies and CSRF token:

```bash
curl -X POST http://localhost:3000/api/v1/retrieval/search \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: <kenly_csrf_token>" \
  -b "kenly_access_token=<token>; kenly_csrf_token=<kenly_csrf_token>" \
  -d '{"query":"<question covered by your document>","topK":5}'
```

## Running Tests and Checks

```bash
npm run test          # Backend unit and integration tests (Vitest + Supertest + mongodb-memory-server)
npm run lint          # ESLint across all workspaces
npm run type-check    # TypeScript strict type-checking across all workspaces
npm run format:check  # Prettier formatting verification
npm run build         # Production builds for backend and frontend
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Architectural Decisions](docs/DECISIONS.md)
- [Engineering Rules](ENGINEERING_RULES.md)
