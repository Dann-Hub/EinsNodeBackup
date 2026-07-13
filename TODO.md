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
- [ ] Before this merges to **main**: run `prisma migrate deploy` against the prod DB
      (adds nullable unique `User.googleId` + `User.emailVerifiedAt`) ahead of the deploy.

## Staff invite emails (MailService / Brevo)

**Code shipped** — `POST /users` without a password now emails the new staff member a
7-day set-password invite instead of returning a generated password. Consuming it (or
any reset link) sets `User.emailVerifiedAt`; Google sign-in only auto-links staff
accounts once that's set, so a typo'd email at Add Staff can't hand a staff session to
a stranger. Forgot-password links are emailed too (previously only `console.log`'d).
Unconfigured mail = logged no-op; the Add Staff UI warns when the invite couldn't send.

Done so far: Brevo API key created and verified working (test send returned 201);
local `backend/.env` has `BREVO_API_KEY` + `MAIL_FROM`; the key is in Secret Manager as
`einsnode-brevo-api-key-prod`; `cloudbuild.yaml` wires `BREVO_API_KEY` (secret) +
`MAIL_FROM` (`_MAIL_FROM` substitution) into the prod backend deploy. The o3 preview DB
has the `emailVerifiedAt` migration.

Remaining:
- [ ] Brevo: authenticate the `gesauenr.com` domain (Settings → Senders & Domains →
      Domains adds the DKIM/SPF/DMARC DNS records) — without it, invites may land in
      spam. Confirm the sender `no-reply@gesauenr.com` is listed.
- [ ] Grant the runtime SA access to the new secret (blocked for Claude):
      `gcloud secrets add-iam-policy-binding einsnode-brevo-api-key-prod --member=serviceAccount:586789243327-compute@developer.gserviceaccount.com --role=roles/secretmanager.secretAccessor`
      — without this the next **main** backend deploy fails to mount the secret.
- [ ] Preview backend (blocked for Claude):
      `gcloud run services update einsnode-backend-o3 --region=europe-west1 --update-secrets=BREVO_API_KEY=einsnode-brevo-api-key-prod:latest --update-env-vars='^@^MAIL_FROM=GESA-UENR <no-reply@gesauenr.com>'`
- [ ] Run `prisma migrate deploy` against the **prod** DB (adds `User.googleId` +
      `User.emailVerifiedAt`) before merging any of this to main.
