// Canvas layouts for the Local tool that work from lists, questions and
// two-sided comparisons. Each draws everything above the contact band, in the
// box { w, h } — h already excludes that band.
import { UI, WHITE, mixWithWhite, roundRect, scriptFontCss, wrapText } from "./shared.jsx";
import { ellipsizeLines, listLines } from "./lib/localPost.mjs";
import { HOLIDAY_PHOTO, holidayGreeting } from "./lib/holidayGreetings.mjs";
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

// ---- Holiday Greeting: a big script greeting framed by the holiday's shapes ----

// Each draws one shape of about size s, centered on 0,0, in the current fill.
function heartShape(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.45);
  ctx.bezierCurveTo(-s * 0.75, -s * 0.05, -s * 0.4, -s * 0.6, 0, -s * 0.2);
  ctx.bezierCurveTo(s * 0.4, -s * 0.6, s * 0.75, -s * 0.05, 0, s * 0.45);
  ctx.fill();
}

function starShape(ctx, s, points, inner) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? s * inner : s * 0.5;
    const a = (i * Math.PI) / points - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

const MOTIFS = {
  hearts: heartShape,
  stars: (ctx, s) => starShape(ctx, s, 5, 0.2),
  sparkles: (ctx, s) => starShape(ctx, s * 1.15, 4, 0.13),
  confetti: (ctx, s, i) => {
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (i % 3 === 1) ctx.fillRect(-s * 0.35, -s * 0.1, s * 0.7, s * 0.2);
    else starShape(ctx, s * 0.8, 4, 0.13);
  },
  snow: (ctx, s) => {
    ctx.lineWidth = s * 0.07;
    ctx.lineCap = "round";
    for (let arm = 0; arm < 6; arm++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -s * 0.5);
      ctx.moveTo(-s * 0.13, -s * 0.44);
      ctx.lineTo(0, -s * 0.3);
      ctx.lineTo(s * 0.13, -s * 0.44);
      ctx.stroke();
    }
  },
  flowers: (ctx, s) => {
    for (let petal = 0; petal < 5; petal++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.31, s * 0.15, s * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  },
  clovers: (ctx, s) => {
    ctx.lineWidth = s * 0.06;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 0.05, s * 0.35, s * 0.2, s * 0.55);
    ctx.stroke();
    ctx.rotate(Math.PI / 4);
    for (let leaf = 0; leaf < 4; leaf++) {
      ctx.rotate(Math.PI / 2);
      ctx.save();
      ctx.translate(0, -s * 0.25);
      heartShape(ctx, s * 0.5);
      ctx.restore();
    }
  },
  leaves: (ctx, s) => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.42, -s * 0.1, 0, s * 0.35);
    ctx.quadraticCurveTo(-s * 0.42, -s * 0.1, 0, -s * 0.5);
    ctx.fill();
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, s * 0.3);
    ctx.lineTo(0, s * 0.55);
    ctx.stroke();
  },
  ghosts: (ctx, s) => {
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.32, Math.PI, 0);
    ctx.lineTo(s * 0.32, s * 0.45);
    [0.16, 0, -0.16, -0.32].forEach((x, i) => ctx.lineTo(s * x, s * (i % 2 ? 0.45 : 0.32)));
    ctx.closePath();
    // Eyes are holes, so whatever is behind the ghost shows through.
    [-0.12, 0.12].forEach((x) => {
      ctx.moveTo(s * (x + 0.05), -s * 0.1);
      ctx.arc(s * x, -s * 0.1, s * 0.05, 0, Math.PI * 2);
    });
    ctx.fill("evenodd");
  },
};

// Where the shapes sit, as fractions of the box: [x, y, size, tilt, opacity].
// Kept to the edges, clear of the greeting in the middle.
const MOTIF_SPOTS = [
  [0.12, 0.13, 1, -0.3, 0.95], [0.27, 0.09, 0.55, 0.4, 0.6], [0.42, 0.14, 0.7, -0.15, 0.8], [0.6, 0.09, 0.6, 0.3, 0.65], [0.74, 0.14, 0.75, -0.4, 0.85], [0.89, 0.12, 1, 0.25, 0.95],
  [0.08, 0.29, 0.5, 0.2, 0.55], [0.92, 0.3, 0.55, -0.3, 0.6], [0.08, 0.71, 0.55, -0.2, 0.6], [0.92, 0.7, 0.5, 0.35, 0.55],
  [0.11, 0.88, 1, 0.3, 0.95], [0.26, 0.92, 0.6, -0.35, 0.65], [0.41, 0.87, 0.7, 0.15, 0.8], [0.58, 0.92, 0.55, -0.25, 0.6], [0.73, 0.87, 0.75, 0.35, 0.85], [0.88, 0.88, 1, -0.25, 0.95],
];

// The accent mixed toward near-black, for backgrounds and text built from it.
function darken(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c, to) => Math.round(c + (to - c) * amount);
  return `rgb(${mix((n >> 16) & 255, 20)}, ${mix((n >> 8) & 255, 14)}, ${mix(n & 255, 10)})`;
}

// A white panel behind the text, for backgrounds too busy to read on.
const PANEL = { x: 0.13, y: 0.2, w: 0.74, h: 0.6 };

