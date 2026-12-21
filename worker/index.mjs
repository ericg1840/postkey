// Single Worker entry point (Cloudflare's CI provisions Workers-scoped API
// tokens, not Pages-scoped ones, so this deploys as a plain Worker with a
// static-assets binding rather than as a Pages project). Each handler below
// is the same functions/api/**.mjs file used during earlier Pages-based
// development — only how they're invoked changed, not their internals.
import * as login from "../functions/api/auth/login.mjs";
import * as logout from "../functions/api/auth/logout.mjs";
import * as logoutAll from "../functions/api/auth/logout-all.mjs";
import * as me from "../functions/api/auth/me.mjs";
import * as signup from "../functions/api/auth/signup.mjs";
import * as requestReset from "../functions/api/auth/request-reset.mjs";
import * as resetPassword from "../functions/api/auth/reset-password.mjs";
import * as changePassword from "../functions/api/auth/change-password.mjs";
import * as brandKit from "../functions/api/brand-kit.mjs";
import * as bio from "../functions/api/bio.mjs";
import * as bioPublic from "../functions/api/bio-public.mjs";
import * as listingsFetch from "../functions/api/listings-fetch.mjs";
import * as posts from "../functions/api/posts.mjs";
import * as drafts from "../functions/api/drafts.mjs";
import * as contentPosts from "../functions/api/content/posts.mjs";
import * as contentIdeas from "../functions/api/content/ideas.mjs";
import * as contentAutofill from "../functions/api/content/autofill.mjs";
import * as contentRecurring from "../functions/api/content/recurring.mjs";
import * as adminStats from "../functions/api/admin/stats.mjs";
import * as adminUsers from "../functions/api/admin/users.mjs";
import * as adminUsersExport from "../functions/api/admin/users-export.mjs";
import * as adminUserAction from "../functions/api/admin/user-action.mjs";
import * as adminUserActivity from "../functions/api/admin/user-activity.mjs";
import * as adminActivityLog from "../functions/api/admin/activity-log.mjs";
import * as adminAnalytics from "../functions/api/admin/analytics.mjs";
import * as track from "../functions/api/track.mjs";
import * as verifyEmail from "../functions/api/auth/verify-email.mjs";
import * as resendVerification from "../functions/api/auth/resend-verification.mjs";
import * as authConfig from "../functions/api/auth/config.mjs";
import * as bioHeadshot from "../functions/api/bio-headshot.mjs";
import * as bioVcard from "../functions/api/bio-vcard.mjs";
import { sendErrorAlert } from "../functions/_lib/alerts.mjs";
import { getDb } from "../functions/_lib/db.mjs";
import { loadBioMeta, bioShareText, hasShareableHeadshot } from "../functions/_lib/bioMeta.mjs";
import { PAGES, pageForPath } from "../src/lib/routes.mjs";

