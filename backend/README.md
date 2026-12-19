# Backend API

The backend uses the relational PostgreSQL schema when `DATABASE_URL` is set. Without it, it uses a structured JSON store at `data/store.json`; a fresh store contains only Owner and Staff users plus four zero-valued product references. Customers, bills, payments, cash closings, and audit logs start empty. API writes persist across restarts. Set `POS_STORE_FILE` to choose a different JSON path. The store and service layer are isolated in `src/config/` and `src/services/`.

Start the API with `npm install` followed by `npm run dev` from this directory. The default port is `5000` (`PORT` can be set in the environment, matching the Vite API proxy). Health check: `GET /api/health`.

`OWNER_PIN` defaults to `1234` for local development. Set a private 4–12 digit value in `backend/.env`; production startup requires this variable. The PIN is stored as a scrypt hash after it is changed from the Owner sidebar. A correct PIN unlocks a short-lived API token; owner-only API routes require that token. Failed PIN attempts are written to the audit log.

`CORS_ORIGIN` accepts a comma-separated allowlist of browser origins. `GET /api/health` checks PostgreSQL connectivity when `DATABASE_URL` is configured and returns `503` if the database is unavailable.

For PostgreSQL, create a database, apply `../database/schema.sql` and `../database/seed.sql`, then set `DATABASE_URL` before starting the API. When `DATABASE_URL` is unset, no PostgreSQL server is required. In PostgreSQL mode, direct item names that match a reference product also update its stock; the item name/unit/rate remain on the bill row for history.

## Request context

Requests default to staff. For local integration, send `x-user-role: owner` or `x-user-role: staff`; optional `x-user-id` identifies the seeded actor. Owner role can also be supplied in JSON as `role` or `user_role`, and the actor id as `user_id`. This is mock context only: headers and payload fields are not authentication and must be replaced by verified server-side auth before deployment.

## Routes

- `GET /api/bills?customerId=1&status=posted` lists bills. `POST /api/bills` creates a bill with `items: [{ product_name, unit_label, quantity, unit_rate, reference_rate?, product_id? }]`, plus `customer_id` or `customer_name` and optional `phone`, `vehicle_number`, `weighbridge_slip_no`, `discount_amount`, and `paid_amount`. Cash/bank bills default to fully paid; credit bills default to unpaid. Discounts and below-reference rates require owner context.
- `POST /api/bills/:id/void` requires Owner role, a PIN token, and `{ "reason": "..." }`. `PUT`, `PATCH`, and `DELETE /api/bills/:id` return `405`.
- `GET /api/dashboard` returns today's sales, collections, credit, receivables, discrepancies, and product totals.
- `GET /api/products` lists active reference products and current stock quantities.
- `PATCH /api/products/:id/rate` requires Owner role and a PIN token; it accepts `{ owner_locked_rate, is_rate_locked }` and logs changes.
- `POST /api/auth/owner-pin/verify` accepts `{ pin }` and returns a short-lived `x-owner-pin-token`. `POST /api/auth/owner-pin/change` accepts `{ current_pin, new_pin }`; the frontend revokes its token when switching back to Staff.
- `GET /api/customers?search=...` lists shops; `GET /api/customers/:id/ledger` returns the customer, bill history, and payments.
- `POST /api/payments` accepts `{ customer_id, amount, payment_method: "cash" | "bank", bill_id?, notes? }` and applies it to the customer's outstanding balance.
- `GET /api/cash-closing` lists closings; `POST /api/cash-closing` accepts `{ expected_cash, actual_cash, closing_date?, note? }`. Owners can review a closing with `POST /api/cash-closing/:id/approve`.
- `GET /api/audit-logs` requires Owner role and a PIN token, and returns chronological activity logs.
- `POST /api/alerts/:id/approve`, `POST /api/alerts/:id/ask-staff`, and `POST /api/cash-closing/:id/approve` require Owner role and a PIN token. The inquiry route expects `{ "question": "..." }`. Actions append audit entries.
- `POST /api/demo/reset` clears all business records and restores only Owner/Staff users and four zero-valued product references. It requires `DEMO_RESET_ENABLED=true` and owner role. In PostgreSQL mode it truncates and rebuilds application data, so only enable it on a dedicated database when a clean reset is intended.

Successful responses use `{ "data": ... }`; errors use `{ "error": "..." }`. Blocked staff discount/rate attempts return an `audit_event` alongside the error and are stored in the audit feed. Quantities and amounts are normalized to two decimal places to match PostgreSQL numeric columns.
