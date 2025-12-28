# Full‑stack system (Auth • RLS • Stripe • Cloudinary • Notifications)

This repository now contains a **production-style full-stack scaffold**:

- **`api/`**: Node.js + TypeScript + Express API (session auth + CSRF + OAuth, PostgreSQL with RLS + soft delete, Stripe + webhooks, Cloudinary uploads, email + push notifications).
- **`web/`**: Vite + React + Material UI (responsive UI, Stripe Elements).

## Local development

1) Copy env:

```bash
cp .env.example .env
```

2) Start Postgres/Redis:

```bash
docker compose up -d
```

3) Install deps:

```bash
npm install
```

4) Run DB migrations (creates schema + RLS policies):

```bash
npm -w api run db:migrate
```

5) Start API + web:

```bash
npm run dev
```

## Notes

- **Auth** is session-based (HTTP-only cookies) with **CSRF** protection for state-changing requests.
- **Database isolation** is enforced via **PostgreSQL RLS** using `app.tenant_id` / `app.user_id` session variables.
- **Stripe webhooks** are signature-verified and idempotent.
