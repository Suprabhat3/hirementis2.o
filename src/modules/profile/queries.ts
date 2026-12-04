import "server-only";

import { getDatabase } from "@/lib/db";

/** Everything the dashboard shows about the signed-in user's profile. */
export async function loadProfileSummary(userId: string) {
  return getDatabase().user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      onboardingStep: true,
      timezone: true,
      profile: {
        select: {
          headline: true,
          summary: true,
          location: true,
          currentStatus: true,
          targetRoleText: true,
          yearsExperience: true,
          links: true,
          skillNames: true,
          experiences: { orderBy: [{ current: "desc" }, { startDate: "desc" }] },
          educations: { orderBy: { startDate: "desc" } },
          projects: true,
          certifications: { orderBy: { issuedAt: "desc" } },
        },
      },
    },
  });
}

export type ProfileSummary = Awaited<ReturnType<typeof loadProfileSummary>>;
