import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { after } from "next/server";

import { AuthCodeEmail, WelcomeEmail, authCodeLifetimeMinutes } from "@/emails/auth";
import { getServerEnv } from "@/env";
import { getDatabase } from "@/lib/db";
import { isEmailConfigured, sendEmail } from "@/lib/email";

function scheduleWelcomeEmail(email: string) {
  after(async () => {
    try {
      await sendEmail({
        to: email,
        subject: "Welcome to HireMentis",
        react: WelcomeEmail(),
      });
    } catch {
      console.error("Could not send the HireMentis welcome email.");
    }
  });
}

function createAuth() {
  const env = getServerEnv();
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    throw new Error("Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.");
  }

  const clientIpHeader = env.AUTH_CLIENT_IP_HEADER?.toLowerCase() ??
    (process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : undefined);

  return betterAuth({
    appName: "HireMentis",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(getDatabase(), {
      provider: "postgresql",
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: async ({ user }) => {
        if (!user.emailVerified) scheduleWelcomeEmail(user.email);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      beforeEmailVerification: async (user) => {
        if (user.emailVerified) {
          throw APIError.fromStatus("BAD_REQUEST", { message: "Email is already verified." });
        }
      },
      afterEmailVerification: async (user) => scheduleWelcomeEmail(user.email),
    },
    socialProviders: clientId && clientSecret
      ? { google: { clientId, clientSecret } }
      : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: true,
        allowDifferentEmails: false,
      },
    },
    user: {
      additionalFields: {
        role: { type: ["USER", "ADMIN"], defaultValue: "USER", input: false },
        timezone: { type: "string", defaultValue: "UTC", input: false },
        onboardingStep: { type: "number", defaultValue: 0, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            if (user.emailVerified) scheduleWelcomeEmail(user.email);
          },
        },
      },
    },
    session: {
      cookieCache: { enabled: false },
    },
    // OAuth failures that have no errorCallbackURL of their own (for example a
    // Google callback that was already used) land on our sign-in page with
    // ?error=<code> instead of better-auth's bare error page.
    onAPIError: {
      errorURL: "/sign-in",
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-up/email": { window: 60, max: 5 },
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-in/social": { window: 60, max: 10 },
        "/change-password": { window: 60, max: 5 },
      },
    },
    disabledPaths: [
      "/sign-in/email-otp",
      "/email-otp/check-verification-otp",
      "/forget-password/email-otp",
      "/request-password-reset",
      "/reset-password",
      "/send-verification-email",
      "/verify-email",
    ],
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (
          context.path === "/email-otp/send-verification-otp" &&
          context.body?.type !== "email-verification"
        ) {
          throw APIError.fromStatus("BAD_REQUEST", { message: "Unsupported verification code purpose." });
        }
      }),
    },
    advanced: {
      ipAddress: { ipAddressHeaders: clientIpHeader ? [clientIpHeader] : [] },
      backgroundTasks: {
        handler: (promise) => after(async () => {
          await promise;
        }),
      },
    },
    plugins: [
      emailOTP({
        overrideDefaultEmailVerification: true,
        otpLength: 6,
        expiresIn: authCodeLifetimeMinutes * 60,
        allowedAttempts: 3,
        storeOTP: "encrypted",
        disableSignUp: true,
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "email-verification" && type !== "forget-password") return;
          const purpose = type === "email-verification" ? "verification" : "password-reset";
          // Local development without Resend: print the code so the flow can still be tested.
          if (!isEmailConfigured() && process.env.NODE_ENV === "development") {
            console.info(`[email] Dev only: ${purpose} code for ${email} is ${otp}`);
          }
          await sendEmail({
            to: email,
            subject: purpose === "verification" ? "Verify your HireMentis email" : "Reset your HireMentis password",
            react: AuthCodeEmail({ code: otp, purpose }),
          });
        },
      }),
    ],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}
