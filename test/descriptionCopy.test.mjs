import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULTS, FB_STYLES, TONES, buildDescription, buildFacebookPost,
  tidy, stripLeadingArticle, endSentence, addressNamesPlace,
} from "../src/lib/descriptionCopy.mjs";
import { scanFairHousing } from "../src/lib/fairHousing.mjs";

// Every tone at enough variants to reach every entry in every pool (the
// largest has nine), in both formats.
function everyOutput(form) {
  const out = [];
  for (const tone of TONES) {
    for (let v = 0; v < 24; v += 1) {
      out.push(buildDescription({ ...form, tone }, v));
      out.push(buildFacebookPost({ ...form, tone, fbStyle: "emoji" }, v));
    }
  }
  // Only the emoji style follows the tone, so the rest need one pass — over
  // enough variants for every hook to meet every closing.
  for (const fbStyle of FB_STYLES) {
    for (let v = 0; v < 60; v += 1) out.push(buildFacebookPost({ ...form, fbStyle }, v));
  }
  return out;
}

const PUNCTUATED = {
  ...DEFAULTS,
  highlight: "A huge chef's kitchen.",
  primarySuite: "a walk-in closet.",
  parking: "Two-car garage.",
  amenities: "Pool.",
  updates: "New roof!",
  conditionNote: "Sold as-is.",
  nearby: "local parks.",
  schoolDistrict: "Central Bucks School District.",
  features: "Hardwood floors.\nFinished basement;",
  exteriorFeatures: "Deck,\nFenced yard.",
};

test("tidy strips trailing punctuation and whitespace only", () => {
  assert.equal(tidy("Two-car garage. "), "Two-car garage");
  assert.equal(tidy("New roof!!"), "New roof");
  assert.equal(tidy("Deck,"), "Deck");
  assert.equal(tidy("St. Albans Rd"), "St. Albans Rd");
  assert.equal(tidy(undefined), "");
});

test("stripLeadingArticle drops a/an/the but not words that start with them", () => {
  assert.equal(stripLeadingArticle("A huge kitchen"), "huge kitchen");
  assert.equal(stripLeadingArticle("an open floor plan"), "open floor plan");
  assert.equal(stripLeadingArticle("The view"), "view");
  assert.equal(stripLeadingArticle("Theater room"), "Theater room");
  assert.equal(stripLeadingArticle("A-frame loft"), "A-frame loft");
});

test("endSentence adds a full stop only when one is missing", () => {
  assert.equal(endSentence("Call me today"), "Call me today.");
  assert.equal(endSentence("Call me today!"), "Call me today!");
  assert.equal(endSentence("Ready to see it?"), "Ready to see it?");
  assert.equal(endSentence('Call "Jane."'), 'Call "Jane."');
  assert.equal(endSentence("  "), "");
});

test("addressNamesPlace matches whole words, case-insensitively", () => {
  assert.ok(addressNamesPlace("419 Tall Oaks Dr, Warminster", "Warminster"));
  assert.ok(addressNamesPlace("419 Tall Oaks Dr, warminster PA", "Warminster"));
  assert.ok(!addressNamesPlace("12 Ashbourne Rd", "Ash"));
  assert.ok(!addressNamesPlace("419 Tall Oaks Dr", "Warminster"));
  assert.ok(!addressNamesPlace("419 Tall Oaks Dr", ""));
  // Regex characters in a place name are literal.
  assert.ok(addressNamesPlace("1 Main St, St. Davids", "St. Davids"));
});

test("typed punctuation never doubles up with the template's", () => {
  for (const text of everyOutput(PUNCTUATED)) {
    assert.doesNotMatch(text, /\.\.|[.!?;,:][.,]|\.\s+—/, text);
  }
});

test("a highlight typed with an article doesn't get a second one", () => {
  for (const text of everyOutput(PUNCTUATED)) {
    assert.doesNotMatch(text, /\b(?:the|a) a huge/i, text);
  }
});

