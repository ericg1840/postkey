import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  countWords, trimToWords, statsLine, defaultDescription, defaultFooter,
  formatOpenHouseDate, formatTimeRange, kitAccent, fileSlug, NEUTRAL_ACCENT,
  DESCRIPTION_WORD_LIMIT, SIGN_IN_PRIVACY_NOTE, FLYER_TEMPLATES, displayWebsite, cleanPostText,
} from "../src/lib/openHouse.mjs";
import {
  layoutFlyer, layoutFlyerModern, layoutSignIn, layoutBrochure, brochurePhotoSplit, opBounds, wrap, PAGE_W, PAGE_H, MARGIN, SIGN_IN_ROWS,
} from "../src/lib/openHouseLayout.mjs";
import { layoutTrifold, TRI_W, TRI_H, PANEL_W, TRI_PAD } from "../src/lib/trifoldLayout.mjs";
import { scanFairHousing } from "../src/lib/fairHousing.mjs";

// The real Helvetica metrics the PDF is set in, so "fits inside the
// margins" here means it fits in the downloaded file.
const doc = await PDFDocument.create();
const regular = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const serif = await doc.embedFont(StandardFonts.TimesRoman);
const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
const fonts = { serif, italic };
const metrics = { width: (t, size, b) => (fonts[b] || (b ? bold : regular)).widthOfTextAtSize(t, size) };

const qr = { count: 25, dark: (r, c) => (r + c) % 2 === 0 };

const FULL = {
  accent: "#0043FF",
  price: "$2,295,000",
  address: "419 Tall Oaks Dr, Warminster, PA 18974",
  stats: "4 beds · 4 baths · 3,028 sq ft",
  dateLine: "Sunday, December 27",
  timeLine: "1 – 3 PM",
  description: defaultDescription({ address: "419 Tall Oaks Dr", beds: "4", baths: "4", sqft: "3,028", highlight: "Renovated kitchen with a walk-in pantry" }),
  footer: defaultFooter({ brokerageName: "Keystone Realty Group" }),
  agent: { name: "Jordan Avery, REALTOR®", brokerage: "Keystone Realty Group", phone: "(555) 123-4567", email: "jordan.avery@keystonerealtygroup.com" },
  heroAspect: 1.5,
  thumbCount: 4,
  hasHeadshot: true,
  logoAspect: 2.4,
  qr,
};

const EMPTY = {
  accent: NEUTRAL_ACCENT, price: "", address: "", stats: "", dateLine: "", timeLine: "",
  description: "", footer: "", agent: {}, heroAspect: null, thumbCount: 0,
  hasHeadshot: false, logoAspect: null, qr: null,
};

const LONG = "W".repeat(300);
const OVERSIZED = {
  ...FULL,
  price: "$123,456,789,000",
  address: `${LONG}, Somewhere`,
  stats: LONG,
  dateLine: "Wednesday, September 30",
  timeLine: "11:30 AM – 12:45 PM",
  description: Array(200).fill("Wonderful").join(" "),
  footer: Array(80).fill("Equal Housing Opportunity").join(" "),
  agent: { name: LONG, brokerage: LONG, phone: LONG, email: `${LONG}@example.com` },
};

function assertInsideMargins(ops, label) {
  for (const op of ops) {
    const b = opBounds(op, metrics);
    if (!b) continue;
    const where = `${label}: ${op.type} ${op.text ? JSON.stringify(op.text.slice(0, 30)) : op.key || ""}`;
    assert.ok(b.x0 >= MARGIN - 0.01, `${where} starts left of the margin (${b.x0})`);
    assert.ok(b.y0 >= MARGIN - 0.01, `${where} starts above the margin (${b.y0})`);
    assert.ok(b.x1 <= PAGE_W - MARGIN + 0.01, `${where} runs past the right margin (${b.x1})`);
    assert.ok(b.y1 <= PAGE_H - MARGIN + 0.01, `${where} runs past the bottom margin (${b.y1})`);
  }
}

