import { test } from "node:test";
import assert from "node:assert/strict";
import { licenseText } from "../src/lib/license.mjs";

test("the license stays off posts unless the agent turned it on", () => {
  assert.equal(licenseText({ licenseNumber: "RS123456" }), "");
  assert.equal(licenseText({ licenseNumber: "RS123456", showLicenseOnPosts: false }), "");
  assert.equal(licenseText({ licenseNumber: "  ", showLicenseOnPosts: true }), "");
  assert.equal(licenseText(), "");
});

test("a bare number gets a label, one typed with its own keeps it", () => {
  const shown = (licenseNumber) => licenseText({ licenseNumber, showLicenseOnPosts: true });
  assert.equal(shown(" RS123456 "), "Lic. #RS123456");
  assert.equal(shown("DRE 01234567"), "DRE 01234567");
  assert.equal(shown("License 98765"), "License 98765");
  assert.equal(shown("TREC #555"), "TREC #555");
});
