// The Angled design: slanted panels around a hero photo. The headline's first
// line sits on white and the rest on the photo; a corner panel carries the
// date (or a short message) and a second panel the price.
import { BLACK, UI, WHITE, drawContactBand, drawCover, drawHeadshotCircle, isLightColor, mixWithWhite } from "./shared.jsx";
import { fitBlock, drawBlock } from "./listingSlides.mjs";
import { cornerPanelText } from "./lib/angled.mjs";
import { licenseText } from "./lib/license.mjs";
import { statsLine } from "./lib/openHouse.mjs";
import { contrastRatio, readableAccent } from "./lib/bioTheme.mjs";

const MONT = (weight) => (s) => `${weight} ${s}px "Montserrat", sans-serif`;
const SANS = (weight) => (s) => `${weight} ${s}px "Public Sans", sans-serif`;
const INK = UI.ink;
const PLACEHOLDER = "#D8CFC9";

// Where things sit. Vertical values are fractions of the height and
// horizontal ones of the width; `slope` is how far the slanted edges move
// right per pixel down, and `heroX` is where the hero's edge ends up at its
// bottom. `strip` and `row` are left out of the wide shape, which has no
// room for them and uses the standard contact band instead.
const SHAPES = {
  square: { slope: 0.55, heroX: 0.8, head: 0.1, hero: [0.13, 0.56], corner: 0.165, price: [0.365, 0.495], strip: [0.583, 0.688], row: [0.711, 0.882] },
  portrait: { slope: 0.52, heroX: 0.82, head: 0.112, hero: [0.115, 0.545], corner: 0.145, price: [0.35, 0.47], strip: [0.567, 0.665], row: [0.687, 0.885] },
  tall: { slope: 0.34, heroX: 0.8, head: 0.125, hero: [0.1, 0.565], corner: 0.125, price: [0.36, 0.46], strip: [0.584, 0.67], row: [0.689, 0.9] },
  wide: { slope: 0.5, heroX: 0.63, head: 0.075, hero: [0.165, 0.835], corner: 0.17, price: [0.4, 0.56] },
};

function shapeFor(w, h) {
  if (w > h) return SHAPES.wide;
  if (h / w > 1.5) return SHAPES.tall;
  return h > w ? SHAPES.portrait : SHAPES.square;
}

