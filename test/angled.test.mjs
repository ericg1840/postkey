import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cornerPanelText, defaultCornerMessage } from "../src/lib/angled.mjs";
import { carouselSlides } from "../src/lib/carousel.mjs";

const form = { template: "sold", cornerMessage: "", listingDate: "", openHouseDate: "", openHouseStart: "", openHouseEnd: "" };

describe("Angled corner panel", () => {
  it("shows the open house date and time", () => {
    const text = cornerPanelText({ ...form, template: "open_house", openHouseDate: "2027-01-09", openHouseStart: "13:00", openHouseEnd: "15:30" });
    assert.equal(text.title, "JAN 9");
    assert.match(text.detail, /3:30/);
  });
  it("ignores an open house date left over from another post type", () => {
    assert.equal(cornerPanelText({ ...form, openHouseDate: "2027-01-09" }).title, defaultCornerMessage("sold"));
  });
  it("shows when a Coming Soon listing is available", () => {
    assert.deepEqual(cornerPanelText({ ...form, template: "coming_soon", listingDate: "2027-03-15" }), { title: "MAR 15", detail: "Available", fromListingDate: true });
  });
  it("prefers the agent's own message over the default", () => {
    assert.equal(cornerPanelText({ ...form, cornerMessage: " Call me " }).title, "Call me");
  });
});

it("Angled carousels give photo 2 a slide but not photo 3, which the design has no box for", () => {
  const slides = carouselSlides({ layout: "angled", beds: "3" }, [true, true, true], []);
  assert.deepEqual(slides.filter((s) => s.type === "photo").map((s) => s.slot), [1]);
});