// Every background is made from the accent color, so all of them match the
// agent's branding. `paint` fills the box; `dark` ones put dark text and
// accent shapes on a light background, and `panel` ones sit the text on PANEL.
const HOLIDAY_PAINT = {
  gradient: {
    paint: (ctx, w, h, u, accent) => {
      const fill = ctx.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, darken(accent, 0.12));
      fill.addColorStop(1, darken(accent, 0.5));
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
    },
  },
  soft: {
    dark: true,
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = mixWithWhite(accent, 0.86);
      ctx.fillRect(0, 0, w, h);
    },
  },
  night: {
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = darken(accent, 0.82);
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.62);
      glow.addColorStop(0, darken(accent, 0.42));
      glow.addColorStop(1, darken(accent, 0.82));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    },
  },
  lights: {
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = darken(accent, 0.45);
      ctx.fillRect(0, 0, w, h);
      // Golden-ratio steps scatter the circles evenly, and the same way in
      // every render, so the download matches the preview.
      for (let i = 0; i < 34; i++) {
        ctx.beginPath();
        ctx.arc(((i * 0.618) % 1) * w, ((i + 0.5) / 34) * h, u * (0.03 + ((i * 0.37) % 1) * 0.075), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${0.04 + ((i * 0.23) % 1) * 0.09})`;
        ctx.fill();
      }
    },
  },
  burst: {
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = darken(accent, 0.38);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = darken(accent, 0.24);
      const reach = w + h;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.lineTo(w / 2 + Math.cos(a) * reach, h / 2 + Math.sin(a) * reach);
        ctx.lineTo(w / 2 + Math.cos(a + Math.PI / 16) * reach, h / 2 + Math.sin(a + Math.PI / 16) * reach);
        ctx.fill();
      }
    },
  },
  framed: {
    dark: true,
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = WHITE;
      ctx.fillRect(u * 0.03, u * 0.03, w - u * 0.06, h - u * 0.06);
      ctx.strokeStyle = accent;
      ctx.lineWidth = u * 0.004;
      ctx.strokeRect(u * 0.042, u * 0.042, w - u * 0.084, h - u * 0.084);
    },
  },
  stripes: {
    dark: true,
    panel: true,
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = darken(accent, 0.1);
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = darken(accent, 0.28);
      ctx.lineWidth = u * 0.06;
      for (let x = -h; x < w + h; x += u * 0.17) {
        ctx.beginPath();
        ctx.moveTo(x, h + u * 0.1);
        ctx.lineTo(x + h + u * 0.2, -u * 0.1);
        ctx.stroke();
      }
    },
  },
  plaid: {
    dark: true,
    panel: true,
    paint: (ctx, w, h, u, accent) => {
      ctx.fillStyle = darken(accent, 0.08);
      ctx.fillRect(0, 0, w, h);
      const step = u * 0.2;
      ctx.fillStyle = "rgba(20,14,10,0.2)";
      for (let x = 0; x < w; x += step) ctx.fillRect(x, 0, step / 2, h);
      for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, step / 2);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      for (let x = step * 0.75; x < w; x += step) ctx.fillRect(x, 0, u * 0.004, h);
      for (let y = step * 0.75; y < h; y += step) ctx.fillRect(0, y, w, u * 0.004);
    },
  },
};

export function drawHoliday(ctx, { w, h, form, drawPhoto, hasPhoto }) {
  const u = Math.min(w, h);
  const accent = form.accentColor;
  const bg = HOLIDAY_PAINT[form.holidayBg] || HOLIDAY_PAINT.gradient;
  const onPhoto = form.holidayBg === HOLIDAY_PHOTO && hasPhoto;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  if (onPhoto) {
    drawPhoto(0, 0, w, h);
    ctx.fillStyle = "rgba(20,14,10,0.52)";
    ctx.fillRect(0, 0, w, h);
  } else bg.paint(ctx, w, h, u, accent);
  ctx.restore();

  const shapeColor = bg.dark && !bg.panel ? accent : WHITE;
  const shape = MOTIFS[holidayGreeting(form.holiday).motif];
  MOTIF_SPOTS.forEach(([x, y, size, tilt, opacity], i) => {
    ctx.save();
    ctx.translate(x * w, y * h);
    ctx.rotate(tilt);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = shapeColor;
    ctx.strokeStyle = shapeColor;
    shape(ctx, u * 0.085 * size, i);
    ctx.restore();
  });

  if (bg.panel) {
    ctx.fillStyle = WHITE;
    roundRect(ctx, w * PANEL.x, h * PANEL.y, w * PANEL.w, h * PANEL.h, u * 0.025);
    ctx.fill();
  }
  const greetingColor = bg.dark ? darken(accent, 0.3) : WHITE;
  const messageColor = bg.dark ? UI.ink : WHITE;
  const textW = w * (bg.panel ? PANEL.w - 0.1 : 0.76);
  const greeting = fitText(ctx, form.holidayGreeting, { font: (s) => scriptFontCss(form.scriptFont, s), size: u * 0.19, maxW: textW, maxH: h * (bg.panel ? 0.34 : 0.44), leading: 1.12 });
  const message = fitText(ctx, form.holidayMessage, { font: SANS(600), size: u * 0.042, maxW: Math.min(textW, w * 0.72, u * 0.95), maxH: h * (bg.panel ? 0.14 : 0.18), leading: 1.4 });
  const hasMessage = !!(form.holidayMessage || "").trim();
  const gap = hasMessage ? Math.min(u * 0.04, h * 0.04) * (bg.panel ? 0.75 : 1) : 0;
  const top = (h - greeting.height - (hasMessage ? gap * 2 + message.height : 0)) / 2;
  drawFitted(ctx, greeting, w / 2, top, greetingColor, "center");
  if (!hasMessage) return;
  ctx.fillStyle = greetingColor;
  ctx.fillRect(w / 2 - u * 0.05, top + greeting.height + gap, u * 0.1, Math.max(2, u * 0.004));
  drawFitted(ctx, message, w / 2, top + greeting.height + gap * 2, messageColor, "center");
}
