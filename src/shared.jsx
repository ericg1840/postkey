import { useState, useRef, useEffect } from "react";
import { X, ChevronDown, Lock, Bookmark, Lightbulb, RefreshCw } from "lucide-react";
import { licenseText } from "./lib/license.mjs";
import { api } from "./auth/AuthContext.jsx";
import { mergeDrafts } from "./lib/drafts.mjs";
import { DEFAULT_HEADSHOT_FRAME, headshotFrameFromKit, headshotCropRect } from "./lib/headshot.mjs";
export { DEFAULT_HEADSHOT_FRAME, headshotFrameFromKit, headshotCropRect };

// The Web Share API is also implemented by some desktop browsers now, which
// makes the "share instead of download" trick misfire on laptops — gate it
// to actual phones/tablets, where a share sheet is the more reliable path.
export function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

// The other sizes in the social set, previewed as small live thumbnails
// alongside the main canvas in both ListingTool and CommunityTool.
export const THUMB_ASPECTS = ["square", "story", "landscape"];

// Every post-builder form (ListingTool, CommunityTool, DescriptionTool)
// wires its text inputs up the same way: `onChange={update("fieldName")}`.
export function makeFieldUpdater(setForm) {
  return (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
}

// Triggers a browser download of a blob via a throwaway <a download> link —
// the one DOM trick every "save this generated image" flow in the app needs
// (ListingTool/CommunityTool's Download button, their "download all sizes",
// and the Facebook share fallback below).
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// A small copy of a finished post, saved alongside the full-size PNG so the
// Post Library grid can list saved posts without downloading megabytes of
// full-resolution image per card. JPEG rather than PNG: these are
// photo-backed graphics, where PNG is many times larger for no visible gain
// at thumbnail size, and a saved post is always fully opaque.
const POST_THUMB_MAX_DIM = 400;

export function canvasThumbDataUrl(canvas) {
  const scale = Math.min(1, POST_THUMB_MAX_DIM / Math.max(canvas.width, canvas.height));
  const thumb = document.createElement("canvas");
  thumb.width = Math.round(canvas.width * scale);
  thumb.height = Math.round(canvas.height * scale);
  thumb.getContext("2d").drawImage(canvas, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL("image/jpeg", 0.82);
}

// Every "export this canvas" flow needs the same toBlob-as-a-promise step.
export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png");
  });
}

// Shown when a cross-origin headshot/logo taints the canvas and blocks
// reading it back out as an image — same wording used by both the download
// and Facebook-share flows in ListingTool/CommunityTool, just naming
// whichever action ("download"/"image") the agent actually asked for.
export function canvasBlockedMessage(action) {
  return `The ${action} was blocked because the headshot or logo comes from a site that doesn't allow this. Save that image to your device and re-upload it in the Headshot/Logo box above, then try again.`;
}

// Facebook's share dialog only takes a URL (it scrapes that page's own
// og:image) — it can't accept a locally-generated image directly, so a
// real "post this exact graphic to Facebook" button isn't possible without
// hosting the image somewhere public first. On phones the native share
// sheet (which already lists the Facebook app as a target when installed)
// is the closest thing to that, so we use it when files can be shared;
// otherwise we download the image and send the agent to Facebook to
// attach it themselves.
export async function shareImageToFacebook(blob, filename) {
  if (isMobileDevice() && navigator.canShare) {
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
      return { shared: true };
    }
  }
  downloadBlob(blob, filename);
  window.open("https://www.facebook.com/", "_blank", "noopener,noreferrer");
  return { shared: false, downloaded: true };
}

// App-chrome palette — matches the warm cream/ink palette used on the
// marketing site (HomePage/AuthShell), kept separate from the per-post
// ACCENT_PRESETS below so a shared multi-agent app doesn't read as
// "branded pink" while each agent's actual graphics stay customizable.
export const UI = {
  stone: "#F1EFE8",
  page: "#FDFBF7",
  card: "#FFFFFF",
  ink: "#1B2430",
  inkSoft: "#697386",
  line: "rgba(27,36,48,0.12)",
};

export const ACCENT = "#0043FF";

// A single tip that advances each time the screen is opened (the position is
// remembered per storage key), with a button to step through the rest.
export function RotatingTip({ tips, storageKey }) {
  const [index, setIndex] = useState(() => {
    let last = -1;
    try { last = Number(localStorage.getItem(storageKey)); if (!Number.isInteger(last)) last = -1; } catch { /* private mode */ }
    return (last + 1) % tips.length;
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, String(index)); } catch { /* private mode */ }
  }, [storageKey, index]);
  return (
    <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 mb-4 sm:mb-6" style={{ background: UI.stone, border: `1.5px solid ${UI.line}` }}>
      <Lightbulb size={16} color={ACCENT} className="flex-shrink-0 mt-0.5" />
      <p className="font-body text-sm flex-1" style={{ color: UI.ink }}>
        <span className="font-bold">Tip: </span>{tips[index]}
      </p>
      <button
        type="button"
        onClick={() => setIndex((i) => (i + 1) % tips.length)}
        className="press-fx flex items-center justify-center flex-shrink-0 rounded-lg"
        style={{ width: 44, height: 44, margin: "-10px -8px -10px 0", color: UI.inkSoft }}
        aria-label="Show another tip"
      >
        <RefreshCw size={14} />
      </button>
    </div>
  );
}
export const ERROR = "#C0392B";
export const PINK = "#E0298C"; // still used as a default post accent color, not app chrome
export const PINK_PALE = "#F6C9E0";
export const BLACK = "#111111";
export const WHITE = "#FFFFFF";

// The brand mark: a keyring holding a house key and three app-icon charms
// (photo, play, post). Self-contained art — draw it directly instead of a
// dark square + icon glyph, since the mark carries its own color and reads
// fine on any light background it's actually placed on.
export function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size * (195 / 190)} viewBox="0 0 190 195" style={{ flexShrink: 0 }}>
      <circle cx="80" cy="64" r="32" fill="none" stroke={UI.ink} strokeWidth="8" />
      <circle cx="58" cy="110" r="15" fill={UI.ink} />
      <circle cx="58" cy="110" r="6" fill="#FBFAF6" />
      <polygon points="54,121 62,121 62,138 72,138 72,146 62,146 62,152 70,152 70,160 54,160" fill={UI.ink} />
      <g transform="rotate(-10 114 116)">
        <rect x="94" y="96" width="40" height="40" rx="10" fill="#E0298C" />
        <circle cx="114" cy="116" r="9" fill="none" stroke="#FBFAF6" strokeWidth="3" />
        <circle cx="114" cy="116" r="2.6" fill="#FBFAF6" />
      </g>
      <g transform="rotate(9 130 138)">
        <rect x="110" y="118" width="40" height="40" rx="10" fill="#F3743A" />
        <polygon points="124,127 124,149 142,138" fill="#FBFAF6" />
      </g>
      <g transform="rotate(-5 116 164)">
        <rect x="92" y="140" width="48" height="48" rx="12" fill="#0043FF" />
        <rect x="105" y="155" width="22" height="4.5" rx="2.25" fill="#FBFAF6" />
        <rect x="105" y="164" width="22" height="4.5" rx="2.25" fill="#FBFAF6" />
        <rect x="105" y="173" width="14" height="4.5" rx="2.25" fill="#FBFAF6" />
      </g>
    </svg>
  );
}