// Text boxes that overlap each other — the other way a layout breaks.
function assertNoTextOverlap(ops, label) {
  const boxes = ops.filter((o) => o.type === "text").map((o) => ({ o, b: opBounds(o, metrics) }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].b;
      const c = boxes[j].b;
      const overlap = a.x0 < c.x1 - 0.5 && c.x0 < a.x1 - 0.5 && a.y0 < c.y1 - 0.5 && c.y0 < a.y1 - 0.5;
      assert.ok(!overlap, `${label}: "${boxes[i].o.text.slice(0, 20)}" overlaps "${boxes[j].o.text.slice(0, 20)}"`);
    }
  }
}

test("flyer stays inside the print margins with full, empty and oversized data", () => {
  for (const [label, data] of [["full", FULL], ["empty", EMPTY], ["oversized", OVERSIZED],
    ["no hero", { ...FULL, heroAspect: null }], ["one thumb", { ...FULL, thumbCount: 1 }],
    ["no qr or logo", { ...FULL, qr: null, logoAspect: null }], ["tall logo", { ...FULL, logoAspect: 0.3 }]]) {
    const { ops } = layoutFlyer(data, metrics);
    assertInsideMargins(ops, label);
    assertNoTextOverlap(ops, label);
  }
});

test("flyer includes every section when the data is there", () => {
  const { ops, descriptionTruncated } = layoutFlyer(FULL, metrics);
  const texts = ops.filter((o) => o.type === "text").map((o) => o.text);
  for (const expected of ["OPEN HOUSE", FULL.price, FULL.dateLine, FULL.timeLine, FULL.stats, FULL.agent.phone, FULL.agent.email]) {
    assert.ok(texts.includes(expected), `missing ${expected}`);
  }
  const keys = ops.filter((o) => o.type === "image").map((o) => o.key).sort();
  assert.deepEqual(keys, ["headshot", "hero", "logo", "thumb0", "thumb1", "thumb2", "thumb3"]);
  assert.equal(ops.filter((o) => o.type === "qr").length, 1);
  assert.equal(descriptionTruncated, false, "the default description fits");
});

test("a full 60-word description fits with every section filled in", () => {
  // A realistic worst case: long-ish words, every photo, a two-line footer.
  const sixty = "Welcome to 27 Maple Hollow Road. This four-bedroom, two-and-a-half-bath colonial offers 2,640 square feet with an updated kitchen, quartz counters, a large center island, hardwood floors throughout the main level, a finished basement with a recreation room, a screened porch overlooking the fenced backyard, and an attached two-car garage. Stop by during the open house to tour the whole home.";
  assert.equal(countWords(sixty), 60);
  for (const n of [1, 2, 3, 4]) {
    const { descriptionTruncated, ops } = layoutFlyer({ ...FULL, thumbCount: n, description: sixty }, metrics);
    assert.equal(descriptionTruncated, false, `cut off with ${n} extra photos`);
    assertInsideMargins(ops, `60 words, ${n} thumbs`);
    assertNoTextOverlap(ops, `60 words, ${n} thumbs`);
  }
});

test("flyer leaves out what's missing instead of drawing placeholders", () => {
  const { ops } = layoutFlyer(EMPTY, metrics);
  assert.equal(ops.filter((o) => o.type === "image" || o.type === "qr").length, 0);
  const texts = ops.filter((o) => o.type === "text").map((o) => o.text);
  assert.deepEqual(texts, ["OPEN HOUSE"]);
  assert.equal(ops.filter((o) => o.type === "line").length, 0, "no divider over an empty agent block");
});

test("an over-long description is cut with an ellipsis and reported", () => {
  const { ops, descriptionTruncated } = layoutFlyer(OVERSIZED, metrics);
  assert.equal(descriptionTruncated, true);
  const desc = ops.filter((o) => o.type === "text" && o.size === 11.5);
  assert.ok(desc.length > 0);
  assert.ok(desc[desc.length - 1].text.endsWith("…"));
});