// Every handler in functions/api/ has to be listed here by hand — one that
// isn't falls through to the static site and silently serves index.html.
// test/routes.test.mjs checks the two stay in step.
export const ROUTES = {
  "/api/auth/config": { GET: authConfig.onRequestGet },
  "/api/auth/login": { POST: login.onRequestPost },
  "/api/auth/logout": { POST: logout.onRequestPost },
  "/api/auth/logout-all": { POST: logoutAll.onRequestPost },
  "/api/auth/me": { GET: me.onRequestGet },
  "/api/auth/signup": { POST: signup.onRequestPost },
  "/api/auth/request-reset": { POST: requestReset.onRequestPost },
  "/api/auth/reset-password": { POST: resetPassword.onRequestPost },
  "/api/auth/change-password": { POST: changePassword.onRequestPost },
  "/api/auth/verify-email": { POST: verifyEmail.onRequestPost },
  "/api/auth/resend-verification": { POST: resendVerification.onRequestPost },
  "/api/brand-kit": { GET: brandKit.onRequestGet, PUT: brandKit.onRequestPut },
  "/api/bio": { GET: bio.onRequestGet, PUT: bio.onRequestPut },
  "/api/bio-public": { GET: bioPublic.onRequestGet },
  "/api/bio-headshot": { GET: bioHeadshot.onRequestGet },
  "/api/bio-vcard": { GET: bioVcard.onRequestGet },
  "/api/listings-fetch": { POST: listingsFetch.onRequestPost },
  "/api/posts": { GET: posts.onRequestGet, POST: posts.onRequestPost, DELETE: posts.onRequestDelete },
  "/api/drafts": { GET: drafts.onRequestGet, PUT: drafts.onRequestPut, DELETE: drafts.onRequestDelete },
  "/api/content/posts": {
    GET: contentPosts.onRequestGet, POST: contentPosts.onRequestPost,
    PATCH: contentPosts.onRequestPatch, DELETE: contentPosts.onRequestDelete,
  },
  "/api/content/ideas": {
    GET: contentIdeas.onRequestGet, POST: contentIdeas.onRequestPost,
    PATCH: contentIdeas.onRequestPatch, DELETE: contentIdeas.onRequestDelete,
  },
  "/api/content/autofill": { POST: contentAutofill.onRequestPost },
  "/api/content/recurring": {
    GET: contentRecurring.onRequestGet, POST: contentRecurring.onRequestPost,
    PATCH: contentRecurring.onRequestPatch, DELETE: contentRecurring.onRequestDelete,
  },
  "/api/admin/stats": { GET: adminStats.onRequestGet },
  "/api/admin/users": { GET: adminUsers.onRequestGet },
  "/api/admin/users-export": { GET: adminUsersExport.onRequestGet },
  "/api/admin/user-action": { POST: adminUserAction.onRequestPost },
  "/api/admin/user-activity": { GET: adminUserActivity.onRequestGet },
  "/api/admin/activity-log": { GET: adminActivityLog.onRequestGet },
  "/api/admin/analytics": { GET: adminAnalytics.onRequestGet },
  "/api/track": { POST: track.onRequestPost },
};

// Security headers applied to every response the Worker sends — API JSON
// and static pages alike — in withSecurityHeaders() below.
//
// The CSP is shaped by what the app actually does, so it doesn't break it:
// - Google Fonts is the only external origin the pages load (stylesheet
//   from fonts.googleapis.com, font files from fonts.gstatic.com).
// - style-src needs 'unsafe-inline': React style props and the <style>
//   blocks in App.jsx / shared.jsx / AuthShell.jsx are inline by design.
//   script-src is 'self' plus Turnstile, the sign-up bot check, which also
//   draws itself in an iframe (frame-src). There are no inline scripts.
// - img-src allows https: because listing photos (e.g. Zillow's og:image)
//   and agents' logos/headshots are hosted off-origin, plus data:/blob:
//   for uploaded photos the editors hold as object URLs and data URIs.
// - frame-ancestors 'none' (with X-Frame-Options for older browsers):
//   nothing is meant to embed PostKey in an iframe.
export const SECURITY_HEADERS = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

// Returns a copy of `response` carrying the security headers, preserving
// its status and body. A copy rather than mutating in place: responses
// that came through HTMLRewriter or the assets binding can have immutable
// headers, and a header must never be able to break the response itself.
export function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  const body = [204, 205, 304].includes(response.status) ? null : response.body;
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

/* global HTMLRewriter -- provided by the Workers runtime */

// Link-preview scrapers (Facebook, LinkedIn, iMessage) mostly ignore a
// relative og:image, and index.html can't hardcode a domain — the same build
// serves the workers.dev URL and any custom domain. So the page's og:image,
// twitter:image and og:url are rewritten here to absolute URLs on whatever
// origin the request came in on. Only touches HTML; everything else passes
// straight through.
const SHARE_URL_TAGS = ['meta[property="og:image"]', 'meta[name="twitter:image"]', 'meta[property="og:url"]'];

export function canonicalPath(pathname) {
  return pathname.replace(/\/+$/, "") || "/";
}