// shortLabel is a one-word fallback for the tight aspect-ratio pickers —
// the full label wraps to two lines in a narrow grid cell on mobile and
// spills past its own button.
export const ASPECTS = {
  square: { label: "Square / Feed", shortLabel: "Square", w: 1080, h: 1080 },
  story: { label: "Story / Reel", shortLabel: "Story", w: 1080, h: 1920 },
  landscape: { label: "FB Landscape", shortLabel: "Landscape", w: 1200, h: 630 },
  fbPortrait: { label: "FB Portrait", shortLabel: "Portrait", w: 1080, h: 1350 },
};
export const DEFAULT_HEADSHOT_URL = "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjQwMCIgdmlld0JveD0iMCAwIDQwMCA0MDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CiAgPHJlY3Qgd2lkdGg9IjQwMCIgaGVpZ2h0PSI0MDAiIGZpbGw9IiNGRkZGRkYiLz4KICA8Y2lyY2xlIGN4PSIyMDAiIGN5PSIyMDAiIHI9IjE4MCIgZmlsbD0iI0JEQkRCRCIvPgogIDxjbGlwUGF0aCBpZD0iYyI+PGNpcmNsZSBjeD0iMjAwIiBjeT0iMjAwIiByPSIxODAiLz48L2NsaXBQYXRoPgogIDxnIGNsaXAtcGF0aD0idXJsKCNjKSI+CiAgICA8Y2lyY2xlIGN4PSIyMDAiIGN5PSIxNTgiIHI9IjcyIiBmaWxsPSIjRkZGRkZGIi8+CiAgICA8cGF0aCBkPSJNIDQ0IDQwMCBRIDQ0IDI1MiAyMDAgMjUyIFEgMzU2IDI1MiAzNTYgNDAwIFoiIGZpbGw9IiNGRkZGRkYiLz4KICA8L2c+Cjwvc3ZnPgo=";
export const DEFAULT_LOGO_URL = "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI0MCIgdmlld0JveD0iMCAwIDI0MCAyNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CiAgPHJlY3QgeD0iMzAiIHk9IjkwIiB3aWR0aD0iMTgwIiBoZWlnaHQ9IjEzMCIgcng9IjYiIGZpbGw9IiNCREJEQkQiLz4KICA8cG9seWdvbiBwb2ludHM9IjE1LDkwIDEyMCwyMCAyMjUsOTAiIGZpbGw9IiM5RTlFOUUiLz4KICA8cmVjdCB4PSI2MCIgeT0iMTIwIiB3aWR0aD0iMzQiIGhlaWdodD0iMzQiIGZpbGw9IiNGRkZGRkYiLz4KICA8cmVjdCB4PSIxMDMiIHk9IjEyMCIgd2lkdGg9IjM0IiBoZWlnaHQ9IjM0IiBmaWxsPSIjRkZGRkZGIi8+CiAgPHJlY3QgeD0iMTQ2IiB5PSIxMjAiIHdpZHRoPSIzNCIgaGVpZ2h0PSIzNCIgZmlsbD0iI0ZGRkZGRiIvPgogIDxyZWN0IHg9IjEwMyIgeT0iMTY4IiB3aWR0aD0iMzQiIGhlaWdodD0iNTIiIGZpbGw9IiNGRkZGRkYiLz4KPC9zdmc+Cg==";
export const DEFAULT_HOUSE_URL = "/house-placeholder.jpg";
export const ACCENT_PRESETS = ["#E0298C", "#0043FF", "#0F9D58", "#E8792E", "#7B3FE4", "#111111"];

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeHex(hex) {
  const h = hex.replace("#", "");
  return h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
}
function hexToRgbLocal(hex) {
  const h = normalizeHex(hex);
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}
function hsvToRgb(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

// A visual saturation/value square plus a hue strip — the "pick any
// color" affordance, drawn entirely with gradients rather than a native
// <input type="color">, since every browser's own color-picker dialog
// shows raw R/G/B values alongside the swatch that most agents have no
// use for. Renders inline (used inside a popover by ColorSwatchPicker).
function VisualColorPicker({ value, onChange }) {
  const { r, g, b } = HEX_RE.test(value) ? hexToRgbLocal(value) : { r: 0, g: 0, b: 0 };
  const { h, s, v } = rgbToHsv(r, g, b);
  const svRef = useRef(null);
  const hueRef = useRef(null);

  const setFromSv = (clientX, clientY) => {
    const rect = svRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const { r, g, b } = hsvToRgb(h, x, 1 - y);
    onChange(rgbToHex(r, g, b));
  };
  const setFromHue = (clientX) => {
    const rect = hueRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const { r, g, b } = hsvToRgb(x * 360, s, v);
    onChange(rgbToHex(r, g, b));
  };

  const dragging = (onMove) => (e) => {
    e.preventDefault();
    onMove(e.clientX, e.clientY);
    const move = (ev) => onMove(ev.clientX, ev.clientY);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="grid gap-2.5" style={{ width: 200 }}>
      <div
        ref={svRef}
        onPointerDown={dragging((x, y) => setFromSv(x, y))}
        className="relative rounded-lg cursor-crosshair"
        style={{
          height: 130,
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h}, 100%, 50%))`,
        }}
      >
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: 12, height: 12, left: `calc(${s * 100}% - 6px)`, top: `calc(${(1 - v) * 100}% - 6px)`,
            border: "2px solid white", boxShadow: "0 0 0 1px rgba(0,0,0,0.4)",
          }}
        />
      </div>
      <div
        ref={hueRef}
        onPointerDown={dragging((x) => setFromHue(x))}
        className="relative rounded-full cursor-pointer"
        style={{ height: 12, background: "linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)" }}
      >
        <div
          className="absolute top-1/2 rounded-full pointer-events-none"
          style={{
            width: 14, height: 14, left: `calc(${(h / 360) * 100}% - 7px)`, transform: "translateY(-50%)",
            border: "2px solid white", boxShadow: "0 0 0 1px rgba(0,0,0,0.4)", background: `hsl(${h}, 100%, 50%)`,
          }}
        />
      </div>
    </div>
  );
}

// A brand-color picker: preset swatches, a visual saturation/hue picker
// for anything else, and a typed hex field — deliberately not a native
// <input type="color"> for the custom slot, since every browser's own
// color-picker dialog shows raw R/G/B values alongside the swatch that
// most agents have no use for.
export function ColorSwatchPicker({ value, onChange, presets = ACCENT_PRESETS, size = "2rem" }) {
  const [hexDraft, setHexDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  useEffect(() => setHexDraft(value), [value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (popoverRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const handleHexInput = (raw) => {
    setHexDraft(raw);
    const withHash = raw.startsWith("#") ? raw : `#${raw}`;
    if (HEX_RE.test(withHash)) onChange(withHash);
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {presets.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={c}
          className="rounded-full transition flex-shrink-0"
          style={{
            width: size, height: size, background: c,
            border: value.toLowerCase() === c.toLowerCase() ? `2px solid ${UI.ink}` : "2px solid transparent",
            boxShadow: value.toLowerCase() === c.toLowerCase() ? `0 0 0 2px white, 0 0 0 3px ${UI.ink}` : "none",
          }}
        />
      ))}
      <div className="relative flex items-center gap-1.5 rounded-lg border px-2" style={{ borderColor: UI.line, height: size }}>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Pick a custom color"
          className="rounded-full flex-shrink-0 cursor-pointer"
          style={{ width: `calc(${size} - 0.6rem)`, height: `calc(${size} - 0.6rem)`, background: HEX_RE.test(value) ? value : "transparent", border: `1px solid ${UI.line}` }}
        />
        <input
          value={hexDraft}
          onChange={(e) => handleHexInput(e.target.value)}
          onBlur={() => setHexDraft(value)}
          placeholder="#RRGGBB"
          maxLength={7}
          className="font-mono text-xs uppercase bg-transparent outline-none"
          style={{ color: UI.ink, width: "5.2rem" }}
        />
        {open && (
          <div
            ref={popoverRef}
            className="absolute z-20 rounded-xl border p-3"
            style={{ top: "calc(100% + 6px)", left: 0, background: UI.card, borderColor: UI.line, boxShadow: "0 12px 30px rgba(27,36,48,0.2)" }}
          >
            <VisualColorPicker value={HEX_RE.test(value) ? value : "#000000"} onChange={onChange} />
          </div>
        )}
      </div>
    </div>
  );
}

