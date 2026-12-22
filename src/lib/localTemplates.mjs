// Ready-made posts for the Local tool, one per non-listing idea in the
// Planner's library (postIdeas.mjs) and keyed by that idea's title — so
// "Create this post" in the Planner opens the matching one, filled in.
//
// `style` is a layout from LOCAL_STYLE_LABELS; `template` (card layout only)
// is a topic from CommunityTool's TEMPLATES, which supplies the headline.
// Everything in `fields` is a form value the agent then edits. Anything only
// the agent can know — a price, a business, a date — is an obvious blank
// ("Your Town", "$000,000") rather than a believable invention, so an unedited
// post can't pass for a real claim.
export const LOCAL_STARTERS = {
  // ---- Buyer education ----
  "First-time homebuyer tips": {
    style: "tips",
    fields: { subject: "First-Time Buyer Tips", listItems: "Get preapproved before you tour\nKnow your monthly comfort number\nWrite down your must-haves\nBudget for closing costs\nPlan on an inspection" },
  },
  "Steps to purchasing a home": {
    style: "steps",
    fields: { subject: "5 Steps to Buying a Home", listItems: "Get preapproved\nTour homes you love\nMake an offer\nInspection and appraisal\nClose and get your keys" },
  },
  "Mortgage preapproval explained": {
    style: "qa",
    fields: { question: "What does a mortgage preapproval actually do?", answer: "A lender reviews your income, credit and debts, then tells you how much you may be able to borrow. It also shows sellers you're ready." },
  },
  "Common homebuyer mistakes": {
    style: "tips",
    fields: { subject: "Homebuyer Mistakes to Avoid", listItems: "Touring before getting preapproved\nForgetting about closing costs\nOpening new credit before closing\nSpending your whole savings\nRushing past the inspection" },
  },
  "How much money you need to buy a home": {
    style: "checklist",
    fields: { subject: "What to Budget for When You Buy", listItems: "Down payment\nClosing costs\nInspection and appraisal\nMoving costs\nA cushion for repairs" },
  },
  "What happens during a home inspection": {
    style: "steps",
    fields: { subject: "What Happens at a Home Inspection", listItems: "The home is checked, roof to foundation\nMajor systems are tested\nYou get a written report\nWe go over the findings\nYou decide what to ask for" },
  },
  "Renting vs. buying": {
    style: "poll",
    fields: { pollHeadline: "Renting or Buying: Where Are You?", optionA: "Renting for Now", optionB: "Ready to Buy" },
  },
  "Understanding closing costs": {
    style: "qa",
    fields: { question: "What are closing costs?", answer: "The fees to finalize your purchase, like lender fees, title work and prepaid taxes and insurance. Your lender will give you an estimate early on." },
  },
  "Homebuyer checklists": {
    style: "checklist",
    fields: { subject: "Your Homebuyer Checklist", listItems: "Check your credit\nSet a budget\nGet preapproved\nList your must-haves\nStart touring" },
  },
  "Real estate myths vs. facts": {
    style: "myth",
    fields: { subject: "Myth vs. Fact", mythLabel: "Myth", mythText: "You need 20% down to buy a home.", factLabel: "Fact", factText: "Many loan programs accept less. A lender can tell you what you qualify for." },
  },

  // ---- Seller education ----
  "How much is your home worth?": {
    style: "qa",
    fields: { question: "How much is my home worth?", answer: "It comes down to recent nearby sales, condition and timing. Message me and I'll run the numbers for your address." },
  },
  "Best time to sell your home": {
    style: "qa",
    fields: { question: "When is the best time to sell?", answer: "The best time is when your home is ready and the timing fits your plans. Let's look at what's happening in our market right now." },
  },
  "Home improvements that add value": {
    style: "tips",
    fields: { subject: "Updates Worth Making Before You Sell", listItems: "Fresh neutral paint\nUpdated light fixtures\nNew cabinet hardware\nRefinished floors\nTidy landscaping" },
  },
  "Preparing your home for listing photos": {
    style: "checklist",
    fields: { subject: "Get Your Home Photo-Ready", listItems: "Clear the counters\nOpen every blind\nTurn on all the lights\nPut away personal photos\nMove cars off the driveway" },
  },
  "What not to do when selling": {
    style: "tips",
    fields: { subject: "What Not to Do When Selling", listItems: "Don't overprice from the start\nDon't skip the small repairs\nDon't settle for dark photos\nDon't hover during showings\nDon't hide known issues" },
  },
  "Home staging tips": {
    style: "tips",
    fields: { subject: "Simple Staging Tips", listItems: "Declutter every surface\nPull furniture off the walls\nLet in natural light\nAdd fresh towels and greenery\nGive each room one clear purpose" },
  },
  "How to increase curb appeal": {
    style: "checklist",
    fields: { subject: "Boost Your Curb Appeal", listItems: "Paint the front door\nAdd fresh mulch\nPower wash the walkway\nUpdate the house numbers\nPlace a planter by the entry" },
  },
  "Why your home isn't selling": {
    style: "myth",
    fields: { subject: "Why Isn't It Selling?", mythLabel: "Myth", mythText: "It's just a slow market.", factLabel: "Fact", factText: "Price, photos and presentation are the first things to look at, and you can change all three." },
  },
  "Understanding home equity": {
    style: "qa",
    fields: { question: "What is home equity?", answer: "It's what your home is worth minus what you still owe on it. It can grow as you pay down your loan or as values rise." },
  },
  "Monthly real estate market updates": {
    style: "stats",
    fields: { subject: "This Month in Your Town", bigNumber: "$000,000", listItems: "00 days on market\n00 new listings\n00 homes sold" },
  },

  // ---- Local community ----
  "Local restaurant spotlights": {
    style: "card", template: "spotlight",
    fields: { subject: "Restaurant Name", body: "Tell people what to order, where to sit and why you keep going back." },
  },
  "Upcoming community events": {
    style: "schedule",
    fields: { subject: "Coming Up in Your Town", listItems: "Sat 1 - Event name, location\nSun 2 - Event name, location\nFri 7 - Event name, location\nSat 8 - Event name, location" },
  },
  "Neighborhood tours": {
    style: "card", template: "neighborhood",
    fields: { subject: "Neighborhood Name", body: "Share the coffee stop, the walking route and the spot you always point out on a tour." },
  },
  "Local small business spotlights": {
    style: "card", template: "spotlight",
    fields: { word1: "Shop", script: "Local!", subject: "Business Name", body: "Tell people what this shop does best and give the owner a shout-out." },
  },
  "Things to do this weekend": {
    style: "schedule",
    fields: { subject: "This Weekend in Your Town", listItems: "Fri - Live music, location\nSat - Farmers market, location\nSun - Brunch or a trail walk, location" },
  },
  "Local parks and playgrounds": {
    style: "card", template: "park",
    fields: { subject: "Park Name", body: "Share your favorite trail, the best time to go and where to park." },
  },
  "New businesses opening": {
    style: "card", template: "new_business",
    fields: { subject: "Business Name", body: "Say what just opened, where to find it and what you're trying first." },
  },
  "Town comparisons": {
    style: "poll",
    fields: { pollHeadline: "Where Are You Spending Saturday?", optionA: "Downtown A", optionB: "Downtown B" },
  },
  "Local holiday events": {
    style: "schedule",
    fields: { subject: "Holiday Events Near Us", listItems: "Fri 1 - Tree lighting, location\nSat 2 - Craft market, location\nSun 3 - Holiday concert, location" },
  },
  "Cost of living in different towns": {
    style: "stats",
    fields: { subject: "Cost of Living in Your Town", bigNumber: "$0,000", listItems: "Typical rent: $0,000\nTypical utilities: $000\nProperty tax rate: 0.0%" },
  },

  // ---- Personal & fun ----
  "A day in the life of a realtor": {
    style: "schedule",
    fields: { subject: "A Day in the Life", listItems: "8 AM - Coffee and new listings\n10 AM - Showings across town\n1 PM - Lunch in the car\n3 PM - Inspection walkthrough\n7 PM - Writing an offer" },
  },
  "Realtor expectations vs. reality": {
    style: "myth",
    fields: { subject: "Life as a Realtor", mythLabel: "Expectation", mythText: "Touring beautiful homes all day.", factLabel: "Reality", factText: "Eating lunch in the car between showings, with a trunk full of open house signs." },
  },
  "Funny things buyers say": {
    style: "quote",
    fields: { quoteEyebrow: "Overheard at a Showing", quoteText: "I love everything about it. Can we just move it closer to the coffee shop?" },
  },
  "Client testimonials": { style: "testimonial", fields: { quote: "Paste your client's review here.", clientName: "Client Name" } },
  "Meet your realtor": {
    style: "card", template: "meet_agent",
    fields: { subject: "Hi, I'm Your Name", body: "Share how you got into real estate, what you love about it and one thing people don't expect." },
  },
  "Behind the scenes of a closing": {
    style: "card", template: "behind_scenes",
    fields: { subject: "Closing Day", body: "Final walkthrough, a stack of signatures, then the best part: handing over the keys." },
  },
  "This or that: dream kitchen edition": {
    style: "poll",
    fields: { pollHeadline: "This or That: Dream Kitchen", optionA: "Big Island", optionB: "Walk-In Pantry" },
  },
  "Guess the listing price": {
    style: "card", template: "guess_price",
    fields: { subject: "0 Bed, 0 Bath in Your Town", body: "Drop your best guess in the comments. I'll share the answer tomorrow!" },
  },
  "Ask a realtor Q&A": {
    style: "qa",
    fields: { question: "What do you want to know about real estate?", answer: "Ask me anything! Drop your question in the comments and I'll answer every one." },
  },
  "Client home purchase anniversaries": {
    style: "card", template: "anniversary",
    fields: { subject: "0 Years in Their Home", body: "Congratulate your clients and share a favorite memory from their home search." },
  },
};

