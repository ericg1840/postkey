// The slides after the cover in a listing carousel. Each design keeps its own
// background, type and photo treatment, so the set reads as one post. Every
// slide carries the brokerage's contact band, because slides get reshared and
// screenshotted on their own.
import {
  UI, WHITE, BLACK, drawContactBand, drawCover, drawHeadshotCircle, isLightColor, archedRect, scriptFontCss, wrapText,
} from "./shared.jsx";
import { detailStats, defaultClosingLine } from "./lib/carousel.mjs";
import { formatOpenHouseDate, formatTimeRange } from "./lib/openHouse.mjs";
import { ellipsizeLines } from "./lib/localPost.mjs";

const MONT = (weight) => (s) => `${weight} ${s}px "Montserrat", sans-serif`;
const SANS = (weight) => (s) => `${weight} ${s}px "Public Sans", sans-serif`;
const SERIF = (weight) => (s) => `${weight} ${s}px "Playfair Display", serif`;

// `photo` is how a photo slide is built: "full" puts the caption over the
// photo, the others set it on the background underneath.
function themeFor(form) {
  const script = (s) => scriptFontCss(form.scriptFont, s);
  switch (form.layout) {
    case "editorial": return { bg: form.editorialBg, photo: "arch", title: script };
    case "collage": return { bg: form.collageBg, photo: "inset", title: SERIF(900) };
    case "modern": return { bg: form.modernBg, photo: "flush", title: SERIF(700), caps: true };
    case "roundup": return { bg: form.roundupBg, photo: "inset", title: SERIF(400) };
    case "spotlight": return { bg: form.spotlightCardBg, photo: "flush", title: SANS(800) };
    case "angled": return { bg: WHITE, photo: "full", title: MONT(800), caption: "slant" };
    case "signature": return { bg: WHITE, photo: "full", title: script, caption: "shadow" };
    case "ribbon": return { bg: WHITE, photo: "full", title: MONT(800), caption: "block" };
    default: return { bg: WHITE, photo: "full", title: SERIF(900), caption: "band" };
  }
}

// Wraps text at the largest size, down to 55% of `size`, that fits the box;
// if even that is too long the last line ends in "…".
export function fitBlock(ctx, text, { font, size, maxW, maxLines = 2, leading = 1.2 }) {
  const min = size * 0.55;
  for (let s = size; ; s = Math.max(min, s * 0.94)) {
    ctx.font = font(s);
    const lines = wrapText(ctx, text, maxW);
    const wide = lines.some((l) => ctx.measureText(l).width > maxW);
    if ((lines.length <= maxLines && !wide) || s <= min) {
      const kept = ellipsizeLines(lines, maxLines).map((line) => {
        let out = line;
        while (out.length > 2 && ctx.measureText(out).width > maxW) out = `${out.slice(0, -2)}…`;
        return out;
      });
      return { lines: kept, size: s, font: font(s), lineH: s * leading, height: kept.length * s * leading };
    }
  }
}

export function drawBlock(ctx, fit, x, top, color, align = "left") {
  ctx.font = fit.font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  fit.lines.forEach((line, i) => ctx.fillText(line, x, top + i * fit.lineH + fit.lineH / 2 + fit.size * 0.35));
  ctx.textAlign = "left";
}

function inkFor(bg) {
  const light = isLightColor(bg);
  return { ink: light ? UI.ink : WHITE, soft: light ? UI.inkSoft : "rgba(255,255,255,0.7)", line: light ? UI.line : "rgba(255,255,255,0.22)" };
}