// Path through `points` ([x, y, radius]), rounding each corner that has one.
function roundedPath(ctx, points) {
  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.moveTo((last[0] + points[0][0]) / 2, (last[1] + points[0][1]) / 2);
  points.forEach(([x, y, r], i) => {
    const next = points[(i + 1) % points.length];
    if (r) ctx.arcTo(x, y, next[0], next[1], r);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

// Flush with the left side of the canvas, slanted on the right; `x` is the
// slanted edge at the bottom.
function leftPanel(ctx, x, top, bottom, slope, r) {
  roundedPath(ctx, [[0, top], [x - slope * (bottom - top), top, r], [x, bottom, r], [0, bottom]]);
}

// The mirror of it, flush right; `x` is the slanted edge at the top.
function rightPanel(ctx, w, x, top, bottom, slope, r, roundTop = true) {
  roundedPath(ctx, [[x, top, roundTop ? r : 0], [w, top], [w, bottom], [x + slope * (bottom - top), bottom, r]]);
}

function fillPhoto(ctx, photo, x, y, w, h) {
  if (photo?.img) drawCover(ctx, photo.img, x, y, w, h, photo.focus?.x, photo.focus?.y, photo.zoom);
  else { ctx.fillStyle = PLACEHOLDER; ctx.fillRect(x, y, w, h); }
}

// Wrapped text with its lines evened out, so no line is left with one word.
function fitBalanced(ctx, text, opts) {
  const fit = fitBlock(ctx, text, opts);
  if (fit.lines.length < 2) return fit;
  let best = fit;
  for (let maxW = opts.maxW * 0.95; maxW > opts.maxW * 0.45; maxW *= 0.95) {
    const next = fitBlock(ctx, text, { ...opts, maxW });
    if (next.size < fit.size || next.lines.length > fit.lines.length) break;
    best = next;
  }
  return best;
}

// The address, broken after the street when that stays readable. A long one
// is wrapped evenly instead.
function fitAddress(ctx, address, size, maxW) {
  const comma = address.indexOf(",");
  const parts = comma > 0 ? [address.slice(0, comma + 1), address.slice(comma + 1).trim()].filter(Boolean) : [address];
  const oneLine = (text, from) => fitBlock(ctx, text, { font: SANS(600), size: from, maxW, maxLines: 1, leading: 1.25 });
  const smallest = Math.min(...parts.map((p) => oneLine(p, size).size));
  if (smallest >= size * 0.75) return parts.map((p) => oneLine(p, smallest));
  return [fitBalanced(ctx, address, { font: SANS(600), size, maxW, maxLines: 4, leading: 1.25 })];
}

const inkOn = (bg) => (isLightColor(bg) ? INK : WHITE);

// Draws stacked blocks centered between two heights.
function stack(ctx, blocks, x, top, bottom, align, gap = 0) {
  const kept = blocks.filter((b) => b.fit);
  let y = (top + bottom - kept.reduce((sum, b) => sum + b.fit.height, 0) - gap * (kept.length - 1)) / 2;
  for (const { fit, color } of kept) {
    drawBlock(ctx, fit, x, y, color, align);
    y += fit.height + gap;
  }
}

function drawFooter(ctx, { w, h, top, m, u, form, logo }) {
  const dark = form.contactBg === "black";
  const footH = h - top;
  if (dark) { ctx.fillStyle = BLACK; ctx.fillRect(0, top, w, footH); }
  let x = m;
  if (logo.img) {
    const box = Math.min(footH * 0.62, u * 0.095);
    // A wide wordmark is held to a third of the width so the text still fits.
    const scale = Math.min(box / logo.img.height, (w * 0.3) / logo.img.width);
    const lw = logo.img.width * scale;
    const lh = logo.img.height * scale;
    ctx.drawImage(logo.img, x, top + (footH - lh) / 2, lw, lh);
    x += lw + u * 0.03;
  }
  const maxW = w - m - x;
  const line = (parts, font, size) => {
    const text = parts.filter(Boolean).join("  ·  ");
    return text ? fitBlock(ctx, text, { font, size, maxW, maxLines: 1, leading: 1.45 }) : null;
  };
  stack(ctx, [
    { fit: line([form.brokerageName, form.brokerageCity], MONT(800), u * 0.027), color: dark ? WHITE : INK },
    { fit: line([form.officePhone && `Office ${form.officePhone}`, form.agentEmail], SANS(500), u * 0.023), color: dark ? "rgba(255,255,255,0.7)" : UI.inkSoft },
  ], x, top, h, "left");
}

function drawAgentRow(ctx, { w, top, bottom, m, u, r, slope, form, photo2, headshot, tint }) {
  const rowH = bottom - top;
  const d = headshot.img ? Math.min(rowH * 0.8, u * 0.24) : 0;
  const midY = (top + bottom) / 2;
  let textX = m;
  if (photo2.img) {
    const edge = w * 0.46 + slope * rowH * 0.5;
    const gap = w * 0.045;
    ctx.save();
    leftPanel(ctx, edge, top, bottom, slope, r);
    ctx.clip();
    fillPhoto(ctx, photo2, 0, top, edge, rowH);
    ctx.restore();
    ctx.fillStyle = tint;
    rightPanel(ctx, w, edge - slope * rowH + gap, top, bottom, slope, r);
    ctx.fill();
    // Centered on the gap, so it bridges the photo and the panel.
    const cx = w * 0.46 + gap / 2;
    if (d) drawHeadshot(ctx, headshot, cx + d * 0.12, midY, d, u);
    textX = d ? cx + d * 0.62 + u * 0.03 : edge + gap + u * 0.02;
  } else {
    // No second photo: the agent gets the whole row.
    ctx.fillStyle = tint;
    leftPanel(ctx, w * 0.965, top, bottom, slope, r);
    ctx.fill();
    if (d) { drawHeadshot(ctx, headshot, m + d / 2, midY, d, u); textX = m + d + u * 0.04; }
  }
  const maxW = (photo2.img ? w - m * 0.6 : w * 0.965 - slope * rowH) - textX;
  const big = photo2.img ? 1 : 1.25;
  const license = licenseText(form);
  const title = String(form.agentTitle || "").trim();
  stack(ctx, [
    { fit: form.agentName ? fitBlock(ctx, form.agentName, { font: MONT(800), size: u * 0.032 * big, maxW }) : null, color: INK },
    { fit: title ? fitBlock(ctx, title, { font: SANS(600), size: u * 0.022 * big, maxW, maxLines: 1 }) : null, color: UI.inkSoft },
    { fit: form.agentPhone ? fitBlock(ctx, form.agentPhone, { font: MONT(700), size: u * 0.032 * big, maxW, maxLines: 1 }) : null, color: INK },
    { fit: license ? fitBlock(ctx, license, { font: SANS(600), size: u * 0.022 * big, maxW, maxLines: 1 }) : null, color: UI.inkSoft },
  ], textX, top, bottom, "left", u * 0.008);
}

function drawHeadshot(ctx, headshot, cx, cy, d, u) {
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2 + u * 0.007, 0, Math.PI * 2);
  ctx.fillStyle = WHITE;
  ctx.fill();
  drawHeadshotCircle(ctx, headshot.img, cx, cy, d, headshot.frame);
}

export function drawAngledLayout(ctx, { w, h, form, photo, photo2, headshot, logo }) {
  const s = shapeFor(w, h);
  const u = Math.min(w, h);
  const m = w * (s.row ? 0.06 : 0.04);
  const r = u * 0.05;
  // Landscape is short, so sizes taken from its height come out small.
  const big = s.row ? 1 : 1.3;
  const accent = form.accentColor;
  const second = form.angledPanelColor;
  const stats = statsLine(form).replace("sq ft", "sqft").toUpperCase();
  const corner = cornerPanelText(form);
  // The corner already shows the Coming Soon date.
  const highlight = corner.fromListingDate ? "" : form.highlight.trim();

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, h);

  const [heroTop, heroEnd] = s.hero.map((f) => f * h);
  const hasStrip = s.strip && (stats || highlight);
  // With nothing to put in the strip, the photo takes its place.
  const heroBottom = s.strip && !hasStrip ? s.strip[1] * h : heroEnd;
  const heroX = s.heroX * w;
  const heroEdge = (y) => heroX - s.slope * (heroEnd - y);
  const heroRight = heroEdge(heroBottom);

  // ---- Hero photo ----
  ctx.save();
  if (s.row) leftPanel(ctx, heroRight, heroTop, heroBottom, s.slope, r);
  else roundedPath(ctx, [[0, heroTop], [heroEdge(heroTop), heroTop, r], [heroRight, heroBottom], [0, heroBottom]]);
  ctx.clip();
  fillPhoto(ctx, photo, 0, heroTop, heroRight, heroBottom - heroTop);
  // Bright skies would swallow the white half of the headline.
  const shade = ctx.createLinearGradient(0, heroTop, 0, heroTop + w * s.head * 2.4);
  shade.addColorStop(0, "rgba(0,0,0,0.5)");
  shade.addColorStop(0.45, "rgba(0,0,0,0.34)");
  shade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, heroTop, heroRight, w * s.head * 2.4);
  ctx.restore();

  // ---- Headline: one size for both lines, set by the longer one ----
  const lines = [form.word1, form.script].map((t) => t.trim().toUpperCase());
  const headMaxW = heroEdge(heroTop) - m - u * 0.03;
  const fits = lines.map((t) => (t ? fitBlock(ctx, t, { font: MONT(800), size: w * s.head, maxW: headMaxW, maxLines: 1, leading: 1 }) : null));
  const size = Math.min(...fits.filter(Boolean).map((f) => f.size));
  ctx.font = MONT(800)(size);
  ctx.textAlign = "left";
  // Type this large reads at 3:1, so the brand color stays exact unless it's
  // too pale for white.
  const headlineInk = contrastRatio(accent, WHITE) >= 3 ? accent : readableAccent(accent);
  // Capitals are about 0.7 of the font size tall.
  if (fits[0]) { ctx.fillStyle = headlineInk; ctx.fillText(fits[0].lines[0], m, heroTop - size * 0.13); }
  if (fits[1]) { ctx.fillStyle = WHITE; ctx.fillText(fits[1].lines[0], m, heroTop + size * 0.87); }

  // ---- Corner panel ----
  const cornerH = s.corner * h;
  const gapX = w * 0.045;
  const cornerX = heroEdge(0) + gapX;
  ctx.fillStyle = accent;
  rightPanel(ctx, w, cornerX, 0, cornerH, s.slope, r, false);
  ctx.fill();
  const right = w - m;
  const cornerMaxW = right - (cornerX + s.slope * cornerH * 0.75) - u * 0.02;
  stack(ctx, [
    { fit: fitBalanced(ctx, corner.title, { font: MONT(800), size: u * (corner.detail ? 0.046 : 0.036) * big, maxW: cornerMaxW, maxLines: corner.detail ? 1 : 2 }), color: inkOn(accent) },
    { fit: corner.detail ? fitBlock(ctx, corner.detail, { font: SANS(600), size: u * 0.032 * big, maxW: cornerMaxW, maxLines: 1 }) : null, color: inkOn(accent) },
  ], right, 0, cornerH, "right");

  // ---- Address, in the white space between the two panels ----
  const [priceTop, priceBottom] = s.price.map((f) => f * h);
  if (form.address) {
    const addressBottom = form.price ? priceTop : priceBottom;
    const left = heroEdge((cornerH + addressBottom) / 2 + u * 0.05) + u * 0.03;
    stack(ctx, fitAddress(ctx, form.address, u * 0.036 * big, right - left).map((fit) => ({ fit, color: INK })),
      right, cornerH, addressBottom, "right");
  }

  // ---- Price panel, overlapping the photo ----
  if (form.price) {
    // The panel reaches further over the photo for a longer price, rather
    // than shrinking or cutting off the one number people look for.
    const fit = fitBlock(ctx, form.price, { font: MONT(800), size: u * 0.06 * big, maxW: w * 0.42, maxLines: 1 });
    ctx.font = fit.font;
    const textW = ctx.measureText(fit.lines[0]).width;
    const lean = s.slope * (priceBottom - priceTop);
    const priceX = Math.min(heroEdge(priceTop) - w * 0.045, right - textW - lean * 0.7 - u * 0.04);
    ctx.fillStyle = second;
    rightPanel(ctx, w, priceX, priceTop, priceBottom, s.slope, r);
    ctx.fill();
    stack(ctx, [{ fit, color: inkOn(second) }], right, priceTop, priceBottom, "right");
  }

  if (!s.row) {
    // Wide: beds and baths go under the price, beside the photo.
    const left = heroX + u * 0.03;
    stack(ctx, [
      { fit: stats ? fitBlock(ctx, stats, { font: MONT(700), size: u * 0.04, maxW: right - left, maxLines: 1, leading: 1.4 }) : null, color: INK },
      { fit: highlight ? fitBalanced(ctx, highlight, { font: SANS(500), size: u * 0.034, maxW: right - left }) : null, color: UI.inkSoft },
    ], right, priceBottom, heroBottom, "right", u * 0.01);
    drawContactBand(ctx, w, heroBottom, h - heroBottom, form, headshot, logo);
    return;
  }

  // ---- Features strip ----
  if (hasStrip) {
    const [top, bottom] = s.strip.map((f) => f * h);
    ctx.fillStyle = "#E3E8EF";
    leftPanel(ctx, w * 0.94, top, bottom, s.slope, r * 0.8);
    ctx.fill();
    const maxW = w * 0.94 - s.slope * (bottom - top) - m;
    stack(ctx, [
      { fit: stats ? fitBlock(ctx, stats, { font: MONT(800), size: u * 0.036, maxW, maxLines: 1 }) : null, color: INK },
      { fit: highlight ? fitBlock(ctx, highlight, { font: SANS(500), size: u * 0.028, maxW, maxLines: 1 }) : null, color: UI.inkSoft },
    ], m, top, bottom, "left", u * 0.003);
  }

  const [rowTop, rowBottom] = s.row.map((f) => f * h);
  drawAgentRow(ctx, { w, top: rowTop, bottom: rowBottom, m, u, r, slope: s.slope, form, photo2, headshot, tint: mixWithWhite(accent, 0.86) });
  drawFooter(ctx, { w, h, top: rowBottom + (form.contactBg === "black" ? h * 0.02 : 0), m, u, form, logo });
}
