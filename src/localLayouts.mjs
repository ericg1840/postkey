// Canvas layouts for the Local tool that work from lists, questions and
// two-sided comparisons. Each draws everything above the contact band, in the
// box { w, h } — h already excludes that band.
import { UI, WHITE, mixWithWhite, roundRect, wrapText } from "./shared.jsx";
import { ellipsizeLines, listLines } from "./lib/localPost.mjs";
import { parseScheduleLine } from "./lib/localTemplates.mjs";

const SANS = (weight) => (size) => `${weight} ${size}px "Montserrat", sans-serif`;
const SERIF = (size) => `800 ${size}px "Playfair Display", serif`;

// Wraps `text` at the largest size, from `size` down to 45% of it, that fits
// maxW x maxH; if even the smallest doesn't, the last line ends in "…".
function fitText(ctx, text, { font, size, maxW, maxH, leading = 1.3 }) {
  const min = size * 0.45;
  for (let s = size; ; s = Math.max(min, s * 0.94)) {
    ctx.font = font(s);
    const lines = wrapText(ctx, text || "", maxW);
    const lineH = s * leading;
    const fits = lines.length * lineH <= maxH && lines.every((l) => ctx.measureText(l).width <= maxW);
    if (fits || s <= min) {
      const kept = ellipsizeLines(lines, Math.max(1, Math.floor(maxH / lineH)));
      return { lines: kept, size: s, lineH, height: kept.length * lineH, font: font(s) };
    }
  }
}

// Draws a fitText result with its block starting at `top`.
function drawFitted(ctx, fit, x, top, color, align = "left") {
  ctx.font = fit.font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  fit.lines.forEach((line, i) => ctx.fillText(line, x, top + i * fit.lineH + fit.lineH / 2 + fit.size * 0.35));
  ctx.textAlign = "left";
}

function pill(ctx, text, x, y, height, bg, color, align = "left") {
  const size = height * 0.48;
  ctx.font = SANS(800)(size);
  const width = ctx.measureText(text).width + height;
  const left = align === "center" ? x - width / 2 : x;
  ctx.fillStyle = bg;
  roundRect(ctx, left, y, width, height, height / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, left + height / 2, y + height / 2 + size * 0.35);
}

// ---- Step by Step: photo strip, title band, numbered rows ----
export function drawSteps(ctx, { w, h, form, drawPhoto }) {
  const u = Math.min(w, h);
  const wide = w > h * 1.3;
  // Landscape has no height to stack in, so the photo and title sit beside
  // the steps there instead of above them.
  const photoW = wide ? w * 0.38 : w;
  const photoH = wide ? h : h * 0.3;
  drawPhoto(0, 0, photoW, photoH);

  const title = fitText(ctx, form.subject, { font: SERIF, size: u * 0.068, maxW: photoW * 0.84, maxH: wide ? h * 0.4 : u * 0.17, leading: 1.15 });
  const bandH = title.height + u * 0.06;
  const bandY = wide ? (h - bandH) / 2 : photoH - bandH * 0.35;
  ctx.fillStyle = WHITE;
  ctx.fillRect(wide ? photoW : 0, wide ? 0 : photoH, w, h);
  ctx.fillStyle = form.accentColor;
  ctx.fillRect(0, bandY, photoW, bandH);
  drawFitted(ctx, title, photoW / 2, bandY + (bandH - title.height) / 2, WHITE, "center");

  const steps = listLines(form.listItems, 5);
  const x = (wide ? photoW : 0) + w * 0.07;
  const top = wide ? h * 0.05 : bandY + bandH + u * 0.025;
  const rowH = Math.min((h - top - u * 0.025) / Math.max(steps.length, 1), u * 0.2);
  const startY = top + (h - u * 0.025 - top - rowH * steps.length) / 2;
  const r = Math.min(rowH * 0.36, u * 0.045);
  steps.forEach((step, i) => {
    const cy = startY + rowH * (i + 0.5);
    if (i < steps.length - 1) {
      ctx.fillStyle = mixWithWhite(form.accentColor, 0.65);
      ctx.fillRect(x + r - u * 0.002, cy, u * 0.004, rowH);
    }
    ctx.beginPath();
    ctx.arc(x + r, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = form.accentColor;
    ctx.fill();
    ctx.font = SANS(800)(r * 1.05);
    ctx.fillStyle = WHITE;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), x + r, cy + r * 0.37);
    ctx.textAlign = "left";
    const textX = x + r * 2 + u * 0.035;
    const text = fitText(ctx, step, { font: SANS(700), size: u * 0.04, maxW: w - textX - w * 0.05, maxH: rowH * 0.88 });
    drawFitted(ctx, text, textX, cy - text.height / 2, UI.ink);
  });
}

