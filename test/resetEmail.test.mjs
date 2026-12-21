import { test } from "node:test";
import assert from "node:assert/strict";
import { resetEmail } from "../functions/api/auth/request-reset.mjs";
import { SUPPORT_EMAIL } from "../src/lib/contact.mjs";

const url = "https://postkeyapp.io/?resetToken=abc123&resetEmail=agent%40example.com";

test("reset email carries the link and support address in both versions", () => {
  const { subject, html, text } = resetEmail("agent@example.com", url);
  assert.equal(subject, "Reset your PostKey password");
  assert.ok(html.includes(`href="${url.replace("&", "&amp;")}"`));
  assert.ok(text.includes(url));
  assert.ok(html.includes(SUPPORT_EMAIL));
  assert.ok(text.includes(SUPPORT_EMAIL));
});

test("reset email escapes the address before putting it in HTML", () => {
  const { html } = resetEmail('"<img src=x>"@example.com', url);
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
});