function drawPhotoSlide(ctx, { w, h, form, theme, slide, photo }) {
  const u = Math.min(w, h);
  const caption = theme.caps ? slide.caption.toUpperCase() : slide.caption;
  const { ink, soft } = inkFor(theme.bg);
  const cover = (x, y, pw, ph) => {
    if (photo?.img) drawCover(ctx, photo.img, x, y, pw, ph, photo.focus.x, photo.focus.y, photo.zoom);
    else { ctx.fillStyle = "#D8CFC9"; ctx.fillRect(x, y, pw, ph); }
  };

  const maxW = w * 0.86;
  const title = caption ? fitBlock(ctx, caption, { font: theme.title, size: u * 0.056, maxW: theme.photo === "full" ? w * 0.8 : maxW }) : null;
  const detail = slide.detail ? fitBlock(ctx, slide.detail, { font: MONT(700), size: u * 0.03, maxW, maxLines: 1 }) : null;
  const textH = (title?.height || 0) + (detail ? detail.height + u * 0.008 : 0);

  if (theme.photo === "full") {
    cover(0, 0, w, h);
    if (!title) return;
    const pad = u * 0.035;
    if (theme.caption === "shadow") {
      const fade = ctx.createLinearGradient(0, h - textH - u * 0.22, 0, h);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,0.62)");
      ctx.fillStyle = fade;
      ctx.fillRect(0, h - textH - u * 0.22, w, textH + u * 0.22);
      drawBlock(ctx, title, w / 2, h - textH - u * 0.05, WHITE, "center");
    } else if (theme.caption === "slant") {
      // Echoes the cover's slanted panels: flush left, slanted on the right.
      ctx.font = title.font;
      const textW = Math.max(...title.lines.map((l) => ctx.measureText(l).width));
      const blockH = textH + pad * 2;
      const blockY = h - blockH - u * 0.05;
      ctx.fillStyle = form.accentColor;
      ctx.beginPath();
      ctx.moveTo(0, blockY);
      ctx.lineTo(w * 0.06 + textW + pad, blockY);
      ctx.lineTo(w * 0.06 + textW + pad + blockH * 0.55, blockY + blockH);
      ctx.lineTo(0, blockY + blockH);
      ctx.fill();
      drawBlock(ctx, title, w * 0.06, blockY + pad, isLightColor(form.accentColor) ? BLACK : WHITE);
    } else if (theme.caption === "block") {
      ctx.font = title.font;
      const blockW = Math.max(...title.lines.map((l) => ctx.measureText(l).width)) + pad * 2;
      const blockY = h - textH - pad * 2 - u * 0.05;
      ctx.fillStyle = form.accentColor;
      ctx.fillRect(w * 0.05, blockY, blockW, textH + pad * 2);
      drawBlock(ctx, title, w * 0.05 + pad, blockY + pad, isLightColor(form.accentColor) ? BLACK : WHITE);
    } else {
      const bandH = textH + pad * 2;
      const bandY = h - bandH - u * 0.03;
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.fillRect(0, bandY, w, bandH);
      ctx.fillStyle = form.accentColor;
      ctx.fillRect(0, bandY, w * 0.018, bandH);
      drawBlock(ctx, title, w * 0.06, bandY + pad, BLACK);
    }
    return;
  }

  const margin = theme.photo === "flush" ? 0 : u * 0.05;
  const textArea = textH ? textH + u * 0.07 : margin;
  const photoH = h - margin - textArea;
  ctx.save();
  if (theme.photo === "arch") {
    archedRect(ctx, margin, margin, w - margin * 2, photoH);
    ctx.clip();
  }
  cover(margin, margin, w - margin * 2, photoH);
  ctx.restore();

  let y = margin + photoH + (textArea - textH) / 2;
  if (title) {
    drawBlock(ctx, title, w / 2, y, form.layout === "editorial" ? form.accentColor : ink, "center");
    y += title.height + u * 0.008;
  }
  if (detail) drawBlock(ctx, detail, w / 2, y, form.layout === "roundup" ? form.accentColor : soft, "center");
}

