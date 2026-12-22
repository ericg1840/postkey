// The listing-description generator: the phrase pools and the two builders
// (formal MLS paragraph, Facebook post). Kept out of DescriptionTool.jsx so
// the node test runner can import it — the component file is JSX.
import { rotateBlocks } from "./description.mjs";

// How a Facebook post is put together. "emoji" is the original bulleted
// format and the only one that follows the tone; the others have a voice of
// their own.
export const FB_STYLES = ["story", "quick", "lifestyle", "emoji"];

export const TONES = ["warm", "luxury", "modern", "straightforward"];

// Property type just changes the noun used throughout the copy — kept
// separate from "tone" so any type can be written in any voice.
export const PROPERTY_NOUNS = {
  home: "home",
  condo: "condo",
  townhome: "townhome",
  multi: "multi-family property",
  mobile: "mobile home",
};

export const DEFAULTS = {
  format: "mls",
  fbStyle: "story",
  propertyType: "home",
  tone: "warm",
  address: "419 Tall Oaks Dr, Warminster",
  neighborhood: "Warminster",
  schoolDistrict: "",
  beds: "4",
  baths: "4",
  sqft: "3,028",
  lotSize: "",
  yearBuilt: "",
  price: "$2,295,000",
  highlight: "Chef's kitchen with a huge center island",
  features: "Hardwood floors throughout the main level\nOpen-concept living and dining area\nCozy family room with a gas fireplace\nFinished walk-out basement\nGenerous cabinet space and a dedicated pantry",
  primarySuite: "a walk-in closet, soaking tub, and double vanity",
  exteriorFeatures: "Low-maintenance vinyl siding\nDeck overlooking the backyard\nFenced yard with a paver patio\nProfessionally landscaped walkways",
  parking: "an attached one-car garage with inside access and driveway parking",
  amenities: "",
  updates: "",
  conditionNote: "",
  nearby: "downtown shops and local parks",
  cta: "",
};

// Every pool is keyed by tone and indexed with `variant % length`, the same
// pattern CommunityTool uses for "Try another version" — rotating through a
// small set of hand-written phrasings instead of anything generative.
const OPENERS = {
  warm: [
    (f, stats, noun, place) => `Welcome home to ${f.address}, a ${stats}${noun} tucked into ${place || "a wonderful neighborhood"}.`,
    (f, stats, noun) => `Step inside ${f.address} and feel right at home in this ${stats}${noun}.`,
    (f, stats, noun) => `This ${stats}${noun} at ${f.address} is ready to welcome its next owner.`,
    (f, stats, noun) => `Located in the highly desirable ${f.neighborhood || "area"}, this beautifully maintained ${stats}${noun} offers an exceptional blend of comfort and character.`,
    (f, stats, noun, place) => `Welcome to ${f.address}, a ${stats}${noun} in the sought-after ${place || "neighborhood"}.`,
    (f, stats, noun) => `This is the one you've been waiting for — a ${stats}${noun} at ${f.address} that's ready for its next chapter.`,
    (f, stats, noun) => `Freshly updated and full of charm, ${f.address} is a ${stats}${noun} that's easy to fall for.`,
    (f, stats, noun, place) => `Tucked away on a quiet stretch of ${place || "the area"}, ${f.address} is a ${stats}${noun} that feels like home the moment you walk in.`,
    (f, stats, noun) => `Offered for the first time in years, ${f.address} is a ${stats}${noun} full of warmth and possibility.`,
  ],
  luxury: [
    (f, stats, noun) => `Discover refined living at ${f.address}, an exceptional ${stats}${noun} offering timeless elegance.`,
    (f, stats, noun) => `Presenting ${f.address} — a distinguished ${stats}${noun} crafted for discerning buyers.`,
    (f, stats, noun) => `An extraordinary opportunity awaits at ${f.address}, a masterfully appointed ${stats}${noun}.`,
    (f, stats, noun) => `Nestled in the charming ${f.neighborhood || "community"}, this exquisite ${stats}${noun} offers a perfect blend of modern luxury and timeless elegance.`,
    (f, stats, noun) => `Every detail has been meticulously crafted at ${f.address}, a ${stats}${noun} where sophistication meets comfort.`,
    (f, stats, noun) => `Set on grounds worthy of the address, ${f.address} is a ${stats}${noun} built for those who expect more.`,
    (f, stats, noun, place) => `Rarely does a ${stats}${noun} like ${f.address} come to market in ${place || "this community"} — a residence defined by craftsmanship and scale.`,
    (f, stats, noun, place) => `${f.address} is a ${stats}${noun} of uncommon scale and detail in ${place || "this community"}.`,
  ],
  modern: [
    (f, stats, noun) => `${f.address} delivers clean lines and effortless living in this ${stats}${noun}.`,
    (f, stats, noun) => `Sleek, smart, and move-in ready — ${f.address} is a ${stats}${noun} built for modern life.`,
    (f, stats, noun) => `Introducing ${f.address}, a thoughtfully designed ${stats}${noun}.`,
    (f, stats, _noun) => `The contemporary design of ${f.address} offers a spacious ${stats}floor plan that creates a comfortable, modern living space.`,
    (f, stats, noun, place) => `Nestled within the intimate ${place || "community"}, ${f.address} is a beautifully designed ${stats}${noun} that balances comfort and style.`,
    (f, stats, _noun) => `${f.address} pairs a flexible ${stats}layout with an easy, low-maintenance lifestyle.`,
    (f, stats, noun) => `Bright, efficient, and turnkey — ${f.address} is a ${stats}${noun} designed around how people actually live.`,
    (f, stats, noun) => `${f.address} is a ${stats}${noun} with a flexible layout that adapts to how you live.`,
  ],
  straightforward: [
    (f, stats, noun) => `${f.address} is a ${stats}${noun} now available for sale.`,
    (f, stats, noun) => `Now for sale: ${f.address}, a ${stats}${noun}.`,
    (f, stats, noun) => `This ${stats}${noun} at ${f.address} is on the market and ready for showings.`,
    (f, stats, noun, place) => `Welcome to ${f.address}, a ${stats}${noun} in the sought-after ${place || "area"}.`,
    (f, stats, _noun, place) => `${f.address} offers ${stats}living space in the ${place || "area"}.`,
    (f, stats, noun, place) => `${f.address} is a ${stats}${noun} in ${place || "the area"}, available now.`,
    (f, stats, noun) => `Now available: a ${stats}${noun} at ${f.address}, ready for its next owner.`,
    (f, stats, noun, place) => `${f.address} is a ${stats}${noun} in ${place || "the area"}.`,
  ],
};

