import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import { admin } from "better-auth/plugins";

const db = drizzle({} as Parameters<typeof drizzle>[0]);

export const auth = betterAuth({
  appName: "D&D Character Creator",

  baseURL: "http://localhost:5173",

  basePath: "/api/auth",
  user: {
    additionalFields: {
      mustChangePassword: { type: "boolean", input: false, defaultValue: false },
    },
  },

  secret: "schema-generation-only-not-a-runtime-secret",

  database: drizzleAdapter(db, {
    provider: "sqlite",
  }),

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
});