function drawDetailsSlide(ctx, { w, h, form, theme }) {
  const u = Math.min(w, h);
  const { ink, soft, line } = inkFor(theme.bg);
  const maxW = w * 0.84;
  const label = fitBlock(ctx, "THE DETAILS", { font: MONT(700), size: u * 0.026, maxW, maxLines: 1, leading: 1.4 });
  const address = form.address ? fitBlock(ctx, form.address, { font: theme.caps ? SERIF(700) : theme.title, size: u * 0.074, maxW }) : null;
  const price = form.price ? fitBlock(ctx, form.price, { font: MONT(800), size: u * 0.078, maxW, maxLines: 1 }) : null;
  const openHouse = form.template === "open_house" && form.openHouseDate
    ? fitBlock(ctx, ["Open house", formatOpenHouseDate(form.openHouseDate), formatTimeRange(form.openHouseStart, form.openHouseEnd)].filter(Boolean).join("  ·  "), { font: MONT(700), size: u * 0.034, maxW, leading: 1.35 })
    : null;
  const stats = detailStats(form);
  const statsH = stats.length ? u * 0.15 : 0;

  const rows = [label, address, price, stats.length ? { height: statsH, stats: true } : null, openHouse].filter(Boolean);
  const gap = Math.min(u * 0.055, (h - rows.reduce((sum, r) => sum + r.height, 0)) / (rows.length + 1));
  let y = (h - rows.reduce((sum, r) => sum + r.height, 0) - gap * (rows.length - 1)) / 2;
  for (const row of rows) {
    if (row.stats) {
      const colW = Math.min(w * 0.27, maxW / stats.length);
      const left = w / 2 - (colW * stats.length) / 2;
      stats.forEach((s, i) => {
        const cx = left + colW * (i + 0.5);
        drawBlock(ctx, fitBlock(ctx, s.value, { font: SERIF(700), size: u * 0.074, maxW: colW * 0.86, maxLines: 1 }), cx, y, ink, "center");
        drawBlock(ctx, fitBlock(ctx, s.label, { font: MONT(700), size: u * 0.022, maxW: colW * 0.86, maxLines: 1 }), cx, y + u * 0.108, soft, "center");
        if (i > 0) { ctx.fillStyle = line; ctx.fillRect(left + colW * i - 1, y + u * 0.01, 2, statsH - u * 0.02); }
      });
    } else {
      drawBlock(ctx, row, w / 2, y, row === label ? soft : row === price || row === openHouse ? form.accentColor : ink, "center");
    }
    y += row.height + gap;
  }
}

function drawContactSlide(ctx, { w, h, form, theme, headshot }) {
  const u = Math.min(w, h);
  const { ink, soft } = inkFor(theme.bg);
  const maxW = w * 0.82;
  const d = headshot.img ? u * 0.32 : 0;
  const line = fitBlock(ctx, form.closingLine.trim() || defaultClosingLine(form.template), { font: theme.caps ? SERIF(700) : theme.title, size: u * 0.064, maxW });
  const name = form.agentName ? fitBlock(ctx, form.agentName, { font: MONT(800), size: u * 0.036, maxW, maxLines: 1 }) : null;
  const phone = form.agentPhone ? fitBlock(ctx, form.agentPhone, { font: MONT(700), size: u * 0.042, maxW, maxLines: 1 }) : null;
  const title = String(form.agentTitle || "").trim() ? fitBlock(ctx, form.agentTitle.trim(), { font: SANS(600), size: u * 0.026, maxW, maxLines: 1 }) : null;
  const gap = u * 0.026;
  let y = (h - (d ? d + gap * 1.5 : 0) - line.height - (name ? name.height + gap * 1.5 : 0) - (title ? title.height + gap * 0.4 : 0) - (phone ? phone.height + gap * 0.4 : 0)) / 2;
  if (d) {
    drawHeadshotCircle(ctx, headshot.img, w / 2, y + d / 2, d, headshot.frame);
    ctx.beginPath();
    ctx.arc(w / 2, y + d / 2, d / 2, 0, Math.PI * 2);
    ctx.strokeStyle = form.accentColor;
    ctx.lineWidth = u * 0.007;
    ctx.stroke();
    y += d + gap * 1.5;
  }
  drawBlock(ctx, line, w / 2, y, ink, "center");
  y += line.height + gap * 1.5;
  if (name) { drawBlock(ctx, name, w / 2, y, soft, "center"); y += name.height + gap * 0.4; }
  if (title) { drawBlock(ctx, title, w / 2, y, soft, "center"); y += title.height + gap * 0.4; }
  if (phone) drawBlock(ctx, phone, w / 2, y, form.accentColor, "center");
}

// Draws one slide after the cover. `photo` is only used by photo slides.
export function drawListingSlide(ctx, { w, h, form, slide, photo, headshot, logo }) {
  const theme = themeFor(form);
  const contactH = Math.min(w, h) * 0.145;
  const box = { w, h: h - contactH, form, theme, slide, photo, headshot };
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  if (slide.type === "photo") drawPhotoSlide(ctx, box);
  else if (slide.type === "details") drawDetailsSlide(ctx, box);
  else drawContactSlide(ctx, box);
  // The contact slide already shows the headshot large.
  drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo, slide.type !== "contact");
  if (slide.type !== "photo") {
    ctx.fillStyle = form.accentColor;
    ctx.fillRect(0, h - contactH - Math.max(3, w * 0.004), w, Math.max(3, w * 0.004));
  }
}