const FEATURE_LEADS = {
  warm: ["Inside, you'll find", "You'll love", "The home also features", "Additional touches include", "You'll also appreciate", "Cozy details include", "You'll also love", "Also inside:"],
  luxury: ["Inside, discerning buyers will appreciate", "The residence also showcases", "Further appointments include", "Additional finishes include", "Every space has been elevated with", "The interior is further defined by", "Additional custom touches include", "The residence is further appointed with"],
  modern: ["Inside, the layout features", "The space also includes", "You'll also find", "Additional details include", "The design also incorporates", "Also on the main level:", "Rounding out the interior:", "The layout also includes"],
  straightforward: ["Interior features include", "The property also includes", "Additional features:", "Also included:", "The home also offers", "Other interior features:", "The interior also includes", "Additional interior details:"],
};

const HIGHLIGHT_LEADS = {
  warm: [
    (h) => `You'll fall in love with the ${lowerFirst(h)}.`,
    (h) => `A favorite feature is the ${lowerFirst(h)}.`,
    (h) => `Everyone who visits mentions the ${lowerFirst(h)}.`,
  ],
  luxury: [
    (h) => `A true showpiece, the ${lowerFirst(h)} anchors the home.`,
    (h) => `Chief among the home's appointments is the ${lowerFirst(h)}.`,
    (h) => `The ${lowerFirst(h)} sets this residence apart.`,
  ],
  modern: [
    (h) => `The standout: the ${lowerFirst(h)}.`,
    (h) => `The highlight is the ${lowerFirst(h)}.`,
    (h) => `Front and center is the ${lowerFirst(h)}.`,
  ],
  straightforward: [
    (h) => `Notably, the home offers the ${lowerFirst(h)}.`,
    (h) => `A key feature is the ${lowerFirst(h)}.`,
    (h) => `Worth noting: the ${lowerFirst(h)}.`,
  ],
};

const AMENITIES_LEADS = {
  warm: [
    (a) => `The community offers ${a}, so you can spend more time enjoying life and less on upkeep.`,
    (a) => `You'll also have access to ${a} right in the community.`,
  ],
  luxury: [
    (a) => `Residents enjoy access to ${a}.`,
    (a) => `The community itself provides ${a}, adding to the appeal.`,
  ],
  modern: [
    (a) => `Community amenities include ${a}.`,
    (a) => `Also available to residents: ${a}.`,
  ],
  straightforward: [
    (a) => `The community provides ${a}.`,
    (a) => `Community amenities: ${a}.`,
  ],
};

const UPDATES_LEADS = {
  warm: [
    (u) => `Recent updates give extra peace of mind, including ${u}.`,
    (u) => `The sellers have taken great care of this one, with ${u}.`,
  ],
  luxury: [
    (u) => `Thoughtful updates include ${u}.`,
    (u) => `Recent investment in the property includes ${u}.`,
  ],
  modern: [
    (u) => `Recent upgrades: ${u}.`,
    (u) => `Already handled for you: ${u}.`,
  ],
  straightforward: [
    (u) => `Recent updates include ${u}.`,
    (u) => `Updates include ${u}.`,
  ],
};

const CONDITION_LEADS = {
  warm: [
    (c) => `Worth knowing: ${lowerFirst(c)}.`,
    (c) => `A quick note for buyers: ${lowerFirst(c)}.`,
  ],
  luxury: [
    (c) => `Please note: ${lowerFirst(c)}.`,
    (c) => `Prospective buyers should note that ${lowerFirst(c)}.`,
  ],
  modern: [
    (c) => `Good to know: ${lowerFirst(c)}.`,
    (c) => `Note: ${lowerFirst(c)}.`,
  ],
  straightforward: [
    (c) => `Note: ${lowerFirst(c)}.`,
    (c) => `Buyers should note: ${lowerFirst(c)}.`,
  ],
};

const PRIMARY_SUITE_LEADS = {
  warm: [
    (s) => `Retreat to the primary suite, complete with ${lowerFirst(s)}.`,
    (s) => `At the end of the day, unwind in the primary suite with ${lowerFirst(s)}.`,
  ],
  luxury: [
    (s) => `The primary suite is a true retreat, featuring ${lowerFirst(s)}.`,
    (s) => `A private sanctuary, the primary suite boasts ${lowerFirst(s)}.`,
  ],
  modern: [
    (s) => `The primary suite includes ${lowerFirst(s)}.`,
    (s) => `Primary suite: ${lowerFirst(s)}.`,
  ],
  straightforward: [
    (s) => `The primary suite offers ${lowerFirst(s)}.`,
    (s) => `The primary bedroom includes ${lowerFirst(s)}.`,
  ],
};

