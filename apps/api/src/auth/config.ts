import { betterAuth } from "better-auth";
import { authSchema } from "@deptrix/database";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../database.js";
import { env } from "../env.js";
import { sendVerificationEmail } from "./mail.js";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.WEB_ORIGIN],
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    sendVerificationEmail: ({ user, url }) =>
      sendVerificationEmail(user.email, url),
  },
  session: {
    expiresIn: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
    cookieCache: { enabled: false },
  },
});
