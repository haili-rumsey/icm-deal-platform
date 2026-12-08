import { sendEmail } from "@/lib/email";

/**
 * The email carries a 6-digit code, not a link. Microsoft Safe Links opens (and was even
 * pressing buttons on) every link in an email, which used up the single-use link before
 * the person clicked it. A code can't be used by a scanner.
 */
export async function sendSignInEmail(to: string, code: string) {
  await sendEmail({
    to,
    subject: `Your ICM Deal Platform sign-in code: ${code}`,
    text: `Your ICM Deal Platform sign-in code is ${code}\n\nType it into the sign-in page. It works once and expires in 15 minutes. If you didn't request it, ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#111">
<p>Your ICM Deal Platform sign-in code:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p>
<p style="color:#555;font-size:13px">Type it into the sign-in page. It works once and expires in 15 minutes. If you didn't request it, ignore this email.</p>
</div>`,
  });
}
