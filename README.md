# Bluekup frontend

New frontend for Bluekup, built on the existing REST API (backend unchanged).
Product spec: `Bluekup-Frontend-Rebuild-Spec.md`. API contract: `SRS.md`.

## Run

```bash
cp .env.example .env.local   # fill in Cognito settings
npm install
npm run dev
```

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base URL (defaults to the CloudFront URL) |
| `VITE_COGNITO_REGION`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID` | Cognito user pool used by the backend |
| `VITE_SUPPORT_EMAIL` | Optional. "Request a demo" and subscription renewal contact |
| `VITE_AUTH_MODE=preview` | Dev only. Sign in as any role without Cognito or API calls. Ignored in production builds |

Scripts: `npm run dev`, `npm run build`, `npm run typecheck`, `npm test`.
Dev only: `/dev/components` shows the shared components with sample data.

## Where things live

| Path | What |
|---|---|
| `src/auth/permissions.ts` | The one permission map, `can(role, action)` (spec 5.2, plus read and page actions) |
| `src/auth/claims.ts`, `session.ts`, `cognito.ts` | Role from `cognito:groups`, session store, Cognito wrapper (ID token as Bearer) |
| `src/api/client.ts` | Fetch wrapper: token, silent refresh on 401, error normalisation, retry policy |
| `src/api/endpoints.ts`, `types.ts` | Every SRS endpoint, typed |
| `src/api/keys.ts`, `queries.ts` | Query keys and staleTimes (spec 4.2); permission-gated hooks; cursor lists |
| `src/lib/status.ts` | Stage grouping and colours (spec 2.4) |
| `src/lib/optimistic.ts` | Optimistic mutations with Undo toast |
| `src/routes/` | Router, guards, navigation (spec 5.1) |
| `src/features/` | Screens by area: applicants, demands, company portal, calendar, reports, insights, setup (6.13), platform / Super Admin (6.14), profile (6.15) |
| `src/dev/mockApi.ts` | Preview-mode API that follows the SRS rules and warns on any call the role may not make |
| `src/components/ui/` | Primitives (shadcn style on Radix) |
| `src/components/shared/` | Spec section 7 components |
| `src/components/layout/` | App shell |
| `src/index.css` | Design tokens, light and dark |
