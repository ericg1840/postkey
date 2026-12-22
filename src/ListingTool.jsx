import { useState, useRef, useEffect, useCallback, lazy, Suspense } from "react";
import {
  Download, Facebook, Image as ImageIcon, ChevronDown, ChevronLeft, ChevronRight,
  HandCoins, Home, DoorOpen, Tag, Handshake, Calendar, Lightbulb, Check, Sparkles,
} from "lucide-react";
import {
  UI, ACCENT, ERROR, BLACK, WHITE, ASPECTS, ACCENT_PRESETS, ColorSwatchPicker, SCRIPT_FONTS, scriptFontCss,
  DEFAULT_HEADSHOT_URL, DEFAULT_LOGO_URL,
  mixWithWhite, mixWithBlack, isLightColor, hexToRgba, drawCover, wrapText, roundRect, archedRect, drawContactBand,
  useUploadedImage, useAgentAsset, UploadBox, PhotoReposition, TopNav, isMobileDevice,
  Accordion, PrivacyBadge, splitHeadlineLastWord, splitHeadlineFirstWord, HeadlineInput, firstNameOf,
  peekPostHandoff, clearPostHandoff, shareImageToFacebook,
  peekDraftHandoff, clearDraftHandoff, loadPostDrafts, SaveForLaterButton,
  canvasToPngBlob, canvasThumbDataUrl, downloadBlob, canvasBlockedMessage, THUMB_ASPECTS,
  makeFieldUpdater, RotatingTip, drawHeadshotCircle, headshotFrameFromKit,
} from "./shared.jsx";
import { LISTING_TIPS } from "./lib/tips.mjs";
import { useAuth, api } from "./auth/AuthContext.jsx";
import { parsePlannedListing, exampleFieldsInUse } from "./lib/listingPost.mjs";
import { postFileBase } from "./lib/localPost.mjs";
import { carouselSlides, extraPhotosLeft, slideName } from "./lib/carousel.mjs";
import { drawAngledLayout } from "./angledLayout.mjs";
import { defaultCornerMessage } from "./lib/angled.mjs";
import { drawListingSlide } from "./listingSlides.mjs";
import { CarouselEditor, useCarouselPhotos } from "./CarouselEditor.jsx";

// The Open House Kit (flyer + sign-in sheet PDFs) loads only when opened,
// so its PDF library never weighs on the Listing tool itself.
const OpenHouseKit = lazy(() => import("./openHouse/OpenHouseKit.jsx"));

// Listing and agent fields the kit prints. Any still on the Listing tool's
// example values are blanked, so a flyer never goes out with a sample
// address or a placeholder name on it.
const KIT_FIELDS = ["address", "price", "sqft", "highlight", "agentName", "agentPhone", "agentEmail", "brokerageName", "officePhone"];
const KIT_FIELD_LABELS = { address: "address", price: "price", agentName: "your name", agentPhone: "phone", agentEmail: "email", brokerageName: "brokerage", officePhone: "office phone" };
// "4 beds" is as likely to be real as an example, so these only count as
// example values while the address still is one too. (Square footage is
// in KIT_FIELDS: most layouts never show its field, and the example
// "3,028" is specific enough to spot on its own.)
const KIT_SIZE_FIELDS = ["beds", "baths"];

function openHouseKitListing(form) {
  const isExample = (k) => exampleFieldsInUse(form, DEFAULTS, [k]).length > 0;
  const exampleAddress = isExample("address");
  const listing = Object.fromEntries(KIT_FIELDS.map((k) => [k, isExample(k) ? "" : String(form[k] || "").trim()]));
  for (const k of KIT_SIZE_FIELDS) listing[k] = exampleAddress && isExample(k) ? "" : String(form[k] || "").trim();
  // Sq ft isn't listed: the kit has its own field for it.
  const missing = KIT_FIELDS.filter((k) => k !== "sqft" && isExample(k)).map((k) => KIT_FIELD_LABELS[k] || k);
  return { listing, missing };
}

// The four visual Styles, rendered as live thumbnail previews in "Choose
// your look" so people pick with their eyes instead of reading captions.
const STYLE_OPTIONS = [
  { key: "bold", label: "Bold", description: "Photo with headline overlay" },
  { key: "editorial", label: "Editorial", description: "Hero photo, stats row, photo strip" },
  { key: "collage", label: "Collage", description: "Offset photos with signature" },
  { key: "modern", label: "Modern", description: "Script headline with photo strip" },
  { key: "signature", label: "Signature", description: "Full photo, script overlay, CTA bar" },
  { key: "ribbon", label: "Ribbon", description: "Corner ribbon banner with full photo" },
  { key: "roundup", label: "Roundup", description: "Show off your latest settlements" },
  { key: "spotlight", label: "Spotlight", description: "Hero card treatment for one property" },
  { key: "angled", label: "Angled", description: "Slanted panels for date and price" },
];

// Layouts built around a single hero photo instead of a 3-photo strip/collage.
const SINGLE_PHOTO_LAYOUTS = ["bold", "signature", "ribbon", "spotlight", "angled"];

// "What are you posting?" — the event, independent of which visual Style
// draws it. Applying one fills in every layout's headline representation
// at once, so switching Style afterward never loses the chosen wording.
// Each also carries its own icon + color for the Step 1 cards — a distinct
// per-occasion accent, kept separate from ACCENT (the app's own blue
// highlight) so the cards read as a varied set rather than a form.
const TEMPLATES = {
  sold: { label: "Just Sold", description: "Celebrate a successful closing.", icon: HandCoins, color: "#E0298C", word1: "Just", script: "SOLD!", badge: "Another Home\nSold by\n{agent}", ribbon: "SOLD", eyebrow: "Just closed" },
  just_listed: { label: "Just Listed", description: "Show off a beautiful new listing.", icon: Home, color: "#0043FF", word1: "Just", script: "Listed!", badge: "New on the\nMarket with\n{agent}", ribbon: "FOR\nSALE", eyebrow: "Now on the market" },
  open_house: { label: "Open House", description: "Invite buyers to an upcoming open.", icon: DoorOpen, color: "#0F9D58", word1: "Open", script: "House!", badge: "See You\nThere with\n{agent}", ribbon: "OPEN\nHOUSE", eyebrow: "Open house this weekend" },
  price_improvement: { label: "New Price", description: "Announce a price improvement.", icon: Tag, color: "#E8792E", word1: "New", script: "Price!", badge: "Priced to\nMove with\n{agent}", ribbon: "NEW\nPRICE", eyebrow: "Price just improved" },
  under_contract: { label: "Under Contract", description: "Let everyone know it's under contract.", icon: Handshake, color: "#7B3FE4", word1: "Under", script: "Contract!", badge: "Another One\nUnder Contract", ribbon: "UNDER\nCONTRACT", eyebrow: "Under contract" },
  coming_soon: { label: "Coming Soon", description: "Generate excitement for what's next.", icon: Calendar, color: "#0043FF", word1: "Coming", script: "Soon!", badge: "Coming Soon\nwith\n{agent}", ribbon: "COMING\nSOON", eyebrow: "Coming soon" },
};

// Icon choices for the Ribbon layout's corner glyph. Kept as a standalone
// pick (form.ribbonIcon) rather than locked to the post type, so any icon
// can be paired with any ribbon text — but applying a post type still
// seeds a sensible default via TEMPLATE_RIBBON_ICON below.
const RIBBON_ICONS = [
  { key: "house", label: "House" },
  { key: "key", label: "Key" },
  { key: "door", label: "Door" },
  { key: "tag", label: "Price Tag" },
  { key: "check", label: "Checkmark" },
  { key: "calendar", label: "Calendar" },
];

// Background swatches for Roundup/Spotlight — spans dark-to-light instead
// of the vivid ACCENT_PRESETS hues, since this picks a large backdrop/card
// fill rather than a small highlight color. Text automatically flips
// light/dark to stay legible against whichever of these (or a custom hex)
// gets picked.
const BG_PRESETS = ["#23271E", "#161B26", "#111111", "#3A1220", "#FFFFFF", "#F1EAD8"];

const TEMPLATE_RIBBON_ICON = {
  sold: "key",
  just_listed: "house",
  open_house: "door",
  price_improvement: "tag",
  under_contract: "check",
  coming_soon: "calendar",
};

// Every layout's wording for a post type, in one place — used both for the
// starting form and when a post type is picked, so the two can't drift. They
// did: the form started as "Just Sold" but Editorial, Collage and Modern
// opened reading "JUST LISTED".
function templateFields(key) {
  const t = TEMPLATES[key];
  return {
    template: key,
    word1: t.word1,
    script: t.script,
    bigHeadline: `${t.word1} ${t.script}`.toUpperCase(),
    modernScript: t.word1.toLowerCase(),
    modernHeadline: t.script.replace(/!+$/, ""),
    ribbonLabel: t.ribbon,
    ribbonIcon: TEMPLATE_RIBBON_ICON[key] || "house",
    spotlightEyebrow: t.eyebrow,
  };
}

// Draws-to-be text squeezed into one line of at most maxW: shrinks toward
// minSize first, then cuts with an ellipsis if even that is too wide —
// instead of running off the canvas or under the next photo. Leaves
// ctx.font set to the chosen size. `font` maps a size to a CSS font string.
function fitTextLine(ctx, text, maxW, size, minSize, font) {
  let fitted = size;
  ctx.font = font(fitted);
  // Repeated because glyph widths don't scale exactly with font size — one
  // proportional shrink can still leave the text a pixel or two too wide.
  for (let i = 0; i < 4; i++) {
    const width = ctx.measureText(text).width;
    if (width <= maxW || fitted <= minSize) break;
    fitted = Math.max(minSize, fitted * (maxW / width) * 0.995);
    ctx.font = font(fitted);
  }
  let out = text;
  if (ctx.measureText(out).width > maxW) {
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
    out = `${out.trimEnd()}…`;
  }
  return { size: fitted, text: out };
}

// A rotating pool for the footer tip strip — one is picked at random per
// visit so returning users see something new instead of the same line
// every time.
const TIPS = [
  { lead: "Great photos get great results.", text: "Use bright, high-quality photos of your listing for best engagement." },
  { lead: "Post consistently.", text: "Agents who post 2–3 times a week stay top of mind when someone's ready to buy or sell." },
  { lead: "Faces get more engagement.", text: "Include a headshot or agent photo — people connect with people, not just houses." },
  { lead: "Keep captions short and specific.", text: "A clear headline and one strong detail beat a long paragraph every time." },
  { lead: "Match your format to the platform.", text: "Use Story or Portrait for Instagram/Facebook Stories, Square for the main feed." },
  { lead: "Tag the neighborhood, not just the address.", text: "Local hashtags help your post reach people searching that area." },
  { lead: "Set up your brand kit once.", text: "Save your headshot, logo, and contact info so every future post is one click away." },
];