// Fonts offered for the emphasized headline word, signature, and badge
// text — each ships its own ideal weight since not every Google Font here
// has a 700 cut (some just re-render at their nearest). Cursive/script
// styles sit alongside a few clean, contemporary sans/display picks for
// agents who want the "Modern" layout (or any layout) to actually read as
// modern instead of defaulting to handwriting.
export const SCRIPT_FONTS = [
  { name: "Dancing Script", weight: 700, fallback: "cursive" },
  { name: "Pacifico", weight: 400, fallback: "cursive" },
  { name: "Great Vibes", weight: 400, fallback: "cursive" },
  { name: "Sacramento", weight: 400, fallback: "cursive" },
  { name: "Caveat", weight: 700, fallback: "cursive" },
  { name: "Parisienne", weight: 400, fallback: "cursive" },
  { name: "Poppins", weight: 800, fallback: "sans-serif" },
  { name: "Space Grotesk", weight: 700, fallback: "sans-serif" },
  { name: "Outfit", weight: 800, fallback: "sans-serif" },
  { name: "Bebas Neue", weight: 400, fallback: "sans-serif" },
];

export function scriptFontCss(name, sizePx) {
  const f = SCRIPT_FONTS.find((s) => s.name === name) || SCRIPT_FONTS[0];
  return `${f.weight} ${sizePx}px "${f.name}", ${f.fallback}`;
}

export function mixWithWhite(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixWithBlack(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(c * (1 - amount));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

// Relative-luminance check (WCAG formula) — used to flip a layout's text
// from white-on-dark to black-on-light when someone picks a light custom
// background color, instead of baking "dark background" into the layout.
export function isLightColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const [rl, gl, bl] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
  return luminance > 0.55;
}

export function drawCover(ctx, img, dx, dy, dW, dH, focusX = 0.5, focusY = 0.5, zoom = 1) {
  const imgRatio = img.width / img.height;
  const boxRatio = dW / dH;
  let baseSw, baseSh;
  if (imgRatio > boxRatio) {
    baseSh = img.height; baseSw = baseSh * boxRatio;
  } else {
    baseSw = img.width; baseSh = baseSw / boxRatio;
  }
  const z = Math.max(1, zoom);
  const sw = baseSw / z;
  const sh = baseSh / z;
  const sx = (img.width - sw) * focusX;
  const sy = (img.height - sh) * focusY;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dW, dH);
}

export function wrapText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function archedRect(ctx, x, y, w, h) {
  const r = Math.min(w / 2, h * 0.55);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

// The brokerage's required contact strip — logo, agent name, phone/email,
// brokerage/city, office phone, and a headshot circle — drawn identically
// across every layout and every tool so the brand mark never gets dropped.
// showHeadshot lets a layout that already features the agent's photo
// elsewhere (e.g. a testimonial's reviewer photo) skip the redundant circle
// while still keeping the required logo/name/contact info.
// Draws the headshot clipped to a circle centered on (cx, cy). The caller
// draws any ring afterwards.
export function drawHeadshotCircle(ctx, img, cx, cy, d, frame = DEFAULT_HEADSHOT_FRAME) {
  const { sx, sy, size } = headshotCropRect(img, frame);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, size, size, cx - d / 2, cy - d / 2, d, d);
  ctx.restore();
}

