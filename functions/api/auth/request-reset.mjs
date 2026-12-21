import { getDb } from "../../_lib/db.mjs";
import { createResetToken, json } from "../../_lib/auth.mjs";
import { sendEmail, preheader, escapeHtml } from "../../_lib/email.mjs";
import { checkRateLimit, getClientIp } from "../../_lib/rateLimit.mjs";
import { SUPPORT_EMAIL } from "../../../src/lib/contact.mjs";
import { appOrigin } from "../../_lib/origin.mjs";

export function resetEmail(toEmail, resetUrl) {
  const address = escapeHtml(toEmail);
  const url = escapeHtml(resetUrl);
  return {
    subject: "Reset your PostKey password",
    html: `
      <meta charset="utf-8">
      ${preheader("This link works once and expires in 1 hour.")}
      <div style="background:#FDFBF7;padding:40px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #EAE4D8;">
          <div style="padding:40px 32px 32px;text-align:left;">
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
              <tr>
                <td style="width:26px;height:26px;background:#1B2430;border-radius:7px;text-align:center;vertical-align:middle;font-size:13px;line-height:26px;">&#128273;</td>
                <td style="padding-left:12px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:700;color:#1B2430;">PostKey</td>
              </tr>
            </table>
            <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:#1B2430;">Reset your password</h1>
            <p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#1B2430;">
              Choose a new password for the account <a href="mailto:${address}" style="color:#1B2430;text-decoration:none;font-weight:700;">${address}</a>.
            </p>
            <div style="margin:0 0 20px;">
              <a href="${url}" style="display:inline-block;background:#0043FF;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;padding:14px 36px;border-radius:999px;">Set a new password</a>
            </div>
            <p style="margin:0 0 28px;font-size:14px;line-height:1.6;color:#697386;">
              This link works once and expires in 1 hour. Setting a new password signs you out everywhere else.
            </p>
            <div style="border-top:1px solid #EAE4D8;padding-top:20px;">
              <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#697386;">
                Didn&#39;t ask for this? You can ignore this email. Your password won&#39;t change.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#697386;">
                Button not working? Copy this address into your browser:<br>
                <a href="${url}" style="color:#697386;word-break:break-all;">${url}</a>
              </p>
            </div>
          </div>
        </div>
        <p style="text-align:center;color:#697386;font-size:12px;line-height:1.6;margin:24px 0 0;">
          Need help? <a href="mailto:${SUPPORT_EMAIL}" style="color:#697386;">${SUPPORT_EMAIL}</a><br>
          PostKey &middot; Branded social graphics for real estate agents
        </p>
      </div>
    `,
    text: `Reset your password

Choose a new password for the PostKey account ${toEmail}:
${resetUrl}

This link works once and expires in 1 hour. Setting a new password signs you out everywhere else.

Didn't ask for this? You can ignore this email. Your password won't change.

Need help? ${SUPPORT_EMAIL}`,
  };
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const email = (body?.email || "").trim().toLowerCase();
  const genericResponse = json({ ok: true, message: "If an account exists for that email, a reset link is on its way." });

  if (!email) return genericResponse;

  const db = getDb(env);

  // Checked before the account-existence lookup and behind the same
  // generic response either way, so a rate-limited request still can't be
  // used to tell whether an email has an account.
  const ip = getClientIp(request);
  const ipOk = await checkRateLimit(db, `reset:ip:${ip}`, { max: 10, windowMinutes: 60 });
  const emailOk = await checkRateLimit(db, `reset:email:${email}`, { max: 3, windowMinutes: 60 });
  if (!ipOk || !emailOk) return genericResponse;

  const [user] = await db.sql`SELECT id FROM users WHERE email = ${email}`;
  if (!user) return genericResponse; // don't reveal whether the account exists

  const { token, tokenHash, expires } = createResetToken();
  await db.sql`
    UPDATE users SET reset_token_hash = ${tokenHash}, reset_token_expires = ${expires.toISOString()}
    WHERE id = ${user.id}
  `;

  const origin = appOrigin(env, request);
  const resetUrl = `${origin}/?resetToken=${token}&resetEmail=${encodeURIComponent(email)}`;

  // A send failure gets the same generic response as everything else: an
  // error here only ever happens for addresses that have an account, so
  // surfacing it would tell anyone which emails are registered whenever the
  // provider has a bad moment. Logged instead, where it can be seen.
  try {
    await sendEmail({ to: email, ...resetEmail(email, resetUrl) }, env);
  } catch (err) {
    console.error("Reset email failed", err);
  }

  return genericResponse;
}
