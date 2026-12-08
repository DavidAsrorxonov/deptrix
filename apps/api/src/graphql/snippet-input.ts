import z from "zod";
import { ValidationErrorCode } from "./generated/resolvers.js";
import { appSchema } from "@deptrix/database";

export function problem(
  code: ValidationErrorCode,
  field: string,
  message: string,
) {
  return { __typename: "ValidationError" as const, code, field, message };
}

export const text = z
  .string()
  .refine(
    (s) => !s.includes("\0") && !/[\uD800-\uDFFF]/u.test(s),
    "Use valid Unicode text without NUL characters.",
  );
const length = (s: string) => [...s].length;

export const tagName = text
  .transform((s) =>
    s.trim().normalize("NFC").toLowerCase().normalize("NFC").trim(),
  )
  .refine(
    (s) => length(s) >= 1 && length(s) <= 40,
    "Use tag names of 1-40 characters.",
  );

export const tagNames = z
  .array(tagName)
  .transform((names) => [...new Set(names)]);

export const snippetInput = z.object({
  title: text
    .transform((s) => s.trim())
    .refine(
      (s) => length(s) >= 1 && length(s) <= 120,
      "Use a title of 1–120 characters.",
    ),
  description: text
    .refine((s) => length(s) <= 2000, "Use at most 2,000 characters.")
    .nullish(),
  filename: text
    .refine(
      (s) =>
        s.trim() !== "" &&
        length(s) <= 255 &&
        !/[\\/]/u.test(s) &&
        s !== "." &&
        s !== "..",
      "Use a filename of at most 255 characters without a directory path.",
    )
    .nullish(),
  language: z.enum(appSchema.snippetLanguage.enumValues),
  code: text.refine(
    (s) => s.trim() !== "" && Buffer.byteLength(s, "utf8") <= 65_536,
    "Enter non-blank code of at most 65,536 UTF-8 bytes.",
  ),
  tags: tagNames,
});

export const snippetPatch = snippetInput
  .pick({
    title: true,
    description: true,
    filename: true,
    language: true,
    code: true,
  })
  .partial();

export const updateInput = snippetPatch.extend({
  expectedUpdatedAt: z.date().optional(),
});
