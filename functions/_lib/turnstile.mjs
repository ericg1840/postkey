// Bot check on sign-up (Cloudflare Turnstile). It is on only when both keys
// are configured: with just one, the page and the server would disagree about
// whether a token is needed and every sign-up would fail.
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function turnstileSiteKey(env) {
  return env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET ? env.TURNSTILE_SITE_KEY : null;
}

// Fails closed: a token that can't be checked is treated as a bad one. The
// action and hostname checks stop a token solved for another form or another
// site from being spent here.
export async function verifyTurnstile({ env, request, token, action, ip, fetchImpl = fetch }) {
  if (!turnstileSiteKey(env)) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const res = await fetchImpl(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    const result = await res.json();
    return result.success === true && result.action === action && result.hostname === new URL(request.url).hostname;
  } catch (err) {
    console.error("Turnstile check failed", err);
    return false;
  }
}