// ---- Myth vs. Fact: dark half over accent half (side by side in landscape) ----
export function drawMyth(ctx, { w, h, form }) {
  const u = Math.min(w, h);
  const wide = w > h * 1.3;
  const headH = form.subject ? u * 0.13 : 0;
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, w, headH);
  if (form.subject) {
    const head = fitText(ctx, form.subject, { font: SERIF, size: u * 0.06, maxW: w * 0.88, maxH: headH * 0.8, leading: 1.1 });
    drawFitted(ctx, head, w / 2, (headH - head.height) / 2, UI.ink, "center");
  }

  const bodyH = h - headH;
  const boxes = wide
    ? [{ x: 0, y: headH, w: w / 2, h: bodyH }, { x: w / 2, y: headH, w: w / 2, h: bodyH }]
    : [{ x: 0, y: headH, w, h: bodyH / 2 }, { x: 0, y: headH + bodyH / 2, w, h: bodyH / 2 }];
  const sides = [
    { label: form.mythLabel, text: form.mythText, bg: UI.ink, pillBg: "rgba(255,255,255,0.16)", pillInk: WHITE },
    { label: form.factLabel, text: form.factText, bg: form.accentColor, pillBg: WHITE, pillInk: UI.ink },
  ];
  sides.forEach((side, i) => {
    const box = boxes[i];
    ctx.fillStyle = side.bg;
    // +1 so rounding can't leave a hairline between the two halves.
    ctx.fillRect(box.x, box.y, box.w + 1, box.h + 1);
    const pillH = side.label ? u * 0.06 : 0;
    const gap = pillH ? u * 0.03 : 0;
    const text = fitText(ctx, side.text, { font: SANS(700), size: u * 0.058, maxW: box.w * 0.84, maxH: box.h * 0.88 - pillH - gap, leading: 1.28 });
    const top = box.y + (box.h - pillH - gap - text.height) / 2;
    if (side.label) pill(ctx, side.label.toUpperCase(), box.x + box.w / 2, top, pillH, side.pillBg, side.pillInk, "center");
    drawFitted(ctx, text, box.x + box.w / 2, top + pillH + gap, WHITE, "center");
  });
}

// ---- Q&A: the question and answer as two chat bubbles ----
export function drawQA(ctx, { w, h, form }) {
  const u = Math.min(w, h);
  ctx.fillStyle = mixWithWhite(form.accentColor, 0.82);
  ctx.fillRect(0, 0, w, h);

  const bubbleW = w * 0.8;
  const pad = u * 0.045;
  const gap = u * 0.06;
  const margin = u * 0.07;
  const room = h - margin * 2 - gap - pad * 4;
  const q = fitText(ctx, form.question, { font: SERIF, size: u * 0.07, maxW: bubbleW - pad * 2, maxH: room * 0.45, leading: 1.2 });
  const a = fitText(ctx, form.answer, { font: SANS(600), size: u * 0.046, maxW: bubbleW - pad * 2, maxH: room - q.height, leading: 1.38 });
  const qH = q.height + pad * 2, aH = a.height + pad * 2;
  const qY = (h - qH - gap - aH) / 2;
  const left = w * 0.06, right = w * 0.94 - bubbleW;

  const bubble = (x, y, height, color, tailX, dir) => {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, bubbleW, height, u * 0.035);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailX, y + height - 1);
    ctx.lineTo(tailX + dir * u * 0.055, y + height - 1);
    ctx.lineTo(tailX, y + height + u * 0.035);
    ctx.fill();
  };
  bubble(left, qY, qH, WHITE, left + u * 0.06, 1);
  drawFitted(ctx, q, left + pad, qY + pad, UI.ink);
  const aY = qY + qH + gap;
  bubble(right, aY, aH, form.accentColor, right + bubbleW - u * 0.06, -1);
  drawFitted(ctx, a, right + pad, aY + pad, WHITE);
}

// ---- Schedule: headline over a darkened photo, one card per date or time ----
export function drawSchedule(ctx, { w, h, form, drawPhoto }) {
  const u = Math.min(w, h);
  drawPhoto(0, 0, w, h);
  ctx.fillStyle = "rgba(20,14,10,0.55)";
  ctx.fillRect(0, 0, w, h);

  const rows = listLines(form.listItems, 6).map(parseScheduleLine);
  const head = fitText(ctx, form.subject, { font: SERIF, size: u * 0.08, maxW: w * 0.86, maxH: h * 0.22, leading: 1.15 });
  const gap = u * 0.018;
  const headGap = u * 0.045;
  const margin = u * 0.06;
  const room = h - margin * 2 - head.height - headGap;
  const rowH = Math.min(u * 0.13, (room - gap * (rows.length - 1)) / Math.max(rows.length, 1));
  const blockH = head.height + headGap + rows.length * rowH + Math.max(0, rows.length - 1) * gap;
  const top = (h - blockH) / 2;
  drawFitted(ctx, head, w / 2, top, WHITE, "center");

  const x = w * 0.07, rowW = w * 0.86;
  const tagW = rows.some((r) => r.when) ? rowW * 0.23 : 0;
  rows.forEach((row, i) => {
    const y = top + head.height + headGap + i * (rowH + gap);
    ctx.save();
    roundRect(ctx, x, y, rowW, rowH, u * 0.014);
    ctx.clip();
    ctx.fillStyle = WHITE;
    ctx.fillRect(x, y, rowW, rowH);
    if (row.when) {
      ctx.fillStyle = form.accentColor;
      ctx.fillRect(x, y, tagW, rowH);
    }
    ctx.restore();
    if (row.when) {
      const when = fitText(ctx, row.when.toUpperCase(), { font: SANS(800), size: u * 0.036, maxW: tagW * 0.84, maxH: rowH * 0.86, leading: 1.15 });
      drawFitted(ctx, when, x + tagW / 2, y + (rowH - when.height) / 2, WHITE, "center");
    }
    const textX = x + (row.when ? tagW : 0) + u * 0.03;
    const what = fitText(ctx, row.what, { font: SANS(700), size: u * 0.036, maxW: x + rowW - textX - u * 0.025, maxH: rowH * 0.86, leading: 1.2 });
    drawFitted(ctx, what, textX, y + (rowH - what.height) / 2, UI.ink);
  });
}
