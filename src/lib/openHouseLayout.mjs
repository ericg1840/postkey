// Open House Kit page layouts, as a flat list of drawing operations in PDF
// points (1/72 in) on US Letter, measured from the TOP-left corner.
//
// One layout feeds two renderers (src/openHouse/render.js): the on-screen
// canvas preview and the downloaded PDF. Drawing both from the same list is
// what keeps the preview honest. The layout never touches the DOM or the
// PDF library; text is measured through the `metrics` object it's handed,
// so tests can run it with a stand-in and check every operation stays
// inside the print margins.
//
// Operations:
//   { type: "rect",  x, y, w, h, fill?, stroke?, lineWidth? }
//   { type: "line",  x1, y1, x2, y2, color, width }
//   { type: "text",  x, y, text, size, bold, color }      y = baseline
//   { type: "image", key, x, y, w, h, fit: "cover" | "contain", circle? }
//   { type: "qr",    x, y, size, count, dark: (row, col) => boolean }

export const PAGE_W = 612;
export const PAGE_H = 792;
// Half an inch all round: inside what every home and office printer can
// reach, including the wider bottom margin many inkjets need.
export const MARGIN = 36;
const CW = PAGE_W - MARGIN * 2;
const BOTTOM = PAGE_H - MARGIN;

const INK = "#1B2430";
const SOFT = "#5B6472";
const RULE = "#C9CED6";
const WHITE = "#FFFFFF";

// How far glyphs reach above and below the baseline, as a share of the font
// size — Helvetica's ascender and descender, rounded outwards.
export const ASCENT = 0.75;
export const DESCENT = 0.22;

const ELLIPSIS = "…";

