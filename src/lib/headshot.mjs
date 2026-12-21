// Headshot framing math, shared by every template's headshot circle and the
// profile page's adjuster.

// The default framing: centered, nudged toward the top (portraits keep the
// head, not the torso), at the zoom the app used before framing was adjustable.
export const DEFAULT_HEADSHOT_FRAME = { x: 0.5, y: 0.15, zoom: 1 };

// Builds a frame from a saved brand kit, falling back to the default.
export function headshotFrameFromKit(kit) {
  const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : fallback);
  return {
    x: num(kit?.headshotFocusX, DEFAULT_HEADSHOT_FRAME.x),
    y: num(kit?.headshotFocusY, DEFAULT_HEADSHOT_FRAME.y),
    zoom: num(kit?.headshotZoom, DEFAULT_HEADSHOT_FRAME.zoom),
  };
}

// One crop rule for every headshot circle, so the face sits in the same place
// whichever template it's drawn on. The square is 85% of the photo's short
// side at zoom 1 (zoom 0.85 shows the whole short side, 2.5 is a close-up);
// x/y say how far along the leftover range it sits.
export function headshotCropRect(img, frame = DEFAULT_HEADSHOT_FRAME) {
  const short = Math.min(img.width, img.height);
  const size = Math.min(short, (short * 0.85) / Math.max(0.85, frame.zoom));
  return { sx: (img.width - size) * frame.x, sy: (img.height - size) * frame.y, size };
}