const STARTERS_BY_TITLE = new Map(Object.entries(LOCAL_STARTERS).map(([title, s]) => [title.toLowerCase(), s]));

export function starterFor(title) {
  return STARTERS_BY_TITLE.get(String(title || "").trim().toLowerCase()) || null;
}

// What each list- or question-based layout shows the first time it's opened,
// so its preview looks like that kind of post rather than a leftover example.
export const STYLE_EXAMPLES = {
  stats: { subject: "This Month in Your Market", bigNumber: "$450,000", listItems: "32 Days on Market\n145 New Listings\n3.2 Months of Inventory" },
  steps: LOCAL_STARTERS["Steps to purchasing a home"].fields,
  schedule: LOCAL_STARTERS["Things to do this weekend"].fields,
  myth: LOCAL_STARTERS["Real estate myths vs. facts"].fields,
};

const EXAMPLE_FIELDS = [...Object.values(STYLE_EXAMPLES), ...Object.values(LOCAL_STARTERS).map((s) => s.fields)];

// The form with `style`'s example filled in, if the fields that example covers
// still hold example text (`extra` lists the tool's own defaults). Once any of
// them has been edited, the form comes back unchanged.
export function withStyleExample(form, style, extra = []) {
  const example = STYLE_EXAMPLES[style];
  if (!example) return form;
  const known = [...EXAMPLE_FIELDS, ...extra];
  const untouched = Object.keys(example).every((key) => known.some((fields) => fields[key] === form[key]));
  return untouched ? { ...form, ...example } : form;
}

// Whether a field still holds text from one of the examples above.
export function isExampleText(key, value) {
  return EXAMPLE_FIELDS.some((fields) => fields[key] === value);
}

// "Sat 10am - Farmers market" -> { when: "Sat 10am", what: "Farmers market" }.
// A line with no dash is all "what".
export function parseScheduleLine(line) {
  const m = /^(.{1,16}?)\s+[-–—]\s+(.+)$/.exec(line.trim());
  return m ? { when: m[1].trim(), what: m[2].trim() } : { when: "", what: line.trim() };
}