const EXTERIOR_LEADS = {
  warm: ["Outside, you'll find", "The exterior offers", "You'll also enjoy", "Additional outdoor features include", "Out back, you'll find", "There's also", "Outdoors, you'll love"],
  luxury: ["The grounds feature", "Outside, the property showcases", "Further exterior details include", "The exterior also boasts", "The grounds are further complemented by", "Outside amenities include", "The grounds also include"],
  modern: ["Outside, the property offers", "The exterior includes", "You'll also find outside", "Additional exterior details include", "Outside:", "Also outside:", "The grounds include"],
  straightforward: ["Exterior features include", "Outside, the property offers", "Additional exterior features:", "Also outside:", "Other exterior features:", "The lot also includes", "The grounds also include"],
};

const PARKING_LEADS = {
  warm: [
    (p) => `Parking is a breeze with ${lowerFirst(p)}.`,
    (p) => `You'll never have to worry about parking, thanks to ${lowerFirst(p)}.`,
  ],
  luxury: [
    (p) => `Parking is provided via ${lowerFirst(p)}.`,
    (p) => `Vehicle storage is handled by ${lowerFirst(p)}.`,
  ],
  modern: [
    (p) => `Parking: ${lowerFirst(p)}.`,
    (p) => `For parking, there's ${lowerFirst(p)}.`,
  ],
  straightforward: [
    (p) => `Parking includes ${lowerFirst(p)}.`,
    (p) => `Parking is available via ${lowerFirst(p)}.`,
  ],
};

const NEARBY_LEADS = {
  warm: [
    (n) => `You're just minutes from ${n} — everything you need is close by.`,
    (n) => `It's a short drive to ${n}, so you're never far from what matters.`,
  ],
  luxury: [
    (n) => `Ideally situated near ${n}, offering both privacy and convenience.`,
    (n) => `The location affords easy access to ${n}, all while feeling tucked away.`,
  ],
  modern: [
    (n) => `Conveniently located near ${n}.`,
    (n) => `Close to ${n}.`,
  ],
  straightforward: [
    (n) => `Located near ${n}.`,
    (n) => `Close proximity to ${n}.`,
  ],
};

const SCHOOL_LEADS = {
  warm: [
    (s) => `The property sits within the highly regarded ${s}.`,
    (s) => `Zoned for the well-regarded ${s}.`,
  ],
  luxury: [
    (s) => `The property falls within the acclaimed ${s}.`,
    (s) => `Situated within the respected ${s}.`,
  ],
  modern: [
    (s) => `Located within the ${s}.`,
    (s) => `Zoned for the ${s}.`,
  ],
  straightforward: [
    (s) => `Located in the ${s}.`,
    (s) => `Part of the ${s}.`,
  ],
};

const CLOSINGS = {
  warm: [
    "This one won't last — schedule your private showing today.",
    "Come see it for yourself — book a showing today.",
    "Homes like this don't come around often. Reach out to schedule a tour.",
    "Driving by will only make you want to visit — and once you visit, you'll want to call it home.",
    "This one truly has it all — schedule your showing before it's gone.",
    "Come fall in love in person — schedule a tour today.",
  ],
  luxury: [
    "Private showings are available by appointment — inquire today.",
    "An exceptional offering — schedule your private tour today.",
    "Contact us today to arrange your private viewing.",
    "Embrace the opportunity to make this exceptional residence your own.",
    "Opportunities like this are rare — arrange your private showing today.",
    "Discover it for yourself — schedule a private tour today.",
  ],
  modern: [
    "Book your showing today.",
    "Schedule a tour and see it in person.",
    "Reach out today to set up a showing.",
    "Come see it for yourself and start imagining life here.",
    "Schedule your visit today.",
    "Book a tour and see the space in person.",
  ],
  straightforward: [
    "Contact us to schedule a showing.",
    "Showings available by appointment — contact us today.",
    "Reach out to schedule a tour.",
    "Don't miss this one — schedule your showing today.",
    "Contact us today for more information or to schedule a showing.",
    "Schedule a showing at your convenience.",
  ],
};