test("highlight templates never put 'a' in front of a plural", () => {
  const form = { ...DEFAULTS, highlight: "Hardwood floors throughout" };
  for (const text of everyOutput(form)) {
    assert.doesNotMatch(text, /\ba hardwood floors/i, text);
  }
});

test("a custom call to action ends with punctuation", () => {
  const form = { ...DEFAULTS, cta: "Call me today" };
  for (const tone of TONES) {
    assert.match(buildDescription({ ...form, tone }, 0), /Call me today\.$/);
    assert.match(buildFacebookPost({ ...form, tone }, 0), /Call me today\.\n/);
  }
});

test("the town isn't repeated when the address already names it", () => {
  // DEFAULTS' address ends in its own neighborhood, Warminster.
  for (const tone of TONES) {
    for (let v = 0; v < 24; v += 1) {
      const mls = buildDescription({ ...DEFAULTS, tone }, v);
      const [firstSentence] = mls.split(/(?<=[.!])\s/);
      if (firstSentence.includes(DEFAULTS.address)) {
        assert.equal(firstSentence.match(/Warminster/g).length, 1, firstSentence);
      }
      const intro = buildFacebookPost({ ...DEFAULTS, tone, fbStyle: "emoji" }, v).split("\n")[2];
      assert.ok((intro.match(/Warminster/g) || []).length <= 1, intro);
    }
  }
});

test("the town still appears when the address doesn't name it", () => {
  const form = { ...DEFAULTS, address: "419 Tall Oaks Dr" };
  // warm[0]: "Welcome home to <address>, a … tucked into <place>."
  assert.match(buildDescription({ ...form, tone: "warm" }, 0), /tucked into Warminster/);
});

test("no address produces no copy rather than a sentence with a hole in it", () => {
  for (const address of ["", "   "]) {
    for (const tone of TONES) {
      assert.equal(buildDescription({ ...DEFAULTS, address, tone }, 0), "");
      assert.equal(buildFacebookPost({ ...DEFAULTS, address, tone }, 0), "");
    }
  }
});

test("Facebook bullets have no markdown asterisk", () => {
  for (const tone of TONES) {
    assert.doesNotMatch(buildFacebookPost({ ...DEFAULTS, tone }, 0), /^\* /m);
  }
});

test("the Facebook intro doesn't repeat the header's welcome", () => {
  for (const tone of TONES) {
    for (let v = 0; v < 4; v += 1) {
      const lines = buildFacebookPost({ ...DEFAULTS, tone, fbStyle: "emoji" }, v).split("\n");
      assert.doesNotMatch(lines[2], /^Welcome/, lines[2]);
    }
  }
});

test("the default example passes the fair-housing check", () => {
  // It's the first thing a new user sees; it shouldn't open with a warning
  // about wording they didn't write.
  for (const text of everyOutput(DEFAULTS)) {
    assert.deepEqual(scanFairHousing(text), [], text);
  }
});

test("a list item containing 'and' isn't chained with another 'and'", () => {
  const form = { ...DEFAULTS, features: "Finished basement\nCabinet space and a pantry" };
  for (const text of everyOutput(form).filter((t) => !t.includes("🏡"))) {
    assert.doesNotMatch(text, /finished basement and cabinet space and/i, text);
  }
});

test("output is deterministic for a given form and variant", () => {
  assert.equal(buildDescription(DEFAULTS, 5), buildDescription(DEFAULTS, 5));
  assert.equal(buildFacebookPost(DEFAULTS, 5), buildFacebookPost(DEFAULTS, 5));
});

test("a mobile home is called one, in every tone", () => {
  for (const tone of TONES) {
    const text = Array.from({ length: 9 }, (_, v) => buildDescription({ ...DEFAULTS, propertyType: "mobile", tone }, v)).join("\n");
    assert.match(text, /3,028 sq ft mobile home\b/, tone);
  }
});

const NEW_STYLES = FB_STYLES.filter((s) => s !== "emoji");

