import { env } from "../env.js";

export async function sendVerificationEmail(email: string, url: string) {
  if (new URL(url).origin !== env.WEB_ORIGIN) {
    throw new Error("Unexpected verification URL origin");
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
      subject: "Verify your Deptrix email",
      text: `Open this link to verify your Deptrix email address:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) throw new Error(`Resend returned HTTP ${response.status}`);
}
