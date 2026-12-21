import { buildAuthorizeUrl, createState, googleConfigured, stateCookie } from "../../../_lib/googleAuth.mjs";

export async function onRequestGet({ request, env }) {
  const origin = new URL(request.url).origin;
  if (!googleConfigured(env)) {
    return new Response(null, { status: 302, headers: { Location: `${origin}/?authError=failed` } });
  }
  const state = createState();
  const url = buildAuthorizeUrl({ env, origin, state });
  return new Response(null, {
    status: 302,
    headers: { Location: url, "Set-Cookie": stateCookie(state) },
  });
}
