import type { BetterAuthOptions } from "better-auth";
import { admin } from "better-auth/plugins";

export function authOptions() {
  return {
    appName: "D&D Character Creator",

    basePath: "/api/auth",
    user: {
      additionalFields: {
        mustChangePassword: { type: "boolean", input: false, defaultValue: false },
      },
    },
    // Accounts are retained. Administrators may disable access and revoke sessions.
    disabledPaths: ["/admin/remove-user", "/admin/impersonate-user", "/delete-user", "/update-user"],

    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: false,
    },

    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,

      cookieCache: {
        enabled: false,
      },
    },

    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      storage: "database",

      customRules: {
        "/change-password": { window: 60, max: 5 },
        "/sign-in/email": {
          window: 60,
          max: 5,
        },
      },
    },

    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["admin"],
      }),
    ],
  } satisfies BetterAuthOptions;
}
