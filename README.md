# HireMentis

HireMentis is a job preparation platform built with Next.js and PostgreSQL. See the [implementation plan](docs/IMPLEMENTATION_PLAN.md) for the feature roadmap.

## Local setup

1. Use Node.js 22.12+ on the 22.x line and pnpm 10. Run `pnpm install` to install dependencies and generate the Prisma client.
2. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` to a PostgreSQL database with pgvector available, and generate `BETTER_AUTH_SECRET` with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.
3. Set `BETTER_AUTH_URL` to the app origin, `RESEND_API_KEY` to your Resend API key, and `AUTH_EMAIL_FROM` to a sender on your verified Resend domain.
4. Run `pnpm db:deploy` to apply the checked-in migrations. Then run `pnpm dev` when you want to use the app locally.

Set `DATABASE_DIRECT_URL` when the application uses a pooled URL and migrations need a direct connection. Use `pnpm db:migrate --name your_change` when changing the schema. Set `SHADOW_DATABASE_URL` to a separate, disposable database if your PostgreSQL provider requires it for `migrate dev`. Both databases need pgvector available. Run `pnpm db:generate` after changing the schema, and use `pnpm db:validate`, `pnpm typecheck`, and `pnpm lint` for local checks.

## Authentication

The Better Auth API is mounted at `/api/auth`. The `authClient` export in `src/lib/auth-client.ts` is the entry point for the sign-in and account screens.

| Flow | Client call |
| --- | --- |
| Create an account | `signUp.email({ name, email, password })` |
| Request a new verification code | `emailOtp.sendVerificationOtp({ email, type: "email-verification" })` |
| Verify an email | `emailOtp.verifyEmail({ email, otp })` |
| Sign in | `signIn.email({ email, password })` |
| Sign in with Google | `signIn.social({ provider: "google", callbackURL: "/dashboard" })` |
| Request a password reset code | `emailOtp.requestPasswordReset({ email })` |
| Reset a password | `emailOtp.resetPassword({ email, otp, password })` |
| Change a password | `changePassword({ currentPassword, newPassword, revokeOtherSessions: true })` |
| Sign out everywhere | `revokeSessions()` |

Passwords must contain at least 12 characters. Email signup sends a six-digit code that expires after five minutes. After verification the user signs in with their password. Password resets revoke existing sessions.

Google sign-in is enabled when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Register `<BETTER_AUTH_URL>/api/auth/callback/google` in Google Cloud. Automatic account linking requires a matching verified email on Google and in HireMentis.

The Next.js Proxy checks verified sessions on the protected routes in the plan and requires the `ADMIN` role under `/admin`. The redirects point to the planned `/sign-in` and `/verify-email` pages. When those pages use the `next` query parameter after sign-in, restrict it to local paths. Authorization for future APIs and server actions should also check the session and resource ownership where the data is accessed.

On Vercel, auth rate limits use the platform's client IP header and PostgreSQL-backed counters. On other hosts, set `AUTH_CLIENT_IP_HEADER` to a header your trusted reverse proxy overwrites. Requests without a trusted client IP share a per-endpoint bucket.
