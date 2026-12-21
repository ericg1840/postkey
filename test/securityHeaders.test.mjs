import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECURITY_HEADERS, withSecurityHeaders } from "../worker/index.mjs";

describe("withSecurityHeaders", () => {
  test("sets every security header on the response", () => {
    const res = withSecurityHeaders(new Response("ok", { headers: { "Content-Type": "text/plain" } }));
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      assert.equal(res.headers.get(name), value, `${name} is set`);
    }
  });

  test("preserves the original status, body and content type", async () => {
    const original = new Response(JSON.stringify({ error: "nope" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
    const res = withSecurityHeaders(original);
    assert.equal(res.status, 403);
    assert.equal(res.headers.get("Content-Type"), "application/json");
    assert.deepEqual(await res.json(), { error: "nope" });
  });

  test("leaves a body-less status body-less", () => {
    const res = withSecurityHeaders(new Response(null, { status: 204 }));
    assert.equal(res.status, 204);
    assert.equal(res.body, null);
  });

  // The CSP has to keep the app working, not just look strict on a scanner:
  // these allowances are load-bearing (see the comment on SECURITY_HEADERS).
  test("CSP allows what the app loads and blocks framing and plugins", () => {
    const csp = SECURITY_HEADERS["Content-Security-Policy"];
    assert.match(csp, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
    assert.match(csp, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
    assert.match(csp, /img-src[^;]*data:/);
    assert.match(csp, /img-src[^;]*blob:/);
    assert.match(csp, /img-src[^;]*https:/);
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
  });
});

// The headers are added by the Worker, so it has to see every request.
test("wrangler.toml runs the Worker before serving static files", () => {
  const config = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  assert.match(config, /^run_worker_first = true$/m);
});