test("sign-in sheet has 15 writable rows inside the margins", () => {
  const data = {
    accent: "#0043FF", address: FULL.address, dateLine: FULL.dateLine, timeLine: FULL.timeLine,
    hostLine: "Hosted by Jordan Avery · Keystone Realty Group · (555) 123-4567",
    privacyNote: SIGN_IN_PRIVACY_NOTE, footer: FULL.footer, logoAspect: 2.4,
  };
  for (const [label, d] of [["full", data], ["no logo", { ...data, logoAspect: null }],
    ["oversized", { ...data, address: LONG, hostLine: LONG, footer: OVERSIZED.footer }],
    ["bare", { accent: NEUTRAL_ACCENT, privacyNote: SIGN_IN_PRIVACY_NOTE }]]) {
    const { ops, rowHeight } = layoutSignIn(d, metrics);
    assertInsideMargins(ops, `sign-in ${label}`);
    assertNoTextOverlap(ops, `sign-in ${label}`);
    // A third of an inch is the least that's comfortable to handwrite in.
    assert.ok(rowHeight >= 24, `${label}: rows are only ${rowHeight}pt tall`);
    const rowRules = ops.filter((o) => o.type === "line" && o.y1 === o.y2 && o.width === 0.6);
    assert.equal(rowRules.length, SIGN_IN_ROWS - 1);
  }
  const texts = layoutSignIn(data, metrics).ops.filter((o) => o.type === "text").map((o) => o.text);
  assert.ok(texts.includes(SIGN_IN_PRIVACY_NOTE));
  for (const col of ["Name", "Phone", "Email", "Notes"]) assert.ok(texts.includes(col));
  assert.ok(texts.some((t) => t.includes("(Y/N)")));
  // Nothing on the sign-in sheet is a filled block of ink.
  assert.equal(layoutSignIn(data, metrics).ops.filter((o) => o.type === "rect" && o.fill).length, 0);
});

test("wrap breaks words longer than a line and honors maxLines", () => {
  const w = wrap(metrics, `short ${"x".repeat(200)} end`, 10, false, 100);
  for (const line of w.lines) assert.ok(metrics.width(line, 10, false) <= 100);
  const capped = wrap(metrics, Array(50).fill("word").join(" "), 10, false, 100, 2);
  assert.equal(capped.lines.length, 2);
  assert.equal(capped.truncated, true);
  assert.ok(capped.lines[1].endsWith("…"));
});

test("default description is neutral, short, and handles missing details", () => {
  const full = defaultDescription({ address: "419 Tall Oaks Dr, Warminster", beds: "4", baths: "2.5", sqft: "3,028" });
  assert.equal(full, "Welcome to 419 Tall Oaks Dr. This 4-bedroom, 2.5-bath home offers 3,028 square feet of living space. Stop by during the open house to tour the home and ask any questions.");
  assert.deepEqual(scanFairHousing(full), []);
  assert.ok(countWords(full) <= DESCRIPTION_WORD_LIMIT);

  const bare = defaultDescription({});
  assert.equal(bare, "This home is open for touring. Stop by during the open house to tour the home and ask any questions.");
  assert.deepEqual(scanFairHousing(bare), []);

  const highlighted = defaultDescription({ beds: "3", highlight: "New roof and windows!" });
  assert.match(highlighted, /This 3-bedroom home is open for touring\. New roof and windows\./);

  const long = defaultDescription({ highlight: Array(100).fill("sunny").join(" ") });
  assert.ok(countWords(long) <= DESCRIPTION_WORD_LIMIT);
  assert.ok(long.endsWith("…"));
});

test("trimToWords and countWords", () => {
  assert.equal(countWords("  one  two\nthree "), 3);
  assert.equal(countWords(""), 0);
  assert.equal(trimToWords("a b c", 5), "a b c");
  assert.equal(trimToWords("a b, c d", 2), "a b…");
});

test("statsLine joins what's known, singular for one", () => {
  assert.equal(statsLine({ beds: "4", baths: "2.5", sqft: "3,028" }), "4 beds · 2.5 baths · 3,028 sq ft");
  assert.equal(statsLine({ beds: "1", baths: "1" }), "1 bed · 1 bath");
  assert.equal(statsLine({ sqft: "900" }), "900 sq ft");
  assert.equal(statsLine({}), "");
});

