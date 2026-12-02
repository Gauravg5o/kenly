# Kenly Architecture

## System Overview

Kenly deploys as a Next.js application on Cloudflare (via `@opennextjs/cloudflare`) and an Express API on Render backed by MongoDB Atlas. Browser requests call relative `/api/v1/*` routes on the frontend origin; the frontend Route Handler proxies those requests server-to-server to the backend.

```mermaid
flowchart LR
  Browser["Browser (First-Party Origin)"] -->|"Same-origin HTTPS + SameSite=Lax cookies"| Proxy["Cloudflare Next.js Proxy (/api/v1/*)"]
  Proxy -->|"Server-to-server HTTPS + X-Proxy-Secret + X-Forwarded-For"| Api["Render Express API (/api/v1/*)"]
  Api -->|"Mongoose TLS"| Db["MongoDB Atlas"]
```

## Backend Layer Responsibilities

The backend (`backend/src/`) follows a strict layered request pipeline:

- **Config (`config/`)**: Loads and validates startup environment variables via Zod (`env.ts`), defines shared constants (`constants.ts`), configures the Pino logger (`logger.ts`), and manages MongoDB lifecycle (`database.ts`).
- **Middleware (`middleware/`)**: Enforces security headers, CORS allow-list, rate limiting, and NoSQL operator sanitization (`security.middleware.ts`), shared proxy secret verification (`proxySecret.middleware.ts`), double-submit CSRF and `Origin` checks (`csrf.middleware.ts`), JWT authentication (`auth.middleware.ts`), Zod request validation (`validate.middleware.ts`), and centralized error responses (`error.middleware.ts`).
- **Routes (`routes/v1/`)**: Maps `/api/v1` endpoints to middleware and async-wrapped controller functions.
- **Controllers (`controllers/`)**: Thin HTTP adapters that read validated request inputs, invoke services, manage response cookies, and return standardized JSON envelopes (`{ success, data }`).
- **Services (`services/`)**: Owns business rules, password hashing (Argon2id), JWT signing/verification, refresh token rotation, and compensating cleanup on signup.
- **Repositories (`repositories/`)**: Encapsulates all Mongoose queries and enforces `workspaceId` scoping on tenant data access.
- **Models (`models/`)**: Defines Mongoose schemas, constraints, and indexes.

## Auth Flow Summary

1. **CSRF bootstrap (`GET /api/v1/auth/csrf`)**: Issues a readable `kenly_csrf_token` cookie (`SameSite=Lax`, host-only).
2. **Signup (`POST /api/v1/auth/signup`) and Login (`POST /api/v1/auth/login`)**: Verified by proxy shared secret, `Origin` check, and double-submit `X-CSRF-Token` header. Passwords are hashed and verified with Argon2id. On success, the backend sets `httpOnly`, `SameSite=Lax` cookies for `kenly_access_token` (15m) and `kenly_refresh_token` (7d, path-scoped to `/api/v1/auth`), plus a refreshed `kenly_csrf_token` cookie.
3. **Authenticated requests (`GET /api/v1/auth/me`)**: `requireAuth` verifies the `kenly_access_token` cookie and populates `req.auth` (`userId`, `workspaceId`, `role`). Repositories resolve user and workspace records scoped to `workspaceId`.
4. **Refresh rotation (`POST /api/v1/auth/refresh`)**: Verifies the refresh JWT and its SHA-256 hash in MongoDB, revokes the used token, and issues a rotated token in the same `familyId`. If an already-revoked token is replayed, the entire `familyId` is revoked immediately.
5. **Logout (`POST /api/v1/auth/logout`)**: Revokes the active refresh token family in MongoDB and clears all session and CSRF cookies.

## Current Data Model

- **Workspace (`workspaces`)**:
  - `name`: string (2–80 chars)
  - `slug`: string (unique, lowercase, indexed)
  - `ownerId`: `ObjectId` ref `User` (indexed)
  - `plan`: `'free' | 'pro'` (default `'free'`)
  - `createdAt`, `updatedAt`
- **User (`users`)**:
  - `email`: string (unique, lowercase, indexed)
  - `passwordHash`: string (`select: false`)
  - `name`: string (2–80 chars)
  - `workspaceId`: `ObjectId` ref `Workspace` (indexed)
  - `role`: `'owner' | 'member'` (default `'owner'`)
  - `emailVerified`: boolean (default `false`)
  - `createdAt`, `updatedAt`
- **RefreshToken (`refresh_tokens`)**:
  - `userId`: `ObjectId` ref `User` (indexed)
  - `workspaceId`: `ObjectId` ref `Workspace` (indexed)
  - `tokenHash`: string (SHA-256 hex, unique)
  - `familyId`: string (indexed)
  - `expiresAt`: Date (MongoDB TTL index `{ expireAfterSeconds: 0 }`)
  - `revokedAt`: Date or `null`
  - `createdAt`, `updatedAt`