export function drawContactBand(ctx, w, bandY, bandH, form, headshot, logo, showHeadshot = true) {
  const isDark = form.contactBg === "black";
  ctx.fillStyle = isDark ? BLACK : WHITE;
  ctx.fillRect(0, bandY, w, bandH);
  const contactTextColor = isDark ? WHITE : BLACK;

  const hasHeadshot = showHeadshot && !!headshot.img;
  const circleD = hasHeadshot ? bandH * 0.82 : 0;
  const circleCX = w - w * 0.03 - circleD / 2;
  const circleCY = bandY + bandH / 2;
  const headshotX = circleCX - circleD / 2;

  if (hasHeadshot) {
    drawHeadshotCircle(ctx, headshot.img, circleCX, circleCY, circleD, headshot.frame);
    ctx.beginPath();
    ctx.arc(circleCX, circleCY, circleD / 2, 0, Math.PI * 2);
    ctx.strokeStyle = form.accentColor;
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.stroke();
  }

  let textStartX = w * 0.045;
  if (logo.img) {
    const logoSize = bandH * 0.6;
    const logoY = bandY + (bandH - logoSize) / 2;
    const ratio = logo.img.width / logo.img.height;
    const logoW = logoSize * ratio;
    ctx.drawImage(logo.img, textStartX, logoY, logoW, logoSize);
    textStartX += logoW + w * 0.03;
  }

  const textMaxW = (hasHeadshot ? headshotX : w) - textStartX - w * 0.03;
  const mutedColor = isDark ? "rgba(255,255,255,0.6)" : UI.inkSoft;

  const fitFont = (text, weight, baseSize) => {
    let size = baseSize;
    ctx.font = `${weight} ${size}px "Montserrat", sans-serif`;
    const measured = ctx.measureText(text).width;
    if (measured > textMaxW) {
      size = size * (textMaxW / measured);
      ctx.font = `${weight} ${size}px "Montserrat", sans-serif`;
    }
    return size;
  };

  ctx.textAlign = "left";

  // With a title line under the name, everything else sits a little tighter.
  const title = String(form.agentTitle || "").trim();

  // A long name (e.g. "Billy Jo Salkowski") shrunk to fit one line reads as
  // cramped, tiny text. Wrap onto a second line instead once it would have
  // to shrink past a legible floor, nudging the rest of the band down to
  // make room.
  const nameBaseSize = bandH * 0.175;
  ctx.font = `800 ${nameBaseSize}px "Montserrat", sans-serif`;
  let nameLines = [form.agentName];
  let nameSize = nameBaseSize;
  if (ctx.measureText(form.agentName).width > textMaxW) {
    nameSize = nameBaseSize * 0.78;
    ctx.font = `800 ${nameSize}px "Montserrat", sans-serif`;
    let wrapped = wrapText(ctx, form.agentName, textMaxW);
    // Keep shrinking until the whole name fits on two lines — slicing to
    // the first 2 lines without this would silently drop trailing words
    // (e.g. a title like "Broker Realtor") for a genuinely long name.
    let attempts = 0;
    while (wrapped.length > 2 && attempts < 8) {
      nameSize *= 0.92;
      ctx.font = `800 ${nameSize}px "Montserrat", sans-serif`;
      wrapped = wrapText(ctx, form.agentName, textMaxW);
      attempts += 1;
    }
    const widest = Math.max(...wrapped.slice(0, 2).map((l) => ctx.measureText(l).width));
    if (widest > textMaxW) {
      nameSize *= textMaxW / widest;
      ctx.font = `800 ${nameSize}px "Montserrat", sans-serif`;
    }
    nameLines = wrapped.slice(0, 2);
  }
  const wrappedName = nameLines.length > 1;
  const nameLineH = nameSize * 1.05;
  const nameY = title
    ? bandY + bandH * (wrappedName ? 0.19 : 0.25)
    : bandY + bandH * 0.32 - (wrappedName ? nameLineH * 0.4 : 0);
  ctx.fillStyle = contactTextColor;
  nameLines.forEach((line, i) => ctx.fillText(line, textStartX, nameY + i * nameLineH));
  // The license number sits beside the name it belongs to. When there's no
  // room for it there, it leads the office line instead.
  const license = licenseText(form);
  const nameW = ctx.measureText(nameLines[0]).width;
  const licenseX = textStartX + nameW + w * 0.018;
  ctx.font = `600 ${bandH * 0.1}px "Montserrat", sans-serif`;
  const licenseByName = !!license && !wrappedName && licenseX + ctx.measureText(license).width <= textStartX + textMaxW;
  if (licenseByName) {
    ctx.fillStyle = mutedColor;
    ctx.fillText(license, licenseX, nameY);
  }
  const nameBottomY = nameY + (nameLines.length - 1) * nameLineH;
  let ruleY = nameBottomY + bandH * 0.075;
  if (title) {
    const titleY = nameBottomY + bandH * 0.12;
    fitFont(title, 600, bandH * 0.095);
    ctx.fillStyle = mutedColor;
    ctx.fillText(title, textStartX, titleY);
    ruleY = titleY + bandH * 0.055;
  }

  ctx.strokeStyle = form.accentColor;
  ctx.lineWidth = Math.max(2, w * 0.0035);
  ctx.beginPath();
  ctx.moveTo(textStartX, ruleY);
  ctx.lineTo(textStartX + w * 0.055, ruleY);
  ctx.stroke();

  // Where the contact, brokerage and office lines sit. A wrapped name or a
  // title line pushes them down without shoving the last one past the band.
  const extraOffset = wrappedName ? nameLineH * 0.45 : 0;
  const rows = title
    ? (wrappedName ? [0.66, 0.81, 0.94] : [0.6, 0.77, 0.92]).map((f) => bandY + bandH * f)
    : [0.55, 0.76, 0.9].map((f) => bandY + bandH * f + extraOffset);
  const contactY = rows[0];
  const contactSize = bandH * 0.11;
  const sep = "   •   ";
  if (form.agentPhone && form.agentEmail) {
    ctx.font = `600 ${contactSize}px "Montserrat", sans-serif`;
    let full = form.agentPhone + sep + form.agentEmail;
    let size = contactSize;
    let measured = ctx.measureText(full).width;
    if (measured > textMaxW) {
      size = size * (textMaxW / measured);
      ctx.font = `600 ${size}px "Montserrat", sans-serif`;
    }
    ctx.fillStyle = contactTextColor;
    ctx.fillText(form.agentPhone, textStartX, contactY);
    const phoneW = ctx.measureText(form.agentPhone).width;
    ctx.fillStyle = mutedColor;
    ctx.fillText(sep, textStartX + phoneW, contactY);
    const sepW = ctx.measureText(sep).width;
    ctx.fillStyle = form.accentColor;
    ctx.fillText(form.agentEmail, textStartX + phoneW + sepW, contactY);
  } else if (form.agentPhone || form.agentEmail) {
    ctx.fillStyle = form.agentPhone ? contactTextColor : form.accentColor;
    fitFont(form.agentPhone || form.agentEmail, 600, contactSize);
    ctx.fillText(form.agentPhone || form.agentEmail, textStartX, contactY);
  }

  const brokerLine = [form.brokerageName, form.brokerageCity].filter(Boolean).join("   ·   ");
  if (brokerLine) {
    fitFont(brokerLine, 700, bandH * 0.115);
    ctx.fillStyle = contactTextColor;
    ctx.fillText(brokerLine, textStartX, rows[1]);
  }

  const officeParts = license && !licenseByName ? [license] : [];
  if (form.officePhone) officeParts.push(`Office  ${form.officePhone}`);
  if (form.website) officeParts.push(form.website);
  const officeLine = officeParts.join("   ·   ");
  if (officeLine) {
    fitFont(officeLine, 500, bandH * 0.09);
    ctx.fillStyle = mutedColor;
    ctx.fillText(officeLine, textStartX, rows[2]);
  }
}

export function useUploadedImage() {
  const [img, setImg] = useState(null);
  const [name, setName] = useState("");
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [zoom, setZoom] = useState(1);
  const load = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const image = new Image();
      image.onload = () => setImg(image);
      image.src = e.target.result;
    };
    setName(file.name);
    setFocus({ x: 0.5, y: 0.5 });
    setZoom(1);
    reader.readAsDataURL(file);
  };
  const clear = () => { setImg(null); setName(""); setFocus({ x: 0.5, y: 0.5 }); setZoom(1); };
  return { img, name, load, clear, focus, setFocus, zoom, setZoom };
}

// Headshots and logos are the only uploads that get persisted (as data URLs
// on the brand kit) and handed back on every single page load by
// /api/auth/me — so a straight-off-the-phone 8MP photo would sit in front of
// every app start forever, at ~1.3x its file size once base64'd. They're
// only ever drawn a couple hundred pixels wide in the contact band, so cap
// the stored copy well above that and leave anything already smaller alone.
const AGENT_ASSET_MAX_DIM = 640;

function downscaleDataUrl(dataUrl, type) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const longest = Math.max(image.width, image.height);
      if (longest <= AGENT_ASSET_MAX_DIM) return resolve(dataUrl);
      const scale = AGENT_ASSET_MAX_DIM / longest;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      try {
        // JPEG only for source photos — a logo is usually a transparent PNG,
        // and re-encoding that as JPEG would fill the transparency in black.
        resolve(type === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png"));
      } catch {
        resolve(dataUrl);
      }
    };
    // Unreadable/animated formats the canvas can't take: keep the original
    // rather than dropping the upload on the floor.
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

// Loads a default hosted image (e.g. a standing headshot/logo) but still lets the
// agent swap in a different file any time — upload always takes priority over the
// default. If initialCustomUrl is given (e.g. loaded from a saved brand kit), that
// takes priority over the built-in default on first load.
export function useAgentAsset(defaultUrl, defaultLabel, initialCustomUrl, initialFrame = DEFAULT_HEADSHOT_FRAME) {
  const [img, setImg] = useState(null);
  const [frame, setFrame] = useState(initialFrame); // headshot framing; unused for logos
  const [source, setSource] = useState("loading"); // loading | default | custom | error
  const [name, setName] = useState(defaultLabel);
  const [url, setUrl] = useState(null); // raw data URL when source === "custom"

  useEffect(() => {
    if (initialCustomUrl) {
      const image = new Image();
      image.onload = () => { setImg(image); setSource("custom"); setUrl(initialCustomUrl); };
      image.onerror = () => setSource("error");
      image.src = initialCustomUrl;
      setName("Saved photo");
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => { setImg(image); setSource("default"); };
    image.onerror = () => setSource("error");
    image.src = defaultUrl;
  }, [defaultUrl, initialCustomUrl]);

  const load = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = await downscaleDataUrl(e.target.result, file.type);
      const image = new Image();
      image.onload = () => setImg(image);
      image.src = dataUrl;
      setUrl(dataUrl);
    };
    setName(file.name);
    setSource("custom");
    setFrame(DEFAULT_HEADSHOT_FRAME); // a new photo starts from the default framing
    reader.readAsDataURL(file);
  };

  const clear = () => {
    setFrame(DEFAULT_HEADSHOT_FRAME);
    setName(defaultLabel);
    setUrl(null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => { setImg(image); setSource("default"); };
    image.onerror = () => setSource("error");
    image.src = defaultUrl;
  };

  return { img, name, source, url, load, clear, frame, setFrame };
}

