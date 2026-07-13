-- "Sign in with Google": store the ID token's stable `sub` claim per user.
-- Set on first Google sign-in (matched by verified email); later sign-ins
-- match on this instead, so a changed Google email doesn't break login.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "googleId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");
