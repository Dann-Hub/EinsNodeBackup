# TODO

## Google OAuth2 sign-in ("Sign in with Google")

**Code shipped** — GIS ID-token flow: `/login` renders Google's button, posts the signed
ID token to `@Public() POST /auth/google` (throttled), the backend verifies it
(`google-auth-library`) and sets the normal `access_token` cookie. Matching is by stored
`User.googleId` (the token's stable `sub`, linked on first sign-in via verified email —
survives Google email changes). No account → `signup_required`: the frontend sends the
user to `/register` pre-filled with the verified name/email; registration stays
identifier-based with all its anti-takeover checks (`User.password` stays non-nullable).

Remaining — everything below is Google Cloud Console + config, no code:

### Google Cloud Console
- [ ] Create a **new "Web application" OAuth client** just for sign-in (keeps its consent
      screen clear of the Drive client's `drive.readonly` verification baggage). Add
      **Authorized JavaScript origins**: `http://localhost:3000`,
      `https://www.gesauenr.com`, `https://gesauenr.com`, and the preview frontend origin
      `https://einsnode-frontend-o3-586789243327.europe-west1.run.app`. No redirect URI
      needed for the ID-token flow.
- [ ] If the consent screen is still in **Testing**, only listed test users can sign
      in — publish it. Sign-in scopes (`openid email profile`) are non-sensitive, so
      publishing a sign-in-only client doesn't trigger heavy verification.

### Config once the client exists
- [ ] Put the client id into `_GOOGLE_SIGNIN_CLIENT_ID` in `cloudbuild.yaml` (it feeds
      both the frontend build arg `NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID` and the backend
      env `GOOGLE_SIGNIN_CLIENT_ID`; while empty, the button is hidden and the endpoint
      returns 503). The frontend image must be **rebuilt**, not just redeployed.
- [ ] Set `GOOGLE_SIGNIN_CLIENT_ID` on the preview backend service
      (`einsnode-backend-o3`) — preview deploys pass only `--image` and keep env as-is.
- [ ] Run the migration out-of-band before deploying:
      `prisma migrate deploy` (adds nullable unique `User.googleId`).
- [ ] Local dev: `GOOGLE_SIGNIN_CLIENT_ID` in `backend/.env`,
      `NEXT_PUBLIC_GOOGLE_SIGNIN_CLIENT_ID` in `frontend/.env.local`.
