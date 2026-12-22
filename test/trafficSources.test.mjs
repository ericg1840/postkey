import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceName, summarizeSources } from "../functions/_lib/trafficSources.mjs";

const OWN = ["postkeyapp.io"];

test("referrers are named by the site they came from", () => {
  assert.equal(sourceName("https://www.google.com/", OWN), "Google");
  assert.equal(sourceName("https://mail.google.com/mail/u/0/", OWN), "Gmail");
  assert.equal(sourceName("https://l.facebook.com/l.php?u=x", OWN), "Facebook");
  assert.equal(sourceName("android-app://com.google.android.gm/", OWN), "Gmail");
  assert.equal(sourceName("https://t.co/abc", OWN), "X (Twitter)");
  assert.equal(sourceName("https://www.example-brokerage.com/links", OWN), "example-brokerage.com");
  // A look-alike domain isn't the real thing.
  assert.equal(sourceName("https://notfacebook.com/", OWN), "notfacebook.com");
});

test("our own pages and unreadable referrers name no source", () => {
  for (const referrer of ["", null, "not a url", "https://postkeyapp.io/about", "https://www.postkeyapp.io/"]) {
    assert.equal(sourceName(referrer, OWN), null, String(referrer));
  }
});

test("a visitor counts once, under their first outside source, with their signup", () => {
  const rows = summarizeSources(
    [
      { anonId: "a", referrer: "" },
      { anonId: "a", referrer: "https://www.facebook.com/" },
      { anonId: "a", referrer: "https://www.google.com/" },
      { anonId: "b", referrer: "https://postkeyapp.io/" },
      { anonId: "c", referrer: "https://m.facebook.com/" },
    ],
    ["a", "nobody-we-saw"],
    OWN,
  );
  assert.deepEqual(rows, [
    { source: "Facebook", visitors: 2, signups: 1 },
    { source: "Direct or unknown", visitors: 1, signups: 0 },
  ]);
});

test("a long tail is folded into one row without losing anyone", () => {
  const views = Array.from({ length: 12 }, (_, i) => ({ anonId: `v${i}`, referrer: `https://site${i}.com/` }));
  const rows = summarizeSources(views, ["v11"], OWN, 5);
  assert.equal(rows.length, 5);
  assert.equal(rows[4].source, "Everything else");
  assert.equal(rows.reduce((n, r) => n + r.visitors, 0), 12);
  assert.equal(rows.reduce((n, r) => n + r.signups, 0), 1);
});
