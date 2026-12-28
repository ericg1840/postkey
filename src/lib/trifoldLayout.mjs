// The trifold listing brochure: one US Letter sheet on its side, printed both
// sides and folded in thirds. Same operation list as openHouseLayout.mjs. A
// text op's `bold` is its style: false, true, "serif" or "italic".
//
// Panels, left to right:
//   page 1 (outside): flap (folds in), back, front cover
//   page 2 (inside):  three panels read as one spread
import { wrap, fitLine, truncate, containBox, ASCENT, DESCENT } from "./openHouseLayout.mjs";

export const TRI_W = 792;
export const TRI_H = 612;
export const PANEL_W = TRI_W / 3;
// Inside each panel. Two of these meet at a fold.
export const TRI_PAD = 24;
export const TRIFOLD_MAX_PHOTOS = 6;

const W = PANEL_W - TRI_PAD * 2;
const TOP = TRI_PAD;
const BOTTOM = TRI_H - TRI_PAD;
const INK = "#1B2430";
const SOFT = "#5B6472";
const RULE = "#C9CED6";
const TINT = "#F1EFEB";

const text = (x, y, value, size, bold, color) => ({ type: "text", x, y, text: value, size, bold, color });
const rule = (x, y, w, color = RULE, width = 0.75) => ({ type: "line", x1: x, y1: y, x2: x + w, y2: y, color, width });
const photo = (key, x, y, w, h) => ({ type: "image", key, x, y, w, h, fit: "cover" });

// One centered line, shrunk to fit. Returns the y below it.
function centered(ops, metrics, x, y, value, size, min, style, color, gap) {
  if (!value) return y;
  const f = fitLine(metrics, value, size, min, style, W);
  ops.push(text(x + (W - metrics.width(f.text, f.size, style)) / 2, y + f.size * ASCENT, f.text, f.size, style, color));
  return y + f.size * ASCENT + gap;
}

function cover(data, metrics, x) {
  const ops = [];
  let y = TOP;
  ops.push(rule(x, y + 0.5, W, data.accent, 1));
  y = centered(ops, metrics, x, y + 10, data.title || "FOR SALE", 28, 14, "serif", INK, 10);
  ops.push(rule(x, y, W, data.accent, 1));
  y += 8;

  // The name band along the bottom; price and address sit just above it.
  const bandH = 52;
  const bandTop = BOTTOM - bandH;
  const words = [];
  let wy = 0;
  wy = centered(words, metrics, x, wy, data.price, 24, 13, "serif", data.accent, 9);
  wy = centered(words, metrics, x, wy, data.address, 11.5, 7, false, INK, 7);
  wy = centered(words, metrics, x, wy, data.stats, 9.5, 7, false, SOFT, 6);
  const wordsTop = bandTop - (wy ? wy + 6 : 0);
  ops.push(...words.map((o) => ({ ...o, y: o.y + wordsTop })));
  if (data.heroAspect) ops.push(photo("hero", x, y, W, wordsTop - 10 - y));

  const agent = data.agent || {};
  if (agent.name || data.hasHeadshot) {
    ops.push({ type: "rect", x, y: bandTop, w: W, h: bandH, fill: TINT });
    const d = 42;
    const nameW = W - 20 - (data.hasHeadshot ? d + 8 : 0);
    if (data.hasHeadshot) ops.push({ type: "image", key: "headshot", x: x + W - d - 8, y: bandTop + (bandH - d) / 2, w: d, h: d, fit: "cover", circle: true });
    if (agent.name) {
      const f = fitLine(metrics, agent.name, 17, 9, "italic", nameW);
      ops.push(text(x + 10, bandTop + bandH / 2 + f.size * 0.3, f.text, f.size, "italic", INK));
    }
  }
  return ops;
}

function backPanel(data, metrics, x, key) {
  const ops = [];
  let y = TOP;
  if (key) {
    ops.push(photo(key, x, y, W, 170));
    y += 184;
  }
  y = centered(ops, metrics, x, y, "Schedule a Showing", 19, 12, "italic", INK, 12);
  ops.push(rule(x + W / 2 - 24, y, 48, data.accent, 1.5));
  y += 14;
  const agent = data.agent || {};
  y = centered(ops, metrics, x, y, agent.name, 13, 8, true, INK, 7);
  y = centered(ops, metrics, x, y, agent.brokerage, 9.5, 7, false, SOFT, 9);
  y = centered(ops, metrics, x, y, agent.phone, 15, 8, true, data.accent, 8);
  y = centered(ops, metrics, x, y, agent.email, 9.5, 7, false, INK, 7);
  centered(ops, metrics, x, y, data.website, 9.5, 7, false, INK, 7);

  // Bottom up: footer, then the logo, then the QR code above them.
  let bottom = BOTTOM;
  const footer = data.footer ? wrap(metrics, data.footer, 7, false, W, 4).lines : [];
  for (let i = footer.length - 1; i >= 0; i--) {
    const f = footer[i];
    ops.push(text(x + (W - metrics.width(f, 7, false)) / 2, bottom - 7 * DESCENT, f, 7, false, SOFT));
    bottom -= 9.5;
  }
  bottom -= footer.length ? 6 : 0;
  if (data.logoAspect) {
    const box = containBox(data.logoAspect, 100, 34);
    ops.push({ type: "image", key: "logo", x: x + (W - box.w) / 2, y: bottom - box.h, w: box.w, h: box.h, fit: "contain" });
    bottom -= box.h + 10;
  }
  if (data.qr) {
    const size = 62;
    const caption = "Scan for my page";
    ops.push(text(x + (W - metrics.width(caption, 7, false)) / 2, bottom - 7 * DESCENT, caption, 7, false, SOFT));
    ops.push({ type: "qr", x: x + (W - size) / 2, y: bottom - 11 - size, size, count: data.qr.count, dark: data.qr.dark });
  }
  return ops;
}

