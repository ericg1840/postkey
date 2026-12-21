import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGES, TOOL_PATHS, pageForPath } from "../src/lib/routes.mjs";
import { applyPageMeta } from "../worker/index.mjs";

const html = () => new Response("<html></html>", { headers: { "content-type": "text/html" } });
const at = (path) => new Request(`https://postkey.example${path}`);

test("each public page is found at its own address", () => {
  for (const [name, page] of Object.entries(PAGES)) {
    assert.equal(pageForPath(page.path), name);
    assert.equal(pageForPath(`${page.path}/`), name);
  }
});

test("the homepage, tools, admin and bio pages are the app's own", () => {
  for (const path of ["/", "/admin", "/u/jane", "/u/jane/", "/Planner", ...Object.values(TOOL_PATHS)]) {
    assert.equal(pageForPath(path), null, path);
    assert.equal(applyPageMeta(html(), at(path)).status, 200, path);
  }
});

test("an address with nothing behind it is a 404 kept out of search", () => {
  for (const path of ["/pricing", "/u", "/u/jane/extra", "/about/team", "/missing.png"]) {
    const res = applyPageMeta(html(), at(path));
    assert.equal(res.status, 404, path);
    assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow", path);
  }
});

test("real files and cache revalidations are left alone", () => {
  const png = new Response("x", { headers: { "content-type": "image/png" } });
  assert.equal(applyPageMeta(png, at("/og-image.png")), png);
  const notModified = new Response(null, { status: 304, headers: { "content-type": "text/html" } });
  assert.equal(applyPageMeta(notModified, at("/pricing")), notModified);
});