// yyyy-mm-dd (from a native date input) -> "March 15" — built from the raw
// parts rather than `new Date(dateStr)` so it can't shift a day off in
// timezones behind UTC.
function formatListingDate(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

// Signature's long CTA crowds the price on Spotlight's stats card, so each
// layout gets its own default — swapped on layout change unless edited.
const DEFAULT_CTA = "Let's talk about your home goals!";
const SPOTLIGHT_CTA = "Tap for tour";
const ctaForLayout = (cta, layout) => {
  if (cta !== DEFAULT_CTA && cta !== SPOTLIGHT_CTA) return cta;
  return layout === "spotlight" ? SPOTLIGHT_CTA : DEFAULT_CTA;
};

const DEFAULTS = {
  layout: "bold",
  aspect: "square",
  carousel: false,
  closingLine: "",
  ...templateFields("sold"),
  banner: "",
  highlight: "",
  listingDate: "",
  openHouseDate: "",
  openHouseStart: "",
  openHouseEnd: "",
  address: "419 Tall Oaks Dr, Warminster",
  beds: "4",
  baths: "4",
  sqft: "3,028",
  price: "$2,295,000",
  badgeText: "Another Home\nSold by\n{agent}",
  bottomMessage: "Message for more details",
  ctaMessage: DEFAULT_CTA,
  photoTint: 0,
  address2: "812 Willow Creek Ln, Warminster",
  beds2: "3",
  baths2: "2",
  price2: "$1,850,000",
  address3: "56 Founders Way, Warminster",
  beds3: "3",
  baths3: "3",
  price3: "$2,010,000",
  roundupSubtitle: "Take a look at our new luxury listings",
  roundupBg: "#23271E",
  spotlightCardBg: "#161B26",
  angledPanelColor: "#161B26",
  cornerMessage: "",
  editorialBg: "#FFFFFF",
  collageBg: "#F7F4EF",
  modernBg: "#FFFFFF",
  agentName: "Your Name, Realtor",
  agentPhone: "(555) 123-4567",
  agentEmail: "you@example.com",
  brokerageName: "Your Brokerage",
  brokerageCity: "Your City",
  officePhone: "(555) 987-6543",
  contactBg: "white",
  accentColor: "#E0298C",
  scriptFont: "Dancing Script",
};

// The Ribbon layout's corner glyph — one of RIBBON_ICONS, drawn directly
// on canvas since those are just plain shapes (not the lucide-react icons
// used elsewhere, which can't be painted into a 2D context as-is). Falls
// back to the house glyph for any unrecognized/missing key. Drawn into a
// `d`-sized box centered on `cx`, top edge at `topY`; `bg` is the ribbon's
// fill color, used to punch contrasting cutouts (key bow, tag hole, etc.)
// that read correctly against any accent color.
function drawRibbonIcon(ctx, icon, cx, topY, d, bg) {
  ctx.save();
  ctx.fillStyle = WHITE;
  switch (icon) {
    case "key": {
      // Key: ringed bow + shaft + two teeth.
      const bowR = d * 0.2;
      const bowCX = cx - d * 0.28, bowCY = topY + bowR + d * 0.02;
      ctx.beginPath();
      ctx.arc(bowCX, bowCY, bowR, 0, Math.PI * 2, false);
      ctx.arc(bowCX, bowCY, bowR * 0.48, 0, Math.PI * 2, true);
      ctx.fill("evenodd");
      const shaftH = d * 0.15;
      const shaftX = bowCX + bowR * 0.85;
      const shaftEndX = cx + d * 0.36;
      const shaftY = bowCY - shaftH / 2;
      ctx.fillRect(shaftX, shaftY, shaftEndX - shaftX, shaftH);
      ctx.fillRect(shaftEndX - d * 0.09, shaftY + shaftH, d * 0.09, d * 0.16);
      ctx.fillRect(shaftEndX - d * 0.25, shaftY + shaftH, d * 0.09, d * 0.1);
      break;
    }
    case "door": {
      // Closed door: outer frame + inset door panel, both outlined, with
      // a round knob — a plain, instantly-readable door pictogram.
      const outerW = d * 0.7, outerX = cx - outerW / 2, outerY = topY;
      const lw = d * 0.09;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = lw;
      ctx.strokeRect(outerX + lw / 2, outerY + lw / 2, outerW - lw, d - lw);
      const inset = d * 0.16;
      const innerW = outerW - inset * 2, innerH = d - inset * 2;
      const innerX = outerX + inset, innerY = outerY + inset;
      ctx.strokeRect(innerX + lw / 2, innerY + lw / 2, innerW - lw, innerH - lw);
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.arc(innerX + innerW * 0.22, innerY + innerH * 0.55, d * 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "tag": {
      // Price tag: pointed body with a punched hole near the tip.
      const tagCX = cx - d * 0.06;
      ctx.beginPath();
      ctx.moveTo(cx - d * 0.42, topY + d * 0.5);
      ctx.lineTo(tagCX - d * 0.06, topY + d * 0.08);
      ctx.lineTo(cx + d * 0.4, topY + d * 0.08);
      ctx.lineTo(cx + d * 0.4, topY + d * 0.92);
      ctx.lineTo(tagCX - d * 0.06, topY + d * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx - d * 0.22, topY + d * 0.5, d * 0.075, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "check": {
      // Signed contract: circle badge with a checkmark cut out.
      ctx.beginPath();
      ctx.arc(cx, topY + d * 0.5, d * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = d * 0.13;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cx - d * 0.24, topY + d * 0.52);
      ctx.lineTo(cx - d * 0.06, topY + d * 0.7);
      ctx.lineTo(cx + d * 0.28, topY + d * 0.32);
      ctx.stroke();
      break;
    }
    case "calendar": {
      // Calendar: body with a header band and two hanging rings.
      const bx = cx - d * 0.42, bw = d * 0.84, by = topY + d * 0.12, bh = d * 0.82;
      roundRect(ctx, bx, by, bw, bh, d * 0.08);
      ctx.fill();
      ctx.fillStyle = bg;
      roundRect(ctx, bx + d * 0.06, by + d * 0.06, bw - d * 0.12, d * 0.22, d * 0.04);
      ctx.fill();
      ctx.fillStyle = WHITE;
      ctx.fillRect(bx + d * 0.16, topY, d * 0.1, by - topY);
      ctx.fillRect(bx + bw - d * 0.26, topY, d * 0.1, by - topY);
      break;
    }
    case "house":
    default: {
      // House: roof + body, the same silhouette used as the fallback.
      ctx.beginPath();
      ctx.moveTo(cx - d / 2, topY + d * 0.45);
      ctx.lineTo(cx, topY);
      ctx.lineTo(cx + d / 2, topY + d * 0.45);
      ctx.lineTo(cx + d * 0.35, topY + d * 0.45);
      ctx.lineTo(cx + d * 0.35, topY + d);
      ctx.lineTo(cx - d * 0.35, topY + d);
      ctx.lineTo(cx - d * 0.35, topY + d * 0.45);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// Numbered badge + title used above each step's content so the stacked
// sections on desktop read as a sequence at a glance, matching the badges
// in the step indicator at the top of the page instead of relying on a
// small "N." prefix in the heading text alone.
function StepHeading({ n, title, subtitle, color = ACCENT }) {
  return (
    <div className="flex items-start gap-2.5 mb-2.5">
      <span
        className="flex items-center justify-center rounded-full font-body text-xs font-bold flex-shrink-0"
        style={{ width: 22, height: 22, background: color, color: WHITE, marginTop: 1 }}
      >
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="font-body text-sm font-semibold" style={{ color: UI.ink }}>{title}</h3>
        {subtitle && <p className="font-body text-xs mt-0.5" style={{ color: UI.inkSoft }}>{subtitle}</p>}
      </div>
    </div>
  );
}

export function ListingTool({ onSwitchTool, onGoHome }) {
  const { user, brandKit, logout } = useAuth();
  // A draft handoff (from Profile's "Edit" on a saved-for-later post)
  // restores the whole form as it was saved; a plain field handoff (from
  // the Planner's "Create this post") only ever prefills one field, so
  // the draft takes priority when both are somehow present.
  const [draftId, setDraftId] = useState(() => {
    const id = peekDraftHandoff();
    if (!id) return null;
    const draft = loadPostDrafts().find((d) => d.id === id && d.tool === "listings");
    return draft ? id : null;
  });
  const [form, setForm] = useState(() => {
    const agentName = brandKit?.agentName ?? DEFAULTS.agentName;
    const draftHandoffId = peekDraftHandoff();
    const draft = draftHandoffId ? loadPostDrafts().find((d) => d.id === draftHandoffId && d.tool === "listings") : null;
    const handoff = draft ? null : peekPostHandoff("listings");
    // A planned post's title carries the address and often the post type
    // ("419 Tall Oaks Dr — Just Listed"); split it rather than dropping the
    // whole title into the address field.
    const planned = handoff?.field === "address" ? parsePlannedListing(handoff.value) : null;
    const plannedTemplate = planned?.templateKey
      ? { ...templateFields(planned.templateKey), badgeText: TEMPLATES[planned.templateKey].badge.replace("{agent}", firstNameOf(agentName)) }
      : null;
    return {
      ...DEFAULTS,
      agentName,
      agentPhone: brandKit?.agentPhone ?? "",
      agentEmail: brandKit?.agentEmail ?? "",
      brokerageName: brandKit?.brokerageName ?? "",
      brokerageCity: brandKit?.brokerageCity ?? "",
      officePhone: brandKit?.officePhone ?? "",
      website: brandKit?.website ?? "",
      licenseNumber: brandKit?.licenseNumber ?? "",
      accentColor: brandKit?.accentColor || DEFAULTS.accentColor,
      scriptFont: brandKit?.scriptFont || DEFAULTS.scriptFont,
      badgeText: DEFAULTS.badgeText.replace("{agent}", firstNameOf(agentName)),
      ...(planned ? { address: planned.address, ...plannedTemplate } : handoff ? { [handoff.field]: handoff.value } : null),
      ...(draft ? draft.form : null),
    };
  });
  const [fontsReady, setFontsReady] = useState(false);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const canvasRef = useRef(null);
  const photo = useUploadedImage();
  const photo2 = useUploadedImage();
  const photo3 = useUploadedImage();
  const headshot = useAgentAsset(DEFAULT_HEADSHOT_URL, "Headshot", brandKit?.headshotUrl, headshotFrameFromKit(brandKit));
  const logo = useAgentAsset(DEFAULT_LOGO_URL, "Brokerage logo", brandKit?.logoUrl);

  const carousel = useCarouselPhotos();
  const slotPhotos = [photo, photo2, photo3];
  const hasPhoto = slotPhotos.map((p) => !!p.img);
  const slides = form.carousel ? carouselSlides(form, hasPhoto, carousel.photos) : [{ type: "cover" }];
  // Clamped on read: removing a photo or changing design can shorten the set.
  const [pickedSlide, setPickedSlide] = useState(0);
  const slideIndex = Math.min(pickedSlide, slides.length - 1);

  const update = makeFieldUpdater(setForm);

  useEffect(() => { clearPostHandoff(); clearDraftHandoff(); }, []);

  useEffect(() => {
    Promise.all([
      document.fonts.load('900 60px "Playfair Display"'),
      document.fonts.load('800 30px "Montserrat"'),
      document.fonts.load('600 16px "Public Sans"'),
      ...SCRIPT_FONTS.map((f) => document.fonts.load(`${f.weight} 40px "${f.name}"`)),
    ]).catch(() => {}).finally(() => setFontsReady(true));
  }, []);

  const applyTemplate = (key) => {
    const t = TEMPLATES[key];
    setForm((f) => {
      const fields = templateFields(key);
      return {
        ...f,
        ...fields,
        badgeText: t.badge.replace("{agent}", firstNameOf(f.agentName)),
        listingDate: "",
        // Coming Soon's date writes "Available March 15" into the highlight
        // line; leaving Coming Soon took that along into a Sold post.
        highlight: f.template === "coming_soon" && /^Available /.test(f.highlight) ? "" : f.highlight,
        // The Spotlight eyebrow follows the post type unless it was edited —
        // a Sold post used to say "Now on the market".
        spotlightEyebrow: Object.values(TEMPLATES).some((x) => x.eyebrow === f.spotlightEyebrow) ? fields.spotlightEyebrow : f.spotlightEyebrow,
      };
    });
  };

  // Coming Soon's one extra field — picking a date rewrites the highlight
  // line (Bold layout) and adds a third line to the ribbon banner (Ribbon
  // layout) instead of needing its own drawing code in every layout.
  const applyListingDate = (dateStr) => {
    const formatted = formatListingDate(dateStr);
    setForm((f) => ({
      ...f,
      listingDate: dateStr,
      highlight: formatted ? `Available ${formatted}` : "",
      ribbonLabel: formatted ? `COMING\nSOON\n${formatted.toUpperCase()}` : TEMPLATES.coming_soon.ribbon,
    }));
  };

  const drawBoldLayout = (ctx, w, h) => {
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
  };

  // ---- Editorial layout: single dominant photo, centered headline, stats row, arched photo strip ----
  const drawEditorialLayout = (ctx, w, h) => {
    const bg = form.editorialBg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Flips ink/muted text (and empty-photo placeholders) to white/light
    // when someone picks a dark background instead of the default white.
    const isLight = isLightColor(bg);
    const textColor = isLight ? UI.ink : WHITE;
    const mutedColor = isLight ? UI.inkSoft : "rgba(255,255,255,0.65)";
    const placeholderColor = isLight ? "#D8CFC9" : "#3A3A3A";
    const stripPlaceholder = isLight ? "#E5DCD6" : "#3D3935";

    const topBarH = h * 0.07;
    ctx.textAlign = "left";
    ctx.font = `700 ${topBarH * 0.34}px "Montserrat", sans-serif`;
    const brokerageUpper = form.brokerageName.toUpperCase();
    const mainLineIdx = brokerageUpper.indexOf("MAIN LINE");
    const brokerageY = topBarH * 0.62;
    if (mainLineIdx !== -1) {
      const before = brokerageUpper.slice(0, mainLineIdx);
      const highlight = brokerageUpper.slice(mainLineIdx, mainLineIdx + "MAIN LINE".length);
      const after = brokerageUpper.slice(mainLineIdx + "MAIN LINE".length);
      const totalW = ctx.measureText(before + highlight + after).width;
      let cx = w / 2 - totalW / 2;
      ctx.fillStyle = textColor;
      ctx.fillText(before, cx, brokerageY);
      cx += ctx.measureText(before).width;
      ctx.fillStyle = "#0043FF";
      ctx.fillText(highlight, cx, brokerageY);
      cx += ctx.measureText(highlight).width;
      ctx.fillStyle = textColor;
      ctx.fillText(after, cx, brokerageY);
    } else {
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.fillText(brokerageUpper, w / 2, brokerageY);
    }
    ctx.textAlign = "center";

    const heroH = h * 0.42;
    const heroY = topBarH;
    if (photo.img) drawCover(ctx, photo.img, 0, heroY, w, heroH, photo.focus.x, photo.focus.y, photo.zoom);
    else {
      ctx.fillStyle = placeholderColor;
      ctx.fillRect(0, heroY, w, heroH);
    }

    const headlineY0 = heroY + heroH;
    const headlineH = h * 0.1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, headlineY0, w, headlineH);
    ctx.fillStyle = form.accentColor;
    ctx.font = scriptFontCss(form.scriptFont, headlineH * 0.44);
    ctx.textAlign = "center";
    ctx.fillText(form.bigHeadline.toUpperCase(), w / 2, headlineY0 + headlineH * 0.55);

    const fittedAddr = fitTextLine(ctx, form.address || "", w * 0.88, headlineH * 0.2, headlineH * 0.14, (s) => `500 ${s}px "Montserrat", sans-serif`);
    ctx.fillStyle = mutedColor;
    ctx.fillText(fittedAddr.text, w / 2, headlineY0 + headlineH * 0.85);

    const statsY0 = headlineY0 + headlineH;
    const statsH = h * 0.06;
    ctx.fillStyle = bg;
    ctx.fillRect(0, statsY0, w, statsH);
    ctx.font = `700 ${statsH * 0.36}px "Montserrat", sans-serif`;
    const statsParts = [`${form.beds} bd`, `${form.baths} ba`, `${form.sqft} sf`].filter(Boolean).join("     ");
    const priceText = form.price || "";
    const gapText = statsParts && priceText ? "     " : "";
    ctx.textAlign = "left";
    const totalW = ctx.measureText(statsParts + gapText + priceText).width;
    let cursorX = w / 2 - totalW / 2;
    ctx.fillStyle = textColor;
    ctx.fillText(statsParts, cursorX, statsY0 + statsH * 0.62);
    cursorX += ctx.measureText(statsParts + gapText).width;
    ctx.fillStyle = form.accentColor;
    ctx.fillText(priceText, cursorX, statsY0 + statsH * 0.62);

    const contactH = Math.min(w, h) * 0.145;
    const stripY0 = statsY0 + statsH + h * 0.02;
    const stripH = h - stripY0 - h * 0.015 - contactH;
    const gap = w * 0.02;
    const tileW = (w - gap * 4) / 3;
    const tiles = [photo, photo2, photo3];
    tiles.forEach((p, i) => {
      const tx = gap + i * (tileW + gap);
      if (p.img) {
        ctx.save();
        archedRect(ctx, tx, stripY0, tileW, stripH);
        ctx.clip();
        drawCover(ctx, p.img, tx, stripY0, tileW, stripH);
        ctx.restore();
      } else {
        ctx.save();
        archedRect(ctx, tx, stripY0, tileW, stripH);
        ctx.fillStyle = stripPlaceholder;
        ctx.fill();
        ctx.restore();
      }
    });

    const footerY0 = stripY0 + stripH + h * 0.015;
    ctx.textAlign = "left";
    drawContactBand(ctx, w, footerY0, contactH, form, headshot, logo);
  };

  // ---- Collage layout: bold top headline, offset photo collage, script signature ----
  const drawCollageLayout = (ctx, w, h) => {
    const bg = form.collageBg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Flips headline/stats text (and empty-photo placeholders) to white/light
    // when someone picks a dark background instead of the default off-white.
    const isLight = isLightColor(bg);
    const textColor = isLight ? BLACK : WHITE;
    const placeholderColor = isLight ? "#D8CFC9" : "#3A3A3A";
    const sidePlaceholder = isLight ? "#DED4CC" : "#403C38";

    const topH = h * 0.16;
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    const spacedHeadline = form.bigHeadline.toUpperCase().split("").join("\u2009");
    let headSize = topH * 0.5;
    ctx.font = `900 ${headSize}px "Playfair Display", serif`;
    const headMaxW = w * 0.9;
    const headWidth = ctx.measureText(spacedHeadline).width;
    if (headWidth > headMaxW) {
      headSize *= headMaxW / headWidth;
      ctx.font = `900 ${headSize}px "Playfair Display", serif`;
    }
    ctx.fillText(spacedHeadline, w / 2, topH * 0.72);

    const contactH = Math.min(w, h) * 0.145;
    // Price/beds/baths, if present, gets a slim band of its own between the
    // collage and the contact band; the agent's name used to sign this
    // layout too, but the contact band already carries it, so that space
    // goes to the photos instead.
    const statParts = [form.price, form.beds && `${form.beds} bd`, form.baths && `${form.baths} ba`].filter(Boolean);
    const hasStats = statParts.length > 0;
    const statBandH = hasStats ? h * 0.09 : 0;
    const collageY0 = topH;
    const collageH = h - topH - contactH - statBandH;
    const pad = w * 0.06;
    const mainW = w * 0.56 - pad;
    const sideW = w - pad * 2 - mainW - w * 0.02;
    const sideX = pad + mainW + w * 0.02;
    const sideTileH = (collageH - w * 0.02) / 2;

    if (photo.img) drawCover(ctx, photo.img, pad, collageY0, mainW, collageH, photo.focus.x, photo.focus.y, photo.zoom);
    else { ctx.fillStyle = placeholderColor; ctx.fillRect(pad, collageY0, mainW, collageH); }

    if (form.address) {
      const padX = w * 0.02;
      // Kept inside the main photo — a long address used to run under the
      // side photos, leaving a stray fragment showing in the gap.
      const fitted = fitTextLine(ctx, form.address.toUpperCase(), mainW - w * 0.05 - padX * 2, w * 0.024, w * 0.017, (s) => `700 ${s}px "Montserrat", sans-serif`);
      const bubbleFont = fitted.size;
      const textW = ctx.measureText(fitted.text).width;
      const padY = h * 0.012;
      const bw = textW + padX * 2;
      const bh = bubbleFont + padY * 2;
      const bx = pad + w * 0.025;
      const by = collageY0 + h * 0.025;
      ctx.fillStyle = form.accentColor;
      roundRect(ctx, bx, by, bw, bh, bh * 0.5);
      ctx.fill();
      ctx.fillStyle = WHITE;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fitted.text, bx + padX, by + bh / 2 + bubbleFont * 0.02);
      ctx.textBaseline = "alphabetic";
    }

    if (photo2.img) drawCover(ctx, photo2.img, sideX, collageY0, sideW, sideTileH);
    else { ctx.fillStyle = sidePlaceholder; ctx.fillRect(sideX, collageY0, sideW, sideTileH); }

    const tile2Y = collageY0 + sideTileH + w * 0.02;
    if (photo3.img) drawCover(ctx, photo3.img, sideX, tile2Y, sideW, sideTileH);
    else { ctx.fillStyle = sidePlaceholder; ctx.fillRect(sideX, tile2Y, sideW, sideTileH); }

    if (hasStats) {
      const statY0 = collageY0 + collageH;
      const dividerY = statY0 + statBandH * 0.34;
      ctx.strokeStyle = form.accentColor;
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.beginPath();
      ctx.moveTo(w / 2 - w * 0.06, dividerY);
      ctx.lineTo(w / 2 + w * 0.06, dividerY);
      ctx.stroke();

      ctx.font = `700 ${statBandH * 0.32}px "Montserrat", sans-serif`;
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.fillText(statParts.join("   ·   "), w / 2, statY0 + statBandH * 0.76);
      ctx.textAlign = "left";
    }

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // ---- Modern layout: script + serif headline, stat line, 4-up photo strip (incl. headshot), black message bar ----
  const drawModernLayout = (ctx, w, h) => {
    const bg = form.modernBg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Flips headline/stats text (and empty-photo placeholders) to white/light
    // when someone picks a dark background instead of the default white. The
    // bottom message bar stays black/white regardless — it's a fixed accent
    // bar, not part of the page background.
    const isLight = isLightColor(bg);
    const textColor = isLight ? UI.ink : WHITE;
    const mutedColor = isLight ? UI.inkSoft : "rgba(255,255,255,0.65)";
    const placeholderColor = isLight ? "#D8CFC9" : "#3A3A3A";
    const stripPlaceholder = isLight ? "#E5DCD6" : "#3D3935";

    // Fixed-height bands from the bottom up; the hero photo takes whatever's left.
    // "Just Sold" has nothing left to invite more details about, so it skips
    // the message bar entirely and gives that space to the photo instead.
    const showMessageBar = form.template !== "sold";
    const headlineH = h * 0.145;
    const stripGap = h * 0.045;
    const stripH = h * 0.22;
    const contactH = Math.min(w, h) * 0.145;
    const barH = showMessageBar ? h * 0.09 : 0;
    const heroH = h - headlineH - stripGap - stripH - contactH - barH;

    if (photo.img) drawCover(ctx, photo.img, 0, 0, w, heroH, photo.focus.x, photo.focus.y, photo.zoom);
    else { ctx.fillStyle = placeholderColor; ctx.fillRect(0, 0, w, heroH); }

    // ---- Headline: cursive "just" + letter-spaced serif "LISTED" ----
    const headlineY0 = heroH;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    let scriptSize = headlineH * 0.62;
    let capsSize = headlineH * 0.4;
    const gap = w * 0.02;
    const spacedCaps = () => form.modernHeadline.toUpperCase().split("").join(" ");

    ctx.font = scriptFontCss(form.scriptFont, scriptSize);
    let scriptW = ctx.measureText(form.modernScript).width;
    ctx.font = `700 ${capsSize}px "Playfair Display", serif`;
    let capsW = ctx.measureText(spacedCaps()).width;
    const headlineMaxW = w * 0.86;
    const headlineTotalW = scriptW + gap + capsW;
    if (headlineTotalW > headlineMaxW) {
      const scale = headlineMaxW / headlineTotalW;
      scriptSize *= scale;
      capsSize *= scale;
      ctx.font = scriptFontCss(form.scriptFont, scriptSize);
      scriptW = ctx.measureText(form.modernScript).width;
      ctx.font = `700 ${capsSize}px "Playfair Display", serif`;
      capsW = ctx.measureText(spacedCaps()).width;
    }

    let hx = w / 2 - (scriptW + gap + capsW) / 2;
    const hy = headlineY0 + headlineH * 0.64;
    ctx.font = scriptFontCss(form.scriptFont, scriptSize);
    ctx.fillStyle = form.accentColor;
    ctx.fillText(form.modernScript, hx, hy);
    hx += scriptW + gap;
    ctx.font = `700 ${capsSize}px "Playfair Display", serif`;
    ctx.fillStyle = textColor;
    ctx.fillText(spacedCaps(), hx, hy);

    // ---- Stat line (beds/baths/sqft, plus price in the accent color) ----
    const statsY = headlineY0 + headlineH * 0.92;
    const statsSize = h * 0.021;
    const statsText = [`${form.beds} BED`, `${form.baths} BATH`, `${form.sqft} SQFT`].filter(Boolean).join("   |   ");
    const priceText = form.price ? form.price.toUpperCase() : "";
    const gapText = statsText && priceText ? "   |   " : "";
    ctx.font = `600 ${statsSize}px "Montserrat", sans-serif`;
    const totalStatsW = ctx.measureText(statsText + gapText + priceText).width;
    ctx.textAlign = "left";
    let statsCursorX = w / 2 - totalStatsW / 2;
    ctx.fillStyle = mutedColor;
    ctx.fillText(statsText, statsCursorX, statsY);
    statsCursorX += ctx.measureText(statsText + gapText).width;
    ctx.fillStyle = form.accentColor;
    ctx.fillText(priceText, statsCursorX, statsY);

    // ---- Thin accent divider ----
    const dividerY = statsY + h * 0.025;
    ctx.strokeStyle = form.accentColor;
    ctx.lineWidth = Math.max(1.5, w * 0.0025);
    ctx.beginPath();
    ctx.moveTo(w / 2 - w * 0.05, dividerY);
    ctx.lineTo(w / 2 + w * 0.05, dividerY);
    ctx.stroke();

    // ---- 4-up photo strip: 3 property photos + headshot, flush, no gaps ----
    const stripY0 = headlineY0 + headlineH + stripGap;
    const tileW = w / 4;
    const tiles = [photo, photo2, photo3];
    tiles.forEach((p, i) => {
      const tx = i * tileW;
      if (p.img) drawCover(ctx, p.img, tx, stripY0, tileW, stripH);
      else { ctx.fillStyle = stripPlaceholder; ctx.fillRect(tx, stripY0, tileW, stripH); }
    });
    const headshotX = tileW * 3;
    if (headshot.img) drawCover(ctx, headshot.img, headshotX, stripY0, tileW, stripH, headshot.frame.x, headshot.frame.y, Math.max(1, headshot.frame.zoom));
    else { ctx.fillStyle = stripPlaceholder; ctx.fillRect(headshotX, stripY0, tileW, stripH); }

    // ---- Contact band (brokerage-required, shared across every layout) ----
    // The agent's photo is already the 4th strip tile above, so skip the
    // headshot circle here to avoid showing it twice.
    const contactY0 = stripY0 + stripH;
    drawContactBand(ctx, w, contactY0, contactH, form, headshot, logo, false);

    // ---- Bottom message bar (single line, letter-spaced, shrinks to fit) ----
    if (showMessageBar) {
      const barY0 = h - barH;
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, barY0, w, barH);
      let msgSize = barH * 0.32;
      const spacedMsg = form.bottomMessage.toUpperCase().split("").join("\u2009");
      ctx.font = `600 ${msgSize}px "Montserrat", sans-serif`;
      let msgW = ctx.measureText(spacedMsg).width;
      const msgMaxW = w * 0.88;
      if (msgW > msgMaxW) {
        msgSize *= msgMaxW / msgW;
        ctx.font = `600 ${msgSize}px "Montserrat", sans-serif`;
      }
      ctx.fillStyle = WHITE;
      ctx.textAlign = "center";
      ctx.fillText(spacedMsg, w / 2, barY0 + barH / 2 + msgSize * 0.34);
      ctx.textAlign = "left";
    }
  };

  // ---- Signature layout: full-bleed photo with a stacked script headline
  // overlay, and a bottom bar with a centered headshot straddling the
  // photo/bar boundary, agent info on the left, and a CTA + phone/website
  // on the right. ----
  const drawSignatureLayout = (ctx, w, h) => {
    // Taller than the other single-photo layouts' band (0.155 -> 0.195) to
    // make room for the same brokerage/office/email info drawContactBand
    // shows elsewhere — Signature's centered-headshot, CTA-quote look is
    // custom-drawn rather than sharing that helper, but every post still
    // needs the full set of required agent/brokerage info.
    const contactH = Math.min(w, h) * 0.195;
    const photoH = h - contactH;

    // ---- Photo ----
    if (photo.img) {
      drawCover(ctx, photo.img, 0, 0, w, photoH, photo.focus.x, photo.focus.y, photo.zoom);
    } else {
      ctx.fillStyle = "#D8CFC9";
      ctx.fillRect(0, 0, w, photoH);
    }

    // ---- Optional black wash over the photo ----
    if (form.photoTint > 0) {
      ctx.save();
      ctx.globalAlpha = form.photoTint / 100;
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, 0, w, photoH);
      ctx.restore();
    }

    // ---- Stacked script headline, centered over the photo ----
    let word1Size = photoH * 0.15;
    let scriptSize = photoH * 0.21;
    const maxW = w * 0.7;

    ctx.font = scriptFontCss(form.scriptFont, word1Size);
    const word1W = ctx.measureText(form.word1).width;
    if (word1W > maxW) word1Size *= maxW / word1W;

    const scriptWord = form.script.replace(/!+$/, "");
    ctx.font = scriptFontCss(form.scriptFont, scriptSize);
    const scriptW = ctx.measureText(scriptWord).width;
    if (scriptW > maxW) scriptSize *= maxW / scriptW;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = w * 0.012;
    ctx.fillStyle = WHITE;
    ctx.textBaseline = "alphabetic";

    ctx.textAlign = "center";
    ctx.font = scriptFontCss(form.scriptFont, word1Size);
    ctx.fillText(form.word1, w * 0.36, photoH * 0.42);

    ctx.font = scriptFontCss(form.scriptFont, scriptSize);
    ctx.fillText(scriptWord, w * 0.62, photoH * 0.63);

    // ---- Property line under the headline ----
    // Signature was the one layout that never said which home the post was
    // about. Kept small and above the headshot that straddles the bar below.
    let detailY = photoH * 0.63 + photoH * 0.085;
    if (form.address) {
      const fitted = fitTextLine(ctx, form.address.toUpperCase(), w * 0.8, photoH * 0.034, photoH * 0.024, (s) => `700 ${s}px "Montserrat", sans-serif`);
      ctx.fillText(fitted.text, w / 2, detailY);
      detailY += fitted.size * 1.55;
    }
    const details = [form.beds && `${form.beds} BD`, form.baths && `${form.baths} BA`, form.price].filter(Boolean).join("   ·   ");
    if (details) {
      const fitted = fitTextLine(ctx, details, w * 0.8, photoH * 0.026, photoH * 0.02, (s) => `600 ${s}px "Montserrat", sans-serif`);
      ctx.fillText(fitted.text, w / 2, detailY);
    }
    ctx.restore();
    ctx.textAlign = "left";

    // ---- Contact bar ----
    const isDark = form.contactBg === "black";
    const bandY = photoH;
    ctx.fillStyle = isDark ? BLACK : WHITE;
    ctx.fillRect(0, bandY, w, contactH);
    const textColor = isDark ? WHITE : BLACK;
    const mutedColor = isDark ? "rgba(255,255,255,0.65)" : UI.inkSoft;

    // Headshot circle, centered, straddling the photo/bar boundary
    const hasHeadshot = !!headshot.img;
    const circleD = hasHeadshot ? contactH * 1.1 : 0;
    const circleCX = w / 2;
    const headshotRightEdge = circleCX + circleD / 2;
    if (hasHeadshot) {
      const circleCY = bandY;
      drawHeadshotCircle(ctx, headshot.img, circleCX, circleCY, circleD, headshot.frame);
      ctx.beginPath();
      ctx.arc(circleCX, circleCY, circleD / 2, 0, Math.PI * 2);
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = Math.max(3, w * 0.006);
      ctx.stroke();
    }

    // Shrink `text` (already set as ctx.font) down to fit maxW, never growing it.
    const shrinkToFit = (text, maxW) => {
      const measured = ctx.measureText(text).width;
      const sizeMatch = ctx.font.match(/([\d.]+)px/);
      if (measured > maxW && measured > 0 && sizeMatch) {
        const newSize = parseFloat(sizeMatch[1]) * (maxW / measured);
        ctx.font = ctx.font.replace(/[\d.]+px/, `${newSize}px`);
      }
    };

    // Left block: brokerage logo only — the agent's name runs large,
    // centered under the headshot instead of sitting next to the logo.
    let logoRightEdge = w * 0.045;
    if (logo.img) {
      const logoSize = contactH * 0.6;
      const logoX = w * 0.045;
      const logoY = bandY + (contactH - logoSize) / 2;
      const ratio = logo.img.width / logo.img.height;
      const logoW = logoSize * ratio;
      ctx.drawImage(logo.img, logoX, logoY, logoW, logoSize);
      logoRightEdge = logoX + logoW;
    }

    // Right block: user-editable CTA line, then the same brokerage/office
    // info drawContactBand shows on every other layout — right-aligned to
    // match this block's existing quote/phone stack instead of the shared
    // helper's left-aligned one.
    const rightX = w * 0.955;
    ctx.textAlign = "right";
    const rightMaxW = Math.min(w * 0.4, rightX - (hasHeadshot ? headshotRightEdge : 0) - w * 0.025);
    let ctaSize = contactH * 0.115;
    ctx.font = `italic 600 ${ctaSize}px "Playfair Display", serif`;
    let ctaLines = wrapText(ctx, form.ctaMessage, rightMaxW);
    let attempts = 0;
    while (ctaLines.length > 2 && attempts < 8) {
      ctaSize *= 0.92;
      ctx.font = `italic 600 ${ctaSize}px "Playfair Display", serif`;
      ctaLines = wrapText(ctx, form.ctaMessage, rightMaxW);
      attempts += 1;
    }
    ctaLines = ctaLines.slice(0, 2);
    const ctaWidest = Math.max(...ctaLines.map((l) => ctx.measureText(l).width));
    if (ctaWidest > rightMaxW) {
      ctaSize *= rightMaxW / ctaWidest;
      ctx.font = `italic 600 ${ctaSize}px "Playfair Display", serif`;
    }
    // The widest line actually drawn in this block — the agent's name
    // below has to stay clear of it.
    let rightBlockW = 0;
    const drawRight = (text, y) => {
      rightBlockW = Math.max(rightBlockW, ctx.measureText(text).width);
      ctx.fillText(text, rightX, y);
    };

    ctx.fillStyle = textColor;
    const ctaLineH = ctaSize * 1.15;
    const ctaY0 = bandY + contactH * 0.2 - (ctaLines.length - 1) * ctaLineH * 0.5;
    ctaLines.forEach((line, i) => drawRight(line, ctaY0 + i * ctaLineH));

    ctx.font = `800 ${contactH * 0.135}px "Montserrat", sans-serif`;
    shrinkToFit(form.agentPhone, rightMaxW);
    ctx.fillStyle = form.accentColor;
    drawRight(form.agentPhone, bandY + contactH * 0.42);

    if (form.agentEmail) {
      ctx.font = `600 ${contactH * 0.095}px "Montserrat", sans-serif`;
      shrinkToFit(form.agentEmail, rightMaxW);
      ctx.fillStyle = mutedColor;
      drawRight(form.agentEmail, bandY + contactH * 0.57);
    }

    const brokerLine = [form.brokerageName, form.brokerageCity].filter(Boolean).join("   ·   ");
    if (brokerLine) {
      const brokerFont = `700 ${contactH * 0.095}px "Montserrat", sans-serif`;
      ctx.font = brokerFont;
      shrinkToFit(brokerLine, rightMaxW);
      ctx.fillStyle = textColor;
      drawRight(brokerLine, bandY + contactH * 0.75);
    }

    const officeLine = [form.officePhone && `Office  ${form.officePhone}`, form.website].filter(Boolean).join("   ·   ");
    if (officeLine) {
      ctx.font = `500 ${contactH * 0.08}px "Montserrat", sans-serif`;
      shrinkToFit(officeLine, rightMaxW);
      ctx.fillStyle = mutedColor;
      drawRight(officeLine, bandY + contactH * 0.9);
    }
    ctx.textAlign = "left";

    // Agent name, centered beneath the headshot circle. Drawn last so it can
    // be fitted to the space actually left between the logo and the contact
    // block: sizing it off the circle alone let a long name ("BILLY-JO
    // SALKOWSKI") run over the brokerage line beside it. It shrinks first,
    // then splits onto two lines, and slides off-center only if it must.
    const gap = w * 0.02;
    const leftLimit = logoRightEdge + gap;
    const rightLimit = rightX - rightBlockW - gap;
    const nameSpace = Math.max(w * 0.12, rightLimit - leftLimit);
    const nameText = form.agentName.toUpperCase();
    const nameFont = (size) => `700 ${size}px "Playfair Display", serif`;
    const nameAreaTop = hasHeadshot ? bandY + circleD / 2 : bandY;
    const nameAreaH = bandY + contactH - nameAreaTop;
    let nameSize = Math.min(contactH * 0.26, nameAreaH * 0.62);
    const minOneLine = contactH * 0.15;
    ctx.font = nameFont(nameSize);
    let nameLines = [nameText];
    const widest = (lines) => Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest(nameLines) > nameSpace) {
      nameSize = Math.max(minOneLine, nameSize * (nameSpace / widest(nameLines)));
      ctx.font = nameFont(nameSize);
    }
    const words = nameText.split(/\s+/);
    if (widest(nameLines) > nameSpace && words.length > 1) {
      // Split where the two halves are closest in length.
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
        const lw = widest(lines);
        if (!best || lw < best.w) best = { lines, w: lw };
      }
      nameLines = best.lines;
      nameSize = Math.min(contactH * 0.2, (nameAreaH * 0.8) / 2 / 1.1);
      ctx.font = nameFont(nameSize);
    }
    if (widest(nameLines) > nameSpace) {
      nameSize *= nameSpace / widest(nameLines);
      ctx.font = nameFont(nameSize);
    }
    const nameW = widest(nameLines);
    const nameX = Math.min(Math.max(circleCX, leftLimit + nameW / 2), rightLimit - nameW / 2);
    const nameLineH = nameSize * 1.1;
    const nameY0 = nameAreaTop + nameAreaH / 2 - ((nameLines.length - 1) * nameLineH) / 2;
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    nameLines.forEach((line, i) => ctx.fillText(line, nameX, nameY0 + i * nameLineH));
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  };

  // ---- Ribbon layout: full-bleed photo with a colored corner ribbon
  // banner (text + color driven by the chosen post type / accent color),
  // plus the standard brand contact band shared with the other layouts. ----
  const drawRibbonLayout = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.165;
    const photoH = h - contactH;

    // ---- Photo ----
    if (photo.img) {
      drawCover(ctx, photo.img, 0, 0, w, photoH, photo.focus.x, photo.focus.y, photo.zoom);
    } else {
      ctx.fillStyle = "#D8CFC9";
      ctx.fillRect(0, 0, w, photoH);
    }

    // ---- Corner ribbon banner (color + text follow the chosen post type) ----
    const ribbonW = w * 0.2;
    const ribbonX = w * 0.05;
    const ribbonLines = (form.ribbonLabel || "").split("\n").filter(Boolean).map((l) => l.toUpperCase());
    const iconD = ribbonW * 0.34;
    // Keep clear of the vertical rule lines drawn at 0.1/0.9 of the ribbon.
    const textMaxW = ribbonW * 0.64;
    let lineSize = ribbonW * 0.19;
    ctx.font = `800 ${lineSize}px "Montserrat", sans-serif`;
    const widestLine = Math.max(1, ...ribbonLines.map((l) => ctx.measureText(l).width));
    if (widestLine > textMaxW) lineSize *= textMaxW / widestLine;
    const lineGap = lineSize * 1.15;
    const padTop = ribbonW * 0.22;
    const padBottom = ribbonW * 0.22;
    const ribbonH = padTop + iconD + ribbonW * 0.16 + ribbonLines.length * lineGap + padBottom;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = w * 0.01;
    ctx.fillStyle = form.accentColor;
    ctx.fillRect(ribbonX, 0, ribbonW, ribbonH);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1.5, w * 0.0025);
    ctx.beginPath();
    ctx.moveTo(ribbonX + ribbonW * 0.1, ribbonW * 0.08);
    ctx.lineTo(ribbonX + ribbonW * 0.1, ribbonH - ribbonW * 0.08);
    ctx.moveTo(ribbonX + ribbonW * 0.9, ribbonW * 0.08);
    ctx.lineTo(ribbonX + ribbonW * 0.9, ribbonH - ribbonW * 0.08);
    ctx.stroke();

    // Glyph centered near the top of the ribbon — user's choice of icon.
    const iconCX = ribbonX + ribbonW / 2;
    const iconTopY = padTop;
    drawRibbonIcon(ctx, form.ribbonIcon, iconCX, iconTopY, iconD, form.accentColor);

    ctx.textAlign = "center";
    ctx.font = `800 ${lineSize}px "Montserrat", sans-serif`;
    const textY0 = iconTopY + iconD + ribbonW * 0.16 + lineSize * 0.8;
    ribbonLines.forEach((line, i) => ctx.fillText(line, iconCX, textY0 + i * lineGap));
    ctx.textAlign = "left";

    // ---- Address + price/beds/baths pill, bottom-left of the photo ----
    const statParts = [form.price, form.beds && `${form.beds} bd`, form.baths && `${form.baths} ba`].filter(Boolean);
    let pillBottomY = photoH - photoH * 0.05;
    if (statParts.length) {
      const statText = statParts.join("   ·   ");
      const statSize = photoH * 0.034;
      ctx.font = `700 ${statSize}px "Montserrat", sans-serif`;
      const statPadX = statSize * 0.7, statPadY = statSize * 0.55;
      const statW = ctx.measureText(statText).width + statPadX * 2;
      const statH = statSize + statPadY * 2;
      const statY = pillBottomY - statH;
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
      pillBottomY = statY - photoH * 0.02;
    }
    if (form.address) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = w * 0.008;
      const fitted = fitTextLine(ctx, form.address, w * 0.88, photoH * 0.032, photoH * 0.022, (s) => `700 ${s}px "Montserrat", sans-serif`);
      ctx.fillStyle = WHITE;
      ctx.fillText(fitted.text, w * 0.06, pillBottomY);
      ctx.restore();
    }

    // ---- Contact band (brokerage-required, shared across every layout) ----
    drawContactBand(ctx, w, photoH, contactH, form, headshot, logo);
  };

  // ---- Roundup layout: dark backdrop, serif "New listings" headline + CTA
  // on the left, a hero photo tagged "01" on the right, then two more
  // photos tagged "02"/"03" below — one post showing off three listings
  // instead of one. ----
  const drawRoundupLayout = (ctx, w, h) => {
    const bg = form.roundupBg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Flips headline/caption text and tints when someone picks a light
    // background instead of the default dark one, so it stays legible.
    const isLight = isLightColor(bg);
    const textColor = isLight ? BLACK : WHITE;
    const tint = (amt) => (isLight ? mixWithBlack(form.accentColor, amt) : mixWithWhite(form.accentColor, amt));
    const placeholderColor = isLight ? "#D8CFC9" : "#3A4034";

    const pad = w * 0.055;
    const contactH = Math.min(w, h) * 0.135;
    const contentH = h - contactH;
    const heroBlockH = contentH * 0.5;
    const pairBlockH = contentH - heroBlockH;

    // 0.4 (not 0.32) so the hero caption gets the same share of contentH as
    // the pair captions below (pairCaptionH is 0.4 of pairBlockH, which is
    // itself the same size as heroBlockH) — otherwise the price line added
    // above the address overflows the hero caption's tighter old budget.
    const heroCaptionH = heroBlockH * 0.4;
    const heroPhotoH = heroBlockH - heroCaptionH;
    const leftColW = w * 0.44;
    const heroX = leftColW + w * 0.02;
    const heroW = w - heroX - pad;

    // ---- Left column: headline, subtitle ----
    let headSize = heroBlockH * 0.2;
    ctx.font = `400 ${headSize}px "Playfair Display", serif`;
    const headMaxW = leftColW - pad;
    const w1w = ctx.measureText(form.word1).width;
    ctx.font = scriptFontCss(form.scriptFont, headSize);
    const scriptw = ctx.measureText(form.script.replace(/!+$/, "")).width;
    const widest = Math.max(w1w, scriptw);
    if (widest > headMaxW) headSize *= headMaxW / widest;
    const lineGap = headSize * 1.06;
    const line1Y = heroBlockH * 0.32;
    ctx.font = `400 ${headSize}px "Playfair Display", serif`;
    ctx.fillStyle = textColor;
    ctx.fillText(form.word1, pad, line1Y);
    ctx.font = scriptFontCss(form.scriptFont, headSize);
    ctx.fillStyle = form.accentColor;
    ctx.fillText(form.script.replace(/!+$/, ""), pad, line1Y + lineGap);

    const subtitleSize = heroBlockH * 0.062;
    ctx.font = `500 ${subtitleSize}px "Public Sans", sans-serif`;
    ctx.fillStyle = tint(0.45);
    const subtitleLines = wrapText(ctx, form.roundupSubtitle, headMaxW).slice(0, 2);
    let subtitleY = line1Y + lineGap + subtitleSize * 1.5;
    subtitleLines.forEach((line, i) => ctx.fillText(line, pad, subtitleY + i * subtitleSize * 1.35));

    // ---- Numbered tag drawn straddling a photo's right (or bottom, for the
    // narrower two-up tiles) edge — the "01"/"02"/"03" tab from the mock. ----
    const drawTag = (num, x, y, tileW, tileH) => {
      const tagW = Math.min(tileW * 0.22, tileH * 0.4);
      const tagH = tileH * 0.24;
      const tagX = x + tileW - tagW / 2;
      const tagY = y + tileH / 2 - tagH / 2;
      ctx.fillStyle = form.accentColor;
      ctx.fillRect(tagX, tagY, tagW, tagH);
      ctx.fillStyle = WHITE;
      ctx.font = `italic 700 ${tagH * 0.4}px "Playfair Display", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(num, tagX + tagW / 2, tagY + tagH / 2 + tagH * 0.02);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    };

    // `availH` bounds the whole caption (price + address + rule + beds/baths)
    // so the same helper stays legible whether it's sizing the wider hero
    // caption or the tighter two-up caption below it.
    const drawCaption = (x, y0, width, availH, address, beds, baths, price) => {
      let y = y0 + availH * 0.08;

      if (price) {
        let priceSize = availH * 0.22;
        ctx.font = `800 ${priceSize}px "Public Sans", sans-serif`;
        const priceW = ctx.measureText(price).width;
        if (priceW > width) priceSize *= width / priceW;
        ctx.font = `800 ${priceSize}px "Public Sans", sans-serif`;
        ctx.fillStyle = form.accentColor;
        ctx.fillText(price, x, y + priceSize);
        y += priceSize * 1.4;
      }

      // Shrinks only down to a readable size, then cuts — before, a long
      // address kept shrinking until it was a hairline.
      const baseAddrSize = availH * (price ? 0.24 : 0.3);
      const fittedAddr = fitTextLine(ctx, address || "", width, baseAddrSize, Math.min(baseAddrSize, w * 0.02), (s) => `600 ${s}px "Public Sans", sans-serif`);
      const addrSize = fittedAddr.size;
      ctx.fillStyle = textColor;
      ctx.fillText(fittedAddr.text, x, y + addrSize);

      const ruleY = y + addrSize * 1.45;
      ctx.strokeStyle = tint(0.3);
      ctx.lineWidth = Math.max(1, w * 0.0018);
      ctx.beginPath();
      ctx.moveTo(x, ruleY);
      ctx.lineTo(x + width, ruleY);
      ctx.stroke();

      const statsText = [beds && `${beds} Bedrooms`, baths && `${baths} Bathrooms`].filter(Boolean).join(", ");
      let statsSize = availH * (price ? 0.2 : 0.24);
      ctx.font = `500 ${statsSize}px "Public Sans", sans-serif`;
      const statsW = ctx.measureText(statsText).width;
      if (statsW > width) statsSize *= width / statsW;
      ctx.font = `500 ${statsSize}px "Public Sans", sans-serif`;
      ctx.fillStyle = tint(0.45);
      ctx.fillText(statsText, x, ruleY + statsSize * 1.4);
    };

    // ---- Hero photo (listing 1), tagged 01 ----
    if (photo.img) drawCover(ctx, photo.img, heroX, 0, heroW, heroPhotoH, photo.focus.x, photo.focus.y, photo.zoom);
    else { ctx.fillStyle = placeholderColor; ctx.fillRect(heroX, 0, heroW, heroPhotoH); }
    drawTag("01", heroX, 0, heroW, heroPhotoH);
    drawCaption(heroX, heroPhotoH, heroW, heroCaptionH, form.address, form.beds, form.baths, form.price);

    // ---- Bottom pair (listings 2 & 3), tagged 02/03 ----
    const pairY0 = heroBlockH;
    const gap = w * 0.03;
    const tileW = (w - pad * 2 - gap) / 2;
    const pairCaptionH = pairBlockH * 0.4;
    const tileH = pairBlockH - pairCaptionH;
    const tile2X = pad;
    const tile3X = pad + tileW + gap;

    if (photo2.img) drawCover(ctx, photo2.img, tile2X, pairY0, tileW, tileH);
    else { ctx.fillStyle = placeholderColor; ctx.fillRect(tile2X, pairY0, tileW, tileH); }
    drawTag("02", tile2X, pairY0, tileW, tileH);

    if (photo3.img) drawCover(ctx, photo3.img, tile3X, pairY0, tileW, tileH);
    else { ctx.fillStyle = placeholderColor; ctx.fillRect(tile3X, pairY0, tileW, tileH); }
    drawTag("03", tile3X, pairY0, tileW, tileH);

    const pairCaptionY = pairY0 + tileH;
    drawCaption(tile2X, pairCaptionY, tileW, pairCaptionH, form.address2, form.beds2, form.baths2, form.price2);
    drawCaption(tile3X, pairCaptionY, tileW, pairCaptionH, form.address3, form.beds3, form.baths3, form.price3);

    // ---- Contact band (brokerage-required, shared across every layout) ----
    drawContactBand(ctx, w, contentH, contactH, form, headshot, logo);
  };

  // ---- Spotlight layout: full-bleed hero photo with a status pill,
  // timestamp, and agent avatar, followed by a dark stats card built
  // around one property — a hero treatment for a single listing. ----
  const drawSpotlightLayout = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.135;
    // Every size and gap below — card text, the spacing between it, and
    // the overlays on the photo — is a fraction of `fs` (the shorter of
    // w/h), and the card is exactly as tall as its content. Mixing in
    // fractions of the card or photo height made the card cramped on
    // Square/Landscape, gappy on Story, and the pill/avatar balloon on Story.
    const fs = Math.min(w, h);
    const pad = w * 0.06;

    // ---- Measure the card's content to size the card ----
    const eyebrowSize = fs * 0.021;
    let headSize = fs * 0.065;
    ctx.font = `800 ${headSize}px "Playfair Display", serif`;
    const w1w = ctx.measureText(form.word1).width;
    ctx.font = scriptFontCss(form.scriptFont, headSize);
    const scriptWord = form.script.replace(/!+$/, "") + ".";
    const scriptw = ctx.measureText(scriptWord).width;
    const headMaxW = w - pad * 2;
    if (w1w + headSize * 0.2 + scriptw > headMaxW) headSize *= headMaxW / (w1w + headSize * 0.2 + scriptw);
    const fittedAddr = fitTextLine(ctx, form.address || "", w - pad * 2, fs * 0.018, fs * 0.015, (s) => `500 ${s}px "Public Sans", sans-serif`);
    const stats = [
      { value: form.beds, label: "BEDROOMS" },
      { value: form.baths, label: "BATHROOMS" },
      { value: form.sqft, label: "SQUARE FEET" },
    ].filter((s) => s.value);
    const hasPriceRow = !!(form.price || form.ctaMessage);

    // Baselines measured from the card's top edge (cap height ≈ 0.72 × size).
    const eyebrowBase = fs * 0.045 + eyebrowSize * 0.72;
    const ruleY = eyebrowBase + fs * 0.014;
    const headBase = ruleY + fs * 0.022 + headSize * 0.72;
    const addrBase = headBase + headSize * 0.28 + fs * 0.012 + fittedAddr.size * 0.72;
    const statsY0 = addrBase + fs * 0.03;
    const statsH = stats.length ? fs * 0.09 : 0;
    const rowTop = statsY0 + statsH;
    const priceLabelBase = rowTop + fs * 0.032;
    const priceBase = priceLabelBase + fs * 0.012 + fs * 0.0306 * 0.72;
    // Whole pixels: a fractional photo/card edge leaves a faint
    // anti-aliased hairline across the seam the fade is meant to hide.
    const cardH = Math.round((hasPriceRow ? priceBase : rowTop) + fs * 0.038);
    const photoH = Math.round(h - cardH - contactH);

    // ---- Photo ----
    if (photo.img) drawCover(ctx, photo.img, 0, 0, w, photoH, photo.focus.x, photo.focus.y, photo.zoom);
    else { ctx.fillStyle = "#D8CFC9"; ctx.fillRect(0, 0, w, photoH); }

    // Soften the hard photo/card seam by fading the card's background color
    // up into the bottom of the photo. A plain two-stop ramp shows a hard
    // "start line" where it begins, so alpha follows a smoothstep curve
    // sampled into many stops: it eases in from nothing and lands flat
    // on the card color with no visible edge at either end.
    const fadeH = photoH * 0.36;
    const photoFade = ctx.createLinearGradient(0, photoH - fadeH, 0, photoH);
    const FADE_STOPS = 16;
    for (let i = 0; i <= FADE_STOPS; i++) {
      const t = i / FADE_STOPS;
      photoFade.addColorStop(t, hexToRgba(form.spotlightCardBg, t * t * (3 - 2 * t)));
    }
    ctx.fillStyle = photoFade;
    ctx.fillRect(0, photoH - fadeH, w, fadeH);

    // ---- Status pill (top-left) ----
    const pillText = (TEMPLATES[form.template]?.label || "New Listing").toUpperCase();
    const pillSize = fs * 0.018;
    ctx.font = `700 ${pillSize}px "Public Sans", sans-serif`;
    const dotR = pillSize * 0.28;
    const pillPadX = pillSize * 0.9;
    const pillTextW = ctx.measureText(pillText).width;
    const pillH = pillSize * 2.2;
    const pillW = dotR * 2 + pillSize * 0.6 + pillTextW + pillPadX * 2;
    const pillX = w * 0.045, pillY = fs * 0.035;
    ctx.save();
    ctx.fillStyle = "rgba(20,20,20,0.55)";
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = form.accentColor;
    ctx.beginPath();
    ctx.arc(pillX + pillPadX + dotR, pillY + pillH / 2, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.textBaseline = "middle";
    ctx.fillText(pillText, pillX + pillPadX + dotR * 2 + pillSize * 0.6, pillY + pillH / 2 + pillSize * 0.02);
    ctx.textBaseline = "alphabetic";

    // ---- Date (top-right) ----
    // Only a date that belongs to the listing (Coming Soon's "available"
    // date). This used to stamp the moment the image was made, which went
    // stale — and looked wrong — on any post published later.
    const listingDateLabel = form.template === "coming_soon" ? formatListingDate(form.listingDate) : "";
    if (listingDateLabel) {
      const dateSize = fs * 0.015;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = w * 0.008;
      ctx.font = `600 ${dateSize}px "Public Sans", sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.textAlign = "right";
      ctx.fillText(`AVAILABLE ${listingDateLabel.toUpperCase()}`, w * 0.955, pillY + pillH / 2 + dateSize * 0.36);
      ctx.restore();
    }

    // ---- Stats card ----
    const cardBg = form.spotlightCardBg;
    ctx.fillStyle = cardBg;
    ctx.fillRect(0, photoH, w, h - contactH - photoH);
    // Flips the card's text from white-on-dark to black-on-light when
    // someone picks a light custom background instead of the dark default.
    const cardIsLight = isLightColor(cardBg);
    const cardTextColor = cardIsLight ? BLACK : WHITE;
    const cardSoft = (amt) => (cardIsLight ? `rgba(0,0,0,${amt})` : `rgba(255,255,255,${amt})`);

    // ---- Agent avatar (bottom-right of photo, straddling the card boundary) ----
    // Drawn after the card fill (not before) so the card's background
    // doesn't paint over the lower half of the circle where it dips below
    // the photo/card line. Right edge lines up with the card's text column.
    if (headshot.img) {
      const d = fs * 0.13;
      const cx = w - pad - d / 2, cy = photoH - d * 0.1;
      drawHeadshotCircle(ctx, headshot.img, cx, cy, d, headshot.frame);
      ctx.beginPath();
      ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = Math.max(3, w * 0.006);
      ctx.stroke();
    }

    const eyebrowText = form.spotlightEyebrow.toUpperCase();
    ctx.font = `700 ${eyebrowSize}px "Public Sans", sans-serif`;
    ctx.fillStyle = form.accentColor;
    ctx.fillText(eyebrowText, pad, photoH + eyebrowBase);
    const eyebrowW = Math.min(w * 0.14, ctx.measureText(eyebrowText).width);
    ctx.strokeStyle = form.accentColor;
    ctx.lineWidth = Math.max(1.5, w * 0.002);
    ctx.beginPath();
    ctx.moveTo(pad, photoH + ruleY);
    ctx.lineTo(pad + eyebrowW, photoH + ruleY);
    ctx.stroke();

    ctx.font = `800 ${headSize}px "Playfair Display", serif`;
    ctx.fillStyle = cardTextColor;
    ctx.fillText(form.word1, pad, photoH + headBase);
    const w1wFinal = ctx.measureText(form.word1).width;
    ctx.font = scriptFontCss(form.scriptFont, headSize);
    ctx.fillStyle = form.accentColor;
    ctx.fillText(scriptWord, pad + w1wFinal + headSize * 0.2, photoH + headBase);

    ctx.font = `500 ${fittedAddr.size}px "Public Sans", sans-serif`;
    ctx.fillStyle = cardSoft(0.75);
    ctx.fillText(fittedAddr.text, pad, photoH + addrBase);

    const divider = (y) => {
      ctx.strokeStyle = cardSoft(0.18);
      ctx.lineWidth = Math.max(1, w * 0.0015);
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
    };
    divider(photoH + statsY0);

    if (stats.length) {
      const y0 = photoH + statsY0;
      const colW = (w - pad * 2) / stats.length;
      stats.forEach((s, i) => {
        const cx = pad + colW * i;
        ctx.font = `700 ${fs * 0.034}px "Playfair Display", serif`;
        ctx.fillStyle = form.accentColor;
        ctx.fillText(s.value, cx, y0 + fs * 0.047);
        ctx.font = `600 ${fs * 0.0122}px "Public Sans", sans-serif`;
        ctx.fillStyle = cardSoft(0.55);
        ctx.fillText(s.label, cx, y0 + fs * 0.07);
        if (i > 0) {
          ctx.strokeStyle = cardSoft(0.18);
          ctx.beginPath();
          ctx.moveTo(cx - colW * 0.12, y0);
          ctx.lineTo(cx - colW * 0.12, y0 + statsH);
          ctx.stroke();
        }
      });
      if (hasPriceRow) divider(photoH + rowTop);
    }

    // CTA sized/positioned first so the price line can shrink to leave room
    // for it instead of the two colliding on a wide price + long CTA combo.
    // It's centered on the price row (label top to price baseline).
    let ctaX = w - pad;
    if (form.ctaMessage) {
      const ctaText = form.ctaMessage.toUpperCase();
      const ctaSize = fs * 0.017;
      ctx.font = `700 ${ctaSize}px "Public Sans", sans-serif`;
      const ctaPadX = ctaSize * 1.3, ctaPadY = ctaSize * 0.8;
      const ctaW = Math.min(w * 0.62, ctx.measureText(ctaText).width + ctaPadX * 2);
      const ctaH2 = ctaSize + ctaPadY * 2;
      ctaX = w - pad - ctaW;
      const rowMid = photoH + (priceLabelBase - fs * 0.0153 * 0.72 + priceBase) / 2;
      const ctaY = rowMid - ctaH2 / 2;
      ctx.fillStyle = form.accentColor;
      roundRect(ctx, ctaX, ctaY, ctaW, ctaH2, ctaH2 / 2);
      ctx.fill();
      ctx.fillStyle = WHITE;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ctaText, ctaX + ctaW / 2, ctaY + ctaH2 / 2 + ctaSize * 0.03);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    if (form.price) {
      const priceMaxW = ctaX - pad - w * 0.03;
      ctx.font = `600 ${fs * 0.0153}px "Public Sans", sans-serif`;
      ctx.fillStyle = cardSoft(0.5);
      ctx.fillText("LISTED AT", pad, photoH + priceLabelBase);
      let priceSize = fs * 0.0306;
      ctx.font = `800 ${priceSize}px "Public Sans", sans-serif`;
      const priceW = ctx.measureText(form.price).width;
      if (priceW > priceMaxW) priceSize *= priceMaxW / priceW;
      ctx.font = `800 ${priceSize}px "Public Sans", sans-serif`;
      ctx.fillStyle = cardTextColor;
      ctx.fillText(form.price, pad, photoH + priceBase);
    }

    // ---- Contact band (brokerage-required, shared across every layout) ----
    // The agent's headshot already appears on the photo above, so skip the
    // redundant circle here.
    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo, false);
  };

  const drawToCanvas = (canvas, aspectKey) => {
    const { w, h } = ASPECTS[aspectKey];
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    if (form.layout === "editorial") drawEditorialLayout(ctx, w, h);
    else if (form.layout === "collage") drawCollageLayout(ctx, w, h);
    else if (form.layout === "modern") drawModernLayout(ctx, w, h);
    else if (form.layout === "signature") drawSignatureLayout(ctx, w, h);
    else if (form.layout === "ribbon") drawRibbonLayout(ctx, w, h);
    else if (form.layout === "roundup") drawRoundupLayout(ctx, w, h);
    else if (form.layout === "spotlight") drawSpotlightLayout(ctx, w, h);
    else if (form.layout === "angled") drawAngledLayout(ctx, { w, h, form, photo, photo2, headshot, logo });
    else drawBoldLayout(ctx, w, h);
  };

  const drawSlide = (canvas, aspectKey, slide) => {
    if (slide.type === "cover") { drawToCanvas(canvas, aspectKey); return; }
    const { w, h } = ASPECTS[aspectKey];
    canvas.width = w; canvas.height = h;
    const slidePhoto = slide.extraId ? carousel.photos.find((p) => p.id === slide.extraId) : slotPhotos[slide.slot];
    drawListingSlide(canvas.getContext("2d"), { w, h, form, slide, photo: slidePhoto, headshot, logo });
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawSlide(canvas, form.aspect, slides[slideIndex]);
  }, [form, photo.img, photo.focus, photo.zoom, photo2.img, photo3.img, headshot.img, headshot.frame, logo.img, carousel.photos, slideIndex]);

  useEffect(() => { if (fontsReady) draw(); }, [draw, fontsReady]);

  // Live thumbnail preview for each Style option, rendered with the
  // person's own photo/headline/colors — always square regardless of the
  // export aspect, so the four cards stay a clean, comparable grid.
  const drawStyleThumb = (canvas, layoutKey) => {
    const { w, h } = ASPECTS.square;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (layoutKey === "editorial") drawEditorialLayout(ctx, w, h);
    else if (layoutKey === "collage") drawCollageLayout(ctx, w, h);
    else if (layoutKey === "modern") drawModernLayout(ctx, w, h);
    else if (layoutKey === "signature") drawSignatureLayout(ctx, w, h);
    else if (layoutKey === "ribbon") drawRibbonLayout(ctx, w, h);
    else if (layoutKey === "roundup") drawRoundupLayout(ctx, w, h);
    else if (layoutKey === "spotlight") drawSpotlightLayout(ctx, w, h);
    else if (layoutKey === "angled") drawAngledLayout(ctx, { w, h, form, photo, photo2, headshot, logo });
    else drawBoldLayout(ctx, w, h);
    // A real listing photo is busy/dark at full opacity and, shrunk to
    // thumbnail size, drowns out the very layout differences (band
    // placement, headline position, colors) these cards exist to show off.
    // A light wash mutes the photo without meaningfully hurting the
    // already-high-contrast text/band elements drawn on top of it.
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(0, 0, w, h);
  };
  const styleThumbRefs = useRef({});
  // Small live previews of the other sizes in the social set, so the promise
  // of "we'll generate every size" is visible before anyone downloads.
  const thumbRefs = useRef({});

  const [showSocialSetPreview, setShowSocialSetPreview] = useState(false);
  const [showOpenHouseKit, setShowOpenHouseKit] = useState(false);
  const closeOpenHouseKit = useCallback(() => setShowOpenHouseKit(false), []);

  // On phones, only one step's content is visible at a time (see the
  // `mobileStep === N ? … : "hidden"` panels below) so getting from "Post
  // Type" to "Review & Download" doesn't mean scrolling through every section.
  // At the `lg` breakpoint the classes always resolve to visible, so
  // desktop keeps the original everything-at-once layout untouched.
  const [mobileStep, setMobileStep] = useState(1);

  // The design thumbnails and social-set previews are a dozen more full-size
  // renders on top of the main preview. Redrawing them all on every
  // keystroke made typing lag, so they wait for a pause and skip any that
  // aren't on screen (a collapsed panel, another mobile step) — mobileStep
  // and showSocialSetPreview are deps so they draw once revealed.
  useEffect(() => {
    if (!fontsReady) return;
    const visible = (el) => el && el.offsetParent !== null;
    const timer = setTimeout(() => {
      STYLE_OPTIONS.forEach(({ key }) => {
        if (visible(styleThumbRefs.current[key])) drawStyleThumb(styleThumbRefs.current[key], key);
      });
      THUMB_ASPECTS.forEach((key) => {
        if (visible(thumbRefs.current[key])) drawToCanvas(thumbRefs.current[key], key);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [form, photo.img, photo.focus, photo.zoom, photo2.img, photo3.img, headshot.img, headshot.frame, logo.img, fontsReady, mobileStep, showSocialSetPreview]);

  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState(false);

  // Roundup shows three listings, so no one address names it.
  const postName = () => (form.layout === "roundup" ? "Listings roundup" : form.address || `${form.word1} ${form.script}`.trim());
  const fileBase = () => postFileBase(postName(), TEMPLATES[form.template]?.label);

  // Fire-and-forget save into the agent's post history — never blocks or
  // fails the download/share the agent actually asked for.
  const savePostToHistory = (canvas) => {
    let imageData;
    let thumbData;
    try {
      imageData = canvas.toDataURL("image/png");
      thumbData = canvasThumbDataUrl(canvas);
    } catch {
      return; // tainted canvas (cross-origin headshot/logo) — nothing to save
    }
    api("/api/posts", {
      method: "POST",
      body: JSON.stringify({
        category: TEMPLATES[form.template]?.label || form.template,
        // The address is what tells one saved post from another — every
        // Just Sold post used to be listed in the library as "Just SOLD!".
        headline: postName(),
        template: STYLE_OPTIONS.find((o) => o.key === form.layout)?.label || form.layout,
        imageData,
        thumbData,
      }),
    }).catch(() => {});
  };

  const downloadImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(true);
    setDownloadError("");
    const filename = `${fileBase()}.png`;

    try {
      const blob = await canvasToPngBlob(canvas);
      savePostToHistory(canvas);

      // On phones, the native share sheet is far more reliable than a download link —
      // iOS Safari in particular often just opens the image instead of saving it.
      if (isMobileDevice() && navigator.canShare) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          setDownloading(false);
          return;
        }
      }

      downloadBlob(blob, filename);
    } catch (e) {
      if (e && e.name === "AbortError") {
        // user cancelled the share sheet — not an error
      } else {
        try {
          window.open(canvas.toDataURL("image/png"), "_blank");
          setDownloadError("Opened the image in a new tab — press and hold it, then choose Save Image.");
        } catch {
          setDownloadError(canvasBlockedMessage("download"));
        }
      }
    }
    setDownloading(false);
  };

  const [sharingFacebook, setSharingFacebook] = useState(false);

  const shareToFacebook = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSharingFacebook(true);
    setDownloadError("");
    const filename = `${fileBase()}.png`;

    try {
      const blob = await canvasToPngBlob(canvas);
      savePostToHistory(canvas);
      const result = await shareImageToFacebook(blob, filename);
      if (!result.shared) {
        setDownloadError("Image downloaded — attach it to the new Facebook post that just opened.");
      }
    } catch (e) {
      if (!e || e.name !== "AbortError") {
        setDownloadError(canvasBlockedMessage("image"));
      }
    }
    setSharingFacebook(false);
  };

  const [downloadingAll, setDownloadingAll] = useState(false);

  // Phones get every file in one share sheet (Save Images / Photos): a burst
  // of separate downloads mostly doesn't work there, and iOS opens each image
  // in a tab instead. If sharing isn't possible or is refused, fall back to
  // the downloads, staggered so browsers don't treat the burst as an attack.
  const saveFiles = async (files) => {
    if (isMobileDevice() && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    for (const file of files) {
      downloadBlob(file, file.name);
      await new Promise((r) => setTimeout(r, 400));
    }
  };

  // Every slide, numbered in posting order. JPEG because these are mostly
  // photos: it's what the platforms convert to anyway, and it encodes fast
  // enough that a phone still allows the share sheet to open afterwards.
  const downloadSlides = async () => {
    setDownloading(true);
    setDownloadError("");
    const base = fileBase();
    const offscreen = document.createElement("canvas");
    try {
      const files = [];
      for (const [i, slide] of slides.entries()) {
        drawSlide(offscreen, form.aspect, slide);
        if (i === 0) savePostToHistory(offscreen);
        const blob = await new Promise((resolve, reject) => {
          offscreen.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/jpeg", 0.94);
        });
        files.push(new File([blob], `${base}-${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
      }
      await saveFiles(files);
    } catch {
      setDownloadError(canvasBlockedMessage("download"));
    } finally {
      setDownloading(false);
    }
  };

  // Generates every size back-to-back onto an offscreen canvas instead of
  // making the user pick one size up front.
  const downloadAllSizes = async () => {
    setDownloadingAll(true);
    setDownloadError("");
    const base = fileBase();
    const offscreen = document.createElement("canvas");

    // A blocked canvas (a cross-origin logo or headshot) throws on export —
    // without this the button stayed stuck on "Preparing…" with no message.
    try {
      const files = [];
      for (const aspectKey of Object.keys(ASPECTS)) {
        drawToCanvas(offscreen, aspectKey);
        if (aspectKey === "square") savePostToHistory(offscreen);
        const blob = await canvasToPngBlob(offscreen);
        files.push(new File([blob], `${base}-${aspectKey}.png`, { type: "image/png" }));
      }

      await saveFiles(files);
    } catch {
      setDownloadError(canvasBlockedMessage("download"));
    } finally {
      setDownloadingAll(false);
    }
  };

  // On desktop every step's content is already visible on one continuous
  // page (see the comment above), so clicking a step number there scrolls
  // to that section instead of switching a hidden panel.
  const sectionRefs = useRef({});
  const goToStep = (n) => {
    setMobileStep(n);
    const el = sectionRefs.current[n];
    if (el && window.matchMedia("(min-width: 768px)").matches) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // The address and prices start filled in with a made-up listing so the
  // preview looks real — which also makes it easy to post it by mistake.
  const exampleFields = exampleFieldsInUse(
    form,
    DEFAULTS,
    [
      ...(form.layout === "modern" && !form.carousel ? [] : ["address"]),
      "price",
      ...((form.carousel && form.layout !== "roundup") || form.layout === "angled" ? ["sqft"] : []),
      ...(form.layout === "roundup" ? ["address2", "price2", "address3", "price3"] : []),
    ],
  ).map((key) => ({ address: "address", price: "price", sqft: "square footage", address2: "listing 2 address", price2: "listing 2 price", address3: "listing 3 address", price3: "listing 3 price" })[key]);

  const chooseTemplate = (key) => {
    applyTemplate(key);
    goToStep(2);
  };

  return (
    <div className="min-h-dvh" style={{ background: UI.page, color: UI.ink }}>
      <TopNav active="listings" onSwitch={onSwitchTool} userName={user?.fullName} onLogout={logout} onLogoClick={onGoHome} />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-10">
        {/* PAGE HEADER */}
        <div className={mobileStep === 1 ? "mb-3 sm:mb-6" : "hidden md:block md:mb-6"}>
          <h1 className="font-display font-bold" style={{ color: UI.ink, fontSize: "1.85rem" }}>Create a Post</h1>
          <p className="font-body text-sm mt-1 hidden sm:block" style={{ color: UI.inkSoft }}>Your photos. Your brand. Done.</p>
        </div>
        <div className={mobileStep === 1 ? "" : "hidden md:block"}>
          <RotatingTip tips={LISTING_TIPS} storageKey="postkey.tip.listings" />
        </div>


        {/* STEP 1 — full page width, no preview alongside it */}
        <div className={`${mobileStep === 1 ? "" : "hidden"} md:block mb-8 md:mb-10`}>
          <section ref={(el) => { sectionRefs.current[1] = el; }} style={{ scrollMarginTop: "1.5rem" }}>
            <StepHeading n={1} title="What are you creating?" subtitle="Choose the type of post — this decides which fields you'll fill in next." color={ACCENT_PRESETS[0]} />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {Object.entries(TEMPLATES).map(([key, t]) => {
                const selected = form.template === key;
                const Icon = t.icon;
                return (
                  <button key={key} onClick={() => chooseTemplate(key)}
                    className="press-fx relative text-left p-4 rounded-xl transition"
                    style={{
                      borderWidth: selected ? 2.5 : 2,
                      borderStyle: "solid",
                      borderColor: selected ? t.color : UI.line,
                      background: selected ? mixWithWhite(t.color, 0.92) : UI.card,
                    }}>
                    {selected && (
                      <span className="absolute top-2.5 right-2.5 flex items-center justify-center rounded-full" style={{ width: 20, height: 20, background: t.color }}>
                        <Check size={13} color={WHITE} strokeWidth={3} />
                      </span>
                    )}
                    <span className="flex items-center justify-center rounded-lg" style={{ width: 38, height: 38, background: selected ? t.color : mixWithWhite(t.color, 0.87) }}>
                      <Icon size={19} color={selected ? WHITE : t.color} strokeWidth={2} />
                    </span>
                    <div className="font-body text-sm font-bold mt-2.5" style={{ color: UI.ink }}>{t.label}</div>
                    <div className="font-body text-xs mt-1" style={{ color: UI.inkSoft }}>{t.description}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <button
            type="button"
            onClick={() => goToStep(2)}
            className="press-fx md:hidden w-full mt-6 rounded-lg font-body font-semibold text-sm transition"
            style={{ background: ACCENT, color: WHITE, minHeight: 44 }}
          >
            Continue to Details &amp; Design
          </button>
        </div>

        {/* MAIN GRID: controls + preview */}
        <div className="grid md:grid-cols-[55fr_45fr] gap-8 items-start">
          {/* LEFT: CONTROLS */}
          <div className={mobileStep === 1 || mobileStep === 3 ? "hidden md:grid md:gap-6 md:col-start-1" : "grid gap-6 md:col-start-1"}>
            <div className={`${mobileStep === 2 ? "grid gap-6" : "hidden"} md:contents`}>
            <section ref={(el) => { sectionRefs.current[2] = el; }} style={{ scrollMarginTop: "1.5rem" }}>
              <StepHeading n={2} title="Add your listing & choose a design" subtitle="Pick a look first — it decides how many photos you'll need — then fill in the rest." />

              <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>DESIGN</span>
              <div className="grid grid-cols-2 gap-3">
                {STYLE_OPTIONS.map(({ key, label, description }) => (
                  <button key={key} type="button" onClick={() => setForm((f) => ({ ...f, layout: key, ctaMessage: ctaForLayout(f.ctaMessage, key) }))}
                    aria-label={`${label} — ${description}`}
                    className="press-fx text-left rounded-lg overflow-hidden transition"
                    style={{
                      borderWidth: form.layout === key ? 2.5 : 2,
                      borderStyle: "solid",
                      borderColor: form.layout === key ? ACCENT : UI.line,
                      background: UI.card,
                    }}>
                    <div style={{ background: UI.stone }}>
                      <canvas
                        ref={(el) => { styleThumbRefs.current[key] = el; }}
                        aria-hidden="true"
                        style={{ display: "block", width: "100%", height: "auto" }}
                      />
                    </div>
                    <span className="block px-2.5 pt-2">
                      <span className="font-body text-xs font-semibold block" style={{ color: UI.ink }}>{label}</span>
                      <span className="font-body text-xs block mt-0.5 pb-1.5" style={{ color: UI.inkSoft }}>{description}</span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between mb-1.5 mt-5">
                <span className="font-mono text-xs" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PHOTOS</span>
                <span
                  className="font-mono font-semibold rounded-full px-2.5 py-1 whitespace-nowrap"
                  style={{ fontSize: "0.65rem", letterSpacing: "0.02em", background: BLACK, color: WHITE }}
                >
                  {SINGLE_PHOTO_LAYOUTS.includes(form.layout) ? "1 photo" : "3 photos"} required for {STYLE_OPTIONS.find((s) => s.key === form.layout)?.label}
                </span>
              </div>
              <UploadBox
                label="PROPERTY PHOTO"
                icon={ImageIcon}
                state={photo}
                hint="Drop hero photo or click to upload"
                sublabel="JPG or PNG. Square works best for feed. Photos are edited on your device, never uploaded on their own."
                large
                required
              />
              <PhotoReposition state={photo} aspect={form.aspect} />
              {!SINGLE_PHOTO_LAYOUTS.includes(form.layout) && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <UploadBox label={form.layout === "collage" ? "PHOTO 2 (top right)" : "PHOTO 2 (strip)"} icon={ImageIcon} state={photo2} hint="Second photo" />
                  <UploadBox label={form.layout === "collage" ? "PHOTO 3 (bottom right)" : "PHOTO 3 (strip)"} icon={ImageIcon} state={photo3} hint="Third photo" />
                </div>
              )}

              {form.layout === "angled" && (
                <div className="mt-3">
                  <UploadBox label="PHOTO 2 (optional)" icon={ImageIcon} state={photo2} hint="Second photo" sublabel="Shown beside your name in every size but Landscape." />
                </div>
              )}

              <CarouselEditor
                form={form}
                setForm={setForm}
                carousel={carousel}
                slideCount={slides.length}
                photosLeft={extraPhotosLeft(form, hasPhoto, carousel.photos)}
                onShowPhoto={(id) => { const i = slides.findIndex((s) => s.extraId === id); if (i > 0) setPickedSlide(i); }}
                onShowContact={() => setPickedSlide(slides.length - 1)}
              />

              <div className="rounded-2xl p-4 sm:p-5 mt-5" style={{ background: UI.card, border: `2px solid ${UI.ink}` }}>
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>LISTING DETAILS</span>
                {(form.layout !== "modern" || form.carousel) && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ADDRESS</span>
                    <input className="input" value={form.address} onChange={update("address")} />
                  </label>
                )}

                {form.template === "coming_soon" && (
                  <label className="block mt-3">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>AVAILABLE STARTING (optional)</span>
                    <input type="date" className="input" value={form.listingDate} onChange={(e) => applyListingDate(e.target.value)} />
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Adds the date to your highlight line and ribbon banner.</span>
                  </label>
                )}

                {form.template === "open_house" && (
                  <div className="mt-3">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>OPEN HOUSE (optional)</span>
                    <input type="date" className="input" aria-label="Open house date" value={form.openHouseDate} onChange={update("openHouseDate")} />
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <input type="time" className="input" aria-label="Open house start time" value={form.openHouseStart} onChange={update("openHouseStart")} />
                      <input type="time" className="input" aria-label="Open house end time" value={form.openHouseEnd} onChange={update("openHouseEnd")} />
                    </div>
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Carries over to your Open House Kit flyer and sign-in sheet.</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 mt-3">
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PRICE</span>
                    <input className="input" value={form.price} onChange={update("price")} />
                  </label>
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BEDS</span>
                    <input className="input" inputMode="decimal" value={form.beds} onChange={update("beds")} />
                  </label>
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BATHS</span>
                    <input className="input" inputMode="decimal" value={form.baths} onChange={update("baths")} />
                  </label>
                </div>

                {(["editorial", "modern", "spotlight", "angled"].includes(form.layout) || (form.carousel && form.layout !== "roundup")) && (
                  <label className="block mt-3">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>SQFT</span>
                    <input className="input" value={form.sqft} onChange={update("sqft")} />
                  </label>
                )}

                {form.layout === "roundup" && (
                  <>
                    <span className="font-mono text-xs block mb-1.5 mt-4" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>LISTING 2</span>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ADDRESS</span>
                      <input className="input" value={form.address2} onChange={update("address2")} />
                    </label>
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PRICE</span>
                        <input className="input" value={form.price2} onChange={update("price2")} />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BEDS</span>
                        <input className="input" inputMode="decimal" value={form.beds2} onChange={update("beds2")} />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BATHS</span>
                        <input className="input" inputMode="decimal" value={form.baths2} onChange={update("baths2")} />
                      </label>
                    </div>

                    <span className="font-mono text-xs block mb-1.5 mt-4" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>LISTING 3</span>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ADDRESS</span>
                      <input className="input" value={form.address3} onChange={update("address3")} />
                    </label>
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PRICE</span>
                        <input className="input" value={form.price3} onChange={update("price3")} />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BEDS</span>
                        <input className="input" inputMode="decimal" value={form.beds3} onChange={update("beds3")} />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BATHS</span>
                        <input className="input" inputMode="decimal" value={form.baths3} onChange={update("baths3")} />
                      </label>
                    </div>
                  </>
                )}
              </div>
            </section>

            <Accordion title="Personalize your design" subtitle="Colors, fonts & wording" icon={Sparkles}>
              <div className="md:col-span-2">
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BRAND COLOR</span>
                <ColorSwatchPicker value={form.accentColor} onChange={(v) => setForm((f) => ({ ...f, accentColor: v }))} size="1.75rem" />
              </div>

              {form.layout === "signature" && (
                <div className="md:col-span-2">
                  <label className="font-mono text-xs uppercase tracking-wide flex items-center justify-between mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>
                    <span>PHOTO TINT</span>
                    <span>{form.photoTint}%</span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    value={form.photoTint}
                    onChange={(e) => setForm((f) => ({ ...f, photoTint: Number(e.target.value) }))}
                    className="w-full"
                    style={{ accentColor: ACCENT }}
                  />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Darkens the photo with a black wash, from 0 (none) to 90%.</span>
                </div>
              )}

              <label className="block md:col-span-2">
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ACCENT FONT</span>
                <select
                  className="input"
                  value={form.scriptFont}
                  onChange={(e) => setForm((f) => ({ ...f, scriptFont: e.target.value }))}
                >
                  {SCRIPT_FONTS.map((f) => (
                    <option key={f.name} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </label>

              {(form.layout === "bold" || form.layout === "signature" || form.layout === "roundup" || form.layout === "spotlight" || form.layout === "angled") && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HEADLINE</span>
                  <HeadlineInput value={`${form.word1} ${form.script}`.trim()}
                    split={splitHeadlineLastWord}
                    onSplit={({ lead, emphasis }) => setForm((f) => ({ ...f, word1: lead, script: emphasis }))}
                    placeholder={form.layout === "roundup" ? "New listings!" : form.layout === "spotlight" ? "Ridge Residence!" : "Just SOLD!"} />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>{form.layout === "angled" ? "The last word goes on the photo." : `The last word gets your accent color${form.layout === "bold" || form.layout === "signature" ? " and accent font" : ""}.`}</span>
                </label>
              )}

              {(form.layout === "editorial" || form.layout === "collage") && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HEADLINE</span>
                  <input className="input" value={form.bigHeadline} onChange={update("bigHeadline")} placeholder={form.layout === "editorial" ? "JUST LISTED" : "FOR SALE"} />
                </label>
              )}

              {form.layout === "editorial" && (
                <div className="md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BACKGROUND COLOR</span>
                  <ColorSwatchPicker value={form.editorialBg} onChange={(v) => setForm((f) => ({ ...f, editorialBg: v }))} presets={BG_PRESETS} size="1.75rem" />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Text switches to light automatically on a dark background.</span>
                </div>
              )}

              {form.layout === "collage" && (
                <div className="md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BACKGROUND COLOR</span>
                  <ColorSwatchPicker value={form.collageBg} onChange={(v) => setForm((f) => ({ ...f, collageBg: v }))} presets={BG_PRESETS} size="1.75rem" />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Text switches to light automatically on a dark background.</span>
                </div>
              )}

              {form.layout === "modern" && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HEADLINE</span>
                  <HeadlineInput value={`${form.modernScript} ${form.modernHeadline}`.trim()}
                    split={splitHeadlineFirstWord}
                    onSplit={({ emphasis, lead }) => setForm((f) => ({ ...f, modernScript: emphasis, modernHeadline: lead }))}
                    placeholder="just Listed" />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>The first word gets the accent font treatment.</span>
                </label>
              )}

              {form.layout === "modern" && form.template !== "sold" && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BOTTOM BAR MESSAGE</span>
                  <input className="input" value={form.bottomMessage} onChange={update("bottomMessage")} placeholder="Message for more details" />
                </label>
              )}

              {form.layout === "modern" && (
                <div className="md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BACKGROUND COLOR</span>
                  <ColorSwatchPicker value={form.modernBg} onChange={(v) => setForm((f) => ({ ...f, modernBg: v }))} presets={BG_PRESETS} size="1.75rem" />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Text switches to light automatically on a dark background.</span>
                </div>
              )}

              {(form.layout === "signature" || form.layout === "spotlight") && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>CALL-TO-ACTION MESSAGE</span>
                  <input className="input" value={form.ctaMessage} onChange={update("ctaMessage")} placeholder={form.layout === "spotlight" ? SPOTLIGHT_CTA : DEFAULT_CTA} />
                  {form.layout === "spotlight" && <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Shown as a button on the stats card. Leave blank to hide it.</span>}
                </label>
              )}

              {form.layout === "spotlight" && (
                <>
                  <label className="block md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>EYEBROW LABEL</span>
                    <input className="input" value={form.spotlightEyebrow} onChange={update("spotlightEyebrow")} placeholder="Now on the market" />
                  </label>
                  <div className="md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>STATS CARD BACKGROUND</span>
                    <ColorSwatchPicker value={form.spotlightCardBg} onChange={(v) => setForm((f) => ({ ...f, spotlightCardBg: v }))} presets={BG_PRESETS} size="1.75rem" />
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Text switches to dark automatically on a light background.</span>
                  </div>
                </>
              )}

              {form.layout === "roundup" && (
                <>
                  <label className="block md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>SUBTITLE</span>
                    <input className="input" value={form.roundupSubtitle} onChange={update("roundupSubtitle")} placeholder="Take a look at our new luxury listings" />
                  </label>
                  <div className="md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BACKGROUND COLOR</span>
                    <ColorSwatchPicker value={form.roundupBg} onChange={(v) => setForm((f) => ({ ...f, roundupBg: v }))} presets={BG_PRESETS} size="1.75rem" />
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Text switches to dark automatically on a light background.</span>
                  </div>
                </>
              )}

              {form.layout === "ribbon" && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>RIBBON TEXT</span>
                  <textarea className="input" rows={2} value={form.ribbonLabel} onChange={update("ribbonLabel")} placeholder={"FOR\nSALE"} />
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Filled in automatically from your post type. Use a line break to wrap onto two lines; the ribbon uses your brand color.</span>
                </label>
              )}

              {form.layout === "ribbon" && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>RIBBON ICON</span>
                  <select
                    className="input"
                    value={form.ribbonIcon}
                    onChange={(e) => setForm((f) => ({ ...f, ribbonIcon: e.target.value }))}
                  >
                    {RIBBON_ICONS.map((i) => (
                      <option key={i.key} value={i.key}>{i.label}</option>
                    ))}
                  </select>
                </label>
              )}

              {form.layout === "bold" && (
                <label className="block">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>TOP BANNER (optional)</span>
                  <input className="input" value={form.banner} onChange={update("banner")} placeholder="$571,000 in 8 days!" />
                </label>
              )}

              {form.layout === "angled" && (
                <>
                  <label className="block md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>CORNER MESSAGE</span>
                    <input className="input" maxLength={60} value={form.cornerMessage} onChange={update("cornerMessage")} placeholder={defaultCornerMessage(form.template)} />
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>An Open House or Coming Soon date takes its place.</span>
                  </label>
                  <div className="md:col-span-2">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PRICE PANEL COLOR</span>
                    <ColorSwatchPicker value={form.angledPanelColor} onChange={(v) => setForm((f) => ({ ...f, angledPanelColor: v }))} size="1.75rem" />
                  </div>
                </>
              )}

              {(form.layout === "bold" || form.layout === "angled") && (
                <label className={form.layout === "angled" ? "block md:col-span-2" : "block"}>
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HIGHLIGHT LINE (optional)</span>
                  <input className="input" value={form.highlight} onChange={update("highlight")} placeholder={form.layout === "angled" ? "Pool, finished basement, 4.2 acre lot" : "Highest Sale Price in the Community!"} />
                </label>
              )}

              {form.layout === "bold" && (
                <label className="block md:col-span-2">
                  <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PERSONAL NOTE</span>
                  <textarea className="input" rows={3} value={form.badgeText} onChange={update("badgeText")} />
                </label>
              )}

              <div>
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>AGENT INFO STYLE</span>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setForm((f) => ({ ...f, contactBg: "black" }))}
                    className="p-2 rounded border font-body text-xs font-semibold transition"
                    style={{ borderColor: form.contactBg === "black" ? ACCENT : UI.line, background: form.contactBg === "black" ? UI.card : "transparent" }}>
                    Dark
                  </button>
                  <button onClick={() => setForm((f) => ({ ...f, contactBg: "white" }))}
                    className="p-2 rounded border font-body text-xs font-semibold transition"
                    style={{ borderColor: form.contactBg === "white" ? ACCENT : UI.line, background: form.contactBg === "white" ? UI.card : "transparent" }}>
                    Light
                  </button>
                </div>
              </div>
            </Accordion>

            <div className="md:col-span-2 rounded border px-4 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: UI.line, background: UI.card }}>
              <span className="font-body text-xs" style={{ color: UI.inkSoft }}>
                Logo, headshot, and contact info come from your brand kit.
              </span>
              <button
                type="button"
                onClick={() => onSwitchTool("profile")}
                className="font-body text-xs font-semibold underline"
                style={{ color: ACCENT }}
              >
                Edit brand info →
              </button>
            </div>

            <div className="md:hidden flex items-center gap-2">
              <button type="button" onClick={() => goToStep(1)}
                className="press-fx px-4 rounded-lg border font-body font-semibold text-sm transition"
                style={{ borderColor: UI.line, color: UI.ink, minHeight: 44 }}>
                Back
              </button>
              <button type="button" onClick={() => goToStep(3)}
                className="press-fx flex-1 rounded-lg font-body font-semibold text-sm transition"
                style={{ background: ACCENT, color: WHITE, minHeight: 44 }}>
                Continue to Review &amp; Download
              </button>
            </div>
            </div>
          </div>

          {/* RIGHT: PREVIEW */}
          {/* One scrollbar: the page's. The column stretches to the height of
              the form beside it, and only the preview and its buttons stick;
              everything else sits below the sticky area so nothing is covered.
              No height cap or inner scroll — the canvas shrinks to fit a short
              window instead. */}
          <div
            ref={(el) => { sectionRefs.current[3] = el; }}
            className={`${mobileStep === 3 ? "" : "hidden md:block"} md:col-start-2 md:row-span-full md:self-stretch md:flex md:flex-col`}
            style={{
              scrollMarginTop: "calc(82px + 1.5rem)",
            }}
          >
            {mobileStep === 3 && (
              <button type="button" onClick={() => goToStep(2)}
                className="press-fx md:hidden flex items-center gap-1.5 font-body text-sm font-semibold mb-2 -ml-2 px-2"
                style={{ color: UI.inkSoft, minHeight: 44 }}>
                ← Back to Details &amp; Design
              </button>
            )}
            <div className="md:flex-1">
            <div className="md:sticky" style={{ top: "calc(82px + 1.5rem)" }}>
            <div className="rounded-2xl p-2.5 sm:p-6" style={{ background: UI.card, border: `2.5px solid ${UI.ink}` }}>
              <div className="flex items-center justify-between mb-2.5 sm:mb-4 flex-wrap gap-2">
                <span className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Preview</span>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 rounded-xl" style={{ background: UI.stone }}>
                  {Object.entries(ASPECTS).map(([key, a]) => (
                    <button key={key} onClick={() => setForm((f) => ({ ...f, aspect: key }))}
                      className="press-fx px-3 rounded-lg font-body text-xs font-semibold transition text-center whitespace-nowrap"
                      style={{
                        minHeight: 44,
                        background: form.aspect === key ? UI.card : "transparent",
                        color: form.aspect === key ? UI.ink : UI.inkSoft,
                        boxShadow: form.aspect === key ? "0 1px 3px rgba(27,36,48,0.15)" : "none",
                      }}>
                      {a.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border flex items-center justify-center p-2 sm:p-4" style={{ background: UI.stone, borderColor: UI.line }}>
                <canvas
                  ref={canvasRef}
                  aria-label="Preview of your listing graphic"
                  className="w-full max-w-[480px] md:w-auto md:max-w-[min(100%,480px)] md:max-h-[max(240px,calc(100dvh-430px))]"
                  style={{
                    display: "block",
                    height: "auto",
                    borderRadius: "4px",
                    boxShadow: "0 20px 40px rgba(27,36,48,0.22)",
                  }}
                />
              </div>

              {form.carousel && (
                <div className="flex items-center justify-center gap-3 mt-2.5">
                  <button type="button" onClick={() => setPickedSlide(slideIndex - 1)} disabled={slideIndex === 0} className="press-fx flex items-center justify-center rounded-lg disabled:opacity-30" style={{ border: `1.5px solid ${UI.line}`, width: 44, height: 44 }} aria-label="Previous slide">
                    <ChevronLeft size={17} color={UI.ink} />
                  </button>
                  <span className="font-body text-xs font-semibold text-center truncate" style={{ color: UI.ink, width: 180 }} aria-live="polite">
                    {slideIndex + 1} of {slides.length} · {slideName(slides[slideIndex])}
                  </span>
                  <button type="button" onClick={() => setPickedSlide(slideIndex + 1)} disabled={slideIndex === slides.length - 1} className="press-fx flex items-center justify-center rounded-lg disabled:opacity-30" style={{ border: `1.5px solid ${UI.line}`, width: 44, height: 44 }} aria-label="Next slide">
                    <ChevronRight size={17} color={UI.ink} />
                  </button>
                </div>
              )}

              {exampleFields.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg p-2.5 mt-2.5 sm:mt-4 font-body text-xs" role="status" style={{ background: mixWithWhite("#E8792E", 0.88), color: UI.ink }}>
                  <span className="flex-1">
                    <strong>Still using example details:</strong> {exampleFields.join(", ")}. Replace them before posting.
                  </span>
                  <button type="button" onClick={() => goToStep(2)} className="press-fx font-semibold underline flex-shrink-0" style={{ color: UI.ink }}>
                    Edit
                  </button>
                </div>
              )}
              <div className={`grid ${form.carousel ? "" : "grid-cols-2"} gap-2 mt-2.5 sm:mt-4`}>
                <button
                  onClick={form.carousel ? downloadSlides : downloadImage}
                  disabled={downloading}
                  className="press-fx rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-60"
                  style={{ minHeight: 44, background: ACCENT, color: WHITE, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}
                >
                  <Download size={16} /> {downloading ? "Preparing…" : form.carousel ? `Download ${slides.length} slides` : "Download"}
                </button>
                {/* Facebook sharing sends one image, so a carousel is saved
                    first and posted from the photo library. */}
                {!form.carousel && <button
                  onClick={shareToFacebook}
                  disabled={sharingFacebook}
                  className="press-fx rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-60"
                  style={{ minHeight: 44, background: "#1877F2", color: WHITE, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}
                >
                  <Facebook size={16} /> {sharingFacebook ? "Preparing…" : "Share to Facebook"}
                </button>}
              </div>
              {downloadError && (
                <p className="font-body text-xs mt-2" style={{ color: ERROR }}>{downloadError}</p>
              )}
              <div className="flex justify-center mt-3">
                <SaveForLaterButton
                  tool="listings"
                  label={form.address}
                  typeLabel={TEMPLATES[form.template]?.label}
                  form={form}
                  draftId={draftId}
                  setDraftId={setDraftId}
                />
              </div>
            </div>

            </div>
            </div>

            {/* SOCIAL SET PREVIEW — under the preview card, same column */}
            <div className={`${mobileStep === 3 ? "" : "hidden"} md:block mt-4 md:mt-6 rounded-2xl border`} style={{ background: UI.card, borderColor: UI.line }}>
              <button
                type="button"
                onClick={() => setShowSocialSetPreview((s) => !s)}
                className="w-full flex items-center justify-between gap-3 p-5 text-left"
              >
                <div>
                  <h3 className="font-body text-base font-semibold flex items-center gap-2" style={{ color: UI.ink }}>
                    Download your complete social set
                  </h3>
                  <p className="font-body text-xs mt-1" style={{ color: UI.inkSoft }}>{form.carousel ? "Your cover slide in every size." : "We'll generate multiple sizes for all your platforms."}</p>
                </div>
                <ChevronDown size={18} style={{ color: UI.inkSoft, transform: showSocialSetPreview ? "rotate(180deg)" : "none", transition: "transform 0.15s", flexShrink: 0 }} />
              </button>
              {/* Canvases stay mounted (just hidden); the thumbnail effect
                  skips them while hidden and draws them when this opens. */}
              <div className={showSocialSetPreview ? "px-5 pb-5 border-t" : "hidden"} style={{ borderColor: UI.line }}>
                <div className="flex justify-end pt-4">
                  <button
                    onClick={downloadAllSizes}
                    disabled={downloadingAll}
                    className="press-fx flex items-center gap-1.5 py-2 px-4 rounded-lg border font-body text-xs font-semibold transition disabled:opacity-60"
                    style={{ borderColor: UI.line, color: UI.ink, minHeight: 44 }}
                  >
                    {downloadingAll ? "Preparing…" : "Download All"}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-2">
                  {THUMB_ASPECTS.map((key) => (
                    <div key={key}>
                      <div className="rounded-lg border overflow-hidden flex items-center justify-center p-2" style={{ background: UI.stone, borderColor: UI.line }}>
                        <canvas
                          ref={(el) => { thumbRefs.current[key] = el; }}
                          aria-hidden="true"
                          style={{ display: "block", width: "100%", height: "auto", borderRadius: "3px" }}
                        />
                      </div>
                      <p className="font-body text-xs font-semibold mt-2" style={{ color: UI.ink }}>{ASPECTS[key].label}</p>
                      <p className="font-mono text-xs" style={{ color: UI.inkSoft }}>{ASPECTS[key].w} x {ASPECTS[key].h}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* OPEN HOUSE KIT — print pieces for this listing, same column */}
            <div className={`${mobileStep === 3 ? "" : "hidden"} md:block mt-4 rounded-2xl border p-5`} style={{ background: UI.card, borderColor: UI.line }}>
              <div className="flex items-start gap-3">
                <span className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 36, height: 36, background: mixWithWhite(TEMPLATES.open_house.color, 0.85), color: TEMPLATES.open_house.color }}>
                  <DoorOpen size={18} />
                </span>
                <div className="min-w-0">
                  <h3 className="font-body text-base font-semibold" style={{ color: UI.ink }}>Open House Kit</h3>
                  <p className="font-body text-xs mt-1" style={{ color: UI.inkSoft }}>A printable flyer and sign-in sheet for this listing, with your branding.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOpenHouseKit(true)}
                className="press-fx w-full mt-3 rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-90"
                style={{ minHeight: 44, background: WHITE, color: UI.ink, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}
              >
                <DoorOpen size={16} /> Open House Kit
              </button>
            </div>
          </div>

        <div className="flex items-start gap-3 mt-6 p-4 rounded-xl md:col-start-1" style={{ background: UI.stone, border: `2px solid ${UI.ink}` }}>
          <Lightbulb size={18} color={UI.inkSoft} className="flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Tip: {tip.lead} </span>
            <span className="font-body text-sm" style={{ color: UI.inkSoft }}>{tip.text}</span>
          </div>
        </div>

        <div className="hidden md:block md:col-start-1">
        <div className="mt-8">
          <PrivacyBadge />
        </div>
        </div>
        </div>
      </main>

      {showOpenHouseKit && (
        <Suspense fallback={null}>
          <OpenHouseKit
            {...openHouseKitListing(form)}
            photos={[photo, photo2, photo3]}
            headshot={headshot}
            logo={logo}
            accentColor={brandKit?.accentColor || ""}
            website={brandKit?.website || ""}
            schedule={{ date: form.openHouseDate, start: form.openHouseStart, end: form.openHouseEnd }}
            onClose={closeOpenHouseKit}
          />
        </Suspense>
      )}
    </div>
  );
}
