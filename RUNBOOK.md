# Construction POS runbook

## Requirements

- Node.js 20.19+ or 22.12+ and npm.
- PostgreSQL 14+ for durable relational storage. Without `DATABASE_URL`, the backend uses `backend/data/store.json` for local development.
- `psql` on your PATH if setting up PostgreSQL from the command line.

## Start the backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
# Optional: edit .env and set DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DBNAME
npm run dev
```

The API listens on `http://localhost:5000`. Check it with `GET http://localhost:5000/api/health`.

Owner access requires a 4–12 digit PIN. Local development defaults to `1234`; set `OWNER_PIN` in `backend/.env` before use, then change it from the Owner sidebar control. Production backend startup requires `OWNER_PIN` to be set. Owner mode is locked back to Staff on each fresh frontend session.

The example environment file permits the local Vite origin. Set `PORT` to the numeric port supplied by your host and set `CORS_ORIGIN` to the exact browser origin(s), comma separated, for example `https://pos.example.com`. Avoid `*` on a deployment.

## Set up PostgreSQL / Supabase

Create a database (or Supabase project database), set its connection string in `backend/.env`, and from the `backend/` directory run:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f ..\database\schema.sql
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f ..\database\seed.sql
```

Use a trusted PostgreSQL connection string and keep `.env` private. Run `schema.sql` once on an empty database, then run `seed.sql`; the seed is safe to repeat. For Supabase, use the direct database connection URI (or its session pooler URI) supported by `pg`. The `users` seed auth references are placeholders: connect real authentication and map verified identities to database users before production use.

When `DATABASE_URL` is omitted, a fresh JSON store contains only the Owner and Staff users and four zero-rate, zero-stock product references. Customers, bills, payments, cash closings, and audit logs start empty. Writes persist across backend restarts. Set `POS_STORE_FILE` in `.env` to choose another local store file.

## Start the frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The development server proxies `/api` to `http://localhost:5000`; set `VITE_API_BASE_URL` when using a different API URL. For a deployed frontend, set `VITE_API_BASE_URL` before building to the public API base such as `https://api.example.com/api`. If frontend and backend share a host behind a reverse proxy that routes `/api` to Express, it can be left unset.

## Production build and deploy

1. Deploy the backend as a Node.js service from `backend/`: install with `npm ci` (or `npm install`), set `PORT`, `CORS_ORIGIN`, and `DATABASE_URL`, then run `npm start`. Confirm `/api/health` returns `status: ok`.
2. Connect PostgreSQL using the schema and seed commands above. Use a dedicated production database and never enable demo reset there.
3. Build the frontend with the production API URL available to Vite at build time:

   ```powershell
   cd frontend
   npm ci
   $env:VITE_API_BASE_URL = "https://api.example.com/api"
   npm run build
   ```

4. Publish `frontend/dist/` to a static host. Configure that host for SPA fallback to `index.html`, or reverse proxy `/api` to Express and build without `VITE_API_BASE_URL` for a same-origin setup.

## Installable PWA

The current frontend uses React and Vite. Its HTML metadata lives in `frontend/index.html`.
The production build generates a versioned service worker for the app shell and static assets.
API responses are never stored by the worker, and API requests use the network.

From `frontend/` run the following for a separate API host

```powershell
npm ci
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api"
npm run build
npm run preview
```

For a same-origin deployment, leave `NEXT_PUBLIC_API_BASE_URL` unset and route `/api` to the backend.
The existing `VITE_API_BASE_URL` remains supported for older deployments.
Publish all of `frontend/dist/` at the site root over HTTPS. Service workers require HTTPS or localhost.
The worker is registered only in production builds. Check the browser's install option and
verify the shell opens offline. Live bills, closings and alerts require a network connection
for backend data. The browser's print dialog uses the existing 80mm receipt stylesheet.

## Reset to a clean state

The reset truncates business data in the selected PostgreSQL database, then restores only Owner/Staff users and zero-valued product references. It does not create demo shops, bills, sales, closings, or alerts. Keep it disabled in production. Copy `backend/.env.example` to `.env` and set `DEMO_RESET_ENABLED=true`, then call:

```powershell
$ownerHeaders = @{ "x-user-role" = "owner"; "x-user-id" = "1" }
$pinResult = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/owner-pin/verify -Headers $ownerHeaders -ContentType "application/json" -Body '{"pin":"1234"}'
$ownerHeaders["x-owner-pin-token"] = $pinResult.data.token
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/demo/reset -Headers $ownerHeaders
```

The route returns `403` by default. It requires both the explicit enable flag and owner role; the role header is currently mock context, so the endpoint must not be exposed publicly before real authentication is installed.

## Client demo checklist

1. Open Dashboard and confirm it begins with Rs 0 totals, no customer records, and no bill activity. Configure product rates/stock as needed.
2. Open New Bill / POS. Enter a real shop name and Cement, Bajri, and Reti with their units and decimal quantities; add the vehicle number and weighbridge slip number. Submit and show the generated printable receipt.
3. Switch to Staff. If the owner has configured a locked reference rate, try entering a lower rate or discount; verify the request is blocked and logged. Switch to Owner to make an authorized adjustment.
4. Open Alerts (`الرٽ`), locate any recorded activity, and use Approve or Ask staff with a short inquiry. Submit a cash closing to demonstrate discrepancy tracking if needed.
5. Open Reports (`رپورٽون`), select the customer created above, review the balance and bill history, and print the saved bill receipt.

## Demo role limitation

The `x-user-role` header and sidebar role toggle are development conveniences, not authentication. A client can forge that header. Do not expose this mock-role API or use it for real billing until verified server-side authentication, user mapping, and owner authorization are implemented.
