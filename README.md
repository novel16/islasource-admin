# IslaSource Seafoods Admin Workspace

Standalone operations dashboard for **IslaSource Seafoods** built with Next.js `16.4.6`, React `19.3`, and `vinext`, connected end-to-end to the live Laravel API and deployed on **Cloudflare Workers**. All admin routes carry `noindex, nofollow` metadata.

- **Live Admin:** `https://admin.islasource.shop`
- **Live Storefront:** `https://islasource.shop`
- **Backend API:** `https://api.islasource.shop`

## Tech Stack

- **Framework:** Next.js `16.4.6` (App Router), React `19.3`, TypeScript `5`
- **Styling & Fonts:** Tailwind CSS `4`, self-hosted DM Sans & DM Serif Display (`public/fonts`)
- **Edge Deployment:** `vinext` `1.4.7` + `@vinext/cloudflare` on **Cloudflare Workers**
- **Testing:** Built-in Node test runner (`node --test tests/*.test.mjs`, 66 unit tests)
- **CI/CD:** GitHub Actions (`.github/workflows/deploy-cloudflare.yml`)

## Security & Authentication

- **Stateless Bearer Auth:** Authenticates against Laravel Sanctum (`/api/v1/admin/auth/login`) and sends `Authorization: Bearer <token>` with `credentials: "omit"`, `cache: "no-store"`, and `redirect: "error"`.
- **Tab-Scoped Storage:** Stores only the access token and expiry in `sessionStorage` (no cookies, no `localStorage` tokens, no persisted passwords), with an in-memory fallback if storage is blocked.
- **Session Verification:** Reloads and tab focus re-verify active sessions via `/api/v1/admin/auth/me`. `401` invalidates the session; permission-only `403` errors preserve valid sessions. Internal login return paths are strictly validated against open redirects.
- **HTTP Hardening:** `next.config.ts` enforces baseline Content Security Policy (`connect-src` scoped to the configured API origin), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

## Workspace Modules & Routes

| Route | Capabilities |
| --- | --- |
| `/login` | Sanctum admin sign-in with inline validation and safe internal redirect handling |
| `/` | Operations overview, live activity summary, pending attention items, and recent requests |
| `/rfqs` & `/rfqs/[id]` | Search/filter guest quote requests, update status, append private notes, send supply reschedule notices, and create draft quotations |
| `/quotations` & `/quotations/[id]` | Integer-centavo pricing builder (supplier cost, handling, markup %, smart Bantayan Free vs Cebu delivery defaults), private margin breakdown, customer-safe preview, send/resend/cancel, and draft revisions |
| `/orders` & `/orders/[id]` | Live fulfillment workflow (`Awaiting Payment` → `Processing` → `Packed` → `Dispatched` → `Completed` / `Cancelled` / `Refunded`), private GCash/Maya payment receipt viewer with Approve/Reject actions, dispatch details, and customer messaging with attachments |
| `/products` & `/products/[id]` | Paginated catalog CRUD, archive & restore, up to 7 gallery photos (`JPG`/`PNG`/`WebP` up to `5 MB`), slug redirect history, and live Google SERP preview with character-length meters |
| `/blog` & `/blog/[id]` | Island blog & catch updates CMS with cover images, gallery uploads, and draft/publish controls |
| `/reviews` | Verified buyer review moderation (publish/hide) and admin replies |
| `/reports` | Date-range sales reporting (totals, paid/completed metrics) and CSV export |
| `/settings` | Business profile, Bantayan/Cebu minimum kg, quotation defaults, homepage hero carousel (up to 5 slides), advisory banner, AI assistant kill-switch, manual GCash/Maya wallet toggles & static QR uploads, Terms & Conditions editor, password change, and active session token management |

## Environment Variables

Copy `.env.example` to `.env.local` for local development:

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

> Make sure the Laravel API's `ADMIN_APP_URL` matches this app's exact browser origin (e.g., `http://localhost:3001` locally or `https://admin.islasource.shop` in production).

## Local Development & Verification

Start the Laravel API first (`http://127.0.0.1:8000`) and create an admin user with `php artisan admin:create` from the `api` repository.

```bash
npm install
npm run dev          # Next.js dev server on http://localhost:3001
npm run dev:vinext   # Local Vite / vinext preview on http://localhost:3001
```

Run tests, linting, and production build checks before pushing:

```bash
npm test             # 66 built-in Node unit tests (tests/*.test.mjs)
npm run lint         # ESLint
npm run build:vinext # Production Cloudflare Workers bundle check
```

## Deployment (Cloudflare Workers CI/CD)

Pushes to `main` automatically trigger `.github/workflows/deploy-cloudflare.yml`:
1. Runs `npm ci`, `npm test`, and `npm run lint`.
2. Builds and deploys to Cloudflare Workers (`islasource-admin`) via `npm run deploy:vinext` with `NEXT_PUBLIC_API_URL=https://api.islasource.shop`.

Required GitHub Actions repository secret: `CLOUDFLARE_API_TOKEN` (optional repository variable: `CLOUDFLARE_ACCOUNT_ID`).
