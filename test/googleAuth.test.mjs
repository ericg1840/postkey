import test from "node:test";
import assert from "node:assert/strict";
import { findOrCreateGoogleUser, fetchGoogleProfile, googleConfigured } from "../functions/_lib/googleAuth.mjs";
import { verifyPassword } from "../functions/_lib/auth.mjs";

// Stands in for the database: hands back the queued rows and records each query.
function fakeDb(...results) {
  const queries = [];
  return {
    queries,
    sql: async (strings) => {
      queries.push(strings.join("?"));
      return results.shift() || [];
    },
  };
}

const profile = { googleId: "g1", email: "a@gmail.com", fullName: "Ann Agent", authoritative: true };
const account = { id: 7, account_status: "active", session_version: 0 };

test("a linked Google account signs straight in", async () => {
  const db = fakeDb([account]);
  assert.equal((await findOrCreateGoogleUser(db, profile)).user.id, 7);
  assert.equal(db.queries.length, 1);
});

test("linking a confirmed account keeps its password", async () => {
  const db = fakeDb([], [{ ...account, email_verified_at: new Date() }], [account]);
  await findOrCreateGoogleUser(db, profile);
  assert.ok(!db.queries[2].includes("password_hash"));
});

test("linking a never-confirmed account throws out its password and sessions", async () => {
  const db = fakeDb([], [{ ...account, email_verified_at: null }], [{ ...account, session_version: 1 }]);
  const { user } = await findOrCreateGoogleUser(db, profile);
  assert.match(db.queries[2], /password_hash = NULL/);
  assert.match(db.queries[2], /session_version = session_version \+ 1/);
  assert.equal(user.session_version, 1);
});

test("an address Google doesn't host can't take over an existing account", async () => {
  const db = fakeDb([], [{ ...account, email_verified_at: new Date() }]);
  assert.deepEqual(await findOrCreateGoogleUser(db, { ...profile, authoritative: false }), { error: "use-password" });
  assert.equal(db.queries.length, 2);
});

test("a disabled account stays out and isn't linked", async () => {
  const db = fakeDb([], [{ ...account, account_status: "disabled" }]);
  assert.deepEqual(await findOrCreateGoogleUser(db, profile), { error: "disabled" });
  assert.equal(db.queries.length, 2);
});

test("only Gmail and Workspace addresses count as Google's own", async (t) => {
  const env = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" };
  let info;
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(String(url).includes("userinfo") ? info : { access_token: "x" }));
  for (const [email, hd, expected] of [["a@gmail.com", undefined, true], ["a@firm.com", "firm.com", true], ["a@yahoo.com", undefined, false]]) {
    info = { sub: "1", email, hd, email_verified: true };
    assert.equal((await fetchGoogleProfile({ env, origin: "https://x.test", code: "c" })).authoritative, expected, email);
  }
});

test("Google sign-in is off until both values are set, and no password matches nothing", () => {
  assert.equal(googleConfigured({ GOOGLE_CLIENT_ID: "id" }), false);
  assert.equal(verifyPassword("anything", null), false);
});
