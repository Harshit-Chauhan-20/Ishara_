# Ishara_

## Deploying on Vercel

The root `vercel.json` defines two services: the Medusa backend runs in the
Vercel Container Runtime, and the Next.js storefront runs as a `nextjs` service.
The storefront is public on all paths except `/api/*`, which routes to the
backend. The storefront's `/api/payment-return` route is kept on the storefront.
Medusa's admin is not exposed publicly.

The backend service uses the repository root so its Docker build can use the
shared npm workspace and lockfile. Set the backend's database, CORS, and secret
environment variables in Vercel as required by `apps/backend/medusa-config.ts`.
Set `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` for the storefront. Set
`NEXT_PUBLIC_BASE_URL` to the storefront's public origin when canonical URLs
need a fixed base.

Do not set `MEDUSA_BACKEND_URL`; Vercel injects it into the storefront through
the service binding. Storefront server functions use that private URL, while
browser requests and middleware use the public `/api` route. The backend
container strips `/api` before forwarding requests to Medusa.

For local Vercel Services development, use `vercel dev`; the backend container
requires Docker for local development.
