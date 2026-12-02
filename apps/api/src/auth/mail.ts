import { env } from "../env.js";

export async function sendAuthEmail(
  email: string,
  url: string,
  subject: string,
  instruction: string,
) {
  if (new URL(url).origin !== env.WEB_ORIGIN) {
    throw new Error("Unexpected auth email URL origin");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject,
      text: `${instruction}\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`);
}

export async function sendVerificationEmail(email: string, url: string) {
  return sendAuthEmail(
    email,
    url,
    "Verify your Deptrix email",
    "Open this link to verify your Deptrix email address.",
  );
}

export function sendPasswordResetEmail(email: string, url: string) {
  return sendAuthEmail(
    email,
    url,
    "Reset your Deptrix password",
    "Open this link within one hour to choose a new password.",
  );
}