test("every Facebook style includes everything the agent filled in", () => {
  const form = { ...DEFAULTS, lotSize: "0.25", yearBuilt: "1998", amenities: "Tennis courts", updates: "New roof in 2024", conditionNote: "Sold as-is", schoolDistrict: "Centennial School District" };
  const facts = [
    "419 Tall Oaks Dr", "Warminster", "3,028 sq ft", "$2,295,000", "huge center island", "hardwood floors", "open-concept", "gas fireplace",
    "walk-out basement", "dedicated pantry", "soaking tub", "vinyl siding", "deck overlooking", "paver patio", "landscaped walkways",
    "one-car garage", "0.25-acre lot", "1998", "tennis courts", "new roof in 2024", "sold as-is", "downtown shops", "Centennial School District",
  ];
  for (const fbStyle of NEW_STYLES) {
    const text = buildFacebookPost({ ...form, fbStyle }, 0).toLowerCase();
    for (const fact of facts) assert.ok(text.includes(fact.toLowerCase()), `${fbStyle} is missing "${fact}"`);
    assert.match(text, /4[- ]bedroom/);
    assert.match(text, /4[- ]bathroom/);
  }
});

test("an address on its own still makes a clean post", () => {
  const blank = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, ""]));
  for (const fbStyle of NEW_STYLES) {
    for (let v = 0; v < 30; v += 1) {
      const text = buildFacebookPost({ ...blank, address: "12 Elm St", fbStyle }, v);
      assert.match(text, /12 Elm St/);
      assert.doesNotMatch(text, /undefined|false|null|NaN| in[ .,]*$| {2}|:\n\n|\n{3}/m, text);
    }
  }
});

test("lifestyle posts only picture things the listing has", () => {
  const form = { ...DEFAULTS, fbStyle: "lifestyle", highlight: "", primarySuite: "", features: "No fireplace\nPool table in the den", exteriorFeatures: "Room for a pool" };
  for (let v = 0; v < 12; v += 1) {
    const [hook] = buildFacebookPost(form, v).split("\n");
    assert.doesNotMatch(hook, /fireplace|pool/i, hook);
  }
  const hooks = Array.from({ length: 12 }, (_, v) => buildFacebookPost({ ...form, exteriorFeatures: "Deck off the kitchen" }, v).split("\n")[0]);
  assert.ok(hooks.every((h) => /on the deck/.test(h)), hooks[0]);
});

test("the town is said once in the opening line", () => {
  for (const address of ["419 Tall Oaks Dr", "419 Tall Oaks Dr, Warminster", "419 Tall Oaks Dr, Warminster, PA 18974"]) {
    for (const fbStyle of NEW_STYLES) {
      for (let v = 0; v < 12; v += 1) {
        const [hook] = buildFacebookPost({ ...DEFAULTS, address, fbStyle }, v).split("\n");
        assert.equal(hook.match(/Warminster/g)?.length, 1, hook);
      }
    }
  }
});

test("acronyms keep their capitals mid-sentence", () => {
  assert.match(buildFacebookPost({ ...DEFAULTS, features: "Oak floors\nLED lighting" }, 0), /LED lighting/);
});

test("story posts give a feature an article only when it needs one", () => {
  const story = (features) => buildFacebookPost({ ...DEFAULTS, features, exteriorFeatures: "" }, 0);
  assert.match(story("Open-concept living and dining area"), /find an open-concept living and dining area\./);
  assert.match(story("Cozy family room with a gas fireplace"), /find a cozy family room/);
  assert.match(story("Updated kitchen"), /find an updated kitchen\./);
  assert.match(story("Hardwood floors throughout the main level"), /find hardwood floors/);
  assert.match(story("Vaulted ceilings in the family room"), /find vaulted ceilings/);
  assert.match(story("A finished basement"), /find a finished basement/);
  assert.match(story("Two-car garage"), /find a two-car garage\./);
  assert.match(story("Ample storage space"), /find ample storage space\./);
});