// Leaves acronyms alone: "HVAC", not "hVAC".
function lowerFirst(s) {
  return s && !/^[A-Z][A-Z0-9]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

function pick(pool, variant) {
  return pool[variant % pool.length];
}

function joinList(items) {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  // "basement and cabinet space and a pantry" — when either item already has
  // its own "and", a second one makes the pair unreadable.
  if (items.length === 2) {
    return items.some((item) => /\band\b/.test(item)) ? `${items[0]}, plus ${items[1]}` : `${items[0]} and ${items[1]}`;
  }
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

// LOT SIZE only ever needs the number — "acre lot" is implied, so it's
// stripped if someone types it anyway (whole or as "acres") and always
// reappended as "-acre lot", preserving whatever they typed for the
// number itself (".50" stays ".50", not normalized to "0.5").
function formatLotSize(raw) {
  const cleaned = (raw || "").trim().replace(/\s*acres?(\s*lot)?\s*$/i, "").trim();
  return cleaned ? `${cleaned}-acre lot` : "";
}

// Splits a long feature list into a few sentences of up to 3 items each,
// cycling through the tone's lead phrases — mirrors how real listings walk
// through several items per sentence rather than dumping them all in one.
function listSentences(items, leadPool, variant) {
  const chunks = [];
  for (let i = 0; i < items.length; i += 3) chunks.push(items.slice(i, i + 3));
  return chunks.map((chunk, i) => `${leadPool[(variant + i) % leadPool.length]} ${joinList(chunk.map(lowerFirst))}.`);
}

function parseLines(text) {
  return (text || "").split("\n").map(tidy).filter(Boolean);
}

// Every free-text field lands mid-sentence, followed by the template's own
// punctuation, so whatever the agent ended it with has to go — otherwise
// "Two-car garage." comes out as "…thanks to two-car garage..". Trailing
// quotes and brackets are left alone; they're part of what was typed.
export function tidy(text) {
  return (text || "").trim().replace(/[\s.,;:!?]+$/, "");
}

// The highlight templates supply their own "the", so one the agent typed
// would double up: "fall in love with the a huge chef's kitchen".
export function stripLeadingArticle(text) {
  return (text || "").replace(/^(?:a|an|the)\s+/i, "");
}

// The call to action is the last sentence, so it's the one place a missing
// full stop shows; it keeps "!" or "?" if the agent used one.
export function endSentence(text) {
  const t = (text || "").trim();
  return !t || /[.!?…]["'”’)]*$/.test(t) ? t : `${t}.`;
}

// Whether the address already names the town, so the copy doesn't say it
// twice. Whole words only: "Warminster" in "419 Tall Oaks Dr, Warminster",
// but not "Ash" inside "Ashbourne Rd".
export function addressNamesPlace(address, place) {
  const p = (place || "").trim();
  if (!p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i").test(address || "");
}

// The form with every free-text field cleaned the way the templates expect.
// Lines-based fields (features, exteriorFeatures) are tidied per line by
// parseLines instead.
function tidyForm(form) {
  const fields = ["address", "neighborhood", "schoolDistrict", "highlight", "primarySuite", "parking", "amenities", "updates", "conditionNote", "nearby"];
  const out = { ...form };
  for (const key of fields) out[key] = tidy(form[key]);
  out.cta = endSentence(form.cta);
  return out;
}

function buildStatsPhrase(f) {
  const parts = [];
  if (f.beds) parts.push(`${f.beds}-bedroom`);
  if (f.baths) parts.push(`${f.baths}-bath`);
  const bedsBaths = parts.join(", ");
  const sqftPart = f.sqft ? `${bedsBaths ? " " : ""}${f.sqft} sq ft` : "";
  const combined = `${bedsBaths}${sqftPart}`;
  return combined ? `${combined} ` : "";
}

// Both builders return "" without an address: every opener is built around
// it, and "Welcome home to , a home…" is worse than the prompt the page shows
// in its place.
export function buildDescription(rawForm, variant) {
  const form = tidyForm(rawForm);
  if (!form.address) return "";
  const tone = TONES.includes(form.tone) ? form.tone : "warm";
  const stats = buildStatsPhrase(form);
  const noun = PROPERTY_NOUNS[form.propertyType] || PROPERTY_NOUNS.home;
  const place = addressNamesPlace(form.address, form.neighborhood) ? "" : form.neighborhood;

  const openerPool = OPENERS[tone];
  const opener = openerPool[variant % openerPool.length](form, stats, noun, place);

  // Paragraph 1 — the hook, then the interior. The opener has to lead; the
  // three blocks after it describe the same rooms from different angles and
  // read correctly in any order, so they rotate.
  const introBlocks = [];
  if (form.highlight) introBlocks.push([pick(HIGHLIGHT_LEADS[tone], variant)(stripLeadingArticle(form.highlight))]);
  const featureSentences = listSentences(parseLines(form.features), FEATURE_LEADS[tone], variant);
  if (featureSentences.length) introBlocks.push(featureSentences);
  if (form.primarySuite) introBlocks.push([pick(PRIMARY_SUITE_LEADS[tone], variant)(form.primarySuite)]);
  const introSentences = [opener, ...rotateBlocks(introBlocks, variant).flat()];

  // Paragraph 2 — everything outside the front door. These five blocks are
  // independent of each other and rotate; a listing's features stay grouped
  // because each block moves as a unit.
  const outroBlocks = [];
  const exteriorSentences = listSentences(parseLines(form.exteriorFeatures), EXTERIOR_LEADS[tone], variant);
  if (exteriorSentences.length) outroBlocks.push(exteriorSentences);
  if (form.parking) outroBlocks.push([pick(PARKING_LEADS[tone], variant)(form.parking)]);

  const extraStats = [];
  if (form.lotSize) extraStats.push(`a ${formatLotSize(form.lotSize)}`);
  if (form.yearBuilt) extraStats.push(`built in ${form.yearBuilt}`);
  if (extraStats.length) outroBlocks.push([`The property sits on ${joinList(extraStats)}.`]);

  if (form.amenities) outroBlocks.push([pick(AMENITIES_LEADS[tone], variant)(lowerFirst(form.amenities))]);
  if (form.updates) outroBlocks.push([pick(UPDATES_LEADS[tone], variant)(lowerFirst(form.updates))]);

  const outroSentences = rotateBlocks(outroBlocks, variant).flat();

  // Everything below stays pinned in place. The condition note is a caveat
  // ("Note:", "Worth knowing:") and reads wrong opening a paragraph; location,
  // price and the call to action are the close, in that order, the way a real
  // listing ends.
  if (form.conditionNote) outroSentences.push(pick(CONDITION_LEADS[tone], variant)(form.conditionNote));
  if (form.schoolDistrict) outroSentences.push(pick(SCHOOL_LEADS[tone], variant)(form.schoolDistrict));
  if (form.nearby) outroSentences.push(pick(NEARBY_LEADS[tone], variant)(form.nearby));
  if (form.price) outroSentences.push(`Offered at ${form.price}.`);

  const closingPool = CLOSINGS[tone];
  outroSentences.push(form.cta || closingPool[variant % closingPool.length]);

  const paragraphs = [introSentences.join(" "), outroSentences.filter(Boolean).join(" ")].filter(Boolean);
  return paragraphs.join("\n\n");
}

function capFirst(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function slugifyTag(s) {
  return (s || "").replace(/[^a-zA-Z0-9]/g, "");
}

// A short opener, keyed by tone and rotated the same way OPENERS is — just
// shorter, since a social caption leads with the address line above it. None
// may open "Welcome…": that's the header line, one row up.
const FB_INTROS = {
  warm: [
    (f, place) => `Charming living awaits at ${f.address}${place ? ` in ${place}` : ""}!`,
    (_f, place) => `Your next chapter starts here${place ? `, tucked into ${place}` : ""}!`,
    (f, place) => `Come home to ${f.address}${place ? ` in ${place}` : ""}!`,
    (f, place) => `Say hello to ${f.address}${place ? ` in ${place}` : ""}!`,
    (_f, place) => `Looking for a place that feels like home${place ? ` in ${place}` : ""}? Look no further!`,
    (f, place) => `Fresh on the market: ${f.address}${place ? ` in ${place}` : ""}!`,
    (f, place) => `Room to settle in and make it yours at ${f.address}${place ? ` in ${place}` : ""}!`,
    (f, place) => `Doors are open at ${f.address}${place ? ` in ${place}` : ""}!`,
  ],
  luxury: [
    (f, place) => `An extraordinary opportunity awaits at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Discover refined living at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Presenting ${f.address}${place ? ` in ${place}` : ""}, an exceptional residence.`,
    (f, place) => `Elegance meets comfort at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `A distinguished address: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Experience elevated living at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Now offering ${f.address}${place ? ` in ${place}` : ""}, a residence of distinction.`,
    (f, place) => `Exceptional design and finishes at ${f.address}${place ? ` in ${place}` : ""}.`,
  ],
  modern: [
    (f, place) => `Clean lines and easy living at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Introducing ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Fresh, bright and ready: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Just listed: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Smart layout, easy living at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Take a look at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Light, space and style at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `New to the market: ${f.address}${place ? ` in ${place}` : ""}.`,
  ],
  straightforward: [
    (f, place) => `Now available: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `${f.address} is now on the market${place ? ` in ${place}` : ""}.`,
    (f, place) => `For sale: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `New listing at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Here are the details on ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Just listed at ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `On the market: ${f.address}${place ? ` in ${place}` : ""}.`,
    (f, place) => `Take a look at ${f.address}${place ? ` in ${place}` : ""}.`,
  ],
};

const FB_CLOSERS = {
  warm: [
    "Peaceful setting + convenient location = the best of both worlds!",
    "This one has it all — come see for yourself!",
    "Homes like this don't come around often!",
    "Come see why this one feels so special!",
    "Great space, great spot — come take a look!",
    "Pictures are nice, but this one is better in person!",
    "A comfortable place to call your own!",
    "Come take a look and picture yourself here!",
  ],
  luxury: [
    "A rare opportunity in an unbeatable location.",
    "Where elegance meets everyday convenience.",
    "Refined details throughout, in a setting to match.",
    "An exceptional residence, offered with distinction.",
    "Luxury, location and lifestyle in one address.",
    "Opportunities like this are seldom available.",
    "A residence to be seen in person.",
    "Quality and character at every turn.",
  ],
  modern: [
    "Style, comfort, and location — all in one place.",
    "Everything you need, right where you want it.",
    "Simple, stylish and ready for you.",
    "Great layout, great location.",
    "Easy living, thoughtfully designed.",
    "A fresh take on everyday living.",
    "Bright, open and ready for its next owner.",
    "Space to live, work and relax.",
  ],
  straightforward: [
    "A great location with everything nearby.",
    "Convenient location, move-in ready.",
    "Full details and photos available on request.",
    "Showings are available — reach out for details.",
    "Solid home, good location.",
    "Everything you need to know is above.",
    "Details are listed above — ask for more.",
    "Ready for its next owner.",
  ],
};

// Different phrasings of the header and the "highlights" label, plus the
// generic hashtags, so two posts for the same house don't look identical.
const FB_HEADERS = [
  (a) => `🏡✨ Welcome to ${a}! ✨🏡`,
  (a) => `🔑 Just listed: ${a}! 🔑`,
  (a) => `🏠 Now on the market: ${a} 🏠`,
  (a) => `✨ Introducing ${a}! ✨`,
  (a) => `📣 New listing alert: ${a}! 📣`,
  (a) => `🌟 Take a look at ${a}! 🌟`,
];

const FB_HIGHLIGHT_LABELS = [
  "🌟 Property Highlights:",
  "✅ What you'll love:",
  "🔍 Take a closer look:",
  "📋 Home details:",
  "🌟 Features at a glance:",
];

const FB_HASHTAGS = [
  "#JustListed", "#NewListing", "#RealEstate", "#DreamHome", "#HouseHunting",
  "#HomeForSale", "#HomeSweetHome", "#HouseTour", "#ForSale", "#RealtorLife",
  "#HomeBuying", "#NewHome",
];

// Each pool steps through the variant with its own stride so the intro,
// closer, header and label don't all change in lockstep — shuffling gives
// new combinations, not the same few repeating.
function fbPick(pool, variant, stride, offset = 0) {
  return pool[(variant * stride + offset) % pool.length];
}

// Cycled across the free-text feature/exterior lines so a long list doesn't
// repeat the same emoji bullet after bullet.
const FB_BULLET_EMOJIS = ["🛋️", "🍽️", "🚪", "🎮", "🔧", "🎨", "🧺", "🪟", "🧱", "🌟"];

// Two tags for the town, then five generic ones starting at a different spot
// in the pool each variant.
function hashtagLine(form, variant) {
  const placeTag = slugifyTag(form.neighborhood);
  const generic = Array.from({ length: 5 }, (_, i) => FB_HASHTAGS[(variant * 5 + i) % FB_HASHTAGS.length]);
  return [...new Set([
    ...(placeTag ? [`#${placeTag}`, `#${placeTag}RealEstate`] : []),
    ...generic,
  ])].join(" ");
}

// ---- Story, Quick and Lifestyle posts ----
// Each opens with a hook and ends with an invitation. `at` is the address
// with its town, `street` without; `town` may be blank. The pools differ in
// length so the hook and the closing don't always arrive as the same pair.
const STORY_HOOKS = [
  ({ street, town }) => `If you've been waiting for the right place${town ? ` in ${town}` : ""}, take a look at ${street}. 🌳`,
  ({ at }) => `Let me show you around ${at}. 🏡`,
  ({ at }) => `Some homes are better walked through than scrolled past. Come see ${at}. 🚪`,
  ({ street, town }) => `There's a new front door to open${town ? ` in ${town}` : ""}: ${street}. 🔑`,
  ({ at }) => `Got a minute? Take a quick walk through ${at} with me. 👋`,
  ({ street, town }) => `Thinking about a move${town ? ` in ${town}` : ""}? Start with ${street}. 🌳`,
];
const STORY_INSIDE = [
  (list) => `Inside, you'll find ${list}.`,
  (list) => `Step inside to ${list}.`,
  (list) => `Head inside for ${list}.`,
];
const STORY_HIGHLIGHT = [
  (h) => `At the heart of it all: the ${h}.`,
  (h) => `The part I'd show you first? The ${h}.`,
  (h) => `Be sure to see the ${h}.`,
  (h) => `And then there's the ${h}.`,
];
const STORY_CLOSINGS = [
  "Picture yourself here? Send me a message to schedule your tour!",
  "Want to see it in person? Message me and we'll find a time.",
  "Photos only tell part of the story. Reach out and come walk through it!",
  "Send me a message with any questions, or to set up a tour!",
  "If this one caught your eye, message me and let's go see it.",
];

const QUICK_HOOKS = [
  ({ street, town }) => `Just listed${town ? ` in ${town}` : ""}: ${street}. 🏡`,
  ({ street, town }) => `New${town ? ` in ${town}` : " on the market"}: ${street}. 🔑`,
  ({ at }) => `Now on the market: ${at}. 📣`,
  ({ at }) => `Here's the quick tour of ${at}. 👇`,
  ({ at }) => `Save this one: ${at}. 📌`,
  ({ at }) => `For sale: ${at}. 🏠`,
];
const QUICK_SUMMARY = [
  "is packed with the spaces people actually use",
  "has plenty to see",
  "is ready for you to tour",
];
const QUICK_CLOSINGS = [
  "Homes like this don't come around often. Reach out today to set up a tour. 📲",
  "Want a closer look? Message me to book a showing. 📲",
  "Questions? Ready to see it? Send me a message. 📲",
  "Tours are booking now. Message me for a time. 📲",
  "Like what you see? Let's set up a showing. 📲",
];

const LIFESTYLE_WELCOMES = [
  ({ at }) => `Welcome to ${at}. ✨`,
  ({ at }) => `That's ${at}. ✨`,
  ({ at }) => `It's all here at ${at}. ✨`,
];
// For a listing with nothing below to picture.
const LIFESTYLE_HOOKS = [
  ({ at }) => `Imagine coming home to ${at}. ✨`,
  ({ at }) => `Picture your next chapter at ${at}. ✨`,
  ({ at }) => `Imagine your key in the door at ${at}. ✨`,
];
const LIFESTYLE_CLOSINGS = [
  ({ street }) => `Come see ${street} in person. DM or call to schedule a tour!`,
  () => "Come spend a few minutes here and see how it feels. Message me for a tour!",
  ({ street }) => `Want to picture it for real? Message me to tour ${street}.`,
  () => "Send me a message and I'll show you around!",
  () => "Come take it all in. DM or call to set up a visit!",
];

// Moments the lifestyle opener can describe, each used only when the agent's
// own words mention the thing it's about.
const SCENES = [
  { match: /\bfireplace\b/i, text: "winding down by the fireplace" },
  { match: /\bkitchen\b.*\bisland\b|\bisland\b.*\bkitchen\b/i, text: "gathering around the kitchen island" },
  { match: /\bdeck\b/i, text: "having your morning coffee on the deck" },
  { match: /\bpatio\b/i, text: "spending an evening out on the patio" },
  { match: /\bporch\b/i, text: "relaxing on the porch" },
  { match: /\bbalcony\b/i, text: "stepping out onto the balcony" },
  { match: /\bfire ?pit\b/i, text: "sitting around the fire pit" },
  { match: /\bpool\b(?!\s*(?:table|house))/i, text: "spending an afternoon by the pool" },
  { match: /\bsoaking tub\b/i, text: "sinking into the soaking tub at the end of the day" },
];
// "Room for a pool" isn't a pool, and nobody winds down by a sealed fireplace.
const NOT_THERE = /\b(?:no|not|without|non[- ]?working|decorative|sealed|room for|space for|potential|possible|future|ready for|near|nearby|close to)\b/i;

function scenesFor(lines) {
  const real = lines.filter((line) => line && !NOT_THERE.test(line));
  return SCENES.filter(({ match }) => real.some((line) => match.test(line))).map(({ text }) => text);
}

// Agents type features as labels ("Deck overlooking the backyard"), which
// need an article inside a sentence. Only added when the thing being named is
// a word known to be singular, so "hardwood floors" and "vinyl siding" (and
// anything not recognized) are left as typed.
const SINGULAR = /\b(?:area|attic|backyard|balcony|bar|basement|bathroom|bedroom|deck|den|driveway|fireplace|foyer|garage|garden|gazebo|gym|island|kitchen|laundry room|loft|mudroom|nook|office|pantry|patio|pergola|plan|playroom|pool|porch|room|shed|space|suite|sunroom|workshop|yard)$/i;
function asPhrase(item) {
  const text = lowerFirst(item);
  if (/^(?:a|an|the|no|not|\d\S*|one|two|three|four|five|six|plenty|lots|tons|ample|extra|additional)\s/i.test(text)) return text;
  const head = text.split(/,|\s(?:with|overlooking|off|in|on|throughout|for|that|featuring|leading|and|plus|w\/|from|at|to|near)\s/i)[0].trim();
  // "Open-concept living and dining area" names its noun after the "and".
  const named = SINGULAR.test(head) || /^[\w' -]+\b(?:living|kitchen|family) (?:and|&) [\w-]+ (?:area|room|space)\b/i.test(text);
  if (!named) return text;
  return `${/^(?:[aeio]|u(?!ni|se|ti))/i.test(text) && !/^one\b/i.test(text) ? "an" : "a"} ${text}`;
}

function countOf(value, noun) {
  if (/^studio$/i.test(value)) return "studio";
  return `${value} ${noun}${value === "1" ? "" : "s"}`;
}

// The address with and without its town, so a post can say "in Warminster"
// once whether or not the agent typed the town into the address too.
function placeParts(form) {
  const town = form.neighborhood;
  const segments = form.address.split(",");
  const townAt = segments.findIndex((part, i) => i > 0 && addressNamesPlace(part, town));
  if (townAt > 0) {
    const street = segments.slice(0, townAt).join(",").trim();
    return { street, town, at: `${street} in ${town}` };
  }
  if (!town || addressNamesPlace(form.address, town)) return { street: form.address, town: "", at: form.address };
  return { street: form.address, town, at: `${form.address} in ${town}` };
}

const bullet = (text) => `• ${capFirst(text)}`;

// The facts every style lists somewhere, in the words the agent typed.
function extraFacts(form) {
  return [
    form.lotSize && formatLotSize(form.lotSize),
    form.yearBuilt && `Built in ${form.yearBuilt}`,
    form.updates && `Recent updates: ${form.updates}`,
    form.amenities && `Community amenities: ${form.amenities}`,
    form.nearby && `Close to ${lowerFirst(form.nearby)}`,
    form.schoolDistrict,
    form.conditionNote && `Good to know: ${lowerFirst(form.conditionNote)}`,
  ].filter(Boolean);
}

function buildStoryPost(form, variant) {
  const place = placeParts(form);
  const features = parseLines(form.features);
  const exterior = parseLines(form.exteriorFeatures);
  // The first few features read as a walk through the home; the rest go in
  // the list below, so a long list doesn't become one endless sentence.
  const walk = [];
  if (features.length) walk.push(fbPick(STORY_INSIDE, variant, 1)(joinList(features.slice(0, 3).map(asPhrase))));
  if (form.highlight) walk.push(fbPick(STORY_HIGHLIGHT, variant, 1)(lowerFirst(stripLeadingArticle(form.highlight))));

  const size = [form.beds && countOf(form.beds, "bedroom"), form.baths && countOf(form.baths, "bathroom")].filter(Boolean).join(" & ");
  const bullets = [
    size,
    form.primarySuite && `A primary suite with ${lowerFirst(form.primarySuite)}`,
    ...features.slice(3),
    form.parking,
    ...extraFacts(form),
  ].filter(Boolean).map(bullet);
  const label = `Here's what ${walk.length ? "else " : ""}you'll find${form.sqft ? ` across ${form.sqft} sq ft` : ""}:`;

  return [
    fbPick(STORY_HOOKS, variant, 1)(place),
    walk.join(" "),
    bullets.length ? [label, ...bullets].join("\n") : form.sqft && `${form.sqft} sq ft in all.`,
    exterior.length && `Outside, you have ${joinList(exterior.map(asPhrase))}.`,
    [`📍 ${place.town ? `${place.street}, ${place.town}` : place.street}`, form.price && `💰 Offered at ${form.price}`].filter(Boolean).join("\n"),
    form.cta || fbPick(STORY_CLOSINGS, variant, 1),
  ];
}

function buildQuickPost(form, variant) {
  const noun = PROPERTY_NOUNS[form.propertyType] || PROPERTY_NOUNS.home;
  const size = [
    form.beds && (/^studio$/i.test(form.beds) ? "studio" : `${form.beds}-bedroom`),
    form.baths && `${form.baths}-bathroom`,
  ].filter(Boolean).join(", ");
  const summary = fbPick(QUICK_SUMMARY, variant, 1);
  const inside = [
    ...(form.highlight ? [form.highlight] : []),
    ...parseLines(form.features),
    form.primarySuite && `Primary suite with ${lowerFirst(form.primarySuite)}`,
  ].filter(Boolean);
  const outside = [...parseLines(form.exteriorFeatures), form.parking && stripLeadingArticle(form.parking)].filter(Boolean);
  const outsideLabel = !form.parking ? "Outside:" : outside.length > 1 ? "Outside & parking:" : "Parking:";
  const extras = extraFacts(form);

  return [
    fbPick(QUICK_HOOKS, variant, 1)(placeParts(form)),
    (size || form.sqft) && `This ${size ? `${size} ` : ""}${noun} ${form.sqft ? `spans ${form.sqft} sq ft and ` : ""}${summary}.`,
    inside.length && ["Inside highlights:", ...inside.map(bullet)].join("\n"),
    outside.length && [outsideLabel, ...outside.map(bullet)].join("\n"),
    extras.length && ["Also worth knowing:", ...extras.map((x) => bullet(x.replace(/^Good to know: /, "")))].join("\n"),
    [form.price && `Offered at ${form.price}.`, form.cta || fbPick(QUICK_CLOSINGS, variant, 1)].filter(Boolean).join(" "),
  ];
}

function buildLifestylePost(form, variant) {
  const place = placeParts(form);
  const noun = PROPERTY_NOUNS[form.propertyType] || PROPERTY_NOUNS.home;
  const features = parseLines(form.features);
  const exterior = parseLines(form.exteriorFeatures);
  const scenes = scenesFor([form.highlight, form.primarySuite, ...features, ...exterior]);
  const first = scenes[variant % scenes.length];
  const second = scenes[(variant + 1) % scenes.length];
  const hook = scenes.length
    ? `Imagine ${first}${second !== first ? `, or ${second}` : ""}. ${fbPick(LIFESTYLE_WELCOMES, variant, 1)(place)}`
    : fbPick(LIFESTYLE_HOOKS, variant, 1)(place);

  const size = joinList([
    form.beds && countOf(form.beds, "bedroom"),
    form.baths && countOf(form.baths, "bathroom"),
    form.sqft && `${form.sqft} sq ft`,
  ].filter(Boolean));
  // Only a home with the bedrooms to back it up gets "room to spread out".
  const pitch = Number(form.beds) >= 3 ? "gives you room to spread out" : "has a lot to offer";

  const isLower = (line) => /\b(?:basement|lower level)\b/i.test(line);
  const row = (label, items) => items.length > 0 && `• ${label}: ${capFirst(joinList(items.map((x, i) => (i ? lowerFirst(x) : x))))}.`;
  const rows = [
    row("Inside", [form.highlight, ...features.filter((x) => !isLower(x))].filter(Boolean)),
    row("Primary suite", [stripLeadingArticle(form.primarySuite)].filter(Boolean)),
    row("Lower level", features.filter(isLower)),
    row("Exterior", exterior),
    row("Parking", [stripLeadingArticle(form.parking)].filter(Boolean)),
    row("Lot", [form.lotSize && formatLotSize(form.lotSize)].filter(Boolean)),
    row("Year built", [form.yearBuilt].filter(Boolean)),
    row("Recent updates", [form.updates].filter(Boolean)),
    row("Community", [form.amenities].filter(Boolean)),
    row("Nearby", [form.nearby].filter(Boolean)),
    row("Schools", [form.schoolDistrict].filter(Boolean)),
    row("Good to know", [form.conditionNote].filter(Boolean)),
  ].filter(Boolean);

  return [
    hook,
    [size ? `With ${size}, this ${noun} ${pitch}${rows.length ? ":" : "."}` : "", ...rows].filter(Boolean).join("\n"),
    [form.price && `Offered at ${form.price}.`, form.cta || fbPick(LIFESTYLE_CLOSINGS, variant, 1)(place)].filter(Boolean).join(" "),
  ];
}

const FB_BUILDERS = { story: buildStoryPost, quick: buildQuickPost, lifestyle: buildLifestylePost };

export function buildFacebookPost(rawForm, variant) {
  const build = FB_BUILDERS[rawForm.fbStyle];
  if (!build) return buildEmojiPost(rawForm, variant);
  const form = tidyForm(rawForm);
  if (!form.address) return "";
  return [...build(form, variant), hashtagLine(form, variant)].filter(Boolean).join("\n\n");
}

function buildEmojiPost(rawForm, variant) {
  const form = tidyForm(rawForm);
  if (!form.address) return "";
  const tone = TONES.includes(form.tone) ? form.tone : "warm";
  const place = addressNamesPlace(form.address, form.neighborhood) ? "" : form.neighborhood;

  const lines = [fbPick(FB_HEADERS, variant, 1)(form.address), ""];

  const intro = fbPick(FB_INTROS[tone], variant, 1)(form, place);
  lines.push(form.schoolDistrict ? `${intro.replace(/[!.]\s*$/, "")}, located within the ${form.schoolDistrict}! 🌳` : `${intro} 🌳`);
  const footer = [];
  if (form.neighborhood) footer.push(`📍 ${form.neighborhood}`);
  if (form.schoolDistrict) footer.push(`🏫 ${form.schoolDistrict}`);
  if (form.lotSize) footer.push(`🏡 ${formatLotSize(form.lotSize)}`);
  else if (form.sqft) footer.push(`🏡 ${form.sqft} sq ft`);
  if (form.price) footer.push(`💰 Offered at ${form.price}`);

  const bullets = [];
  if (form.highlight) bullets.push(`✨ ${capFirst(form.highlight)}`);
  if (form.lotSize) bullets.push(`🌿 ${formatLotSize(form.lotSize)}`);
  if (form.beds) bullets.push(`🛏️ ${form.beds} bedroom${form.beds === "1" ? "" : "s"}`);
  if (form.baths) bullets.push(`🛁 ${form.baths} bathroom${form.baths === "1" ? "" : "s"}`);
  parseLines(form.features).forEach((line, i) => bullets.push(`${FB_BULLET_EMOJIS[(variant + i) % FB_BULLET_EMOJIS.length]} ${line}`));
  if (form.primarySuite) bullets.push(`🛌 Primary suite with ${lowerFirst(form.primarySuite)}`);
  parseLines(form.exteriorFeatures).forEach((line) => bullets.push(`🌅 ${line}`));
  if (form.parking) bullets.push(`🚗 ${capFirst(form.parking)}`);
  if (form.amenities) bullets.push(`🏊 ${capFirst(form.amenities)}`);
  if (form.updates) bullets.push(`🔧 Recent updates: ${form.updates}`);
  if (form.conditionNote) bullets.push(`ℹ️ ${capFirst(form.conditionNote)}`);

  // One variant in three leads with the location/price facts and puts the
  // closer after the highlights; the rest keep highlights first.
  const factsFirst = variant % 3 === 1 && footer.length > 0;
  if (factsFirst) lines.push("", ...footer);
  // No "* " in front: Facebook doesn't render markdown, so it showed as a
  // literal asterisk. The emoji is the bullet.
  lines.push("", fbPick(FB_HIGHLIGHT_LABELS, variant, 3, 1), "", ...bullets);
  lines.push("", `🌳 ${fbPick(FB_CLOSERS[tone], variant, 3, 1)}`, "");
  if (!factsFirst && footer.length) lines.push(...footer, "");

  lines.push(`📲 ${form.cta || pick(CLOSINGS[tone], variant)}`, "");

  lines.push(hashtagLine(form, variant));

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
