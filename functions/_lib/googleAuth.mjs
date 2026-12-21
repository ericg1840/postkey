import { randomBytes } from "node:crypto";
import { logEvent } from "./activity.mjs";
import { nameHasLink } from "../api/auth/signup.mjs";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";

export const STATE_COOKIE_NAME = "postkey_oauth_state";

export function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function getGoogleCredentials(env) {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google sign-in is not configured");
  return { clientId, clientSecret };
}

export function redirectUri(origin) {
  return `${origin}/api/auth/google/callback`;
}

export function createState() {
  return randomBytes(24).toString("base64url");
}

// Short-lived and not marked with a Path scoping it to the callback route --
// this cookie only exists for the few seconds between leaving for Google and
// coming back.
export function stateCookie(state) {
  return `${STATE_COOKIE_NAME}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
}

export function clearStateCookie() {
  return `${STATE_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function buildAuthorizeUrl({ env, origin, state }) {
  const { clientId } = getGoogleCredentials(env);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params.toString()}`;
}

// Exchanges the authorization code for an access token, then calls Google's
// userinfo endpoint with it. We use the userinfo endpoint rather than
// decoding the id_token ourselves -- the token exchange already happened
// over a server-to-server HTTPS call authenticated with our client secret,
// so there's no separate JWT signature to verify.
export async function fetchGoogleProfile({ env, origin, code }) {
  const { clientId, clientSecret } = getGoogleCredentials(env);

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error("Failed to exchange Google authorization code");
  const tokens = await tokenRes.json();

  const profileRes = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) throw new Error("Failed to fetch Google profile");
  const profile = await profileRes.json();

  if (!profile.sub || !profile.email) throw new Error("Google profile is missing required fields");
  if (!profile.email_verified) throw new Error("Google account email is not verified");

  const email = profile.email.toLowerCase();
  // Google only speaks for an address it hosts (Gmail or a Workspace domain,
  // which carries `hd`). For any other, "verified" may be long out of date.
  const authoritative = email.endsWith("@gmail.com") || Boolean(profile.hd);

  return { googleId: profile.sub, email, fullName: profile.name || "", authoritative };
}

// Finds the account for a Google profile, linking or creating one if needed.
// Returns { user } or { error } with a code the login screen knows.
export async function findOrCreateGoogleUser(db, profile) {
  const active = (user) =>
    user.account_status && user.account_status !== "active" ? { error: "disabled" } : { user };

  const [known] = await db.sql`SELECT id, account_status, session_version FROM users WHERE google_id = ${profile.googleId}`;
  if (known) return active(known);

  const [existing] = await db.sql`SELECT id, account_status, session_version, email_verified_at FROM users WHERE email = ${profile.email}`;
  if (existing) {
    if (!profile.authoritative) return { error: "use-password" };
    const blocked = active(existing);
    if (blocked.error) return blocked;
    // Anyone can sign up with someone else's address. If it was never
    // confirmed, the password and sessions on the account may not be the
    // owner's, so both are thrown out before the owner is let in.
    const [user] = existing.email_verified_at
      ? await db.sql`
          UPDATE users SET google_id = ${profile.googleId} WHERE id = ${existing.id}
          RETURNING id, account_status, session_version`
      : await db.sql`
          UPDATE users
             SET google_id = ${profile.googleId}, email_verified_at = NOW(), password_hash = NULL,
                 verify_token_hash = NULL, verify_token_expires = NULL,
                 reset_token_hash = NULL, reset_token_expires = NULL,
                 session_version = session_version + 1
           WHERE id = ${existing.id}
          RETURNING id, account_status, session_version`;
    await logEvent(db, user.id, "google_account_linked", { email: profile.email });
    return { user };
  }

  // Same rule as the sign-up form: a name is never a link or an address.
  const name = profile.fullName.trim().slice(0, 120);
  const fullName = name && !nameHasLink(name) ? name : "New agent";
  const [user] = await db.sql`
    WITH new_user AS (
      INSERT INTO users (email, full_name, google_id, email_verified_at)
      VALUES (${profile.email}, ${fullName}, ${profile.googleId}, NOW())
      ON CONFLICT DO NOTHING
      RETURNING id, account_status, session_version
    ),
    kit AS (
      INSERT INTO brand_kits (user_id, agent_name) SELECT id, ${fullName} FROM new_user
    ),
    sub AS (
      INSERT INTO subscriptions (user_id, tier, status, monthly_amount_cents) SELECT id, 'free', 'active', 0 FROM new_user
    )
    SELECT id, account_status, session_version FROM new_user
  `;
  if (!user) return { error: "failed" };
  await logEvent(db, user.id, "signup", { email: profile.email, method: "google" });
  return { user };
}