// Paths that belong to the app or the API, not to anything a search engine
// should list. robots.txt asks crawlers to stay out; X-Robots-Tag also keeps
// them out of the index if something links to one.
const NOINDEX = /^\/(api|admin)(\/|$)/;

export function robotsTxt(origin) {
  return ["User-agent: *", "Allow: /", "Disallow: /api/", "Disallow: /admin", "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
}

const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemapXml(origin, handles) {
  const indexed = ["about", "privacy", "terms"].map((name) => PAGES[name].path);
  const urls = ["/", ...indexed, ...handles.map((h) => `/u/${encodeURIComponent(h)}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + urls.map((u) => `  <url><loc>${xmlEscape(origin + u)}</loc></url>`).join("\n")
    + "\n</urlset>\n";
}

export async function loadSitemapHandles(db) {
  const rows = await db.sql`
    SELECT k.bio_handle FROM brand_kits k
      JOIN users u ON u.id = k.user_id
     WHERE k.bio_handle IS NOT NULL AND u.account_status = 'active'
     ORDER BY k.bio_handle LIMIT 5000
  `;
  return rows.map((r) => r.bio_handle);
}

export function absolutizeShareTags(response, request) {
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html") || typeof HTMLRewriter === "undefined") return response;
  const url = new URL(request.url);
  const rewriter = new HTMLRewriter();
  // The canonical URL: this origin + path, no query string (reset/verify
  // tokens) and no trailing slash, so /u/jane and /u/jane/ are one page.
  rewriter.on('link[rel="canonical"]', {
    element(el) { el.setAttribute("href", `${url.origin}${canonicalPath(url.pathname)}`); },
  });
  for (const selector of SHARE_URL_TAGS) {
    rewriter.on(selector, {
      element(el) {
        const value = el.getAttribute("content") || "/";
        // og:url is the page itself (minus any query string, which can
        // carry reset/verify tokens); the images resolve against the origin.
        const absolute = selector.includes("og:url") ? `${url.origin}${url.pathname}` : new URL(value, url.origin).href;
        el.setAttribute("content", absolute);
      },
    });
  }
  return rewriter.transform(response);
}

// index.html is served for every address, so this gives each one what a
// crawler should see: a 404 status for an address that doesn't exist (the
// app draws its own "not found" screen), and a public page's own title and
// description in place of the homepage's.
export function applyPageMeta(response, request) {
  const type = response.headers.get("content-type") || "";
  if (response.status !== 200 || !type.includes("text/html")) return response;

  const name = pageForPath(new URL(request.url).pathname);
  if (name === "notfound") {
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(response.body, { status: 404, headers });
  }

  const page = PAGES[name];
  if (!page || typeof HTMLRewriter === "undefined") return response;
  const set = (value) => ({ element(el) { el.setAttribute("content", value); } });
  const rewriter = new HTMLRewriter()
    .on("title", { element(el) { el.setInnerContent(page.title); } })
    .on('meta[property="og:title"]', set(page.title))
    .on('meta[name="twitter:title"]', set(page.title));
  if (page.description) {
    rewriter
      .on('meta[name="description"]', set(page.description))
      .on('meta[property="og:description"]', set(page.description))
      .on('meta[name="twitter:description"]', set(page.description));
  }
  return rewriter.transform(response);
}

// A public /u/<handle> page gets the agent's own title, description and
// photo in place of PostKey's generic ones, so a shared link previews as
// them. An unknown or disabled handle gets a real 404 status (the page
// still renders its own "not found" screen). Any failure here falls back to
// the generic page — a preview is never worth breaking the page over.
export async function rewriteBioPage(response, request, env, lookup = (handle) => loadBioMeta(getDb(env), handle)) {
  const match = new URL(request.url).pathname.match(/^\/u\/([^/]+)\/?$/);
  const type = response.headers.get("content-type") || "";
  if (!match || !type.includes("text/html") || typeof HTMLRewriter === "undefined") return response;

  let meta;
  try {
    meta = await lookup(decodeURIComponent(match[1]));
  } catch (err) {
    console.error("Bio page preview lookup failed", err);
    return response;
  }
  if (!meta) return new Response(response.body, { status: 404, headers: response.headers });

  const { title, description } = bioShareText(meta);
  const withPhoto = hasShareableHeadshot(meta.headshotUrl);
  const image = withPhoto ? `/api/bio-headshot?handle=${encodeURIComponent(meta.handle)}` : "/og-image.png";
  const set = (value) => ({ element(el) { el.setAttribute("content", value); } });
  return new HTMLRewriter()
    .on("title", { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set(description))
    .on('meta[property="og:type"]', set("profile"))
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(description))
    .on('meta[property="og:image"]', set(image))
    .on('meta[property="og:image:alt"]', set(title))
    // A square headshot, not a 1200x630 banner: drop the banner dimensions
    // and use the square card layout.
    .on('meta[property="og:image:width"]', { element(el) { if (withPhoto) el.remove(); } })
    .on('meta[property="og:image:height"]', { element(el) { if (withPhoto) el.remove(); } })
    .on('meta[name="twitter:card"]', set(withPhoto ? "summary" : "summary_large_image"))
    .on('meta[name="twitter:title"]', set(title))
    .on('meta[name="twitter:description"]', set(description))
    .on('meta[name="twitter:image"]', set(image))
    .transform(response);
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const route = ROUTES[pathname];
    if (route) {
      const handler = route[request.method];
      if (!handler) return withSecurityHeaders(new Response("Method not allowed", { status: 405 }));
      try {
        const res = withSecurityHeaders(await handler({ request, env, ctx }));
        res.headers.set("X-Robots-Tag", "noindex, nofollow");
        return res;
      } catch (err) {
        // An uncaught error here would otherwise surface as Cloudflare's
        // generic "Worker threw exception" HTML page (error 1101) — useless
        // to the frontend, which expects JSON.
        //
        // The raw message can't go back to the caller though: what actually
        // reaches this point is things like "SESSION_SECRET is not
        // configured", a Resend API response body, or a Postgres error
        // naming columns — all of it internal. Instead, log the real error
        // with a short reference and hand the caller only that reference, so
        // a user can report "error ref a1b2c3d4" and it can be grepped
        // straight out of `wrangler tail` without anything leaking.
        const ref = crypto.randomUUID().slice(0, 8);
        console.error(`${pathname} threw [ref ${ref}]:`, err);
        // Sent without awaiting: a 500 shouldn't get slower because we're
        // also emailing about it, and waitUntil keeps the isolate alive long
        // enough for it to finish after the response has gone out.
        const alert = sendErrorAlert({ env, ref, pathname, method: request.method, error: err });
        if (ctx?.waitUntil) ctx.waitUntil(alert); else await alert.catch(() => {});
        return withSecurityHeaders(new Response(
          JSON.stringify({ error: `Something went wrong on our end. Please try again. (ref: ${ref})`, ref }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        ));
      }
    }
    if (pathname === "/robots.txt" && request.method === "GET") {
      return withSecurityHeaders(new Response(robotsTxt(new URL(request.url).origin), {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      }));
    }
    if (pathname === "/sitemap.xml" && request.method === "GET") {
      let handles = [];
      try {
        handles = await loadSitemapHandles(getDb(env));
      } catch (err) {
        // Still serve the homepage entry rather than failing the crawl.
        console.error("Sitemap handle lookup failed", err);
      }
      return withSecurityHeaders(new Response(sitemapXml(new URL(request.url).origin, handles), {
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      }));
    }
    // Not an API route — serve the built static site (index.html fallback
    // for client-side routing is handled by the `not_found_handling` setting
    // on the assets binding in wrangler.toml).
    const asset = applyPageMeta(await env.ASSETS.fetch(request), request);
    const response = await rewriteBioPage(asset, request, env);
    const out = withSecurityHeaders(absolutizeShareTags(response, request));
    if (NOINDEX.test(pathname)) out.headers.set("X-Robots-Tag", "noindex, nofollow");
    return out;
  },
};
