# Backend configuration

## Admin login

Configure these variables in the backend process environment before starting the server:

- `ADMIN_EMAIL` — the admin sign-in email.
- `ADMIN_PASSWORD` — the admin sign-in password.
- `ADMIN_JWT_SECRET` — a private signing secret with at least 32 characters.

Keep these values server-side; do not add them to frontend environment variables or commit them. Set `ADMIN_URL` to the deployed admin app's origin so the backend CORS policy permits sign-in and API requests. The admin app opens on a welcome page, sends sign-in requests to `POST /api/admin/auth/login`, and opens the dashboard after successful authentication. Admin tokens expire after eight hours. Admin-only API operations require the token in the `Authorization: Bearer <token>` header.

If any required variable is missing or the signing secret is too short, the login endpoint returns a configuration error instead of issuing a token.
