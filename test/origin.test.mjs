import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { appOrigin } from "../functions/_lib/origin.mjs";

const request = new Request("https://postkey.someone.workers.dev/api/auth/signup");

test("the configured address wins over the one the request came in on", () => {
  assert.equal(appOrigin({ APP_ORIGIN: "https://postkeyapp.io" }, request), "https://postkeyapp.io");
});

test("without configuration it falls back to the request", () => {
  assert.equal(appOrigin({}, request), "https://postkey.someone.workers.dev");
});

test("no handler builds an emailed link from the request host", async () => {
  const api = fileURLToPath(new URL("../functions/api", import.meta.url));
  for (const name of await readdir(api, { recursive: true })) {
    if (!name.endsWith(".mjs")) continue;
    const source = await readFile(path.join(api, name), "utf8");
    if (/sendEmail|VerificationEmail|WelcomeEmail/.test(source)) assert.doesNotMatch(source, /request\.url\)\.origin/, name);
  }
});
