import { test } from "node:test";
import assert from "node:assert/strict";
import { allowPublicRead, bucketAddress } from "../functions/_lib/rateLimit.mjs";

test("IPv4 addresses are counted as they are", () => {
  assert.equal(bucketAddress("203.0.113.9"), "203.0.113.9");
  assert.equal(bucketAddress("::ffff:203.0.113.9"), "203.0.113.9");
});

test("IPv6 addresses in one /64 share a bucket, however they're written", () => {
  const bucket = "2001:db8:0:1::/64";
  for (const ip of ["2001:db8:0:1::5", "2001:0DB8:0000:0001:aaaa:bbbb:cccc:dddd", "2001:db8::1:0:0:0:1"]) {
    assert.equal(bucketAddress(ip), bucket, ip);
  }
  assert.notEqual(bucketAddress("2001:db8:0:2::5"), bucket);
  assert.equal(bucketAddress("::1"), "0:0:0:0::/64");
});

test("public reads are capped, and stay up if the counter fails", async () => {
  const request = new Request("https://postkeyapp.io/", { headers: { "cf-connecting-ip": "203.0.113.9" } });
  const attempts = (n) => ({ sql: () => Promise.resolve([{ attempts: n }]) });
  assert.equal(await allowPublicRead(attempts(300), request, "x"), true);
  assert.equal(await allowPublicRead(attempts(301), request, "x"), false);
  assert.equal(await allowPublicRead({ sql: () => Promise.reject(new Error("down")) }, request, "x"), true);
});
