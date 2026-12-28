// Open House Kit: the plain-data side of the flyer and sign-in sheet — the
// default copy, how the date and time read, and which brand color to use.
// No DOM or PDF code here, so it's all unit-tested (test/openHouse.test.mjs).

import { readableAccent } from "./bioTheme.mjs";

export const DESCRIPTION_WORD_LIMIT = 60;

// The theme when the agent hasn't set a brand color: the app's own ink,
// which prints as a near-black and reads as deliberate rather than default.
export const NEUTRAL_ACCENT = "#1B2430";

const HEX = /^#[0-9a-f]{6}$/i;

export function countWords(text) {
  const t = String(text || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

// Cuts to `limit` words, ending on a period so a trimmed sentence doesn't
// stop mid-thought without saying so.
export function trimToWords(text, limit = DESCRIPTION_WORD_LIMIT) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= limit) return words.join(" ");
  return `${words.slice(0, limit).join(" ").replace(/[,;:\-–—]+$/, "")}…`;
}

const clean = (v) => String(v ?? "").trim();

// "4 beds · 2.5 baths · 3,028 sq ft", leaving out whatever isn't known.
// Singular for exactly one, so a studio-sized listing doesn't read "1 beds".
export function statsLine({ beds, baths, sqft } = {}) {
  const parts = [];
  const b = clean(beds);
  const ba = clean(baths);
  const sq = clean(sqft);
  if (b) parts.push(`${b} ${b === "1" ? "bed" : "beds"}`);
  if (ba) parts.push(`${ba} ${ba === "1" ? "bath" : "baths"}`);
  if (sq) parts.push(`${sq} sq ft`);
  return parts.join(" · ");
}

// The pre-filled description. Describes the property and the event only —
// never who the home suits or who lives nearby — so the starting copy is
// fair-housing-safe before the agent touches it. The agent's own
// "highlight" line is included as written; the editor scans everything,
// including that, with scanFairHousing() before download.
export function defaultDescription({ address, beds, baths, sqft, highlight } = {}, { openHouse = true } = {}) {
  const b = clean(beds);
  const ba = clean(baths);
  const sq = clean(sqft);
  const street = clean(address).split(",")[0];

  const kind = [b && `${b}-bedroom`, ba && `${ba}-bath`].filter(Boolean).join(", ");
  let home = kind ? `This ${kind} home` : "This home";
  home += sq ? ` offers ${sq} square feet of living space.` : openHouse ? " is open for touring." : " is now available.";

  const sentences = [
    street ? `Welcome to ${street}.` : "",
    home,
    clean(highlight) ? `${clean(highlight).replace(/[.!\s]+$/, "")}.` : "",
    openHouse
      ? "Stop by during the open house to tour the home and ask any questions."
      : "Contact me for more details or to schedule a showing.",
  ].filter(Boolean);
  return trimToWords(sentences.join(" "));
}

export function defaultFooter({ brokerageName } = {}) {
  const brokerage = clean(brokerageName);
  return `${brokerage ? `${brokerage} · ` : ""}Equal Housing Opportunity. Information deemed reliable but not guaranteed.`;
}

export const SIGN_IN_PRIVACY_NOTE =
  "Visitor information is used only to follow up about this property.";

// "2026-12-27" -> "Sunday, December 27". Parsed as a local date: new
// Date("2026-12-27") is UTC midnight, which is the 26th everywhere west of
// Greenwich.
export function formatOpenHouseDate(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(dateKey));
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function parseTime(value) {
  const m = /^(\d{1,2}):(\d{2})/.exec(clean(value));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return { h12: h % 12 || 12, min, pm: h >= 12 };
}

const fmt = (t, withMeridiem = true) =>
  `${t.h12}${t.min ? `:${String(t.min).padStart(2, "0")}` : ""}${withMeridiem ? ` ${t.pm ? "PM" : "AM"}` : ""}`;

// "1 – 3 PM", "11:30 AM – 1 PM", "1 PM", "Until 3 PM", or "" with no times.
// The meridiem is said once when both ends share it, the way people write it.
export function formatTimeRange(start, end) {
  const s = parseTime(start);
  const e = parseTime(end);
  if (s && e) return s.pm === e.pm ? `${fmt(s, false)} – ${fmt(e)}` : `${fmt(s)} – ${fmt(e)}`;
  if (s) return fmt(s);
  if (e) return `Until ${fmt(e)}`;
  return "";
}

// The brand color for print. Falls back to the neutral theme with no brand
// kit color, and darkens a too-light one (yellow, pastel) so the banner's
// white text stays legible, the same rule the bio page uses.
export function kitAccent(brandAccent) {
  if (!HEX.test(clean(brandAccent))) return NEUTRAL_ACCENT;
  return readableAccent(clean(brandAccent));
}

// "419 Tall Oaks Dr, Warminster" -> "419-tall-oaks-dr"
export function fileSlug(address) {
  const slug = clean(address).split(",")[0].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug.slice(0, 50) || "listing";
}

// The flyer designs the kit offers, in the order the dropdown lists them.
export const FLYER_TEMPLATES = [
  { key: "classic", label: "Classic banner" },
  { key: "modern", label: "Modern two-tone" },
];
export const DEFAULT_FLYER_TEMPLATE = "classic";

// "https://www.example.com/" -> "www.example.com": how a website reads
// printed on a flyer, without the protocol or a trailing slash.
export function displayWebsite(value) {
  return clean(value).replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/+$/, "");
}

// The headlines a listing flyer or brochure can lead with.
export const LISTING_HEADLINES = ["For Sale", "Just Listed", "Coming Soon", "New Price"];

// Emoji and the joiners that build them. ©, ® and ™ count as pictographs to
// Unicode but belong in print.
const EMOJI = /(?![©®™])(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u{FE0F}|\u{200D}|\u{20E3})/gu;
const STARTS_WITH_EMOJI = /^\s*(?![©®™])[\p{Extended_Pictographic}]/u;
// Needs a letter first and two characters, so "#3" and "Unit #B" stay.
const HASHTAG = /(^|\s)#\p{L}[\p{L}\p{N}_]+/gu;

// Turns a Zillow or Facebook write-up into print copy: hashtags and emoji
// come out, line and paragraph breaks stay, and a run of lines that emoji
// were marking as a list gets plain bullets instead.
export function cleanPostText(value) {
  const raws = String(value ?? "").split(/\r\n?|\n/);
  const marked = raws.map((raw) => STARTS_WITH_EMOJI.test(raw));
  const out = [];
  let blank = false;
  raws.forEach((raw, i) => {
    let line = raw.replace(HASHTAG, "$1").replace(EMOJI, "").replace(/[ \t]+/g, " ").replace(/ ([,.!?;:])/g, "$1").trim();
    if (!line) { blank = true; return; }
    // One emoji-led line on its own is a headline, not a list item.
    if (marked[i] && (marked[i - 1] || marked[i + 1]) && !line.startsWith("•")) line = `• ${line}`;
    if (blank && out.length) out.push("");
    out.push(line);
    blank = false;
  });
  return out.join("\n");
}
