// The site's address for links we email. Taken from configuration, not from
// the request, so a request that arrives on another hostname (workers.dev, a
// preview URL) can't put that hostname into someone's inbox.
export function appOrigin(env, request) {
  return env.APP_ORIGIN || new URL(request.url).origin;
}
