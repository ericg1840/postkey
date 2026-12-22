// What goes in a listing carousel and in what order, kept apart from the
// drawing (src/listingSlides.mjs) so it can be tested without a canvas.

// Instagram takes 20, but 10 is the most that posts everywhere.
export const MAX_SLIDES = 10;

// Designs whose cover shows photos 2 and 3 small, so the carousel gives each
// of them a full slide. Angled only has room for photo 2.
const COVER_PHOTO_SLOTS = { editorial: [1, 2], collage: [1, 2], modern: [1, 2], angled: [1] };

// The numbers on the details slide. Blank fields are left out.
export function detailStats(form) {
  return [
    { value: form.beds, label: "BEDS" },
    { value: form.baths, label: "BATHS" },
    { value: form.sqft, label: "SQ FT" },
  ].map((s) => ({ ...s, value: String(s.value || "").trim() })).filter((s) => s.value);
}

function sizeLine(price, beds, baths) {
  return [price, beds && `${beds} bd`, baths && `${baths} ba`].filter(Boolean).join("  ·  ");
}

// Roundup shows three listings, so each photo's slide names its own.
function roundupSlides(form, hasPhoto) {
  return ["", "2", "3"]
    .map((n, slot) => ({
      type: "photo",
      slot,
      caption: form[`address${n}`] || "",
      detail: sizeLine(form[`price${n}`], form[`beds${n}`], form[`baths${n}`]),
    }))
    .filter((s) => hasPhoto[s.slot]);
}

/**
 * The slides, in order: the chosen design as the cover, a full slide per
 * photo, the listing's details, then how to reach the agent.
 *
 * @param hasPhoto  whether each of the three design photo slots is filled
 * @param extras    photos added just for the carousel: [{ id, caption }]
 */
export function carouselSlides(form, hasPhoto, extras) {
  const isRoundup = form.layout === "roundup";
  const slotSlides = isRoundup
    ? roundupSlides(form, hasPhoto)
    : (COVER_PHOTO_SLOTS[form.layout] || []).filter((slot) => hasPhoto[slot]).map((slot) => ({ type: "photo", slot, caption: "", detail: "" }));
  // One details slide can't describe three listings.
  const hasDetails = !isRoundup && (detailStats(form).length > 0 || !!form.price || !!form.address);
  const end = [...(hasDetails ? [{ type: "details" }] : []), { type: "contact" }];
  const room = MAX_SLIDES - 1 - slotSlides.length - end.length;
  const extraSlides = extras.slice(0, room).map((p) => ({ type: "photo", extraId: p.id, caption: p.caption || "", detail: "" }));
  return [{ type: "cover" }, ...slotSlides, ...extraSlides, ...end];
}

// How many more photos fit. Never negative: switching design can take slots
// away from photos that were already added.
export function extraPhotosLeft(form, hasPhoto, extras) {
  const used = carouselSlides(form, hasPhoto, []).length;
  return Math.max(0, MAX_SLIDES - used - extras.length);
}

export function slideName(slide) {
  if (slide.type === "cover") return "Cover";
  if (slide.type === "details") return "Details";
  if (slide.type === "contact") return "Contact";
  return slide.caption || "Photo";
}

// The contact slide's line when the agent hasn't written one.
export function defaultClosingLine(template) {
  if (template === "sold" || template === "under_contract") return "Thinking of making a move? Let's talk.";
  if (template === "open_house") return "Questions before the open house? Message me.";
  if (template === "coming_soon") return "Want the details first? Message me.";
  return "Want to see it in person? Message me.";
}
