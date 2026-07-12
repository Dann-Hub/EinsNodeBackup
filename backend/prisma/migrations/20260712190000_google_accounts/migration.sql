-- Multiple Google account connections (Drive gallery). Replaces the single
-- global connection stored in SystemSetting under 'secret.google_oauth'.

-- CreateTable
CREATE TABLE "GoogleAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "connectedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoogleAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GoogleAccount_email_key" ON "GoogleAccount"("email");

-- AddForeignKey
ALTER TABLE "GoogleAccount" ADD CONSTRAINT "GoogleAccount_connectedById_fkey"
    FOREIGN KEY ("connectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migrate the legacy single connection into the table, then drop the
-- setting row. The legacy value is JSON written by GoogleOauthService:
-- { refreshToken, email, scope, connectedAt }. Its owner is unknown, so
-- connectedById stays NULL — ownerless rows are visible to every admin
-- until someone reconnects the account and claims it.
INSERT INTO "GoogleAccount" ("id", "email", "refreshToken", "scope", "connectedAt", "createdAt", "updatedAt")
SELECT
    gen_random_uuid()::text,
    COALESCE(NULLIF(value::jsonb ->> 'email', ''), 'unknown-google-account'),
    value::jsonb ->> 'refreshToken',
    COALESCE(value::jsonb ->> 'scope', 'https://www.googleapis.com/auth/drive.readonly'),
    COALESCE((value::jsonb ->> 'connectedAt')::timestamptz AT TIME ZONE 'UTC', now()),
    now(),
    now()
FROM "SystemSetting"
WHERE "key" = 'secret.google_oauth'
  AND value LIKE '{%'
  AND value::jsonb ->> 'refreshToken' IS NOT NULL
ON CONFLICT ("email") DO NOTHING;

DELETE FROM "SystemSetting" WHERE "key" = 'secret.google_oauth';
