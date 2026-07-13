# TODO

## Google OAuth2 sign-in ("Sign in with Google")

**Code shipped** — GIS ID-token flow: `/login` renders Google's button, posts the signed
ID token to `@Public() POST /auth/google` (throttled), the backend verifies it
(`google-auth-library`) and sets the normal `access_token` cookie. Matching is by stored
`User.googleId` (the token's stable `sub`, linked on first sign-in via verified email —
survives Google email changes). No account → `signup_required`: the frontend sends the
user to `/register` pre-filled with the verified name/email; registration stays
identifier-based with all its anti-takeover checks (`User.password` stays non-nullable).

Decision: sign-in **reuses the existing Drive OAuth client** (`_GOOGLE_SIGNIN_CLIENT_ID`
in `cloudbuild.yaml` is set to it, and it's kept as a separate substitution so a
dedicated client can be swapped in later). Local `.env`s are filled; the o3 preview DB
migration (`User.googleId`) is applied.

Remaining — all Google Cloud Console / gcloud, no code:

- [ ] On the OAuth client, add **Authorized JavaScript origins**:
      `http://localhost:3000`, `https://www.gesauenr.com`, `https://gesauenr.com`, and
      the preview frontend origin
      `https://einsnode-frontend-o3-586789243327.europe-west1.run.app`. No redirect URI
      needed for the ID-token flow.
- [ ] If the consent screen is in **Testing**, only listed test users can sign in.
- [ ] Set `GOOGLE_SIGNIN_CLIENT_ID` on the preview backend service (preview deploys pass
      only `--image` and keep env as-is):
      `gcloud run services update einsnode-backend-o3 --region=europe-west1 --update-env-vars=GOOGLE_SIGNIN_CLIENT_ID=586789243327-1a8lepopf0sni64idaf195t32ueb90dt.apps.googleusercontent.com`
- [ ] Before this merges to **main**: run `prisma migrate deploy` against the prod DB
      (adds nullable unique `User.googleId`) ahead of the deploy.