test("dates read as a local weekday and date", () => {
  assert.equal(formatOpenHouseDate("2026-12-27"), "Sunday, December 27");
  assert.equal(formatOpenHouseDate(""), "");
  assert.equal(formatOpenHouseDate("not a date"), "");
});

test("time ranges say AM/PM once when both ends share it", () => {
  assert.equal(formatTimeRange("13:00", "15:00"), "1 – 3 PM");
  assert.equal(formatTimeRange("11:30", "13:00"), "11:30 AM – 1 PM");
  assert.equal(formatTimeRange("12:00", "14:30"), "12 – 2:30 PM");
  assert.equal(formatTimeRange("00:15", ""), "12:15 AM");
  assert.equal(formatTimeRange("", "16:00"), "Until 4 PM");
  assert.equal(formatTimeRange("", ""), "");
  assert.equal(formatTimeRange("25:00", "nope"), "");
});

test("kitAccent falls back to neutral and darkens colors too light for white text", () => {
  assert.equal(kitAccent(""), NEUTRAL_ACCENT);
  assert.equal(kitAccent(null), NEUTRAL_ACCENT);
  assert.equal(kitAccent("pink"), NEUTRAL_ACCENT);
  assert.equal(kitAccent("#0043FF"), "#0043FF");
  assert.notEqual(kitAccent("#FFE600"), "#FFE600");
});

test("footer and file names", () => {
  assert.equal(defaultFooter({ brokerageName: "Keystone Realty" }), "Keystone Realty · Equal Housing Opportunity. Information deemed reliable but not guaranteed.");
  assert.ok(defaultFooter({}).startsWith("Equal Housing Opportunity."));
  assert.equal(fileSlug("419 Tall Oaks Dr, Warminster"), "419-tall-oaks-dr");
  assert.equal(fileSlug(""), "listing");
});

// ---- Modern flyer template ----

const MODERN = { ...FULL, website: "www.keystonerealtygroup.com" };

test("modern flyer stays inside the margins with full, empty and oversized data", () => {
  for (const [label, data] of [["full", MODERN], ["empty", { ...EMPTY, website: "" }], ["oversized", { ...OVERSIZED, website: LONG }],
    ["no hero", { ...MODERN, heroAspect: null }], ["no hero, no tiles", { ...MODERN, heroAspect: null, logoAspect: null, qr: null }],
    ["one thumb", { ...MODERN, thumbCount: 1 }], ["no thumbs", { ...MODERN, thumbCount: 0 }],
    ["no website", { ...MODERN, website: "" }], ["tall logo", { ...MODERN, logoAspect: 0.3 }],
    ["wide logo", { ...MODERN, logoAspect: 8 }], ["no headshot", { ...MODERN, hasHeadshot: false }]]) {
    const { ops } = layoutFlyerModern(data, metrics);
    assertInsideMargins(ops, `modern ${label}`);
    assertNoTextOverlap(ops, `modern ${label}`);
  }
});

test("modern flyer uses the accent color, logo and website", () => {
  const { ops, descriptionTruncated } = layoutFlyerModern(MODERN, metrics);
  const texts = ops.filter((o) => o.type === "text");
  const byText = (t) => texts.find((o) => o.text === t);
  assert.equal(byText("HOUSE").color, MODERN.accent, "HOUSE is in the brand color");
  assert.ok(byText(MODERN.website), "website is printed");
  for (const expected of ["OPEN", "OFFERED AT:", MODERN.price, MODERN.dateLine, MODERN.timeLine, MODERN.agent.phone, MODERN.agent.email]) {
    assert.ok(byText(expected), `missing ${expected}`);
  }
  const bar = ops.find((o) => o.type === "rect" && o.fill === MODERN.accent && o.w === PAGE_W - MARGIN * 2 && o.h === 28);
  assert.ok(bar, "brand-colored website bar");
  const keys = ops.filter((o) => o.type === "image").map((o) => o.key).sort();
  assert.deepEqual(keys, ["headshot", "hero", "logo", "thumb0", "thumb1", "thumb2", "thumb3"]);
  assert.equal(descriptionTruncated, false);
});

