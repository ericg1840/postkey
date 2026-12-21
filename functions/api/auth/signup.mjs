import { getDb } from "../../_lib/db.mjs";
import { hashPassword, createSessionToken, createVerifyToken, sessionCookie, json, MAX_PASSWORD_LENGTH } from "../../_lib/auth.mjs";
import { verifyUrl } from "../../_lib/verifyEmail.mjs";
import { sendEmail, preheader } from "../../_lib/email.mjs";
import { logEvent } from "../../_lib/activity.mjs";
import { checkRateLimit, getClientIp } from "../../_lib/rateLimit.mjs";
import { appOrigin } from "../../_lib/origin.mjs";
import { verifyTurnstile } from "../../_lib/turnstile.mjs";

// A name is never a link or an address. Turning these down keeps them off
// public pages and out of anything we send.
const LINK_IN_NAME = /:\/\/|www\.|[<>@]|[\p{L}\p{N}-]\.(com|net|org|io|co|info|biz|xyz|app|link|ly|me|ru|cn|top|site|online|shop|click)(?![\p{L}\p{N}])/iu;

export function nameHasLink(name) {
  return LINK_IN_NAME.test(name);
}

// Deliberately carries nothing the person signing up typed: anyone can enter
// someone else's address here, so this email must not be able to deliver a
// stranger's words from our domain.
export async function sendWelcomeEmail(toEmail, confirmUrl, env) {
  await sendEmail(
    {
      to: toEmail,
      subject: "Welcome to PostKey!",
      html: `
      <meta charset="utf-8">
      ${preheader("Set up your brand kit &mdash; your first post is a couple of minutes away.")}
      <div style="background:#FDFBF7;padding:40px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #EAE4D8;">
          <div style="padding:40px 40px 8px;text-align:center;">
            <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 32px;">
              <tr>
                <td style="width:26px;height:26px;background:#E0298C;border-radius:7px;text-align:center;vertical-align:middle;font-size:13px;line-height:26px;">&#128247;</td>
                <td style="width:6px;line-height:1px;font-size:1px;">&nbsp;</td>
                <td style="width:26px;height:26px;background:#E8792E;border-radius:7px;text-align:center;vertical-align:middle;font-size:12px;line-height:26px;color:#FFFFFF;">&#9654;</td>
                <td style="width:6px;line-height:1px;font-size:1px;">&nbsp;</td>
                <td style="width:26px;height:26px;background:#0043FF;border-radius:7px;text-align:center;vertical-align:middle;font-size:13px;line-height:26px;">&#128172;</td>
                <td style="padding-left:12px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:700;color:#1B2430;">PostKey</td>
              </tr>
            </table>
            <p style="margin:0 0 18px;font-size:15px;color:#1B2430;text-align:left;">Hey there,</p>
            <p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#1B2430;text-align:left;">
              Welcome to PostKey! We built this so you never have to stare at a blank screen wondering what to post &mdash; set up your brand once, and every graphic comes out looking like you.
            </p>
          </div>
          <div style="text-align:center;padding:0 40px 8px;">
            <a href="${confirmUrl}" style="display:inline-block;background:#0043FF;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;padding:14px 36px;border-radius:999px;">
              Confirm My Email &amp; Get Started &rarr;
            </a>
          </div>
          <div style="text-align:center;padding:0 40px 32px;">
            <p style="margin:0;font-size:12px;color:#9AA3B2;">Or paste this into your browser: <a href="${confirmUrl}" style="color:#0043FF;">${confirmUrl}</a></p>
          </div>
          <div style="border-top:1px solid #EFEAE0;padding:28px 40px 32px;text-align:left;">
            <p style="margin:0 0 12px;font-size:15px;font-weight:600;color:#1B2430;">Here's how to get your first post out the door:</p>
            <ul style="margin:0 0 24px;padding-left:20px;font-size:15px;line-height:1.9;color:#1B2430;">
              <li>Add your logo, headshot, and colors to your brand kit</li>
              <li>Create a Just Listed or Just Sold post in the Listings tool</li>
              <li>Browse the Community tab for market updates and local posts</li>
            </ul>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#697386;">
              That's it &mdash; most agents have their first post ready in a couple of minutes.
            </p>
            <p style="margin:0;font-size:15px;color:#1B2430;">
              Thanks for joining,<br />The PostKey Team
            </p>
          </div>
        </div>
        <p style="text-align:center;color:#9AA3B2;font-size:12px;margin:24px 0 0;">PostKey &middot; Branded social graphics for real estate agents</p>
      </div>
    `,
      text: `Hey there,

Welcome to PostKey! We built this so you never have to stare at a blank screen wondering what to post -- set up your brand once, and every graphic comes out looking like you.

Confirm your email and get started: ${confirmUrl}

Here's how to get your first post out the door:
- Add your logo, headshot, and colors to your brand kit
- Create a Just Listed or Just Sold post in the Listings tool
- Browse the Community tab for market updates and local posts

That's it -- most agents have their first post ready in a couple of minutes.

Thanks for joining,
The PostKey Team`,
    },
    env
  );
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";
  const fullName = (body?.fullName || "").trim();
  const anonIdRaw = String(body?.anonId || "");
  const anonId = /^[a-zA-Z0-9-]{1,64}$/.test(anonIdRaw) ? anonIdRaw : null;

  if (!email || !email.includes("@") || email.length > 254) return json({ error: "Enter a valid email." }, { status: 400 });
  if (password.length < 8) return json({ error: "Password must be at least 8 characters." }, { status: 400 });
  if (password.length > MAX_PASSWORD_LENGTH) return json({ error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.` }, { status: 400 });
  if (!fullName) return json({ error: "Enter your name." }, { status: 400 });
  if (fullName.length > 120) return json({ error: "That name is too long." }, { status: 400 });
  if (nameHasLink(fullName)) return json({ error: "Enter your name without links or email addresses." }, { status: 400 });

  const db = getDb(env);

  // Caps how many accounts one source can create in a stretch -- signup
  // spam/abuse rather than credential attacks, so a looser limit than login.
  const ip = getClientIp(request);
  if (!(await checkRateLimit(db, `signup:ip:${ip}`, { max: 8, windowMinutes: 60 }))) {
    return json({ error: "Too many signups from this connection. Please try again later." }, { status: 429 });
  }

  // After the rate limit (so it also caps calls to Turnstile) and before the
  // account lookup (so a bot can't use this to test which emails exist).
  if (!(await verifyTurnstile({ env, request, token: body?.turnstileToken, action: "signup", ip }))) {
    return json({ error: "Couldn't confirm you're human. Please try again." }, { status: 403 });
  }

  const existing = await db.sql`SELECT id FROM users WHERE email = ${email}`;
  if (existing.length > 0) return json({ error: "An account with that email already exists." }, { status: 409 });

  // Issued here rather than on first sight of the banner, so the welcome
  // email itself can carry the confirmation link — one email, not two.
  const verify = createVerifyToken();
  const passwordHash = hashPassword(password);

  // The user, their brand kit and their subscription row go in as one
  // statement, so it's all-or-nothing: separate INSERTs could leave an
  // account with no brand kit if a later one failed. ON CONFLICT covers two
  // signups for the same email racing past the check above — the loser gets
  // the same 409 instead of a unique-violation 500.
  const [user] = await db.sql`
    WITH new_user AS (
      INSERT INTO users (email, password_hash, full_name, verify_token_hash, verify_token_expires)
      VALUES (${email}, ${passwordHash}, ${fullName}, ${verify.tokenHash}, ${verify.expires.toISOString()})
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email, full_name
    ),
    kit AS (
      INSERT INTO brand_kits (user_id, agent_name) SELECT id, ${fullName} FROM new_user
    ),
    sub AS (
      INSERT INTO subscriptions (user_id, tier, status, monthly_amount_cents) SELECT id, 'free', 'active', 0 FROM new_user
    )
    SELECT id, email, full_name FROM new_user
  `;
  if (!user) return json({ error: "An account with that email already exists." }, { status: 409 });

  await logEvent(db, user.id, "signup", { email: user.email, anonId }).catch(() => {});

  const token = createSessionToken(user.id, env);

  try {
    const origin = appOrigin(env, request);
    await sendWelcomeEmail(user.email, verifyUrl(origin, user.email, verify.token), env);
  } catch (err) {
    // Never let a flaky email provider block or fail an otherwise-successful
    // signup — but a silent failure here is invisible to everyone (no error
    // page, no reset-style message), so log it instead of swallowing it.
    console.error("Welcome email failed", err);
    await logEvent(db, user.id, "welcome_email_failed", { error: err.message }).catch(() => {});
  }

  return json(
    { user: { id: user.id, email: user.email, fullName: user.full_name } },
    { status: 201, headers: { "Set-Cookie": sessionCookie(token) } }
  );
}
