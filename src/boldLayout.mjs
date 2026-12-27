// The "Bold" listing layout: one photo under a two-part headline, then the
// address and the contact band. Kept out of ListingTool so the brand kit's
// preview draws a real post rather than an imitation of one.
import { UI, WHITE, BLACK, mixWithWhite, drawCover, wrapText, roundRect, scriptFontCss, drawContactBand } from "./shared.jsx";

export function drawBoldLayout(ctx, { w, h, form, photo, headshot, logo }) {
  const addressH = h * 0.075;
  const contactH = Math.min(w, h) * 0.165;
  const photoH = h - addressH - contactH;

  // ---- Photo ----
  if (photo.img) {
    drawCover(ctx, photo.img, 0, 0, w, photoH, photo.focus.x, photo.focus.y, photo.zoom);
  } else {
    ctx.fillStyle = "#D8CFC9";
    ctx.fillRect(0, 0, w, photoH);
    ctx.fillStyle = UI.inkSoft;
    ctx.font = `600 ${w * 0.03}px "Public Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("Upload the property photo", w / 2, photoH / 2);
    ctx.textAlign = "left";
  }

  // ---- Achievement banner (optional, top of photo) ----
  if (form.banner) {
    ctx.font = `800 ${photoH * 0.052}px "Montserrat", sans-serif`;
    const textW = ctx.measureText(form.banner).width;
    const padX = w * 0.03;
    const padY = photoH * 0.018;
    const bw = textW + padX * 2;
    const bh = photoH * 0.052 + padY * 2;
    const bx = w * 0.045;
    const by = photoH * 0.045;
    ctx.fillStyle = mixWithWhite(form.accentColor, 0.78);
    roundRect(ctx, bx, by, bw, bh, bh * 0.4);
    ctx.fill();
    ctx.fillStyle = "#2A1030";
    ctx.textBaseline = "middle";
    ctx.fillText(form.banner, bx + padX, by + bh / 2 + photoH * 0.003);
    ctx.textBaseline = "alphabetic";
  }

  // ---- Headline overlay (lower portion of photo) ----
  const bandH = photoH * 0.26;
  const bandY = photoH - bandH - photoH * 0.02;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.fillRect(0, bandY, w, bandH);
  ctx.restore();

  const w1x = w * 0.06;
  const headlineGap = w * 0.025;
  const headlineMaxW = w - w1x * 2;

  let word1Size = bandH * 0.5;
  let scriptSize = bandH * 0.62;
  ctx.font = `900 ${word1Size}px "Playfair Display", serif`;
  let w1Width = ctx.measureText(form.word1).width;
  ctx.font = scriptFontCss(form.scriptFont, scriptSize);
  let scriptWidth = ctx.measureText(form.script).width;
  const headlineTotalW = w1Width + headlineGap + scriptWidth;
  if (headlineTotalW > headlineMaxW) {
    const scale = headlineMaxW / headlineTotalW;
    word1Size *= scale;
    scriptSize *= scale;
    ctx.font = `900 ${word1Size}px "Playfair Display", serif`;
    w1Width = ctx.measureText(form.word1).width;
  }

  ctx.font = `900 ${word1Size}px "Playfair Display", serif`;
  ctx.fillStyle = BLACK;
  ctx.textBaseline = "alphabetic";
  const w1y = bandY + bandH * 0.62;
  ctx.fillText(form.word1, w1x, w1y);

  ctx.font = scriptFontCss(form.scriptFont, scriptSize);
  ctx.fillStyle = form.accentColor;
  ctx.fillText(form.script, w1x + w1Width + headlineGap, bandY + bandH * 0.78);

  // ---- Highlight line (optional, directly above the headline band, still on photo) ----
  let highlightY = bandY - photoH * 0.025;
  if (form.highlight) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = w * 0.006;
    ctx.font = `italic 700 ${photoH * 0.036}px "Montserrat", sans-serif`;
    ctx.fillStyle = WHITE;
    const lines = wrapText(ctx, form.highlight, w * 0.9);
    ctx.fillText(lines[0] || "", w * 0.06, highlightY);
    ctx.restore();
  }

  // ---- Price / beds / baths pill (optional, floats on the photo above
  // the highlight line so it never collides with it) ----
  const statParts = [form.price, form.beds && `${form.beds} bd`, form.baths && `${form.baths} ba`].filter(Boolean);
  if (statParts.length) {
    const statText = statParts.join("   ·   ");
    const statSize = photoH * 0.034;
    ctx.font = `700 ${statSize}px "Montserrat", sans-serif`;
    const statPadX = statSize * 0.7, statPadY = statSize * 0.55;
    const statW = ctx.measureText(statText).width + statPadX * 2;
    const statH = statSize + statPadY * 2;
    const statY = highlightY - (form.highlight ? photoH * 0.065 : 0) - statH;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = w * 0.01;
    ctx.fillStyle = form.accentColor;
    roundRect(ctx, w * 0.06, statY, statW, statH, statH * 0.18);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = WHITE;
    ctx.textBaseline = "middle";
    ctx.fillText(statText, w * 0.06 + statPadX, statY + statH / 2 + statSize * 0.03);
    ctx.textBaseline = "alphabetic";
  }

  // ---- Address band (white) ----
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, photoH, w, addressH);
  ctx.fillStyle = BLACK;
  let addrSize = addressH * 0.44;
  const addrText = (form.address || "").toUpperCase();
  const addrMaxW = w * 0.9;
  ctx.font = `800 ${addrSize}px "Montserrat", sans-serif`;
  const addrWidth = ctx.measureText(addrText).width;
  if (addrWidth > addrMaxW) {
    addrSize *= addrMaxW / addrWidth;
    ctx.font = `800 ${addrSize}px "Montserrat", sans-serif`;
  }
  ctx.fillText(addrText, w * 0.045, photoH + addressH / 2 + addrSize * 0.35);

  // ---- Contact band (brokerage-required, shared across every layout) ----
  const contactY0 = photoH + addressH;
  drawContactBand(ctx, w, contactY0, contactH, form, headshot, logo);

  // ---- Pink badge: top-right corner of the property photo ----
  if (form.badgeText) {
    const badgeLines = form.badgeText.split("\n").filter(Boolean);
    const margin = w * 0.045;
    const availableW = w * 0.5;

    let badgeFont = h * 0.032;
    const measure = (font) => {
      ctx.font = scriptFontCss(form.scriptFont, font);
      const maxLineW = Math.max(...badgeLines.map((l) => ctx.measureText(l).width));
      return maxLineW + font * 0.7;
    };
    let badgeW = measure(badgeFont);
    if (badgeW > availableW) {
      badgeFont = badgeFont * (availableW / badgeW);
      badgeW = measure(badgeFont);
    }
    const badgeH = badgeLines.length * badgeFont * 1.2 + h * 0.016;
    const badgeX = w - margin - badgeW;
    const badgeY = margin;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = w * 0.012;
    ctx.shadowOffsetY = h * 0.004;
    ctx.fillStyle = form.accentColor;
    roundRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH * 0.14);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = WHITE;
    ctx.textAlign = "center";
    ctx.font = scriptFontCss(form.scriptFont, badgeFont);
    badgeLines.forEach((line, i) => ctx.fillText(line, badgeX + badgeW / 2, badgeY + badgeFont * 1.15 * (i + 1)));
    ctx.textAlign = "left";
  }
}
