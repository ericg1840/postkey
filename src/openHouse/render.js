// Draws an Open House Kit layout (src/lib/openHouseLayout.mjs) two ways:
// onto a <canvas> for the live preview, and into a PDF for download. Both
// read the same operation list, and both use the same prepared images, so
// what the agent sees is what prints.
//
// Only loaded with the Open House Kit sheet (it's imported by
// OpenHouseKit.jsx, which ListingTool loads with React.lazy), so pdf-lib
// never ships in the main bundle.
//
// Why pdf-lib: it writes real vector text in the 14 standard PDF fonts
// (nothing to download), embeds JPEG/PNG directly, has no optional
// dependencies, and runs entirely in the browser. Text stays crisp at any
// printer resolution, unlike a page rendered to one big image.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { drawCover } from "../shared.jsx";
import { PAGE_W, PAGE_H } from "../lib/openHouseLayout.mjs";

// Photos are resampled to this many pixels per inch at their printed size:
// sharp on a home printer, and it keeps a flyer built from 12-megapixel
// phone photos to a couple of MB, so it downloads and opens fine on a phone.
const PRINT_DPI = 200;
const PX_PER_PT = PRINT_DPI / 72;
const MAX_IMAGE_PX = 2000;

const CANVAS_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';
const CANVAS_SERIF = '"Times New Roman", Times, "Liberation Serif", serif';

// ---- Fonts and text ----

// A text op's `bold` is its style: false, true, "serif" or "italic".
const fontName = (style) => (typeof style === "string" ? style : style ? "bold" : "regular");
const canvasFont = (style, size) => {
  if (style === "serif" || style === "italic") return `${style === "italic" ? "italic " : ""}${size}px ${CANVAS_SERIF}`;
  return `${style ? "bold " : ""}${size}px ${CANVAS_FONT}`;
};

let fontsPromise = null;

// The standard Helvetica pair, used for measuring during layout and for the
// PDF itself. Measuring with the PDF's own metrics is what lets the layout
// guarantee nothing runs past the margins in the downloaded file.
async function loadFonts() {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const doc = await PDFDocument.create();
      return {
        regular: await doc.embedFont(StandardFonts.Helvetica),
        bold: await doc.embedFont(StandardFonts.HelveticaBold),
        serif: await doc.embedFont(StandardFonts.TimesRoman),
        italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
      };
    })();
  }
  return fontsPromise;
}

const SUBSTITUTES = { "\u2010": "-", "\u2011": "-", "\u2212": "-", "\u00A0": " ", "\u2009": " ", "\u202F": " ", "\u2192": "->", "\u2713": "", "\u2605": "*" };

// The standard PDF fonts only cover Windows-1252, so anything else (emoji,
// arrows, accented letters outside Latin-1) is swapped for its closest
// plain equivalent or dropped, instead of making PDF creation throw.
function makeSanitizer(font) {
  const ok = new Map();
  const encodable = (ch) => {
    if (!ok.has(ch)) {
      try { font.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); }
    }
    return ok.get(ch);
  };
  return (value) => {
    let out = "";
    for (const ch of String(value ?? "").replace(/[\r\n\t]+/g, " ")) {
      if (encodable(ch)) { out += ch; continue; }
      if (SUBSTITUTES[ch] !== undefined) { out += SUBSTITUTES[ch]; continue; }
      const base = ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
      if (base && base !== ch && [...base].every(encodable)) out += base;
    }
    return out.replace(/ {2,}/g, " ");
  };
}

export async function loadMetrics() {
  const fonts = await loadFonts();
  const sanitizeRegular = makeSanitizer(fonts.regular);
  return {
    width: (text, size, style) => fonts[fontName(style)].widthOfTextAtSize(text, size),
    sanitize: sanitizeRegular,
  };
}

// ---- Images ----

function newCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// A cross-origin image (an old brand kit photo stored as a URL rather than
// uploaded) draws fine but blocks reading the canvas back, which is what
// both the PDF and the preview need. Catch that up front so the image is
// left out rather than failing the whole download.
export function isReadable(img) {
  if (!img || !img.width || !img.height) return false;
  try {
    const c = newCanvas(1, 1);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, 1, 1);
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

/**
 * Crops/scales an image to the exact box it's printed in.
 * @param source { img, focus?, zoom? }
 * @param op     an "image" layout operation (w/h in points, fit, circle)
 * @returns { canvas, png } — png when transparency matters (logo, circle)
 */
export function prepareImage(source, op) {
  const scale = Math.min(PX_PER_PT, MAX_IMAGE_PX / Math.max(op.w, op.h));
  const canvas = newCanvas(op.w * scale, op.h * scale);
  const ctx = canvas.getContext("2d");
  const { img } = source;

  if (op.fit === "contain") {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, png: true };
  }
  if (op.circle) {
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  const focus = source.focus || { x: 0.5, y: 0.5 };
  drawCover(ctx, img, 0, 0, canvas.width, canvas.height, focus.x, focus.y, source.zoom || 1);
  return { canvas, png: !!op.circle };
}

// Prepared images keyed by layout key, re-made only when the box size or
// the source changes (the preview redraws on every keystroke).
export function makeImageCache() {
  const cache = new Map();
  return (key, source, op) => {
    const sig = `${op.w.toFixed(1)}x${op.h.toFixed(1)}:${op.fit}:${op.circle ? 1 : 0}`;
    const hit = cache.get(key);
    if (hit && hit.source === source.img && hit.focus === source.focus && hit.zoom === source.zoom && hit.sig === sig) return hit.prepared;
    const prepared = prepareImage(source, op);
    cache.set(key, { source: source.img, focus: source.focus, zoom: source.zoom, sig, prepared });
    return prepared;
  };
}

// ---- QR ----

// Modules are drawn as horizontal runs (one rectangle per run of dark
// modules) to keep the PDF small; a 2-module white border inside the box
// plus the white page around it gives scanners their quiet zone.
function qrRuns(op) {
  const quiet = 2;
  const cell = op.size / (op.count + quiet * 2);
  const runs = [];
  for (let r = 0; r < op.count; r++) {
    let c = 0;
    while (c < op.count) {
      if (!op.dark(r, c)) { c++; continue; }
      const start = c;
      while (c < op.count && op.dark(r, c)) c++;
      runs.push({ x: op.x + (quiet + start) * cell, y: op.y + (quiet + r) * cell, w: (c - start) * cell, h: cell });
    }
  }
  return runs;
}

// ---- Canvas preview ----

export function drawToCanvas(canvas, ops, images, getPrepared, cssWidth, [pageW, pageH] = [PAGE_W, PAGE_H]) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const s = cssWidth / pageW;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(pageH * s * dpr);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${pageH * s}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, pageW, pageH);

  for (const op of ops) {
    if (op.type === "rect") {
      if (op.fill) { ctx.fillStyle = op.fill; ctx.fillRect(op.x, op.y, op.w, op.h); }
      if (op.stroke) { ctx.strokeStyle = op.stroke; ctx.lineWidth = op.lineWidth || 1; ctx.strokeRect(op.x, op.y, op.w, op.h); }
    } else if (op.type === "line") {
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.width;
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x2, op.y2);
      ctx.stroke();
    } else if (op.type === "text") {
      ctx.fillStyle = op.color;
      ctx.font = canvasFont(op.bold, op.size);
      ctx.textBaseline = "alphabetic";
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.type === "image") {
      const source = images[op.key];
      if (!source) continue;
      ctx.drawImage(getPrepared(op.key, source, op).canvas, op.x, op.y, op.w, op.h);
    } else if (op.type === "qr") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(op.x, op.y, op.size, op.size);
      ctx.fillStyle = "#111111";
      // Slight overdraw so hairline gaps don't show between runs at
      // fractional preview scales.
      for (const r of qrRuns(op)) ctx.fillRect(r.x, r.y, r.w + 0.05, r.h + 0.05);
    }
  }
}

// ---- PDF ----

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  const n = m ? parseInt(m[1], 16) : 0;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function canvasBytes(canvas, png) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? blob.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject) : reject(new Error("Couldn't encode an image."))),
      png ? "image/png" : "image/jpeg",
      0.86,
    );
  });
}

export async function buildPdf(ops, images, getPrepared, { title, author, pageSize: [pageW, pageH] = [PAGE_W, PAGE_H] } = {}) {
  const doc = await PDFDocument.create();
  const names = { regular: StandardFonts.Helvetica, bold: StandardFonts.HelveticaBold, serif: StandardFonts.TimesRoman, italic: StandardFonts.TimesRomanItalic };
  const fonts = {};
  const used = new Set((Array.isArray(ops[0]) ? ops.flat() : ops).filter((o) => o.type === "text").map((o) => fontName(o.bold)));
  for (const name of used) fonts[name] = await doc.embedFont(names[name]);
  if (title) doc.setTitle(title);
  if (author) doc.setAuthor(author);
  doc.setCreator("PostKey");
  doc.setProducer("PostKey");
  const Y = (y) => pageH - y;
  // A headshot or logo printed on both brochure pages is stored once.
  const embeds = new Map();

  // `ops` is one page's operations, or a list of pages.
  for (const pageOps of Array.isArray(ops[0]) ? ops : [ops]) {
  const page = doc.addPage([pageW, pageH]);
  for (const op of pageOps) {
    if (op.type === "rect") {
      page.drawRectangle({
        x: op.x, y: Y(op.y + op.h), width: op.w, height: op.h,
        ...(op.fill ? { color: hexToRgb(op.fill) } : {}),
        ...(op.stroke ? { borderColor: hexToRgb(op.stroke), borderWidth: op.lineWidth || 1 } : {}),
      });
    } else if (op.type === "line") {
      page.drawLine({ start: { x: op.x1, y: Y(op.y1) }, end: { x: op.x2, y: Y(op.y2) }, thickness: op.width, color: hexToRgb(op.color) });
    } else if (op.type === "text") {
      page.drawText(op.text, { x: op.x, y: Y(op.y), size: op.size, font: fonts[fontName(op.bold)], color: hexToRgb(op.color) });
    } else if (op.type === "image") {
      const source = images[op.key];
      if (!source) continue;
      const { canvas, png } = getPrepared(op.key, source, op);
      let embedded = embeds.get(canvas);
      if (!embedded) {
        const bytes = await canvasBytes(canvas, png);
        embedded = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        embeds.set(canvas, embedded);
      }
      page.drawImage(embedded, { x: op.x, y: Y(op.y + op.h), width: op.w, height: op.h });
    } else if (op.type === "qr") {
      const black = rgb(0.067, 0.067, 0.067);
      for (const r of qrRuns(op)) page.drawRectangle({ x: r.x, y: Y(r.y + r.h), width: r.w, height: r.h, color: black });
    }
  }
  }

  const bytes = await doc.save();
  return new Blob([bytes], { type: "application/pdf" });
}

// The QR code for the agent's bio page, as the module grid the layout
// draws. qrcode-generator is the app's existing QR library (it also powers
// the bio editor's QR button).
export async function makeQr(url) {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  return { count: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) };
}