function flap(data, metrics, x, key) {
  const ops = [];
  let y = TOP;
  const h = fitLine(metrics, "At a Glance", 24, 14, "italic", W);
  ops.push(text(x, y + h.size * ASCENT, h.text, h.size, "italic", INK));
  y += h.size * ASCENT + 12;
  ops.push(rule(x, y, W, data.accent, 1.5));
  y += 18;

  const facts = [
    data.price && ["OFFERED AT", data.price],
    ...String(data.stats || "").split(" · ").filter(Boolean).map((s) => {
      const [first, ...rest] = s.split(" ");
      return [rest.join(" ").toUpperCase(), first];
    }),
  ].filter(Boolean);
  for (const [label, value] of facts) {
    const l = fitLine(metrics, label, 8.5, 6.5, true, W);
    ops.push(text(x, y + l.size * ASCENT, l.text, l.size, true, data.accent));
    y += l.size * ASCENT + 8;
    const v = fitLine(metrics, value, 22, 11, "serif", W);
    ops.push(text(x, y + v.size * ASCENT, v.text, v.size, "serif", INK));
    y += v.size * ASCENT + 10;
    ops.push(rule(x, y, W));
    y += 12;
  }
  if (data.address) {
    wrap(metrics, data.address, 11, "serif", W, 2).lines.forEach((line) => {
      ops.push(text(x, y + 11 * ASCENT, line, 11, "serif", SOFT));
      y += 14;
    });
    y += 8;
  }
  if (key && BOTTOM - y >= 90) ops.push(photo(key, x, y, W, BOTTOM - y));
  return ops;
}

// Pours the write-up down a list of columns ({ x, y, h }), keeping paragraph
// breaks.
function pour(metrics, value, size, columns) {
  const leading = size * 1.36;
  const lines = [];
  let gap = false;
  for (const raw of String(value || "").split("\n")) {
    if (!raw.trim()) { gap = lines.length > 0; continue; }
    wrap(metrics, raw, size, "serif", W).lines.forEach((l, i) => lines.push({ value: l, gap: i === 0 && gap }));
    gap = false;
  }
  const ops = [];
  const used = columns.map(() => 0);
  let col = 0;
  let y = 0;
  for (const l of lines) {
    let top = y + (l.gap && y > 0 ? leading / 2 : 0);
    while (col < columns.length && top + size > columns[col].h) { col++; top = 0; y = 0; }
    if (col === columns.length) {
      const last = ops[ops.length - 1];
      if (last) last.text = truncate(metrics, `${last.text.replace(/[\s,;:.]+$/, "")}…`, size, "serif", W);
      return { ops, used, truncated: true };
    }
    ops.push(text(columns[col].x, columns[col].y + top + size * ASCENT, l.value, size, "serif", INK));
    y = top + leading;
    used[col] = y;
  }
  return { ops, used, truncated: false };
}

function inside(data, metrics, keys) {
  const [tall, ...rest] = keys;
  const xs = [0, 1, 2].map((i) => i * PANEL_W + TRI_PAD);
  const ops = [];

  const h = fitLine(metrics, "About This Home", 24, 14, "italic", W);
  ops.push(text(xs[0], TOP + h.size * ASCENT, h.text, h.size, "italic", INK));
  const headY = TOP + h.size * ASCENT + 12;
  ops.push(rule(xs[0], headY, W, data.accent, 1.5));
  const textTop = headY + 14;

  // Room held back under the right column so its photos always print.
  const reserve = rest.length ? rest.length * 120 + (rest.length - 1) * 8 + 12 : 0;
  const columns = [
    { x: xs[0], y: textTop, h: BOTTOM - textTop },
    // With no photo for the middle panel, the write-up runs through it.
    ...(tall ? [] : [{ x: xs[1], y: TOP, h: BOTTOM - TOP }]),
    { x: xs[2], y: TOP, h: BOTTOM - TOP - reserve },
  ];
  let size = 12;
  let flow = pour(metrics, data.description, size, columns);
  while (flow.truncated && size > 8.5) {
    size -= 0.5;
    flow = pour(metrics, data.description, size, columns);
  }
  ops.push(...flow.ops);
  if (tall) ops.push(photo(tall, xs[1], TOP, W, BOTTOM - TOP));

  if (rest.length) {
    const used = flow.used[columns.length - 1];
    const top = TOP + (used ? used + 12 : 0);
    const each = (BOTTOM - top - 8 * (rest.length - 1)) / rest.length;
    rest.forEach((key, i) => ops.push(photo(key, xs[2], top + i * (each + 8), W, each)));
  }
  return { ops, truncated: flow.truncated };
}

/**
 * Takes the same `data` as layoutBrochure plus `website`; `thumbCount` goes
 * up to five.
 * @returns { pages: [outside, inside], descriptionTruncated }
 */
export function layoutTrifold(data, metrics) {
  const n = Math.min(TRIFOLD_MAX_PHOTOS - 1, data.thumbCount || 0);
  // Which extra photo goes where, filled in this order: the tall inside
  // panel, the inside right, the flap, the back, then a second inside right.
  const key = (i) => (i < n ? `thumb${i}` : null);
  const outside = [
    ...flap(data, metrics, TRI_PAD, key(2)),
    ...backPanel(data, metrics, PANEL_W + TRI_PAD, key(3)),
    ...cover(data, metrics, PANEL_W * 2 + TRI_PAD),
  ];
  const spread = inside(data, metrics, [key(0), ...[key(1), key(4)].filter(Boolean)]);
  return { pages: [outside, spread.ops], descriptionTruncated: spread.truncated };
}
