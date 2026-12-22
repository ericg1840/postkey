// Wording for the Angled design's corner panel, kept apart from the drawing
// (src/angledLayout.mjs) so it can be tested without a canvas.
import { formatTimeRange } from "./openHouse.mjs";

// The corner's line when there's no date to show and the agent hasn't
// written one.
export function defaultCornerMessage(template) {
  if (template === "sold" || template === "under_contract") return "Thinking of selling? Let's talk.";
  if (template === "open_house") return "Come take a look";
  if (template === "coming_soon") return "Ask me for details";
  return "Schedule your tour";
}

// "2027-01-09" -> "JAN 9", built from the parts so no timezone can shift it.
function shortDate(dateKey) {
  const [y, m, d] = String(dateKey || "").split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

/** What the corner says: the date that matters for this post, or a message. */
export function cornerPanelText(form) {
  if (form.template === "open_house" && shortDate(form.openHouseDate)) {
    return { title: shortDate(form.openHouseDate), detail: formatTimeRange(form.openHouseStart, form.openHouseEnd), fromListingDate: false };
  }
  if (form.template === "coming_soon" && shortDate(form.listingDate)) {
    return { title: shortDate(form.listingDate), detail: "Available", fromListingDate: true };
  }
  return { title: form.cornerMessage.trim() || defaultCornerMessage(form.template), detail: "", fromListingDate: false };
}
