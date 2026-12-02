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