test("modern flyer leaves out what's missing", () => {
  const { ops } = layoutFlyerModern({ ...EMPTY, website: "" }, metrics);
  assert.equal(ops.filter((o) => o.type === "image" || o.type === "qr").length, 0);
  assert.deepEqual(ops.filter((o) => o.type === "text").map((o) => o.text), ["OPEN", "HOUSE"]);
  const { ops: noSite } = layoutFlyerModern({ ...MODERN, website: "" }, metrics);
  assert.ok(!noSite.some((o) => o.type === "rect" && o.h === 28), "no bar without a website");
});

test("modern flyer fits a full 60-word description with every section filled in", () => {
  const sixty = "Welcome to 27 Maple Hollow Road. This four-bedroom, two-and-a-half-bath colonial offers 2,640 square feet with an updated kitchen, quartz counters, a large center island, hardwood floors throughout the main level, a finished basement with a recreation room, a screened porch overlooking the fenced backyard, and an attached two-car garage. Stop by during the open house to tour the whole home.";
  for (const n of [1, 2, 3, 4]) {
    const { descriptionTruncated, ops } = layoutFlyerModern({ ...MODERN, thumbCount: n, description: sixty }, metrics);
    assert.equal(descriptionTruncated, false, `cut off with ${n} extra photos`);
    assertInsideMargins(ops, `modern 60 words, ${n} thumbs`);
  }
});

test("an over-long description is cut on the modern flyer too", () => {
  const { ops, descriptionTruncated } = layoutFlyerModern({ ...MODERN, description: OVERSIZED.description }, metrics);
  assert.equal(descriptionTruncated, true);
  const desc = ops.filter((o) => o.type === "text" && o.size === 10.5 && o.color === "#1B2430");
  assert.ok(desc[desc.length - 1].text.endsWith("…"));
});

test("template list and website display", () => {
  assert.deepEqual(FLYER_TEMPLATES.map((t) => t.key), ["classic", "modern"]);
  assert.equal(displayWebsite("https://www.example.com/"), "www.example.com");
  assert.equal(displayWebsite(" http://example.com/team/ "), "example.com/team");
  assert.equal(displayWebsite("example.com"), "example.com");
  assert.equal(displayWebsite(null), "");
});

const POST = Array(12).fill("The kitchen has quartz counters, a large center island and hardwood floors that run through the whole main level of the home.").join("\n\n");

test("brochure is two pages that stay inside the margins", () => {
  for (const [label, data] of [["full", { ...FULL, title: "FOR SALE", thumbCount: 9, description: POST }],
    ["empty", EMPTY], ["oversized", { ...OVERSIZED, thumbCount: 9 }],
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`${n} thumbs`, { ...FULL, thumbCount: n }]),
    ["no hero", { ...FULL, heroAspect: null, thumbCount: 0 }]]) {
    const { pages } = layoutBrochure(data, metrics);
    assert.equal(pages.length, 2);
    pages.forEach((ops, i) => {
      assertInsideMargins(ops, `${label} p${i + 1}`);
      assertNoTextOverlap(ops, `${label} p${i + 1}`);
    });
  }
});

test("brochure prints every photo once and fits a long post", () => {
  const { pages, descriptionTruncated } = layoutBrochure({ ...FULL, thumbCount: 9, description: POST }, metrics);
  assert.equal(descriptionTruncated, false);
  const keys = pages.flat().filter((o) => o.type === "image" && /^(hero|thumb)/.test(o.key)).map((o) => o.key).sort();
  assert.deepEqual(keys, ["hero", ...Array.from({ length: 9 }, (_, i) => `thumb${i}`)]);
  for (let n = 0; n <= 9; n++) {
    const { cover, back } = brochurePhotoSplit(n);
    assert.equal(cover + back, n);
  }
});

test("brochure reports a write-up too long to fit", () => {
  const { pages, descriptionTruncated } = layoutBrochure({ ...FULL, thumbCount: 9, description: Array(8).fill(POST).join("\n\n") }, metrics);
  assert.equal(descriptionTruncated, true);
  assertInsideMargins(pages[1], "truncated");
  assertNoTextOverlap(pages[1], "truncated");
});

