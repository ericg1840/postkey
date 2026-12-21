import { json } from "../../_lib/auth.mjs";
import { turnstileSiteKey } from "../../_lib/turnstile.mjs";
import { googleConfigured } from "../../_lib/googleAuth.mjs";

// Public settings the sign-up form needs before anyone is signed in. The
// Turnstile site key is meant to be public; the secret never leaves the server.
export async function onRequestGet({ env }) {
  return json({ turnstileSiteKey: turnstileSiteKey(env), googleSignIn: googleConfigured(env) });
}
