import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import { nameHasLink, sendWelcomeEmail, onRequestPost } from "../functions/api/auth/signup.mjs";
import { sendVerificationEmail } from "../functions/_lib/verifyEmail.mjs";
import { turnstileSiteKey, verifyTurnstile } from "../functions/_lib/turnstile.mjs";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

describe("names", () => {
  test("links and addresses are turned down", () => {
    for (const name of ["https://evil.example/claim", "www.evil.example", "evil.com", "Claim at bit.ly/x", "a@b.co", "<b>x</b>"]) {
      assert.equal(nameHasLink(name), true, name);
    }
  });

  test("real names pass", () => {
    for (const name of ["Jane Doe", "Mary-Ann O'Neil Jr.", "St. John Smythe", "J.R. Ewing", "José Núñez", "Sam Lee, REALTOR®"]) {
      assert.equal(nameHasLink(name), false, name);
    }
  });

  test("signup rejects one before touching the database", async () => {
    const request = new Request("https://postkeyapp.io/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email: "a@example.com", password: "long enough", fullName: "https://evil.example" }),
    });
    const res = await onRequestPost({ request, env: {} });
    assert.equal(res.status, 400);
  });
});

test("neither email sent to an unconfirmed address takes any typed name", async () => {
  const sent = [];
  globalThis.fetch = async (_url, init) => { sent.push(JSON.parse(init.body)); return new Response("{}"); };
  const env = { RESEND_API_KEY: "test" };
  await sendWelcomeEmail("a@example.com", "https://postkeyapp.io/?verifyToken=t", env);
  await sendVerificationEmail("a@example.com", "https://postkeyapp.io/?verifyToken=t", env);
  assert.equal(sent.length, 2);
  assert.match(sent[0].text, /^Hey there,/);
  assert.match(sent[1].text, /^Hi there,/);
});

describe("Turnstile", () => {
  const env = { TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET: "secret" };
  const request = new Request("https://postkeyapp.io/api/auth/signup");
  const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
  const good = { success: true, action: "signup", hostname: "postkeyapp.io" };
  const check = (fetchImpl, token = "tok") => verifyTurnstile({ env, request, token, action: "signup", ip: "1.2.3.4", fetchImpl });

  test("is off unless both keys are set", async () => {
    assert.equal(turnstileSiteKey({ TURNSTILE_SITE_KEY: "site" }), null);
    assert.equal(turnstileSiteKey({ TURNSTILE_SECRET: "secret" }), null);
    assert.equal(turnstileSiteKey(env), "site");
    assert.equal(await verifyTurnstile({ env: {}, request, token: "", action: "signup" }), true);
  });

  test("accepts a token for this action and host", async () => {
    assert.equal(await check(reply(good)), true);
  });

  test("rejects everything else", async () => {
    assert.equal(await check(reply(good), ""), false);
    assert.equal(await check(reply({ ...good, success: false })), false);
    assert.equal(await check(reply({ ...good, action: "login" })), false);
    assert.equal(await check(reply({ ...good, hostname: "evil.example" })), false);
    assert.equal(await check(reply(good, 500)), false);
    assert.equal(await check(async () => { throw new Error("down"); }), false);
  });
});