test("flyers take a listing headline in place of OPEN HOUSE", () => {
  for (const layout of [layoutFlyer, layoutFlyerModern]) {
    for (const title of ["FOR SALE", "JUST LISTED", "COMING SOON", "NEW PRICE"]) {
      const { ops } = layout({ ...FULL, title, dateLine: "", timeLine: "" }, metrics);
      assertInsideMargins(ops, title);
      assertNoTextOverlap(ops, title);
      const words = ops.filter((o) => o.type === "text").map((o) => o.text).join(" ");
      assert.ok(words.includes(title.split(" ")[0]) && !words.includes("OPEN"), title);
    }
  }
});

test("cleanPostText drops hashtags and emoji but keeps the words and breaks", () => {
  const post = "🏡 Just listed! 123 Main St, Unit #3\n\n✨ Updated kitchen\n🛏️ 4 bedrooms\n\nSchedule a tour today 📲\n\n#JustListed #RealEstate";
  assert.equal(cleanPostText(post), "Just listed! 123 Main St, Unit #3\n\n• Updated kitchen\n• 4 bedrooms\n\nSchedule a tour today");
  assert.equal(cleanPostText("Keystone Realty® ©2026"), "Keystone Realty® ©2026");
});

test("the listing description doesn't mention an open house", () => {
  assert.doesNotMatch(defaultDescription({ address: "1 A St" }, { openHouse: false }), /open house|touring/i);
});

// Every op stays inside one panel's padding, so nothing lands on a fold or
// past what the printer reaches.
function assertInsidePanels(ops, label) {
  for (const op of ops) {
    const b = opBounds(op, metrics);
    const panel = Math.floor((b.x0 + 0.01) / PANEL_W);
    const where = `${label}: ${op.type} ${op.text || op.key || ""}`;
    assert.ok(b.x0 >= panel * PANEL_W + TRI_PAD - 1 && b.x1 <= (panel + 1) * PANEL_W - TRI_PAD + 1, `${where} crosses a fold (${b.x0}-${b.x1})`);
    assert.ok(b.y0 >= TRI_PAD - 1 && b.y1 <= TRI_H - TRI_PAD + 1 && b.x1 <= TRI_W, `${where} leaves the page (${b.y0}-${b.y1})`);
    if (op.type === "image") assert.ok(b.y1 - b.y0 >= 30, `${where} is squashed`);
  }
}

test("trifold keeps everything inside its panels without overlaps", () => {
  for (const [label, data] of [["full", { ...FULL, website: "example.com", description: POST }], ["empty", EMPTY],
    ["oversized", { ...OVERSIZED, website: LONG, thumbCount: 5 }],
    ...[0, 1, 2, 3, 4, 5].map((n) => [`${n} thumbs`, { ...FULL, thumbCount: n, description: POST }]),
    ["no hero", { ...FULL, heroAspect: null, thumbCount: 0 }]]) {
    const { pages } = layoutTrifold(data, metrics);
    assert.equal(pages.length, 2);
    pages.forEach((ops, i) => {
      assertInsidePanels(ops, `${label} p${i + 1}`);
      assertNoTextOverlap(ops, `${label} p${i + 1}`);
    });
  }
});

test("trifold prints six photos once each and reports a write-up too long to fit", () => {
  const { pages, descriptionTruncated } = layoutTrifold({ ...FULL, thumbCount: 5, description: POST.slice(0, 700) }, metrics);
  assert.equal(descriptionTruncated, false);
  const keys = pages.flat().filter((o) => o.type === "image" && /^(hero|thumb)/.test(o.key)).map((o) => o.key).sort();
  assert.deepEqual(keys, ["hero", "thumb0", "thumb1", "thumb2", "thumb3", "thumb4"]);
  assert.equal(layoutTrifold({ ...FULL, thumbCount: 5, description: Array(8).fill(POST).join("\n\n") }, metrics).descriptionTruncated, true);
});