// The widest prefix of `text` (plus an ellipsis) that fits `maxW`.
export function truncate(metrics, text, size, bold, maxW) {
  if (metrics.width(text, size, bold) <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (metrics.width(text.slice(0, mid).trimEnd() + ELLIPSIS, size, bold) <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + ELLIPSIS : "";
}

// Largest size from `size` down to `minSize` at which `text` fits on one
// line; below that it's truncated rather than allowed to run off the page.
export function fitLine(metrics, text, size, minSize, bold, maxW) {
  let s = size;
  while (s > minSize && metrics.width(text, s, bold) > maxW) s -= 0.5;
  return { text: truncate(metrics, text, s, bold, maxW), size: s };
}

// Greedy word wrap. Words longer than a line (a URL, an email address) are
// broken by character. Past `maxLines` the last line ends in an ellipsis.
export function wrap(metrics, text, size, bold, maxW, maxLines = Infinity) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  const push = (l) => { lines.push(l); };

  for (let word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (metrics.width(candidate, size, bold) <= maxW) { line = candidate; continue; }
    if (line) { push(line); line = ""; }
    while (metrics.width(word, size, bold) > maxW) {
      let n = word.length - 1;
      while (n > 1 && metrics.width(word.slice(0, n), size, bold) > maxW) n--;
      push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) push(line);

  if (lines.length <= maxLines) return { lines, truncated: false };
  const kept = lines.slice(0, Math.max(0, maxLines));
  if (kept.length) {
    // Mark the cut: the ellipsis goes on the last kept line, shortening it
    // if the line was already full.
    const last = kept.length - 1;
    kept[last] = truncate(metrics, kept[last].replace(/[\s,;:.]+$/, "") + ELLIPSIS, size, bold, maxW);
  }
  return { lines: kept, truncated: true };
}

const text = (x, y, value, size, bold, color) => ({ type: "text", x, y, text: value, size, bold, color });
const rightText = (metrics, right, y, value, size, bold, color) =>
  text(right - metrics.width(value, size, bold), y, value, size, bold, color);
const centerText = (metrics, cx, y, value, size, bold, color) =>
  text(cx - metrics.width(value, size, bold) / 2, y, value, size, bold, color);

// Lays the footer lines out upwards from the bottom margin; returns the ops
// and the y of the top of the topmost line.
function footerBlock(metrics, lines, size, color, bold = false, bottom = BOTTOM) {
  const leading = size * 1.3;
  const ops = [];
  let baseline = bottom - size * DESCENT;
  for (let i = lines.length - 1; i >= 0; i--) {
    ops.push(centerText(metrics, PAGE_W / 2, baseline, lines[i], size, bold, color));
    baseline -= leading;
  }
  return { ops, top: baseline + leading - size * ASCENT };
}

// Fits an image of aspect `aspect` (w/h) inside a maxW x maxH box.
export function containBox(aspect, maxW, maxH) {
  if (!aspect || !Number.isFinite(aspect)) return { w: maxW, h: maxH };
  return aspect > maxW / maxH ? { w: maxW, h: maxW / aspect } : { w: maxH * aspect, h: maxH };
}

const AGENT_H = 86;

// The contact strip along the bottom of the classic flyer and both brochure
// pages: headshot, name and contacts, logo, QR code, under a thin rule.
// Returns its ops and the y it starts at.
function agentBlock(data, metrics, bottom) {
  const ops = [];
  const top = bottom - AGENT_H;
  const agent = data.agent || {};
  const hasAny = !!(agent.name || agent.brokerage || agent.phone || agent.email || data.hasHeadshot || data.logoAspect || data.qr);
  if (hasAny) ops.push({ type: "line", x1: MARGIN, y1: top, x2: MARGIN + CW, y2: top, color: RULE, width: 0.75 });

  const innerTop = top + 12;
  const innerH = AGENT_H - 12;
  let textX = MARGIN;
  if (data.hasHeadshot) {
    const d = 66;
    ops.push({ type: "image", key: "headshot", x: MARGIN, y: innerTop + (innerH - d) / 2, w: d, h: d, fit: "cover", circle: true });
    textX = MARGIN + d + 14;
  }

  let rightEdge = MARGIN + CW;
  if (data.qr) {
    const caption = "Scan for my page";
    const captionSize = 6.5;
    const qrSize = 58;
    const blockH = qrSize + 4 + captionSize;
    const qy = innerTop + (innerH - blockH) / 2;
    ops.push({ type: "qr", x: rightEdge - qrSize, y: qy, size: qrSize, count: data.qr.count, dark: data.qr.dark });
    ops.push(centerText(metrics, rightEdge - qrSize / 2, qy + qrSize + 4 + captionSize * ASCENT, caption, captionSize, false, SOFT));
    rightEdge -= qrSize + 16;
  }
  if (data.logoAspect) {
    const box = containBox(data.logoAspect, 110, 48);
    ops.push({ type: "image", key: "logo", x: rightEdge - box.w, y: innerTop + (innerH - box.h) / 2, w: box.w, h: box.h, fit: "contain" });
    rightEdge -= box.w + 16;
  }

  const lines = [
    agent.name && { value: agent.name, size: 15, bold: true, color: INK },
    agent.brokerage && { value: agent.brokerage, size: 10.5, bold: false, color: SOFT },
    agent.phone && { value: agent.phone, size: 10.5, bold: false, color: INK },
    agent.email && { value: agent.email, size: 10.5, bold: false, color: INK },
  ].filter(Boolean);
  const textMaxW = Math.max(40, rightEdge - textX);
  const fitted = lines.map((l) => ({ ...l, ...fitLine(metrics, l.value, l.size, 7, l.bold, textMaxW) }));
  const gapAfter = (i) => (i === 0 ? 6 : 4);
  const blockH = fitted.reduce((sum, l, i) => sum + l.size * ASCENT + (i < fitted.length - 1 ? gapAfter(i) : 0), 0);
  let baseline = innerTop + (innerH - blockH) / 2;
  fitted.forEach((l, i) => {
    baseline += l.size * ASCENT;
    ops.push(text(textX, baseline, l.text, l.size, l.bold, l.color));
    baseline += gapAfter(i);
  });
  return { ops, top };
}

/**
 * @param data {
 *   accent, price, address, stats, dateLine, timeLine, description, footer,
 *   agent: { name, brokerage, phone, email },
 *   heroAspect: number | null,   // null = no hero photo
 *   thumbCount: 0..4,
 *   hasHeadshot: boolean,
 *   logoAspect: number | null,   // null = no logo
 *   qr: { count, dark(row, col) } | null,
 *   title?: string,              // headline; "OPEN HOUSE" when left out
 * }
 * @returns { ops, descriptionTruncated }
 */
export function layoutFlyer(data, metrics) {
  const ops = [];
  let y = MARGIN;

  // ---- Hero photo ----
  if (data.heroAspect) {
    // Shorter when the photo row is coming, so a full 60-word description
    // still fits above the agent block (test/openHouse.test.mjs checks).
    const heroH = data.thumbCount ? 236 : 300;
    ops.push({ type: "image", key: "hero", x: MARGIN, y, w: CW, h: heroH, fit: "cover" });
    y += heroH;
  }

  // ---- Open house banner ----
  const bannerH = data.heroAspect ? 62 : 84;
  const pad = 18;
  ops.push({ type: "rect", x: MARGIN, y, w: CW, h: bannerH, fill: data.accent });
  const titleSize = data.heroAspect ? 24 : 30;
  const title = data.title || "OPEN HOUSE";
  const titleW = metrics.width(title, titleSize, true);
  ops.push(text(MARGIN + pad, y + bannerH / 2 + titleSize * 0.36, title, titleSize, true, WHITE));

  const whenMaxW = CW - pad * 2 - titleW - 24;
  const when = [
    data.dateLine && { value: data.dateLine, size: 15, bold: true },
    data.timeLine && { value: data.timeLine, size: 13, bold: false },
  ].filter(Boolean);
  if (when.length) {
    const lineGap = 6;
    const fitted = when.map((w) => ({ ...w, ...fitLine(metrics, w.value, w.size, 9, w.bold, whenMaxW) }));
    const blockH = fitted.reduce((sum, w) => sum + w.size * ASCENT, 0) + lineGap * (fitted.length - 1);
    let baseline = y + (bannerH - blockH) / 2;
    for (const w of fitted) {
      baseline += w.size * ASCENT;
      ops.push(rightText(metrics, MARGIN + CW - pad, baseline, w.text, w.size, w.bold, WHITE));
      baseline += lineGap;
    }
  }
  y += bannerH + 22;

  // ---- Price, address, stats ----
  if (data.price) {
    const p = fitLine(metrics, data.price, 28, 16, true, CW);
    ops.push(text(MARGIN, y + p.size * ASCENT, p.text, p.size, true, INK));
    y += p.size * ASCENT + 10;
  }
  if (data.address) {
    const a = fitLine(metrics, data.address, 16, 10, true, CW);
    ops.push(text(MARGIN, y + a.size * ASCENT, a.text, a.size, true, INK));
    y += a.size * ASCENT + 8;
  }
  if (data.stats) {
    const s = fitLine(metrics, data.stats, 12, 9, false, CW);
    ops.push(text(MARGIN, y + s.size * ASCENT, s.text, s.size, false, SOFT));
    y += s.size * ASCENT + 6;
  }
  y += 12;

  // ---- Photo row ----
  const n = Math.min(4, data.thumbCount || 0);
  if (n > 0) {
    const gap = 8;
    // Never wider than half the page: one or two extra photos stay
    // supporting shots instead of turning into a second hero.
    const tw = Math.min((CW - gap * (n - 1)) / n, (CW - gap) / 2);
    const th = n <= 2 ? 112 : 90;
    for (let i = 0; i < n; i++) {
      ops.push({ type: "image", key: `thumb${i}`, x: MARGIN + i * (tw + gap), y, w: tw, h: th, fit: "cover" });
    }
    y += th + 18;
  }

  // ---- Footer (bottom up), then the agent block above it ----
  const footerLines = data.footer ? wrap(metrics, data.footer, 7.5, false, CW, 2).lines : [];
  const footer = footerBlock(metrics, footerLines, 7.5, SOFT);
  const agentBottom = (footerLines.length ? footer.top : BOTTOM) - 10;
  const block = agentBlock(data, metrics, agentBottom);
  const agentTop = block.top;
  ops.push(...block.ops);

  ops.push(...footer.ops);

  // ---- Description: whatever room is left between the photos and the agent ----
  let descriptionTruncated = false;
  if (data.description) {
    const size = 11.5;
    const leading = 16;
    const room = agentTop - 14 - y;
    const maxLines = Math.floor((room - size * ASCENT) / leading) + 1;
    if (maxLines >= 1) {
      const w = wrap(metrics, data.description, size, false, CW, maxLines);
      descriptionTruncated = w.truncated;
      w.lines.forEach((line, i) => ops.push(text(MARGIN, y + size * ASCENT + i * leading, line, size, false, INK)));
    } else {
      descriptionTruncated = true;
    }
  }

  return { ops, descriptionTruncated };
}

/**
 * The "modern" flyer: a big two-tone OPEN / HOUSE title under the hero
 * photo, a row of supporting photos, property details on the left, the
 * price in a brand-colored box on the right, and a brand-colored bar with
 * the agent's website along the bottom. The logo and QR code sit on white
 * tiles in the hero's top corners.
 *
 * Takes the same `data` as layoutFlyer plus `website` (display text, or "").
 * @returns { ops, descriptionTruncated }
 */
export function layoutFlyerModern(data, metrics) {
  const ops = [];
  const accent = data.accent;
  const n = Math.min(4, data.thumbCount || 0);
  const hasHero = !!data.heroAspect;

  // ---- Hero photo (the logo/QR tiles are drawn over it afterwards) ----
  const heroH = n ? 236 : 300;
  if (hasHero) ops.push({ type: "image", key: "hero", x: MARGIN, y: MARGIN, w: CW, h: heroH, fit: "cover" });

  // ---- Logo and QR tiles, top corners ----
  const tilePad = 6;
  let headerBottom = MARGIN;
  if (data.logoAspect) {
    const box = containBox(data.logoAspect, 84, 48);
    const tw = box.w + tilePad * 2;
    const th = box.h + tilePad * 2;
    ops.push({ type: "rect", x: MARGIN, y: MARGIN, w: tw, h: th, fill: WHITE });
    ops.push({ type: "image", key: "logo", x: MARGIN + tilePad, y: MARGIN + tilePad, w: box.w, h: box.h, fit: "contain" });
    headerBottom = Math.max(headerBottom, MARGIN + th);
  }
  if (data.qr) {
    const tw = 72;
    const qrSize = 60;
    const captionSize = 6.5;
    const th = 4 + qrSize + 3 + captionSize + 4;
    const tx = MARGIN + CW - tw;
    ops.push({ type: "rect", x: tx, y: MARGIN, w: tw, h: th, fill: WHITE });
    ops.push({ type: "qr", x: tx + (tw - qrSize) / 2, y: MARGIN + 4, size: qrSize, count: data.qr.count, dark: data.qr.dark });
    ops.push(centerText(metrics, tx + tw / 2, MARGIN + 4 + qrSize + 3 + captionSize * ASCENT, "Scan for my page", captionSize, false, SOFT));
    headerBottom = Math.max(headerBottom, MARGIN + th);
  }

  // ---- Title: OPEN (ink) sits on a white tab cut into the photo's bottom
  //      edge, HOUSE (brand color) underneath it ----
  const titleSize = 62;
  const cap = titleSize * ASCENT;
  // The headline's first word sits on the upper line, the rest below it.
  const [first, ...rest] = (data.title || "OPEN HOUSE").split(" ");
  const second = rest.join(" ");
  let openBase;
  if (hasHero) {
    openBase = MARGIN + heroH - 6;
    const tabTop = openBase - cap - 12;
    ops.push({ type: "rect", x: MARGIN, y: tabTop, w: metrics.width(first, titleSize, true) + 16, h: MARGIN + heroH - tabTop, fill: WHITE });
  } else {
    openBase = (headerBottom > MARGIN ? headerBottom + 14 : MARGIN) + cap;
  }
  ops.push(text(MARGIN, openBase, first, titleSize, true, INK));
  const houseBase = openBase + 14 + cap;
  ops.push(text(MARGIN, houseBase, second, titleSize, true, accent));

  // Date and time, right-aligned beside HOUSE.
  const houseW = metrics.width(second, titleSize, true);
  const whenMaxW = CW - houseW - 24;
  const when = [
    data.dateLine && { value: data.dateLine, size: 16, bold: true, color: accent },
    data.timeLine && { value: data.timeLine, size: 13, bold: false, color: INK },
  ].filter(Boolean).map((w) => ({ ...w, ...fitLine(metrics, w.value, w.size, 9, w.bold, whenMaxW) }));
  if (when.length) {
    const gap = 8;
    const blockH = when.reduce((sum, w) => sum + w.size * ASCENT, 0) + gap * (when.length - 1);
    let baseline = houseBase - cap + (cap - blockH) / 2;
    for (const w of when) {
      baseline += w.size * ASCENT;
      ops.push(rightText(metrics, MARGIN + CW, baseline, w.text, w.size, w.bold, w.color));
      baseline += gap;
    }
  }
  let y = houseBase + 18;

  // ---- Photo row ----
  if (n > 0) {
    const gap = 8;
    const tw = Math.min((CW - gap * (n - 1)) / n, (CW - gap) / 2);
    const th = 100;
    for (let i = 0; i < n; i++) {
      ops.push({ type: "image", key: `thumb${i}`, x: MARGIN + i * (tw + gap), y, w: tw, h: th, fit: "cover" });
    }
    y += th + 18;
  }

  // ---- Bottom bar with the website, footer text just above it ----
  const barH = data.website ? 28 : 0;
  const barTop = BOTTOM - barH;
  if (data.website) {
    ops.push({ type: "rect", x: MARGIN, y: barTop, w: CW, h: barH, fill: accent });
    const w = fitLine(metrics, data.website, 12, 8, true, CW - 24);
    ops.push(centerText(metrics, PAGE_W / 2, barTop + barH / 2 + w.size * 0.36, w.text, w.size, true, WHITE));
  }
  const footerLines = data.footer ? wrap(metrics, data.footer, 7.5, false, CW, 2).lines : [];
  const footer = footerBlock(metrics, footerLines, 7.5, SOFT, false, barTop - (barH ? 6 : 0));
  ops.push(...footer.ops);
  const bodyTop = y;
  const bodyEnd = (footerLines.length ? footer.top : barTop) - 10;

  // ---- Right column: price box, address, agent ----
  const rightW = 230;
  const rightX = MARGIN + CW - rightW;
  let ry = bodyTop;
  if (data.price) {
    const labelSize = 10.5;
    const p = fitLine(metrics, data.price, 28, 16, true, rightW - 28);
    const labelBase = ry + 14 + labelSize * ASCENT;
    const priceBase = labelBase + 10 + p.size * ASCENT;
    ops.push({ type: "rect", x: rightX, y: ry, w: rightW, h: priceBase + 14 - ry, fill: accent });
    ops.push(text(rightX + 14, labelBase, "OFFERED AT:", labelSize, true, WHITE));
    ops.push(text(rightX + 14, priceBase, p.text, p.size, true, WHITE));
    ry = priceBase + 14 + 12;
  }
  if (data.address) {
    const a = wrap(metrics, data.address, 12, true, rightW, 2);
    a.lines.forEach((line, i) => ops.push(text(rightX, ry + 12 * ASCENT + i * 15, line, 12, true, INK)));
    ry += a.lines.length * 15 + 6;
  }
  const agent = data.agent || {};
  const agentLines = [
    agent.name && { value: agent.name, size: 12, bold: true, color: INK },
    agent.brokerage && { value: agent.brokerage, size: 9.5, bold: false, color: SOFT },
    agent.phone && { value: agent.phone, size: 14, bold: true, color: accent },
    agent.email && { value: agent.email, size: 9.5, bold: false, color: INK },
  ].filter(Boolean);
  if (agentLines.length || data.hasHeadshot) {
    const d = 52;
    const textX = rightX + (data.hasHeadshot ? d + 12 : 0);
    const fitted = agentLines.map((l) => ({ ...l, ...fitLine(metrics, l.value, l.size, 7, l.bold, rightX + rightW - textX) }));
    const gap = 4;
    const blockH = fitted.reduce((sum, l, i) => sum + l.size * ASCENT + (i < fitted.length - 1 ? gap : 0), 0);
    const rowH = Math.max(blockH, data.hasHeadshot ? d : 0);
    if (data.hasHeadshot) ops.push({ type: "image", key: "headshot", x: rightX, y: ry + (rowH - d) / 2, w: d, h: d, fit: "cover", circle: true });
    let baseline = ry + (rowH - blockH) / 2;
    for (const l of fitted) {
      baseline += l.size * ASCENT;
      ops.push(text(textX, baseline, l.text, l.size, l.bold, l.color));
      baseline += gap;
    }
  }

  // ---- Left column: property details, then the description ----
  const leftW = rightX - 20 - MARGIN;
  let ly = bodyTop;
  const items = data.stats ? data.stats.split(" · ").filter(Boolean) : [];
  if (items.length) {
    ops.push(text(MARGIN, ly + 11 * ASCENT, "PROPERTY DETAILS:", 11, true, accent));
    ly += 11 * ASCENT + 8;
    for (const item of items) {
      const f = fitLine(metrics, `\u2022 ${item}`, 12, 8, false, leftW);
      ops.push(text(MARGIN, ly + 12 * ASCENT, f.text, f.size, false, INK));
      ly += 17;
    }
    ly += 8;
  }
  let descriptionTruncated = false;
  if (data.description) {
    const size = 10.5;
    const leading = 14;
    const maxLines = Math.floor((bodyEnd - ly - size * ASCENT) / leading) + 1;
    if (maxLines >= 1) {
      const w = wrap(metrics, data.description, size, false, leftW, maxLines);
      descriptionTruncated = w.truncated;
      w.lines.forEach((line, i) => ops.push(text(MARGIN, ly + size * ASCENT + i * leading, line, size, false, INK)));
    } else {
      descriptionTruncated = true;
    }
  }

  return { ops, descriptionTruncated };
}

// ---- Listing brochure: two pages, printed front and back ----

// Up to nine photos beyond the main one: three on the cover once there are
// five or more, up to six on the back.
export const BROCHURE_MAX_PHOTOS = 10;
export function brochurePhotoSplit(thumbCount) {
  const n = Math.min(BROCHURE_MAX_PHOTOS - 1, thumbCount || 0);
  const cover = n >= 5 ? 3 : 0;
  return { cover, back: Math.min(6, n - cover) };
}

// Wraps the write-up paragraph by paragraph and pours the lines into
// columns. A blank line in the source leaves a gap between paragraphs.
function flowText(metrics, value, size, colW, cols, maxH) {
  const leading = size * 1.38;
  const lines = [];
  let gap = false;
  for (const raw of String(value || "").split("\n")) {
    if (!raw.trim()) { gap = lines.length > 0; continue; }
    wrap(metrics, raw, size, false, colW).lines.forEach((l, i) => lines.push({ value: l, gap: i === 0 && gap }));
    gap = false;
  }
  const placed = [];
  let col = 0;
  let y = 0;
  let height = 0;
  // Aim for level columns; the last one takes whatever is left.
  const total = lines.reduce((sum, l) => sum + leading + (l.gap ? leading / 2 : 0), 0);
  const target = Math.min(maxH, Math.max(leading, total / cols + leading));
  for (const l of lines) {
    let top = y + (l.gap && y > 0 ? leading / 2 : 0);
    if (top + size > (col < cols - 1 ? target : maxH)) {
      if (col === cols - 1) return { placed, height, truncated: true };
      col++;
      top = 0;
    }
    placed.push({ value: l.value, col, top });
    y = top + leading;
    height = Math.max(height, y);
  }
  return { placed, height, truncated: false };
}

function photoGrid(keys, top, height) {
  const gap = 8;
  const n = keys.length;
  const cols = n === 1 ? 1 : n === 2 || n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const rowH = (height - gap * (rows - 1)) / rows;
  return keys.map((key, i) => {
    const row = Math.floor(i / cols);
    // A short last row stretches to the full width.
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const w = (CW - gap * (inRow - 1)) / inRow;
    return { type: "image", key, x: MARGIN + (i % cols) * (w + gap), y: top + row * (rowH + gap), w, h: rowH, fit: "cover" };
  });
}

function brochureCover(data, metrics) {
  const ops = [];
  let y = MARGIN;
  const bannerH = 48;
  ops.push({ type: "rect", x: MARGIN, y, w: CW, h: bannerH, fill: data.accent });
  const t = fitLine(metrics, data.title || "FOR SALE", 24, 14, true, CW - 36);
  ops.push(centerText(metrics, PAGE_W / 2, y + bannerH / 2 + t.size * 0.36, t.text, t.size, true, WHITE));
  y += bannerH + 8;

  const { cover } = brochurePhotoSplit(data.thumbCount);
  if (data.heroAspect) {
    const h = cover ? 350 : 440;
    ops.push({ type: "image", key: "hero", x: MARGIN, y, w: CW, h, fit: "cover" });
    y += h + 8;
  }
  if (cover) {
    const gap = 8;
    const w = (CW - gap * (cover - 1)) / cover;
    for (let i = 0; i < cover; i++) ops.push({ type: "image", key: `thumb${i}`, x: MARGIN + i * (w + gap), y, w, h: 104, fit: "cover" });
    y += 104;
  }
  y += 16;

  const rows = [
    data.price && { value: data.price, size: 32, min: 18, bold: true, color: data.accent, gap: 12 },
    data.address && { value: data.address, size: 18, min: 11, bold: true, color: INK, gap: 10 },
    data.stats && { value: data.stats, size: 13, min: 9, bold: false, color: SOFT, gap: 8 },
  ].filter(Boolean);
  for (const r of rows) {
    const f = fitLine(metrics, r.value, r.size, r.min, r.bold, CW);
    ops.push(centerText(metrics, PAGE_W / 2, y + f.size * ASCENT, f.text, f.size, r.bold, r.color));
    y += f.size * ASCENT + r.gap;
  }

  ops.push(...agentBlock(data, metrics, BOTTOM).ops);
  return ops;
}

function brochureBack(data, metrics) {
  const ops = [];
  let y = MARGIN;
  const h = fitLine(metrics, "ABOUT THIS HOME", 20, 14, true, CW);
  ops.push(text(MARGIN, y + h.size * ASCENT, h.text, h.size, true, data.accent));
  y += h.size * ASCENT + 10;
  const sub = [data.address, data.price].filter(Boolean).join("  |  ");
  if (sub) {
    const f = fitLine(metrics, sub, 11.5, 8, true, CW);
    ops.push(text(MARGIN, y + f.size * ASCENT, f.text, f.size, true, INK));
    y += f.size * ASCENT + 7;
  }
  if (data.stats) {
    const f = fitLine(metrics, data.stats, 10.5, 8, false, CW);
    ops.push(text(MARGIN, y + f.size * ASCENT, f.text, f.size, false, SOFT));
    y += f.size * ASCENT + 7;
  }
  y += 6;
  ops.push({ type: "line", x1: MARGIN, y1: y, x2: MARGIN + CW, y2: y, color: data.accent, width: 1.5 });
  y += 14;

  const footerLines = data.footer ? wrap(metrics, data.footer, 7.5, false, CW, 2).lines : [];
  const footer = footerBlock(metrics, footerLines, 7.5, SOFT);
  const block = agentBlock(data, metrics, (footerLines.length ? footer.top : BOTTOM) - 10);
  const bodyEnd = block.top - 12;

  const { cover, back } = brochurePhotoSplit(data.thumbCount);
  const keys = Array.from({ length: back }, (_, i) => `thumb${cover + i}`);
  const rows = keys.length > 3 ? 2 : keys.length ? 1 : 0;
  // The photos keep at least this much; the write-up gets the rest.
  const gridMin = rows * 96 + Math.max(0, rows - 1) * 8;
  const room = bodyEnd - y - (rows ? gridMin + 14 : 0);

  // Largest type that fits the whole write-up, in two columns once it's long.
  const words = String(data.description || "").split(/\s+/).filter(Boolean).length;
  const cols = words > 90 ? 2 : 1;
  const gutter = 22;
  const colW = (CW - gutter * (cols - 1)) / cols;
  let size = 12;
  let flow = flowText(metrics, data.description, size, colW, cols, room);
  while (flow.truncated && size > 8.5) {
    size -= 0.5;
    flow = flowText(metrics, data.description, size, colW, cols, room);
  }
  if (flow.truncated && flow.placed.length) {
    const last = flow.placed[flow.placed.length - 1];
    last.value = truncate(metrics, last.value.replace(/[\s,;:.]+$/, "") + ELLIPSIS, size, false, colW);
  }
  for (const l of flow.placed) ops.push(text(MARGIN + l.col * (colW + gutter), y + l.top + size * ASCENT, l.value, size, false, INK));

  if (rows) {
    const top = y + (flow.placed.length ? flow.height + 14 : 0);
    const height = Math.min(bodyEnd - top, rows * 180);
    ops.push(...photoGrid(keys, top, height));
  }

  ops.push(...block.ops, ...footer.ops);
  return { ops, descriptionTruncated: flow.truncated };
}

/**
 * Takes the same `data` as layoutFlyer. `description` may hold line breaks,
 * and `thumbCount` goes up to nine.
 * @returns { pages: [ops, ops], descriptionTruncated }
 */
export function layoutBrochure(data, metrics) {
  const back = brochureBack(data, metrics);
  return { pages: [brochureCover(data, metrics), back.ops], descriptionTruncated: back.descriptionTruncated };
}

export const SIGN_IN_ROWS = 15;
export const SIGN_IN_COLUMNS = [
  { label: "Name", w: 140 },
  { label: "Phone", w: 96 },
  { label: "Email", w: 150 },
  { label: "Working with an agent? (Y/N)", w: 72 },
  { label: "Notes", w: 82 },
];

/**
 * Light on ink: no filled areas, one thin accent rule, everything else
 * black/gray line work, so it prints cleanly in black and white.
 *
 * @param data { accent, title, address, dateLine, timeLine, hostLine,
 *               privacyNote, footer, logoAspect }
 */
export function layoutSignIn(data, metrics) {
  const ops = [];
  let y = MARGIN;

  let headerRight = MARGIN + CW;
  if (data.logoAspect) {
    const box = containBox(data.logoAspect, 110, 40);
    ops.push({ type: "image", key: "logo", x: MARGIN + CW - box.w, y, w: box.w, h: box.h, fit: "contain" });
    headerRight -= box.w + 16;
  }
  const headerW = headerRight - MARGIN;

  const t = fitLine(metrics, "Open House Sign-In", 22, 14, true, headerW);
  ops.push(text(MARGIN, y + t.size * ASCENT, t.text, t.size, true, INK));
  y += t.size * ASCENT + 12;

  if (data.address) {
    const a = fitLine(metrics, data.address, 13, 9, true, headerW);
    ops.push(text(MARGIN, y + a.size * ASCENT, a.text, a.size, true, INK));
    y += a.size * ASCENT + 7;
  }
  const when = [data.dateLine, data.timeLine].filter(Boolean).join(" · ");
  if (when) {
    const w = fitLine(metrics, when, 11, 8, false, CW);
    ops.push(text(MARGIN, y + w.size * ASCENT, w.text, w.size, false, INK));
    y += w.size * ASCENT + 7;
  }
  if (data.hostLine) {
    const h = fitLine(metrics, data.hostLine, 9.5, 7, false, CW);
    ops.push(text(MARGIN, y + h.size * ASCENT, h.text, h.size, false, SOFT));
    y += h.size * ASCENT + 4;
  }
  y = Math.max(y, MARGIN + (data.logoAspect ? 40 : 0)) + 8;
  ops.push({ type: "line", x1: MARGIN, y1: y, x2: MARGIN + CW, y2: y, color: data.accent, width: 2 });
  y += 16;

  // ---- Footer first, so the table can take exactly the room that's left ----
  const footerLines = [
    ...(data.footer ? wrap(metrics, data.footer, 7, false, CW, 2).lines : []),
  ];
  const footer = footerBlock(metrics, footerLines, 7, SOFT);
  const privacyBottom = (footerLines.length ? footer.top : BOTTOM) - 4;
  const privacy = fitLine(metrics, data.privacyNote || "", 8.5, 6.5, true, CW);
  if (privacy.text) ops.push(centerText(metrics, PAGE_W / 2, privacyBottom - privacy.size * DESCENT, privacy.text, privacy.size, true, INK));
  const tableBottom = privacyBottom - privacy.size - 12;

  // ---- Table ----
  const headerSize = 8.5;
  const headerLeading = 10;
  const cellPad = 5;
  const headerLines = SIGN_IN_COLUMNS.map((c) => wrap(metrics, c.label, headerSize, true, c.w - cellPad * 2, 3).lines);
  const headerH = 10 + Math.max(...headerLines.map((l) => l.length)) * headerLeading;
  const tableTop = y;
  const rowH = Math.min(40, Math.floor(((tableBottom - tableTop - headerH) / SIGN_IN_ROWS) * 2) / 2);
  const tableH = headerH + rowH * SIGN_IN_ROWS;

  let x = MARGIN;
  SIGN_IN_COLUMNS.forEach((c, i) => {
    headerLines[i].forEach((line, j) => {
      ops.push(text(x + cellPad, tableTop + 6 + headerSize * ASCENT + j * headerLeading, line, headerSize, true, INK));
    });
    x += c.w;
  });
  ops.push({ type: "line", x1: MARGIN, y1: tableTop + headerH, x2: MARGIN + CW, y2: tableTop + headerH, color: INK, width: 1 });
  for (let r = 1; r < SIGN_IN_ROWS; r++) {
    const ry = tableTop + headerH + r * rowH;
    ops.push({ type: "line", x1: MARGIN, y1: ry, x2: MARGIN + CW, y2: ry, color: RULE, width: 0.6 });
  }
  x = MARGIN;
  SIGN_IN_COLUMNS.slice(0, -1).forEach((c) => {
    x += c.w;
    ops.push({ type: "line", x1: x, y1: tableTop, x2: x, y2: tableTop + tableH, color: RULE, width: 0.6 });
  });
  // Inset by half the stroke so the border's outer edge sits on the margin.
  const border = 0.9;
  ops.push({ type: "rect", x: MARGIN + border / 2, y: tableTop, w: CW - border, h: tableH, stroke: SOFT, lineWidth: border });

  ops.push(...footer.ops);
  return { ops, rowHeight: rowH };
}

// The page area each operation covers — what the margin test checks, and
// handy for debugging a layout that runs off the page.
export function opBounds(op, metrics) {
  switch (op.type) {
    case "rect": {
      const half = op.stroke ? (op.lineWidth || 1) / 2 : 0;
      return { x0: op.x - half, y0: op.y - half, x1: op.x + op.w + half, y1: op.y + op.h + half };
    }
    case "image":
      return { x0: op.x, y0: op.y, x1: op.x + op.w, y1: op.y + op.h };
    case "qr":
      return { x0: op.x, y0: op.y, x1: op.x + op.size, y1: op.y + op.size };
    case "line": {
      const half = op.width / 2;
      return { x0: Math.min(op.x1, op.x2) - (op.y1 === op.y2 ? 0 : half), y0: Math.min(op.y1, op.y2) - (op.y1 === op.y2 ? half : 0), x1: Math.max(op.x1, op.x2) + (op.y1 === op.y2 ? 0 : half), y1: Math.max(op.y1, op.y2) + (op.y1 === op.y2 ? half : 0) };
    }
    case "text":
      return { x0: op.x, y0: op.y - op.size * ASCENT, x1: op.x + metrics.width(op.text, op.size, op.bold), y1: op.y + op.size * DESCENT };
    default:
      return null;
  }
}
