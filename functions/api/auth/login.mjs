import { getDb } from "../../_lib/db.mjs";
import { verifyPassword, createSessionToken, sessionCookie, json, MAX_PASSWORD_LENGTH } from "../../_lib/auth.mjs";
import { logEvent } from "../../_lib/activity.mjs";
import { checkRateLimit, getClientIp } from "../../_lib/rateLimit.mjs";

const TOO_MANY = () => json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";

  // Rejected before any scrypt work happens — no stored password can be
  // longer than this, so it's a guaranteed miss either way, and answering
  // with the same 401 keeps the response indistinguishable from a wrong one.
  if (password.length > MAX_PASSWORD_LENGTH) {
    return json({ error: "Incorrect email or password." }, { status: 401 });
  }

  const db = getDb(env);

  // Two limits: per-IP catches a single attacker trying many accounts,
  // per-email catches distributed attempts (e.g. a botnet) targeting one
  // account. Generous enough that a real person fumbling their password
  // never hits it, tight enough to make brute-forcing impractical.
  const ip = getClientIp(request);
  if (!(await checkRateLimit(db, `login:ip:${ip}`, { max: 20, windowMinutes: 15 }))) return TOO_MANY();
  if (email && !(await checkRateLimit(db, `login:email:${email}`, { max: 8, windowMinutes: 15 }))) return TOO_MANY();

  const [user] = await db.sql`SELECT id, email, full_name, password_hash, account_status, session_version FROM users WHERE email = ${email}`;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return json({ error: "Incorrect email or password." }, { status: 401 });
  }
  if (user.account_status && user.account_status !== "active") {
    const verb = user.account_status === "suspended" ? "suspended" : "disabled";
    return json({ error: `This account has been ${verb}. Contact support if you think this is a mistake.` }, { status: 403 });
  }

  await db.sql`UPDATE users SET last_login_at = NOW() WHERE id = ${user.id}`;
  await logEvent(db, user.id, "login", { email: user.email });

  const token = createSessionToken(user.id, env, user.session_version ?? 0);
  return json(
    { user: { id: user.id, email: user.email, fullName: user.full_name } },
    { status: 200, headers: { "Set-Cookie": sessionCookie(token) } }
  );
}