// A plain background image with no upload UI of its own — used as a nicer
// empty-state backdrop than a flat color fill, for layouts where a photo
// is expected but hasn't been added yet.
export function useDefaultImage(url) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    const image = new Image();
    image.onload = () => setImg(image);
    image.src = url;
  }, [url]);
  return img;
}

export function UploadBox({ label, icon: Icon, state, hint, large = false, required = false, sublabel }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const isDefault = state.source === "default";
  return (
    <div>
      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>
        {label}{required && <span style={{ color: ACCENT }}> *</span>}
      </span>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); state.load(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current?.click()}
        className={`rounded-xl border-dashed cursor-pointer transition ${large ? "flex flex-col items-center justify-center text-center gap-2" : "flex items-center gap-2.5"}`}
        style={{
          borderWidth: 3,
          borderStyle: "dashed",
          borderColor: dragOver ? ACCENT : "#B9C1CC",
          background: dragOver ? mixWithWhite(ACCENT, 0.93) : UI.card,
          padding: large ? "1.75rem 1rem" : "0.9rem 1rem",
        }}
      >
        {large ? (
          <span
            className="flex items-center justify-center rounded-full"
            style={{ width: 40, height: 40, background: mixWithWhite(ACCENT, 0.9) }}
          >
            <Icon size={20} style={{ color: ACCENT }} />
          </span>
        ) : (
          <Icon size={22} style={{ color: ACCENT, flexShrink: 0 }} />
        )}
        {state.name ? (
          <div className={`flex items-center gap-2 font-body text-sm min-w-0 ${large ? "" : "flex-1"}`}>
            <span className="truncate">{isDefault ? `${state.name} (default)` : state.name}</span>
            {!isDefault && state.source !== "loading" && (
              <button onClick={(e) => { e.stopPropagation(); state.clear(); }} className="press-fx flex items-center justify-center" style={{ color: UI.inkSoft, flexShrink: 0, minWidth: 44, minHeight: 44, margin: "-11px -11px -11px 0" }} title="Reset to default">
                <X size={13} />
              </button>
            )}
          </div>
        ) : large ? (
          <span>
            <span className="font-body text-sm font-semibold block" style={{ color: UI.ink }}>{hint}</span>
            <span className="font-body text-xs block mt-0.5" style={{ color: UI.inkSoft }}>{sublabel || "PNG or JPG, drag & drop or click to browse"}</span>
          </span>
        ) : (
          <span className="font-body text-xs" style={{ color: UI.inkSoft }}>{hint}</span>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => state.load(e.target.files[0])} />
      </div>
      {state.source === "error" && (
        <p className="font-body text-xs mt-1" style={{ color: ERROR }}>
          Couldn't load the default image — upload one here instead.
        </p>
      )}
    </div>
  );
}

// Lets an agent drag/zoom their uploaded photo within a frame shaped like the
// selected output aspect, instead of being stuck with an automatic center
// crop. Drag position maps directly to CSS background-position, which uses
// the same (imgSize - boxSize) * fraction math as drawCover, so what's shown
// here lines up with the exported image.
export function PhotoReposition({ state, aspect }) {
  const boxRef = useRef(null);
  const draggingRef = useRef(false);

  if (!state.img) return null;

  const { w: aw, h: ah } = ASPECTS[aspect] || ASPECTS.square;
  const maxBoxW = 300, maxBoxH = 140;
  const boxW = aw / ah > maxBoxW / maxBoxH ? maxBoxW : maxBoxH * (aw / ah);
  const boxH = aw / ah > maxBoxW / maxBoxH ? maxBoxW * (ah / aw) : maxBoxH;

  const updateFocusFromPoint = (clientX, clientY) => {
    const rect = boxRef.current.getBoundingClientRect();
    state.setFocus({
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    });
  };

  const onPointerDown = (e) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFocusFromPoint(e.clientX, e.clientY);
  };
  const onPointerMove = (e) => {
    if (!draggingRef.current) return;
    updateFocusFromPoint(e.clientX, e.clientY);
  };
  const onPointerUp = (e) => {
    draggingRef.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  const imgRatio = state.img.width / state.img.height;
  const boxRatio = aw / ah;
  const bgSize = imgRatio > boxRatio
    ? `${(imgRatio / boxRatio) * 100 * state.zoom}% ${100 * state.zoom}%`
    : `${100 * state.zoom}% ${(boxRatio / imgRatio) * 100 * state.zoom}%`;

  const isDefaultFraming = state.zoom === 1 && state.focus.x === 0.5 && state.focus.y === 0.5;

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-mono text-xs" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>REPOSITION PHOTO</span>
        {!isDefaultFraming && (
          <button
            type="button"
            onClick={() => { state.setFocus({ x: 0.5, y: 0.5 }); state.setZoom(1); }}
            className="font-body text-xs underline"
            style={{ color: UI.inkSoft }}
          >
            Reset
          </button>
        )}
      </div>
      <div
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="rounded-lg border overflow-hidden touch-none select-none"
        style={{
          borderColor: UI.line,
          width: boxW,
          height: boxH,
          margin: "0 auto",
          backgroundImage: `url(${state.img.src})`,
          backgroundRepeat: "no-repeat",
          backgroundSize: bgSize,
          backgroundPosition: `${state.focus.x * 100}% ${state.focus.y * 100}%`,
          cursor: "grab",
        }}
      />
      <div className="flex items-center gap-2 mt-2">
        <span className="font-body text-xs flex-shrink-0" style={{ color: UI.inkSoft }}>Zoom</span>
        <input
          type="range"
          min="1"
          max="2.5"
          step="0.05"
          value={state.zoom}
          onChange={(e) => state.setZoom(parseFloat(e.target.value))}
          className="flex-1"
        />
      </div>
    </div>
  );
}

