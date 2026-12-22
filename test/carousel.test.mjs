import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { MAX_SLIDES, carouselSlides, extraPhotosLeft, detailStats, slideName } from "../src/lib/carousel.mjs";

const form = {
  layout: "bold", address: "1 Main St", price: "$500,000", beds: "3", baths: "2", sqft: "1,800",
  address2: "2 Oak Ave", price2: "$600,000", beds2: "4", baths2: "3",
  address3: "3 Elm Ct", price3: "", beds3: "", baths3: "",
};
const extras = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, caption: `Room ${i}` }));
const types = (slides) => slides.map((s) => s.type);

describe("carouselSlides", () => {
  test("cover, photos, details, contact", () => {
    const slides = carouselSlides(form, [true, false, false], extras(2));
    assert.deepEqual(types(slides), ["cover", "photo", "photo", "details", "contact"]);
    assert.deepEqual(slides.slice(1, 3).map((s) => s.extraId), ["p0", "p1"]);
  });

  test("three-photo designs give photos 2 and 3 their own slides", () => {
    const slides = carouselSlides({ ...form, layout: "collage" }, [true, true, false], extras(1));
    assert.deepEqual(slides.filter((s) => s.type === "photo").map((s) => s.slot ?? s.extraId), [1, "p0"]);
  });

  test("a single-photo design ignores leftover photos 2 and 3", () => {
    assert.deepEqual(types(carouselSlides(form, [true, true, true], [])), ["cover", "details", "contact"]);
  });

  test("roundup names each listing and has no shared details slide", () => {
    const slides = carouselSlides({ ...form, layout: "roundup" }, [true, true, true], []);
    assert.deepEqual(types(slides), ["cover", "photo", "photo", "photo", "contact"]);
    assert.equal(slides[2].caption, "2 Oak Ave");
    assert.equal(slides[2].detail, "$600,000  ·  4 bd  ·  3 ba");
    assert.equal(slides[3].detail, "");
  });

  test("never passes the limit, and always ends on contact", () => {
    for (const layout of ["bold", "editorial", "roundup"]) {
      const slides = carouselSlides({ ...form, layout }, [true, true, true], extras(20));
      assert.equal(slides.length, MAX_SLIDES);
      assert.equal(slides.at(-1).type, "contact");
    }
  });

  test("skips the details slide when there's nothing to put on it", () => {
    const blank = { ...form, address: "", price: "", beds: "", baths: "", sqft: "" };
    assert.deepEqual(types(carouselSlides(blank, [true, false, false], [])), ["cover", "contact"]);
  });
});

describe("extraPhotosLeft", () => {
  test("counts down to zero and not below", () => {
    assert.equal(extraPhotosLeft(form, [true, false, false], []), 7);
    assert.equal(extraPhotosLeft(form, [true, false, false], extras(7)), 0);
    assert.equal(extraPhotosLeft({ ...form, layout: "modern" }, [true, true, true], extras(7)), 0);
  });
});

test("detailStats drops blanks", () => {
  assert.deepEqual(detailStats({ beds: "3", baths: " ", sqft: undefined }), [{ value: "3", label: "BEDS" }]);
});

test("slideName uses the caption when there is one", () => {
  assert.equal(slideName({ type: "photo", caption: "Kitchen" }), "Kitchen");
  assert.equal(slideName({ type: "photo", caption: "" }), "Photo");
});
