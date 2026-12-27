// Content Day: turns a month of planned posts into one photo shot list and a
// queue of posts to make, so an agent can do the whole month in one sitting.
// Pure helpers, kept out of src/ContentDay.jsx so they can be tested.

// Shots are grouped by where the agent has to be, because that's what makes
// one outing cover several posts.
export const SHOT_PLACES = [
  { key: "property", label: "At a property" },
  { key: "town", label: "Around town" },
  { key: "you", label: "You and your desk" },
];

const property = (...shots) => shots.map((text) => ({ place: "property", text }));
const town = (...shots) => shots.map((text) => ({ place: "town", text }));
const you = (...shots) => shots.map((text) => ({ place: "you", text }));

// First match wins, so specific phrases sit above general ones. These cover
// every idea in lib/postIdeas.mjs (a test holds them to it) and the wording
// agents tend to use in their own titles.
const RULES = [
  // Property marketing
  [/before.and.after/i, property("The room before, from one corner", "The same room after, from the same corner")],
  [/what \$[\d,]+ buys/i, property("The front of a home at that price", "Its best room")],
  [/follow-up:|open house/i, property("Front of the home, with your sign if it's up", "The entry or the most welcoming room")],
  [/price (reduction|improvement|drop|change)|new price/i, property("The home's best feature, not the photo you led with last time")],
  [/just sold|under contract|pending/i, property("Front of the home with the sign", "You with your clients, if they're happy to be posted")],
  [/luxury/i, property("Front of the home", "One wide shot of the main living space", "A close-up of a standout finish")],
  [/just listed|coming soon|property of the week|new listing/i, property("Front of the home, in good daylight", "Kitchen or main living space", "One detail that makes it memorable")],

  // Personal & fun
  [/guess the listing price/i, property("The home's most surprising room")],
  [/this or that/i, property("Two kitchens or rooms to compare, shot from the same angle")],
  [/closing of|behind the scenes/i, you("Keys, paperwork or the closing table, with no personal details showing")],
  [/testimonial|review|client win/i, you("You with the client, if they're happy to be posted")],
  [/anniversar/i, property("The client's front door, or a photo from their closing day, with their okay")],
  [/day in the life/i, you("Your morning start: coffee, car or calendar", "You between appointments")],
  [/expectations|funny things/i, you("You making a face that fits the joke")],
  [/meet your realtor|q&a|ask (a|your) realtor/i, you("You looking at the camera, waist up, with space beside you for text")],

  // Buyer education
  [/inspection/i, property("A close-up an inspector would check: panel, furnace or roofline")],
  [/closing costs|preapproval|how much money|mortgage/i, you("A calculator, notebook and pen on a clean desk")],
  [/checklist|steps to|mistakes/i, you("You with a notebook or clipboard")],
  [/first-time|homebuyer tips|renting/i, property("Keys in a front door")],
  [/myths/i, you("You mid-explanation, talking with your hands")],

  // Seller education
  [/curb appeal/i, property("A tidy walkway, planter or front door")],
  [/staging|listing photos/i, property("A staged room, wide", "One styled detail, like a table or shelf")],
  [/improvements|add value/i, property("An updated kitchen, bath or floor")],
  [/what not to do|isn't selling/i, property("A cluttered or dark corner, with nothing personal showing")],
  [/home worth|best time to sell/i, property("An attractive home from the street")],
  [/equity|market (update|stat|report)|real estate market/i, you("You at your laptop, from the side")],

  // Local community
  [/restaurant|coffee|cafe|bakery/i, town("The storefront or sign", "One dish or drink, close up in window light")],
  [/small business|new business|business spotlight/i, town("The storefront or sign", "The owner at work, with their okay")],
  [/park|playground/i, town("A wide shot of the park", "The entrance sign or a favorite spot")],
  [/event|things to do|weekend/i, town("The venue, banner or main street")],
  [/neighborhood|tour/i, town("A street sign or landmark", "A tree-lined street, wide")],
  [/town comparison|cost of living|different towns/i, town("Main street or a landmark in each town")],
];

const FALLBACK = {
  listing: property("Front of the home, in good daylight", "Kitchen or main living space"),
  buyer: you("You with a notebook or laptop"),
  seller: property("A bright, tidy room"),
  community: town("A recognizable local spot"),
  holiday: you("You, your front door or your office dressed for the holiday"),
  promo: you("You looking at the camera, with space beside you for text"),
  bts: you("A candid of you at work"),
};

const ruleFor = (title) => RULES.find(([pattern]) => pattern.test(title));

export function hasSpecificShots(title) {
  return !!ruleFor(title);
}

// The photos worth taking for one planned post: [{ place, text }].
export function shotsFor({ title, category }) {
  return ruleFor(String(title || ""))?.[1] || FALLBACK[category] || FALLBACK.community;
}

// The posts a Content Day covers: confirmed, still ahead, and not already
// published. Suggestions stay out until the agent keeps them, so nobody
// photographs for a post they're about to dismiss.
export function contentDayPosts(posts, todayKey) {
  return posts
    .filter((p) => p.status === "confirmed" && !p.posted && p.date >= todayKey)
    .sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
}

// Ticks are stored under the post's id and the shot's wording, so a post
// renamed to something else starts with fresh boxes for its new shots.
export const shotKey = (post, shot) => `shot:${post.id}:${shot.text}`;
export const madeKey = (post) => `made:${post.id}`;

// [{ key, label, items: [{ post, shots: [{ key, text }] }] }], leaving out
// places nothing needs.
export function buildShotList(posts) {
  return SHOT_PLACES.map((place) => ({
    ...place,
    items: posts
      .map((post) => ({
        post,
        shots: shotsFor(post)
          .filter((s) => s.place === place.key)
          .map((s) => ({ key: shotKey(post, s), text: s.text })),
      }))
      .filter((item) => item.shots.length > 0),
  })).filter((place) => place.items.length > 0);
}

// Plain text for pasting into Notes or sending to a photographer.
export function shotListText(shotList, heading) {
  const places = shotList.map((place) => [
    place.label.toUpperCase(),
    ...place.items.flatMap(({ post, shots }) => [post.title, ...shots.map((s) => `- ${s.text}`)]),
  ].join("\n"));
  return [heading, ...places].join("\n\n");
}
