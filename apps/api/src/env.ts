import { z } from "zod";

const webOrigin = z
  .url({ protocol: /^https?$/ })
  .refine(
    (value) => URL.canParse(value) && new URL(value).origin === value,
    "Use an HTTP or HTTPS origin without a path or trailing slash",
  );

const envSchema = z
  .object({
    DATABASE_URL: z.url({
      protocol: /^postgres(?:ql)?$/,
      hostname: /.+/,
      error: "Expected a PostgreSQL connection URL with a hostname",
    }),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: webOrigin,
    BETTER_AUTH_URL: webOrigin,
    BETTER_AUTH_SECRET: z.string().min(32),
    PROXY_SHARED_SECRET: z.string().regex(/^[a-f0-9]{64}$/),
    RESEND_API_KEY: z.string().min(1),
    EMAIL_FROM: z.email(),
    GITHUB_CLIENT_ID: z.string().min(1),
    GITHUB_CLIENT_SECRET: z.string().min(1),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    CURSOR_SECRET: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine((settings) => settings.BETTER_AUTH_URL === settings.WEB_ORIGIN, {
    path: ["BETTER_AUTH_URL"],
    message: "BETTER_AUTH_URL must match WEB_ORIGIN",
  });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues.map(
    (i) => `${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid API configuration\n${details.join("\n")}`);
}

export const env = result.data;
