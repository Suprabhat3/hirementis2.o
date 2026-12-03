-- Onboarding: raw skill names (before taxonomy matching) and the typed target role.
ALTER TABLE "Profile" ADD COLUMN "skillNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "targetRoleText" TEXT;
