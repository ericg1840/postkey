// The Planner's built-in library of post ideas. Shared by the auto-fill
// endpoint (functions/api/content/autofill.mjs) and the Planner's idea picker
// (src/ContentCalendar.jsx), so both always offer the same list.

// Every category a planner post, saved idea or recurring topic can have.
export const PLAN_CATEGORY_KEYS = ["listing", "buyer", "seller", "community", "holiday", "promo", "bts"];

// `category` is the planner category an idea from that group is filed under.
export const IDEA_GROUPS = [
  {
    category: "listing",
    label: "Property marketing",
    ideas: [
      "Just listed",
      "Just sold",
      "Coming soon",
      "Under contract",
      "Open house announcements",
      "Price reductions",
      "Luxury home tours",
      "Property of the week",
      "Before-and-after home staging",
      "What $500,000 buys you in different towns",
    ],
  },
  {
    category: "buyer",
    label: "Buyer education",
    ideas: [
      "First-time homebuyer tips",
      "Steps to purchasing a home",
      "Mortgage preapproval explained",
      "Common homebuyer mistakes",
      "How much money you need to buy a home",
      "What happens during a home inspection",
      "Renting vs. buying",
      "Understanding closing costs",
      "Homebuyer checklists",
      "Real estate myths vs. facts",
    ],
  },
  {
    category: "seller",
    label: "Seller education",
    ideas: [
      "How much is your home worth?",
      "Best time to sell your home",
      "Home improvements that add value",
      "Preparing your home for listing photos",
      "What not to do when selling",
      "Home staging tips",
      "How to increase curb appeal",
      "Why your home isn't selling",
      "Understanding home equity",
      "Monthly real estate market updates",
    ],
  },
  {
    category: "community",
    label: "Local community",
    ideas: [
      "Local restaurant spotlights",
      "Upcoming community events",
      "Neighborhood tours",
      "Local small business spotlights",
      "Things to do this weekend",
      "Local parks and playgrounds",
      "New businesses opening",
      "Town comparisons",
      "Local holiday events",
      "Cost of living in different towns",
    ],
  },
  {
    category: "bts",
    label: "Personal & fun",
    ideas: [
      "A day in the life of a realtor",
      "Realtor expectations vs. reality",
      "Funny things buyers say",
      "Client testimonials",
      "Meet your realtor",
      "Behind the scenes of a closing",
      "This or that: dream kitchen edition",
      "Guess the listing price",
      "Ask a realtor Q&A",
      "Client home purchase anniversaries",
    ],
  },
];

const ALL_IDEAS = IDEA_GROUPS.flatMap((g) => g.ideas.map((title) => ({ title, category: g.category })));
const LIBRARY_TITLES = new Set(ALL_IDEAS.map((i) => i.title.toLowerCase()));

// Whether a title is a library prompt nobody has made specific yet — so it
// isn't mistaken for a property's address.
export function isLibraryIdea(title) {
  return LIBRARY_TITLES.has(String(title || "").trim().toLowerCase());
}

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The whole library in random order, dealt one category at a time so a month
// filled from the front of it is a mix, never two of a kind in a row. Titles
// in `recentTitles` (already used around that month) go to the back.
export function shuffledIdeas({ recentTitles = [], random = Math.random } = {}) {
  const recent = new Set(recentTitles.map((t) => t.toLowerCase()));
  const deal = (wanted) => {
    const piles = shuffle(IDEA_GROUPS, random).map((g) => (
      shuffle(g.ideas.filter(wanted), random).map((title) => ({ title, category: g.category }))
    ));
    const out = [];
    for (let i = 0; piles.some((p) => i < p.length); i++) {
      for (const pile of piles) if (pile[i]) out.push(pile[i]);
    }
    return out;
  };
  return [
    ...deal((t) => !recent.has(t.toLowerCase())),
    ...deal((t) => recent.has(t.toLowerCase())),
  ];
}

// One random idea that isn't in `exclude`, from `category` when it has any
// (Promo has none) and otherwise from the whole library.
export function randomIdea({ category, exclude = [], random = Math.random } = {}) {
  const skip = new Set(exclude.map((t) => t.toLowerCase()));
  const inCategory = ALL_IDEAS.filter((i) => i.category === category);
  const pool = (inCategory.length ? inCategory : ALL_IDEAS).filter((i) => !skip.has(i.title.toLowerCase()));
  return pool.length ? pool[Math.floor(random() * pool.length)] : null;
}
