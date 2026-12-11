# Kenly

Kenly is a multi-tenant retrieval-augmented generation (RAG) chatbot SaaS. Each workspace operates as an isolated tenant where teams upload documentation and answer user questions with source citations.

## Current Status

- **Phase 1 (Foundation)**: Complete. Includes monorepo tooling, strict TypeScript configuration, ESLint/Prettier/Husky, Zod-validated environment configuration, Pino logging, centralized error handling, MongoDB models (`Workspace`, `User`, `RefreshToken`), cookie-based JWT auth with refresh token rotation, same-origin API proxy, and auth/proxy integration tests.
- **Phases 2–7**: Planned (document ingestion and chunking, embeddings and vector search, streaming chat with citations, embeddable widget and billing, security hardening, production readiness, Docker/CI).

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

Set the same generated value for `PROXY_SHARED_SECRET` in both `backend/.env` and `frontend/.env.local`. Also replace `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in `backend/.env` with distinct random strings of at least 32 characters.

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
