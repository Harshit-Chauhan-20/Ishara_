# Ishara_

## Deploying with Render and Vercel

Render hosts the Medusa backend as a Docker web service. Vercel hosts the
Next.js storefront. The Vercel rewrite sends `/api/*` requests to the Render
origin configured by `NEXT_PUBLIC_MEDUSA_BACKEND_URL`; the exact
`/api/payment-return` route remains on the storefront. The backend container
strips the `/api` prefix before forwarding requests to Medusa.

Create the Render service from the repository with the repository root as the
Docker build context and `apps/backend/Dockerfile` as the Dockerfile path. Do
not set the Render root directory to `apps/backend`: the Dockerfile needs the
root npm workspace and lockfile. Leave the start command unset so the
Dockerfile's `CMD` starts `apps/backend/vercel-server.js`. Render supplies
`PORT`; the wrapper probes Medusa on its internal port and listens on the
public port. Configure the Render health check path as `/api/health`.

For production Redis, create a Render **Key Value** instance in the same
workspace and region as the backend. Copy its internal connection URL from the
instance's Connect menu and set it as `REDIS_URL` on the Render backend
service. Keep the instance private; the backend uses this URL for Medusa's
Redis event bus and distributed locking.

For local Medusa CLI commands, set `DISABLE_REDIS=true` to skip Redis even if
an unreachable `REDIS_URL` is present in the local environment. Redis modules
are registered only when a non-empty `REDIS_URL` is configured and Redis is
not explicitly disabled.

The backend Docker build runs `medusa build` through the backend workspace and
verifies that `.medusa/server/public/admin/index.html` exists before creating
the runtime image. The runtime starts Medusa from `.medusa/server`, where its
compiled config and Admin assets live. Starting it from `apps/backend` instead
makes Medusa look for `apps/backend/public/admin/index.html` and fail. The
Admin dashboard is not routed publicly, but Medusa still expects its build
output when the backend starts.

### Backend and storefront environment variables

Set these for the Render backend service. Allow the deployed storefront origin
in the corresponding CORS values:

- Required: `DATABASE_URL` (a PostgreSQL URL reachable from Render),
  `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `JWT_SECRET`, and `COOKIE_SECRET`.
- Recommended for production: `REDIS_URL`. Create a Render Key Value instance
  in the same region as the backend, then use its internal connection URL.
  The backend registers Medusa's Redis event bus and locking provider when this
  variable is set. Without it, Medusa uses in-memory fallbacks.
- Razorpay is enabled only when all three are set:
  `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.

For the Vercel storefront, set `NEXT_PUBLIC_MEDUSA_BACKEND_URL` to the Render
service origin (for example, `https://your-medusa-service.onrender.com`) and
set `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` to a key from the same production
database, linked to `ISHARA Store`. The key is intentionally public; never put
private credentials in a `NEXT_PUBLIC_` variable. Set `NEXT_PUBLIC_BASE_URL`
to the storefront origin and set `NEXT_PUBLIC_DEFAULT_REGION` to `in` if
appropriate. Optional storefront settings include `NEXT_PUBLIC_STRIPE_KEY`,
`NEXT_PUBLIC_MEDUSA_PAYMENTS_PUBLISHABLE_KEY`, `NEXT_PUBLIC_ADYEN_CLIENT_KEY`,
`NEXT_PUBLIC_ADYEN_ENVIRONMENT`, `MEDUSA_CLOUD_S3_HOSTNAME`, and
`MEDUSA_CLOUD_S3_PATHNAME`. Set payment keys only for the corresponding
configured provider; `NEXT_PUBLIC_` values must be publishable, never secret.

The publishable key must exist in the same Medusa database used by the backend
and be linked to the `ISHARA Store` sales channel. Set the key in Vercel for
each environment (Production, Preview, and Development as applicable), then
redeploy: Next.js inlines `NEXT_PUBLIC_` variables during its build. To link an
existing key without creating a duplicate, run the backend workspace command
with `DATABASE_URL` pointed at the intended database and
`MEDUSA_PUBLISHABLE_API_KEY_TO_LINK` set to that key:

```powershell
$env:MEDUSA_PUBLISHABLE_API_KEY_TO_LINK = "pk_..."
npm run link:publishable-key --workspace=@dtc/backend
```

The command only adds the existing key's link to `ISHARA Store`; it does not
print the key or create another one. Storefront key requests are centralized in
the Medusa SDK, with the Next.js proxy attaching the same header for its direct
regions request.

To create an admin user idempotently, set `ADMIN_EMAIL` and, only when creating
a new account, `ADMIN_PASSWORD`, then run:

```powershell
npm run admin:upsert --workspace=@dtc/backend
```

The script lowercases the email before creating or matching the user and
normalizes a linked emailpass login identity. Medusa doesn't support changing
an existing `User.email` through its public User module API, so the script does
not bypass that API to rewrite existing user records.

Set the public backend URL in each Vercel environment used (Production,
Preview, and Development as applicable), then redeploy because Next.js embeds
`NEXT_PUBLIC_` values during the build. Do not configure the Vercel storefront
to call `localhost`; localhost is only reachable from the developer's machine.
