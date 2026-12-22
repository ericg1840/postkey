import { getDb } from "../../_lib/db.mjs";
import { hashPassword, verifyResetToken, json, MAX_PASSWORD_LENGTH } from "../../_lib/auth.mjs";
import { checkRateLimit, getClientIp } from "../../_lib/rateLimit.mjs";

const TOO_MANY = () => json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const email = (body?.email || "").trim().toLowerCase();
  const token = body?.token || "";
  const newPassword = body?.newPassword || "";

  if (newPassword.length < 8) return json({ error: "Password must be at least 8 characters." }, { status: 400 });
  if (newPassword.length > MAX_PASSWORD_LENGTH) return json({ error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.` }, { status: 400 });

  const db = getDb(env);

  // The token itself is 256-bit random, so brute-forcing it isn't realistic
  // either way — this is cheap defense-in-depth alongside every other
  // sensitive auth endpoint here, not the only thing standing in the way.
  const ip = getClientIp(request);
  if (!(await checkRateLimit(db, `reset-password:ip:${ip}`, { max: 20, windowMinutes: 60 }))) return TOO_MANY();
  if (email && !(await checkRateLimit(db, `reset-password:email:${email}`, { max: 10, windowMinutes: 60 }))) return TOO_MANY();

  const [user] = await db.sql`SELECT id, reset_token_hash, reset_token_expires FROM users WHERE email = ${email}`;
  if (!user || !verifyResetToken(token, user.reset_token_hash, user.reset_token_expires)) {
    return json({ error: "That reset link is invalid or has expired." }, { status: 400 });
  }

  // session_version is bumped too: a reset usually means the old password
  // (and so possibly an open session somewhere) is compromised, so every
  // existing session is signed out.
  const passwordHash = hashPassword(newPassword);
  await db.sql`
    UPDATE users
       SET password_hash = ${passwordHash}, reset_token_hash = NULL, reset_token_expires = NULL,
           session_version = session_version + 1
     WHERE id = ${user.id}
  `;

  return json({ ok: true });
}