// Lets the agent frame their headshot: drag the photo to move it, slider to
// zoom. The preview is drawn with the same function the templates use, so
// what's shown here is exactly what lands in the circles.
export function HeadshotAdjuster({ headshot, onChange }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const D = 160;
  const frame = headshot.frame;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !headshot.img) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = D * scale;
    canvas.height = D * scale;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, canvas.width / 2, 0, Math.PI * 2);
    ctx.fill();
    drawHeadshotCircle(ctx, headshot.img, canvas.width / 2, canvas.height / 2, canvas.width, frame);
  }, [headshot.img, frame]);

  if (!headshot.img) return null;

  const set = (next) => { headshot.setFrame(next); onChange?.(); };

  const onPointerDown = (e) => {
    dragRef.current = { x: e.clientX, y: e.clientY, frame };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const img = headshot.img;
    const { size } = headshotCropRect(img, drag.frame);
    const perPx = size / D; // source pixels per preview pixel
    const rangeX = img.width - size;
    const rangeY = img.height - size;
    // Dragging the photo right means showing more of its left side.
    const nx = rangeX > 0 ? drag.frame.x - ((e.clientX - drag.x) * perPx) / rangeX : drag.frame.x;
    const ny = rangeY > 0 ? drag.frame.y - ((e.clientY - drag.y) * perPx) / rangeY : drag.frame.y;
    set({ ...drag.frame, x: Math.min(1, Math.max(0, nx)), y: Math.min(1, Math.max(0, ny)) });
  };
  const onPointerUp = (e) => {
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  const isDefault = frame.x === DEFAULT_HEADSHOT_FRAME.x && frame.y === DEFAULT_HEADSHOT_FRAME.y && frame.zoom === DEFAULT_HEADSHOT_FRAME.zoom;

  return (
    <div className="md:col-span-2">
      <div className="flex items-center justify-between mb-1.5">
        <span className="font-mono text-xs" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ADJUST HEADSHOT</span>
        {!isDefault && (
          <button type="button" onClick={() => set(DEFAULT_HEADSHOT_FRAME)} className="font-body text-xs underline" style={{ color: UI.inkSoft }}>
            Reset
          </button>
        )}
      </div>
      <div className="flex items-center gap-4">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="rounded-full touch-none select-none flex-shrink-0"
          style={{ width: D, height: D, cursor: "grab", border: `2px solid ${UI.line}` }}
          aria-label="Headshot preview — drag to reposition"
        />
        <div className="flex-1 min-w-0">
          <p className="font-body text-xs mb-3" style={{ color: UI.inkSoft }}>
            Drag the photo to center your face, then zoom. This framing is used on every post.
          </p>
          <div className="flex items-center gap-2">
            <span className="font-body text-xs flex-shrink-0" style={{ color: UI.inkSoft }}>Zoom</span>
            <input
              type="range"
              min="0.85"
              max="2.5"
              step="0.05"
              value={frame.zoom}
              onChange={(e) => set({ ...frame, zoom: parseFloat(e.target.value) })}
              className="flex-1 min-w-0"
              aria-label="Headshot zoom"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// The UI's own fonts (Public Sans, IBM Plex Mono, Fraunces, Space Grotesk,
// Dancing Script) are linked from index.html, so they start downloading
// alongside the JS. These are the extra families the post editors draw onto
// the canvas and agents can pick for their bio page name — a dozen families
// the marketing pages never use. Rendered only where they're needed (signed
// in, or a public bio page), so first-time visitors don't download them.
const TOOL_FONTS_URL = "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Pacifico&family=Great+Vibes&family=Sacramento&family=Caveat:wght@700&family=Parisienne&family=Poppins:wght@800&family=Outfit:wght@800&family=Bebas+Neue&family=Montserrat:wght@400;600;700;800;900&family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,600&display=swap";

export function ToolFonts() {
  return <link rel="stylesheet" href={TOOL_FONTS_URL} />;
}

export function GlobalStyles() {
  return (
    <style>{`
      .font-display { font-family: 'Fraunces', serif; }
      .font-body { font-family: 'Public Sans', sans-serif; }
      .font-mono { font-family: 'IBM Plex Mono', monospace; }
      .input { width: 100%; min-height: 44px; background: ${UI.card}; border: 1px solid ${UI.line}; border-radius: 10px; padding: 0.55rem 0.7rem; font-family: 'Public Sans', sans-serif; font-size: 0.88rem; color: ${UI.ink}; }
      textarea.input { resize: none; min-height: 0; }
      .input:focus { outline: 2px solid ${ACCENT}; outline-offset: 1px; }
      /* iOS Safari auto-zooms the page when a focused input's font-size is
         under 16px — force 16px on touch viewports so typing never yanks
         the whole layout in, then let the desktop rule below shrink it back. */
      @media (max-width: 767px) {
        .input { font-size: 16px; }
      }
      /* Native-feeling touch defaults, applied app-wide: no 300ms tap delay,
         no double-tap-to-zoom on buttons, no callout/selection popovers on
         things meant to be tapped not read, and no rubber-band overscroll
         fighting our own fixed headers/sheets. */
      button, a, [role="button"], input[type="checkbox"], input[type="radio"] {
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
      }
      button, [role="button"] {
        -webkit-user-select: none;
        user-select: none;
        -webkit-touch-callout: none;
      }
      html, body {
        overscroll-behavior-y: contain;
      }
      .scroll-touch {
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
      }
      .no-scrollbar {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .no-scrollbar::-webkit-scrollbar {
        display: none;
      }
      @media (hover: hover) {
        .press-fx:hover { filter: brightness(0.97); }
      }
      .press-fx:active {
        transform: scale(0.96);
      }
      .press-fx {
        transition: transform 120ms ease, filter 120ms ease;
      }
      /* Native-feeling modal: slides up from the bottom like a real sheet on
         phones (where centered-fade dialogs read as "web popup"), and
         settles into a plain centered fade once there's room for it. */
      @keyframes modal-fade-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes modal-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
      .modal-backdrop { animation: modal-fade-in 180ms ease-out; }
      .modal-sheet { animation: modal-sheet-up 220ms cubic-bezier(0.32, 0.72, 0, 1); }
      @media (min-width: 640px) {
        .modal-sheet { animation: modal-fade-in 150ms ease-out; }
      }
      /* Hover-reveal overlays (e.g. a photo's download/delete actions) have
         no equivalent on touch — there's no hover to reveal them — so they
         only fade in on pointers that actually support hover; everywhere
         else they stay visible all the time. */
      .hover-reveal { opacity: 1; }
      @media (hover: hover) and (pointer: fine) {
        .hover-reveal { opacity: 0; }
        .group:hover .hover-reveal { opacity: 1; }
      }
      .bio-link-row, .bio-link-icon {
        transition: transform 120ms ease;
      }
      .bio-link-row:active { transform: scale(0.98); }
      .bio-link-icon:active { transform: scale(0.92); }
    `}</style>
  );
}

// Shared top bar: brand mark + the tab switcher between the two tools.
export function TopNav({ active, onSwitch, userName, onLogout, onLogoClick }) {
  // On a short screen (a phone in landscape, like iPhone Duo's 368px-tall
  // outer display) the two-row header would pin a third of the viewport,
  // so it scrolls away with the page instead.
  return (
    <header className="sticky [@media(max-height:500px)]:static top-0 z-50" style={{ borderBottom: `2px solid ${UI.ink}`, background: UI.page, paddingTop: "env(safe-area-inset-top)" }}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-5 flex flex-wrap sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2 sm:gap-4">
        {onLogoClick ? (
          <button type="button" onClick={onLogoClick} className="press-fx flex items-center gap-2 justify-self-start" style={{ minHeight: 44 }}>
            <Logo size={34} />
            <span className="font-display font-bold text-xl" style={{ color: UI.ink }}>PostKey</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 justify-self-start" style={{ minHeight: 44 }}>
            <Logo size={34} />
            <span className="font-display font-bold text-xl" style={{ color: UI.ink }}>PostKey</span>
          </div>
        )}
        {/* A grid of equal columns rather than a flex row: sized by content,
            the active pill was a different width on every tab -- "Bio" is
            half the width of "Listings" -- so the highlight appeared to
            shrink and grow as you moved through the nav. auto-cols-fr sizes
            every column to the widest label, so the pill stays put. */}
        <nav
          className="scroll-touch no-scrollbar grid grid-flow-col auto-cols-fr items-center gap-1 p-1 rounded-full justify-self-center order-3 sm:order-none w-fit max-w-full mx-auto sm:mx-0 overflow-x-auto"
          style={{ background: UI.stone, border: `2px solid ${UI.ink}` }}
        >
          {[
            { key: "listings", label: "Listings" },
            { key: "community", label: "Local" },
            { key: "calendar", label: "Planner" },
            { key: "description", label: "Captions" },
            { key: "bio", label: "Bio" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => onSwitch(tab.key)}
              className="press-fx flex-shrink-0 flex items-center justify-center px-2.5 rounded-full font-body text-xs font-bold"
              style={{
                minHeight: 44,
                background: active === tab.key ? ACCENT : "transparent",
                color: active === tab.key ? WHITE : UI.inkSoft,
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2 justify-self-end">
          {onLogout && (
            <div className="flex items-center">
              {userName && (
                <span className="font-body text-xs mr-1 hidden lg:inline whitespace-nowrap" style={{ color: UI.inkSoft }}>{userName}</span>
              )}
              <button
                onClick={() => onSwitch("profile")}
                className="press-fx flex items-center justify-center px-2.5 font-body text-xs underline"
                style={{ minHeight: 44, minWidth: 44, color: active === "profile" ? UI.ink : UI.inkSoft, fontWeight: active === "profile" ? 600 : 400 }}
              >
                Profile
              </button>
              <button
                onClick={() => onSwitch("help")}
                className="press-fx flex items-center justify-center px-2.5 font-body text-xs underline"
                style={{ minHeight: 44, minWidth: 44, color: active === "help" ? UI.ink : UI.inkSoft, fontWeight: active === "help" ? 600 : 400 }}
              >
                Help
              </button>
              <button
                onClick={onLogout}
                className="press-fx flex items-center justify-center px-2.5 font-body text-xs font-semibold underline whitespace-nowrap"
                style={{ minHeight: 44, minWidth: 44, color: UI.inkSoft }}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

// Collapsible section for secondary controls (advanced design tweaks, brand
// info) that most posts don't need touched every time — keeps the primary
// flow short without deleting the option to fine-tune anything.
export function Accordion({ title, subtitle, children, defaultOpen = false, icon: Icon }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="md:col-span-2 rounded-xl" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-3">
          {Icon && (
            <span className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 32, height: 32, background: UI.stone }}>
              <Icon size={15} style={{ color: UI.ink }} />
            </span>
          )}
          <span>
            <span className="font-body text-sm font-semibold block" style={{ color: UI.ink }}>{title}</span>
            {subtitle && <span className="font-body text-xs block mt-0.5" style={{ color: UI.inkSoft }}>{subtitle}</span>}
          </span>
        </span>
        <ChevronDown size={18} style={{ color: UI.inkSoft, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s", flexShrink: 0 }} />
      </button>
      {open && (
        <div className="px-4 pb-4 grid md:grid-cols-2 gap-x-8 gap-y-4" style={{ borderTop: `2px solid ${UI.line}` }}>
          <div className="pt-4 md:col-span-2 grid md:grid-cols-2 gap-x-8 gap-y-4">
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

// A one-line, always-plain-language reassurance — this is a real
// differentiator (listing photos never touch a server), so it earns a
// visible badge instead of small print under the download button.
export function PrivacyBadge() {
  return (
    <div className="flex items-center gap-1.5 font-body text-xs" style={{ color: UI.inkSoft }}>
      <Lock size={12} />
      Private by design — your photos are edited on this device, and only the finished post is saved to your library
    </div>
  );
}

// Pulls a first name out of a saved "Agent Name, Realtor" style string, for
// personalizing template badge copy — falls back to a generic phrase for a
// brand-new account that hasn't set an agent name yet.
export function firstNameOf(fullName) {
  const trimmed = (fullName || "").trim();
  if (!trimmed) return "your agent";
  return trimmed.split(/\s+/)[0];
}

// One-shot handback from the Calendar's "Create this post" button —
// written right before switching tools, read here on the next mount.
// sessionStorage (not localStorage) so a stale handoff can never reapply
// itself on some unrelated later visit — but reading it must stay
// side-effect-free: it's called from a useState lazy initializer, which
// React.StrictMode invokes twice in dev, so clearing it on read would
// wipe it out before the second (the one actually used) call sees it.
// Callers clear it separately via clearPostHandoff() in a mount effect.
const POST_HANDOFF_KEY = "postkey_post_handoff";

export function writePostHandoff(handoff) {
  try {
    sessionStorage.setItem(POST_HANDOFF_KEY, JSON.stringify(handoff));
  } catch {
    // sessionStorage unavailable — the title just won't be prefilled on the other side.
  }
}

export function peekPostHandoff(tool) {
  try {
    const raw = sessionStorage.getItem(POST_HANDOFF_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.tool === tool ? data : null;
  } catch {
    return null;
  }
}

export function clearPostHandoff() {
  try {
    sessionStorage.removeItem(POST_HANDOFF_KEY);
  } catch {
    // ignore
  }
}

// Post drafts — a "Save for later" snapshot of a Listing/Community post's
// full form (everything except the uploaded photos, which live only in
// memory and never get persisted) so someone can sit down, rough out a
// week or month of posts, and pick each one back up later from Profile
// instead of finishing it in one sitting.
export const POST_DRAFTS_STORAGE_KEY = "postkey_post_drafts";

export function loadPostDrafts() {
  try {
    const raw = localStorage.getItem(POST_DRAFTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Valid JSON that isn't an array (a half-written key, an older format)
    // would otherwise blow up every caller's .find()/.map() rather than
    // degrading to "no drafts yet".
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePostDrafts(drafts) {
  try {
    localStorage.setItem(POST_DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // localStorage unavailable (private browsing, etc) — drafts just won't persist across refreshes.
  }
}

export function genPostDraftId() {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// localStorage stays the working copy — every caller above reads it
// synchronously, some from useState initializers — and the server is the
// shared record that makes the same drafts show up on a phone and a laptop.
// The functions below keep the two in step.

// Which account the cached drafts belong to. Two people sharing a browser --
// or one person with a personal and a brokerage login -- would otherwise have
// the first account's drafts sync up into the second one's.
const POST_DRAFTS_OWNER_KEY = "postkey_post_drafts_owner";

export function clearPostDrafts() {
  try {
    localStorage.removeItem(POST_DRAFTS_STORAGE_KEY);
    localStorage.removeItem(POST_DRAFTS_OWNER_KEY);
  } catch {
    // ignore — nothing to clear if storage isn't available
  }
  clearCaptionWorkingCopy();
}

// Drops the cache if it belongs to somebody else, and records the new owner.
// Stored rather than held in memory so it survives a reload, which is exactly
// when a second account would otherwise inherit the first one's drafts.
function claimDraftsFor(userId) {
  try {
    const owner = localStorage.getItem(POST_DRAFTS_OWNER_KEY);
    if (owner !== String(userId)) {
      localStorage.removeItem(POST_DRAFTS_STORAGE_KEY);
      localStorage.setItem(POST_DRAFTS_OWNER_KEY, String(userId));
    }
  } catch {
    // Storage unavailable; nothing cached to leak either.
  }
}

// Writes locally first so the UI is correct even offline, then pushes. A
// failed push isn't reported: the draft is safely on this device, and the
// next sync will retry it because the local copy is newer than the server's.
export async function savePostDraft(record) {
  const drafts = loadPostDrafts();
  const exists = drafts.some((d) => d.id === record.id);
  savePostDrafts(exists ? drafts.map((d) => (d.id === record.id ? record : d)) : [...drafts, record]);

  try {
    const { draft } = await api("/api/drafts", { method: "PUT", body: JSON.stringify(record) });
    // Adopt the server's timestamp. Conflict resolution compares these, so
    // both sides have to be measured by the same clock — a device running a
    // few minutes fast would otherwise win every conflict it took part in.
    if (draft) {
      savePostDrafts(loadPostDrafts().map((d) => (d.id === draft.id ? { ...d, updatedAt: draft.updatedAt } : d)));
    }
  } catch {
    // Offline, or the save was rejected. The local copy stands.
  }
}

export async function deletePostDraft(id) {
  savePostDrafts(loadPostDrafts().filter((d) => d.id !== id));
  try {
    await api(`/api/drafts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch {
    // The draft is gone from this device either way. If the request failed,
    // the next sync will see the server still has it and restore it here —
    // which is the right failure direction: an undeleted draft is a nuisance,
    // a deleted one is lost work.
  }
}

// Pulls the server's copy, reconciles it with this device's, and pushes back
// whatever the server is missing or has an older version of.
export async function syncPostDrafts(userId) {
  claimDraftsFor(userId);

  let remote;
  try {
    remote = await api("/api/drafts");
  } catch {
    return loadPostDrafts(); // offline or not signed in — local copy stands
  }

  const { merged, toPush } = mergeDrafts(loadPostDrafts(), remote.drafts, remote.deleted);
  savePostDrafts(merged);

  // Sequential rather than parallel: this runs on load, and a user with
  // dozens of unsynced drafts shouldn't open dozens of simultaneous requests
  // on a phone connection.
  for (const draft of toPush) {
    try {
      const { draft: saved } = await api("/api/drafts", { method: "PUT", body: JSON.stringify(draft) });
      if (saved) {
        savePostDrafts(loadPostDrafts().map((d) => (d.id === saved.id ? { ...d, updatedAt: saved.updatedAt } : d)));
      }
    } catch {
      // Leave it local and newer; the next sync tries again.
    }
  }

  return loadPostDrafts();
}

// The caption in progress, so switching to another tool or reloading doesn't
// throw away what the agent typed. Captions are text only, so unlike the
// image tools there's nothing lost by restoring the whole thing. It's the
// unsaved working copy, not a draft: session-scoped (gone when the tab
// closes), and tagged with the account so a different sign-in in the same
// tab starts clean. "Save for later" is still how a caption becomes a draft.
const CAPTION_WORKING_KEY = "postkey_caption_working";

export function loadCaptionWorkingCopy(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CAPTION_WORKING_KEY) || "null");
    if (!saved || typeof saved !== "object" || saved.owner !== String(userId)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function saveCaptionWorkingCopy(userId, copy) {
  try {
    sessionStorage.setItem(CAPTION_WORKING_KEY, JSON.stringify({ ...copy, owner: String(userId) }));
  } catch {
    // Storage unavailable or full — the caption just won't survive a tab switch.
  }
}

export function clearCaptionWorkingCopy() {
  try {
    sessionStorage.removeItem(CAPTION_WORKING_KEY);
  } catch {
    // ignore
  }
}

// One-shot handback from Profile's Drafts list — like POST_HANDOFF_KEY
// above, but carries a whole saved draft's id instead of a single field,
// so Listing/Community can restore every field of a post someone saved
// for later instead of just prefilling one.
const DRAFT_HANDOFF_KEY = "postkey_draft_handoff";

export function writeDraftHandoff(draftId) {
  try {
    sessionStorage.setItem(DRAFT_HANDOFF_KEY, draftId);
  } catch {
    // ignore
  }
}

export function peekDraftHandoff() {
  try {
    return sessionStorage.getItem(DRAFT_HANDOFF_KEY);
  } catch {
    return null;
  }
}

export function clearDraftHandoff() {
  try {
    sessionStorage.removeItem(DRAFT_HANDOFF_KEY);
  } catch {
    // ignore
  }
}

// Shared "Save for later" control for Listing/Community's create-a-post
// tools — a small popover so someone can optionally pin a target date
// before stashing the current form as a draft, without leaving the tool
// or losing their place. Photos aren't included (they only ever live in
// memory as blobs), so re-adding them is the one thing "quick edit" can't
// skip.
export function SaveForLaterButton({
  tool, label, typeLabel, form, draftId, setDraftId,
  note = "Saves everything except your photos — you'll re-add those when you finish it.",
  untitled = "Untitled post",
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [saved, setSaved] = useState(false);

  const save = () => {
    const id = draftId || genPostDraftId();
    const record = {
      id,
      tool,
      label: (label || "").trim() || untitled,
      typeLabel: typeLabel || "",
      date: date || null,
      form,
      updatedAt: new Date().toISOString(),
    };
    savePostDraft(record);
    setDraftId(id);
    setSaved(true);
    setOpen(false);
  };

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="font-body text-xs font-semibold underline underline-offset-2 flex items-center gap-1.5 transition"
        style={{ color: saved ? ACCENT : UI.inkSoft }}
      >
        <Bookmark size={13} /> {saved ? "Saved for later ✓" : "Save for later"}
      </button>
      {open && (
        <div
          className="absolute z-20 mt-2 rounded-lg border p-3.5"
          style={{ background: UI.card, borderColor: UI.line, boxShadow: "0 8px 24px rgba(27,36,48,0.18)", minWidth: 230 }}
        >
          <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>DATE (optional)</span>
          <input type="date" className="input" style={{ minWidth: 0 }} value={date} onChange={(e) => setDate(e.target.value)} />
          <p className="font-body text-xs mt-2 mb-3" style={{ color: UI.inkSoft }}>{note}</p>
          <button
            type="button"
            onClick={save}
            className="w-full py-2 rounded-lg font-body font-semibold text-xs transition"
            style={{ background: ACCENT, color: WHITE }}
          >
            Save draft
          </button>
        </div>
      )}
    </div>
  );
}

// "Just SOLD!" -> { lead: "Just", emphasis: "SOLD!" } and back — lets the
// UI show one plain-language Headline field while the canvas code keeps
// treating the last word as the differently-styled/colored one.
export function splitHeadlineLastWord(text) {
  const parts = (text || "").trim().split(/\s+/);
  if (parts.length <= 1) return { lead: "", emphasis: parts[0] || "" };
  const emphasis = parts.pop();
  return { lead: parts.join(" "), emphasis };
}

// Same idea but the FIRST word is the styled one — used by layouts (like
// Modern) whose visual identity leads with the emphasized word.
export function splitHeadlineFirstWord(text) {
  const parts = (text || "").trim().split(/\s+/);
  if (parts.length <= 1) return { emphasis: parts[0] || "", lead: "" };
  const emphasis = parts.shift();
  return { emphasis, lead: parts.join(" ") };
}

// A soft, out-of-focus generic-house scene — used as the empty-state
// backdrop for layouts that need a full-bleed photo but don't have one
// yet, so the post still looks intentional before a real photo is added.
export function drawHouseBackdrop(ctx, w, h) {
  ctx.save();
  ctx.filter = `blur(${Math.round(w * 0.022)}px)`;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#E8C9A8");
  sky.addColorStop(0.55, "#D3958F");
  sky.addColorStop(1, "#5B3B54");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(40,25,35,0.32)";
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  const houseW = w * 0.5;
  const houseX = (w - houseW) / 2;
  const baseY = h * 0.72;
  const houseH = h * 0.22;
  const roofH = h * 0.12;

  ctx.fillStyle = "rgba(30,18,26,0.55)";
  ctx.fillRect(houseX, baseY - houseH, houseW, houseH);
  ctx.beginPath();
  ctx.moveTo(houseX - w * 0.03, baseY - houseH);
  ctx.lineTo(houseX + houseW / 2, baseY - houseH - roofH);
  ctx.lineTo(houseX + houseW + w * 0.03, baseY - houseH);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(232,201,168,0.5)";
  const doorW = houseW * 0.16, doorH = houseH * 0.55;
  ctx.fillRect(houseX + houseW / 2 - doorW / 2, baseY - doorH, doorW, doorH);

  ctx.restore();
}

// The Headline field for layouts that split a headline into a plain part and
// an emphasized word. The form only stores the two halves, and rebuilding the
// field's text from them on every keystroke dropped a trailing space as soon
// as it was typed — so "Local " snapped back to "Local" and a second word
// could only be pasted in. This keeps what was actually typed, and only
// takes the halves' version when they change from somewhere else (a topic
// preset, a restored draft).
//
// `value` is the combined headline; `split` turns typed text into the halves
// (splitHeadlineLastWord or splitHeadlineFirstWord) and `onSplit` stores them.
export function HeadlineInput({ value, split, onSplit, ...inputProps }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    if (text.trim().split(/\s+/).join(" ") !== value) setText(value);
  }
  return (
    <input
      className="input"
      {...inputProps}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onSplit(split(e.target.value));
      }}
    />
  );
}
