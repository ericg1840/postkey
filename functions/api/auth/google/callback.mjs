import { getDb } from "../../../_lib/db.mjs";
import { parseCookies, createSessionToken, sessionCookie } from "../../../_lib/auth.mjs";
import { fetchGoogleProfile, findOrCreateGoogleUser, STATE_COOKIE_NAME, clearStateCookie } from "../../../_lib/googleAuth.mjs";
import { logEvent } from "../../../_lib/activity.mjs";

// Two cookies need to be set on the same response (clear the spent oauth
// state, set the new session) -- a plain object literal can only hold one
// value per header name, so this appends both onto a real Headers instance.
function redirectTo(location, cookies) {
  const headers = new Headers({ Location: location });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function redirectHome(origin, sessionCookieValue) {
  return redirectTo(`${origin}/`, [clearStateCookie(), sessionCookieValue]);
}

function redirectWithError(origin, code) {
  return redirectTo(`${origin}/?authError=${code}`, [clearStateCookie()]);
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = parseCookies(request)[STATE_COOKIE_NAME];

  if (url.searchParams.get("error")) {
    // The user declined the consent screen, or Google reported another
    // problem before ever issuing a code -- not a bug on our end.
    return redirectWithError(origin, "cancelled");
  }
  if (!code || !state || !expectedState || state !== expectedState) {
    return redirectWithError(origin, "failed");
  }

  let profile;
  try {
    profile = await fetchGoogleProfile({ env, origin, code });
  } catch (err) {
    console.error("Google sign-in failed", err);
    return redirectWithError(origin, "failed");
  }

  const db = getDb(env);
  const { user, error } = await findOrCreateGoogleUser(db, profile);
  if (error) return redirectWithError(origin, error);

  await db.sql`UPDATE users SET last_login_at = NOW() WHERE id = ${user.id}`;
  await logEvent(db, user.id, "login", { method: "google" });

  const token = createSessionToken(user.id, env, user.session_version ?? 0);
  return redirectHome(origin, sessionCookie(token));
}
