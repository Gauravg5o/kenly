# Kenly Engineering Rules

Follow these rules for every change and re-read this file at the start of each phase.

## Naming and structure
- Names describe domain intent: `retrieveRelevantChunks`, not `handleData` or `processResult`. No generic names like `data`, `result`, `temp`, `helper`, `utils` for anything non-trivial.
- One responsibility per file. Files under ~200 lines. Functions under ~40 lines.
- Follow one consistent pattern across the codebase. Do not introduce a second way of doing the same thing.

## Comments
- No comments that restate the code. Only explain WHY a decision was made, or document non-obvious constraints.
- No section-banner comments, no emojis, no "Step 1/Step 2" comments.
- Public service functions get a short JSDoc only when the contract is not obvious from the types.

## Error handling
- Do not wrap everything in try/catch. Let errors propagate to the central error middleware. Catch only where you can recover or add context.
- Never swallow errors. Never log and continue silently.
- Use typed AppError subclasses with proper HTTP status codes.

## Simplicity
- No speculative abstraction. No generic factories, wrappers or config options that nothing uses yet.
- No dead code, unused imports, unused exports or commented-out code.
- Prefer small, boring, readable solutions over clever ones.
- Reuse existing modules before creating new ones.

## Logging and config
- Structured logger (pino) only. No console.log, no emoji logs.
- All env access through one validated config module.
- No magic numbers or strings. Named constants.

## Types
- TypeScript strict. No `any`, no non-null assertions (`!`) unless justified. Shared types in one place. Explicit return types on exported functions.

## Frontend
- Small components, one job each. Logic in hooks, not in JSX.
- Consistent design tokens (colors, spacing, radius) defined once in the Tailwind config. No inline one-off styles.
- Real copy in the UI. No lorem ipsum, no "Welcome to X!" filler.
- Accessible: labels, alt text, keyboard focus, aria where needed.

## Tests
- Test behavior, not implementation. Name tests as sentences: `"rejects a query for a document from another workspace"`.
- Cover tenant isolation, auth and the RAG pipeline first.

## Git
- Conventional commits, one logical change each, imperative mood, specific messages. No "update code" or "fix bugs".
