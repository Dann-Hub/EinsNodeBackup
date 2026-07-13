# TODO

## Google OAuth2 sign-in ("Sign in with Google")

Approach: Google Identity Services (GIS) **ID-token flow** — frontend renders Google's
button, receives a signed ID token, posts it to the backend, backend verifies it and
issues the normal `access_token` cookie. No redirect/callback route, no refresh tokens
(unlike the Drive flow in `backend/src/google-oauth/`).

Policy: Google sign-in **only logs in existing users** (matched by verified email).
No account auto-creation — registration stays identifier-based (`User.password` stays
non-nullable, no schema change).

### Google Cloud Console
- [ ] On the OAuth client (existing one, or a new "Web application" client just for
      sign-in), add **Authorized JavaScript origins**: `http://localhost:3000`,
      `https://www.gesauenr.com` (+ apex if it serves the frontend). No redirect URI
      needed for this flow.
- [ ] If the consent screen is still in **Testing**, only listed test users can sign
      in — publish it. Sign-in scopes (`openid email profile`) are non-sensitive, so
      publishing a sign-in-only client doesn't trigger heavy verification (unlike
      `drive.readonly`).

### Backend
- [ ] `pnpm --filter backend add google-auth-library`
- [ ] Add `@Public() POST /auth/google` in `auth.controller.ts` taking
      `{ credential: string }`:
  - Verify with `OAuth2Client.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID })`
    (checks signature, expiry, and that the token was minted for our client).
  - Require `payload.email_verified === true`.
  - `prisma.user.findUnique({ where: { email } })` — found: build the same JWT payload
    as `login()` and set the cookie via the existing `accessTokenCookieOptions()`;
    not found: `401` with a "no account — please register first" message.
- [ ] **Rate-limit the endpoint with `@Throttle`** (same pattern as
      `GET /payments/verify/:receiptNumber`).
- [ ] Audit-log Google logins the same way password logins are logged.
- [ ] Env: reuse `GOOGLE_CLIENT_ID` if sharing the Drive client; add
      `GOOGLE_SIGNIN_CLIENT_ID` if using a separate client.

### Frontend
- [ ] Add `NEXT_PUBLIC_GOOGLE_CLIENT_ID` — must be a **Docker build arg** in
      `cloudbuild.yaml` (NEXT_PUBLIC_* is baked into the bundle at build time), not
      just a runtime env var.
- [ ] On `/login`, load `https://accounts.google.com/gsi/client` and render the
      official button (or use `@react-oauth/google`). On credential response:
      `POST /auth/google` with `credentials: 'include'`, then refresh `AuthContext`
      (re-hit `/auth/me` or set user from the response) and route to `/dashboard`.

### Later / optional
- [ ] "Sign up with Google" path that pre-fills the register form with name/email from
      the ID token, keeping the existing identifier-matching security checks in
      `register()`.
