import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(?:ql)?$/,
    hostname: /.+/,
    error: "Expected a PostgreSQL connection URL with a hostname",
  }),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues.map(
    (i) => `${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid API configuration\n${details.join("\n")}`);
}

export const env = result.data;
