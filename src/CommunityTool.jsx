import { useState, useRef, useEffect, useCallback } from "react";
import { Download, Facebook, Image as ImageIcon, SlidersHorizontal, Check, ChevronDown } from "lucide-react";
import {
  UI, ACCENT, ERROR, BLACK, WHITE, ASPECTS, ACCENT_PRESETS, ColorSwatchPicker, SCRIPT_FONTS, scriptFontCss,
  DEFAULT_HEADSHOT_URL, DEFAULT_LOGO_URL, DEFAULT_HOUSE_URL,
  mixWithWhite, drawCover, wrapText, roundRect, drawContactBand, drawHeadshotCircle, headshotFrameFromKit,
  useUploadedImage, useAgentAsset, UploadBox, PhotoReposition, TopNav, isMobileDevice,
  Accordion, PrivacyBadge, splitHeadlineLastWord, HeadlineInput, drawHouseBackdrop, useDefaultImage, firstNameOf,
  peekPostHandoff, clearPostHandoff, shareImageToFacebook,
  peekDraftHandoff, clearDraftHandoff, loadPostDrafts, SaveForLaterButton,
  canvasToPngBlob, canvasThumbDataUrl, downloadBlob, canvasBlockedMessage, THUMB_ASPECTS,
  makeFieldUpdater,
} from "./shared.jsx";
import { useAuth, api } from "./auth/AuthContext.jsx";
import { LOCAL_STYLE_LABELS, ellipsizeLines, postTitle, postFileBase, clientTypeLabel } from "./lib/localPost.mjs";
import { IDEA_GROUPS } from "./lib/postIdeas.mjs";
import { LOCAL_STARTERS, STYLE_EXAMPLES, isExampleText, starterFor, withStyleExample } from "./lib/localTemplates.mjs";
import { toDateKey } from "./lib/holidays.mjs";
import { HOLIDAY_BACKGROUNDS, HOLIDAY_GREETINGS, HOLIDAY_PHOTO, OTHER_HOLIDAY, holidayGreeting, holidayPostFor, nextHolidayFields, plannedHolidayPost, withHoliday } from "./lib/holidayGreetings.mjs";
import { drawSteps, drawMyth, drawQA, drawSchedule, drawHoliday } from "./localLayouts.mjs";

function drawStarPath(ctx, cx, cy, r) {
  const spikes = 5;
  const step = Math.PI / spikes;
  let rot = -Math.PI / 2;
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * r, cy + Math.sin(rot) * r);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * (r * 0.42), cy + Math.sin(rot) * (r * 0.42));
    rot += step;
  }
  ctx.closePath();
}

function drawCheckIcon(ctx, cx, cy, r, color) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.max(1.5, r * 0.18);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy + r * 0.05);
  ctx.lineTo(cx - r * 0.12, cy + r * 0.38);
  ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
  ctx.stroke();
}

function drawHouseIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.09);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x + size * 0.08, y + size * 0.5);
  ctx.lineTo(x + size * 0.5, y + size * 0.08);
  ctx.lineTo(x + size * 0.92, y + size * 0.5);
  ctx.stroke();
  ctx.strokeRect(x + size * 0.2, y + size * 0.5, size * 0.6, size * 0.42);
}

// Topics for the card layout — each just changes the headline,
// script word, corner badge, and the placeholder copy in the body field.
const TEMPLATES = {
  spotlight: {
    label: "Local Spotlight",
    word1: "Local",
    script: "Favorite!",
    badge: "Shared with\nlove by\n{agent}",
    subjectLabel: "BUSINESS NAME",
    subjectPlaceholder: "The Kettle & Vine",
    bodyLabel: "WHY YOU LOVE IT",
    bodyPlaceholder: "Best cortado in Warminster, and they remember your order every time!",
  },
  reno_tip: {
    label: "Reno Tip",
    word1: "Reno",
    script: "Tip!",
    badge: "Home Tip\nfrom\n{agent}",
    subjectLabel: "TIP TITLE",
    subjectPlaceholder: "Caulk Your Baseboards",
    bodyLabel: "THE TIP",
    bodyPlaceholder: "A $6 tube of caulk along the baseboards makes a room look freshly renovated in under an hour.",
  },
  paint: {
    label: "Paint Pick",
    word1: "Paint",
    script: "Pick!",
    badge: "Color of the\nSeason from\n{agent}",
    subjectLabel: "COLOR NAME",
    subjectPlaceholder: "Sherwin-Williams ‘Evergreen Fog’",
    bodyLabel: "WHY IT WORKS",
    bodyPlaceholder: "A moody sage that photographs beautifully for listing photos and pairs with almost any trim white.",
  },
  recipe: {
    label: "Recipe",
    word1: "Try This",
    script: "Recipe!",
    badge: "Kitchen\nFavorite from\n{agent}",
    subjectLabel: "RECIPE NAME",
    subjectPlaceholder: "Sheet-Pan Fall Veggies",
    bodyLabel: "THE RECIPE",
    bodyPlaceholder: "Toss squash, carrots, and red onion in olive oil, maple syrup, and thyme. Roast at 425° for 30 minutes.",
  },
  neighborhood: {
    label: "Neighborhood Guide",
    word1: "Neighborhood",
    script: "Guide!",
    badge: "Your Guide\nto the Area\nfrom {agent}",
    subjectLabel: "NEIGHBORHOOD NAME",
    subjectPlaceholder: "Chestnut Hill",
    bodyLabel: "WHAT TO KNOW",
    bodyPlaceholder: "Walkable downtown, top-rated schools, and a farmers market every Saturday from May through October.",
  },
  home_value: {
    label: "Home Value Tip",
    word1: "Value",
    script: "Tip!",
    badge: "Home Value\nTip from\n{agent}",
    subjectLabel: "TIP TITLE",
    subjectPlaceholder: "Skip the Full Kitchen Remodel",
    bodyLabel: "THE TIP",
    bodyPlaceholder: "A full kitchen remodel rarely returns more than 60% at resale — fresh paint and new hardware often does more per dollar.",
  },
  design_trend: {
    label: "Design Trend",
    word1: "Design",
    script: "Trend!",
    badge: "Trending Now\nfrom\n{agent}",
    subjectLabel: "TREND NAME",
    subjectPlaceholder: "Warm Minimalism",
    bodyLabel: "WHY IT'S TRENDING",
    bodyPlaceholder: "Soft neutrals, natural wood tones, and curved furniture — the “cozy but clean” look buyers keep asking for.",
  },
  meet_agent: {
    label: "Meet Your Realtor",
    word1: "Meet Your",
    script: "Realtor!",
    badge: "Nice to\nmeet you!\n{agent}",
    subjectLabel: "YOUR INTRO",
    subjectPlaceholder: "Hi, I'm Your Name",
    bodyLabel: "ABOUT YOU",
    bodyPlaceholder: "Share how you got into real estate, what you love about it and one thing people don't expect.",
  },
  behind_scenes: {
    label: "Behind the Scenes",
    word1: "Behind the",
    script: "Scenes!",
    badge: "A peek inside\nthe job with\n{agent}",
    subjectLabel: "THE MOMENT",
    subjectPlaceholder: "Closing Day",
    bodyLabel: "WHAT'S HAPPENING",
    bodyPlaceholder: "Final walkthrough, a stack of signatures, then the best part: handing over the keys.",
  },
  guess_price: {
    label: "Guess the Price",
    word1: "Guess the",
    script: "Price!",
    badge: "Play along\nwith\n{agent}",
    subjectLabel: "THE HOME",
    subjectPlaceholder: "0 Bed, 0 Bath in Your Town",
    bodyLabel: "HOW TO PLAY",
    bodyPlaceholder: "Drop your best guess in the comments. I'll share the answer tomorrow!",
  },
  anniversary: {
    label: "Home Anniversary",
    word1: "Happy",
    script: "Homeiversary!",
    badge: "Cheers\nfrom\n{agent}",
    subjectLabel: "THE MILESTONE",
    subjectPlaceholder: "0 Years in Their Home",
    bodyLabel: "YOUR MESSAGE",
    bodyPlaceholder: "Congratulate your clients and share a favorite memory from their home search.",
  },
  new_business: {
    label: "New Business",
    word1: "Now",
    script: "Open!",
    badge: "Spotted\nby\n{agent}",
    subjectLabel: "BUSINESS NAME",
    subjectPlaceholder: "Business Name",
    bodyLabel: "WHAT'S NEW",
    bodyPlaceholder: "Say what just opened, where to find it and what you're trying first.",
  },
  park: {
    label: "Parks & Outdoors",
    word1: "Get",
    script: "Outside!",
    badge: "A favorite\nspot from\n{agent}",
    subjectLabel: "PARK OR TRAIL NAME",
    subjectPlaceholder: "Park Name",
    bodyLabel: "WHY YOU LOVE IT",
    bodyPlaceholder: "Share your favorite trail, the best time to go and where to park.",
  },
};

// Visual structures a post can take — independent of TEMPLATES above, which
// only supplies headline copy for the "card" style, picked via the TOPIC
// selector once "Local & Trending" is chosen here.
const STYLES = {
  card: { label: LOCAL_STYLE_LABELS.card, description: "Restaurants, local favorites & more" },
  holiday: { label: LOCAL_STYLE_LABELS.holiday, description: "Christmas, July 4th & more" },
  testimonial: { label: LOCAL_STYLE_LABELS.testimonial, description: "Reviews & client stories" },
  tips: { label: LOCAL_STYLE_LABELS.tips, description: "Title band + list over a photo" },
  stats: { label: LOCAL_STYLE_LABELS.stats, description: "Big number + supporting stats" },
  checklist: { label: LOCAL_STYLE_LABELS.checklist, description: "Headline card + checkmarks" },
  quote: { label: LOCAL_STYLE_LABELS.quote, description: "Big pull-quote + your message" },
  poll: { label: LOCAL_STYLE_LABELS.poll, description: "Two-option compare card" },
  steps: { label: LOCAL_STYLE_LABELS.steps, description: "Numbered how-to under a photo" },
  myth: { label: LOCAL_STYLE_LABELS.myth, description: "Set the record straight" },
  qa: { label: LOCAL_STYLE_LABELS.qa, description: "A question and your answer" },
  schedule: { label: LOCAL_STYLE_LABELS.schedule, description: "Events, weekends or your day" },
};

const LIST_LAYOUTS = { steps: drawSteps, myth: drawMyth, qa: drawQA, schedule: drawSchedule, holiday: drawHoliday };
// Layouts with no place for a photo.
const NO_PHOTO_STYLES = new Set(["poll", "myth", "qa"]);

const DEFAULTS = {
  template: "spotlight",
  style: "card",
  aspect: "square",
  word1: "Local",
  script: "Favorite!",
  badgeText: "Shared with\nlove by\n{agent}",
  subject: "The Kettle & Vine",
  body: "Best cortado in Warminster, and they remember your order every time!",
  listItems: "Turn on the AC\nOffer cold refreshments\nHighlight outdoor spaces",
  bigNumber: "5",
  quote: "Mariella was a joy to work with when I chose to sell my starter home. Her negotiation skills were amazing and we will definitely work with her in the future!",
  clientName: "Mariella Torres",
  clientType: "Buyer",
  useHeadshot: true,
  rating: 5,
  quoteEyebrow: "Design Tip",
  quoteText: "A fresh coat of paint is still the highest-ROI update you can make before listing.",
  pollHeadline: "Which Kitchen Style Do You Love?",
  optionA: "Open Concept",
  optionB: "Defined Rooms",
  holidayBg: HOLIDAY_BACKGROUNDS[0].key,
  ...LOCAL_STARTERS["Understanding closing costs"].fields,
  mythLabel: STYLE_EXAMPLES.myth.mythLabel,
  mythText: STYLE_EXAMPLES.myth.mythText,
  factLabel: STYLE_EXAMPLES.myth.factLabel,
  factText: STYLE_EXAMPLES.myth.factText,
  agentName: "Your Name, Realtor",
  agentPhone: "(555) 123-4567",
  agentEmail: "you@example.com",
  brokerageName: "Your Brokerage",
  brokerageCity: "Your City",
  officePhone: "(555) 987-6543",
  contactBg: "white",
  accentColor: "#0F9D58",
  scriptFont: "Dancing Script",
};

// Text the layouts' shared fields start out with, for telling an untouched
// form from an edited one (see withStyleExample).
const DEFAULT_TEXT = [DEFAULTS, ...Object.values(TEMPLATES).map((t) => ({ subject: t.subjectPlaceholder }))];

// Ready-made templates by planner category. Property marketing is left out:
// those posts are made in the Listings tool.
const STARTER_GROUPS = IDEA_GROUPS
  .map((g) => ({ ...g, ideas: g.ideas.filter(starterFor) }))
  .filter((g) => g.ideas.length > 0);

// The form values a ready-made template sets.
function starterForm(starter, agentName) {
  const topic = starter.template && TEMPLATES[starter.template];
  return {
    style: starter.style,
    ...(topic ? { template: starter.template, word1: topic.word1, script: topic.script, badgeText: topic.badge.replace("{agent}", firstNameOf(agentName)) } : null),
    ...starter.fields,
  };
}

// "Local Spotlight" for a card (its topic), "Market Stats" etc. otherwise.
function postTypeLabel(form) {
  return form.style === "card" ? TEMPLATES[form.template]?.label || STYLES.card.label : STYLES[form.style]?.label || "Local post";
}

export function CommunityTool({ onSwitchTool, onGoHome }) {
  const { user, brandKit, logout } = useAuth();
  // See ListingTool for why a draft handoff takes priority over a plain
  // field handoff when restoring the form on mount.
  const [draftId, setDraftId] = useState(() => {
    const id = peekDraftHandoff();
    if (!id) return null;
    const draft = loadPostDrafts().find((d) => d.id === id && d.tool === "community");
    return draft ? id : null;
  });
  const [form, setForm] = useState(() => {
    const agentName = brandKit?.agentName ?? DEFAULTS.agentName;
    const draftHandoffId = peekDraftHandoff();
    const draft = draftHandoffId ? loadPostDrafts().find((d) => d.id === draftHandoffId && d.tool === "community") : null;
    const handoff = draft ? null : peekPostHandoff("community");
    // A planned post still named after a library idea opens as that idea's
    // ready-made template.
    const isHoliday = handoff?.field === "holiday";
    const starter = handoff && !isHoliday ? starterFor(handoff.value) : null;
    // One in the Holiday category, or named after a holiday, opens as that
    // holiday's greeting.
    const holidayPost = isHoliday ? plannedHolidayPost(handoff.value, handoff.date) : handoff ? holidayPostFor(handoff.value) : null;
    return {
      ...DEFAULTS,
      ...nextHolidayFields(toDateKey(new Date())),
      agentName,
      agentTitle: brandKit?.agentTitle ?? "",
      agentPhone: brandKit?.agentPhone ?? "",
      agentEmail: brandKit?.agentEmail ?? "",
      brokerageName: brandKit?.brokerageName ?? "",
      brokerageCity: brandKit?.brokerageCity ?? "",
      officePhone: brandKit?.officePhone ?? "",
      website: brandKit?.website ?? "",
      licenseNumber: brandKit?.licenseNumber ?? "",
      showLicenseOnPosts: !!brandKit?.showLicenseOnPosts,
      accentColor: brandKit?.accentColor || DEFAULTS.accentColor,
      scriptFont: brandKit?.scriptFont || DEFAULTS.scriptFont,
      badgeText: DEFAULTS.badgeText.replace("{agent}", firstNameOf(agentName)),
      ...(starter ? starterForm(starter, agentName) : holidayPost ? holidayPost : handoff ? { [handoff.field]: handoff.value } : null),
      ...(draft ? draft.form : null),
    };
  });
  const [fontsReady, setFontsReady] = useState(false);
  const canvasRef = useRef(null);
  const photo = useUploadedImage();
  const headshot = useAgentAsset(DEFAULT_HEADSHOT_URL, "Headshot", brandKit?.headshotUrl, headshotFrameFromKit(brandKit));
  const logo = useAgentAsset(DEFAULT_LOGO_URL, "Brokerage logo", brandKit?.logoUrl);
  const houseDefault = useDefaultImage(DEFAULT_HOUSE_URL);

  const update = makeFieldUpdater(setForm);

  // Adding a photo puts it behind the holiday greeting; the other backgrounds
  // stay one tap away. Removing it goes back to the classic background.
  const hasPhoto = !!photo.img;
  useEffect(() => {
    setForm((f) => {
      if (hasPhoto) return { ...f, holidayBg: HOLIDAY_PHOTO };
      return f.holidayBg === HOLIDAY_PHOTO ? { ...f, holidayBg: DEFAULTS.holidayBg } : f;
    });
  }, [hasPhoto]);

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
      // The name and description fields start out holding the current
      // topic's example text. If they're still untouched, swap in the new
      // topic's example too — otherwise a Recipe post kept "The Kettle &
      // Vine" as its recipe name. Anything the agent typed is left alone.
      const prev = TEMPLATES[f.template];
      const untouched = prev && (f.subject === prev.subjectPlaceholder || isExampleText("subject", f.subject))
        && (f.body === prev.bodyPlaceholder || isExampleText("body", f.body));
      return {
        ...f,
        template: key,
        style: "card",
        word1: t.word1,
        script: t.script,
        badgeText: t.badge.replace("{agent}", firstNameOf(f.agentName)),
        ...(untouched ? { subject: t.subjectPlaceholder, body: t.bodyPlaceholder } : null),
      };
    });
  };

  const activeTemplate = TEMPLATES[form.template];

  // Empty-state backdrop for styles that need a full-bleed photo: the real
  // house photo (softly blurred, slightly oversized to hide blur-edge
  // transparency) once it's loaded, or the illustrated placeholder before
  // that / if it fails to load.
  const drawEmptyPhotoBackdrop = (ctx, w, h) => {
    if (houseDefault) {
      ctx.save();
      ctx.filter = `blur(${Math.round(w * 0.012)}px)`;
      drawCover(ctx, houseDefault, -w * 0.03, -h * 0.03, w * 1.06, h * 1.06);
      ctx.restore();
    } else {
      drawHouseBackdrop(ctx, w, h);
    }
  };

  // ---- Tip List: title band + list, over a full-bleed photo ----
  const drawTipsStyle = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.145;

    if (photo.img) {
      ctx.save();
      ctx.filter = `blur(${Math.round(w * 0.012)}px)`;
      drawCover(ctx, photo.img, -w * 0.03, -h * 0.03, w * 1.06, h * 1.06, photo.focus.x, photo.focus.y, photo.zoom);
      ctx.restore();
    } else drawEmptyPhotoBackdrop(ctx, w, h);

    const bandX = w * 0.08, bandW = w * 0.84;
    const bandY = h * 0.1;
    const titleSize = h * 0.034;
    ctx.font = `700 ${titleSize}px "Montserrat", sans-serif`;
    ctx.textAlign = "center";
    const titleLines = wrapText(ctx, (form.subject || "").toUpperCase(), bandW * 0.82);
    const titleLineH = titleSize * 1.5;
    const bandH = titleLineH * titleLines.length + h * 0.05;

    ctx.fillStyle = form.accentColor;
    ctx.fillRect(bandX, bandY, bandW, bandH);
    ctx.fillStyle = WHITE;
    const titleStartY = bandY + (bandH - titleLineH * titleLines.length) / 2 + titleSize * 0.85;
    titleLines.forEach((line, i) => ctx.fillText(line, w / 2, titleStartY + i * titleLineH));

    const cardY = bandY + bandH;
    const items = (form.listItems || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 8);
    const itemSize = h * 0.026;
    const itemGap = h * 0.075;
    const cardPadY = h * 0.045;
    const cardMaxH = h - contactH - h * 0.03 - cardY;
    const cardH = Math.min(cardMaxH, Math.max(h * 0.24, cardPadY * 2 + items.length * itemGap));
    ctx.fillStyle = WHITE;
    ctx.fillRect(bandX, cardY, bandW, cardH);

    ctx.font = `600 ${itemSize}px "Montserrat", sans-serif`;
    ctx.fillStyle = UI.ink;
    let cy = cardY + cardPadY + itemSize * 0.5;
    items.forEach((item) => {
      const lines = wrapText(ctx, item.toUpperCase(), bandW * 0.8);
      lines.forEach((line, li) => ctx.fillText(line, w / 2, cy + li * itemSize * 1.35));
      cy += Math.max(itemGap, lines.length * itemSize * 1.35 + h * 0.02);
    });
    ctx.textAlign = "left";

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // ---- Testimonial: tinted quadrant background, headshot, stars, quote, signature ----
  const drawTestimonialStyle = (ctx, w, h) => {
    const tints = [0.3, 0.5, 0.15, 0.4];
    const qw = w / 2, qh = h / 2;
    [[0, 0], [qw, 0], [0, qh], [qw, qh]].forEach(([x, y], i) => {
      ctx.fillStyle = mixWithWhite(form.accentColor, tints[i]);
      ctx.fillRect(x, y, qw, qh);
    });

    const contactH = Math.min(w, h) * 0.145;
    const cardW = w * 0.74;
    // The card used to be a fixed 54% of the height, which left a big empty
    // block under the signature for any review shorter than the example. Now
    // the layout is measured first — circle, stars, quote, signature — and
    // the card is sized to it (capped at the old height, where long quotes
    // shrink and then truncate as before), then centered in the space above
    // the contact band.
    const maxCardH = h * 0.54;

    // The client's own photo takes priority in the circle (this is their
    // testimonial); the agent headshot is only a fallback. Turning off
    // "Use headshot" skips the circle entirely and gives the quote more room.
    const circleD = w * 0.19;
    const circleRing = w * 0.012;
    const circleImg = photo.img || headshot.img;
    const showCircle = form.useHeadshot !== false && !!circleImg;

    const starR = w * 0.02;
    const starGap = starR * 2.6;
    const rating = Math.max(0, Math.min(5, parseInt(form.rating, 10) || 0));
    // Everything below is laid out as an offset from the card's top edge.
    const starOffset = showCircle ? circleD * 0.62 + h * 0.05 : h * 0.09;
    const quoteOffset = starOffset + h * 0.075;

    const quoteMaxW = cardW * 0.82;
    const sigSize = w * 0.045;
    const sigLineH = sigSize * 1.15;
    const typeSize = w * 0.018;
    const typeLineH = form.clientType ? typeSize * 1.6 : 0;
    const gapBeforeSig = h * 0.035;
    const bottomPad = h * 0.035;
    const availableH = maxCardH - quoteOffset - bottomPad - gapBeforeSig - sigLineH - typeLineH;

    // Long quotes shrink to fit above the signature; if they still don't fit
    // even at the smallest readable size, truncate with an ellipsis instead
    // of pushing the client's name down into the contact band.
    let quoteSize = w * 0.03;
    const minQuoteSize = w * 0.017;
    let quoteLines = [];
    let quoteLineH = quoteSize * 1.42;
    while (true) {
      ctx.font = `italic 500 ${quoteSize}px "Playfair Display", serif`;
      quoteLineH = quoteSize * 1.42;
      quoteLines = wrapText(ctx, `"${form.quote}"`, quoteMaxW);
      if (quoteLines.length * quoteLineH <= availableH || quoteSize <= minQuoteSize) break;
      quoteSize -= w * 0.0015;
    }
    quoteLines = ellipsizeLines(quoteLines, Math.max(1, Math.floor(availableH / quoteLineH)));

    const contentH = quoteOffset + quoteLines.length * quoteLineH + gapBeforeSig + sigLineH + typeLineH + bottomPad;
    const cardH = Math.min(maxCardH, Math.max(contentH, h * 0.3));
    const aboveCard = showCircle ? circleD / 2 + circleRing : 0;
    const regionH = h - contactH;
    const cardY = Math.max(aboveCard + h * 0.04, (regionH - aboveCard - cardH) / 2 + aboveCard);
    const cardX = (w - cardW) / 2;
    // A short review in a card taller than its content (the minimum height)
    // sits in the middle of the card rather than hugging the top.
    const slack = Math.max(0, cardH - contentH) / 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = w * 0.02;
    ctx.fillStyle = WHITE;
    roundRect(ctx, cardX, cardY, cardW, cardH, w * 0.012);
    ctx.fill();
    ctx.restore();

    if (showCircle) {
      const circleCX = w / 2, circleCY = cardY;
      ctx.beginPath();
      ctx.arc(circleCX, circleCY, circleD / 2 + circleRing, 0, Math.PI * 2);
      ctx.fillStyle = WHITE;
      ctx.fill();
      // The framing is the agent's headshot framing; a client photo uses the default.
      drawHeadshotCircle(ctx, circleImg, circleCX, circleCY, circleD, circleImg === headshot.img ? headshot.frame : undefined);
    }

    let starX = w / 2 - (starGap * 4) / 2;
    const starY = cardY + starOffset + slack;
    for (let i = 0; i < 5; i++) {
      drawStarPath(ctx, starX, starY, starR);
      ctx.fillStyle = i < rating ? form.accentColor : mixWithWhite(form.accentColor, 0.75);
      ctx.fill();
      starX += starGap;
    }

    ctx.textAlign = "center";
    const qy = cardY + quoteOffset + slack;
    ctx.font = `italic 500 ${quoteSize}px "Playfair Display", serif`;
    ctx.fillStyle = UI.ink;
    quoteLines.forEach((line, i) => ctx.fillText(line, w / 2, qy + i * quoteLineH));

    const sigY = qy + quoteLines.length * quoteLineH + gapBeforeSig;
    ctx.font = scriptFontCss(form.scriptFont, sigSize);
    ctx.fillStyle = form.accentColor;
    ctx.fillText(form.clientName, w / 2, sigY);

    if (form.clientType) {
      ctx.font = `700 ${typeSize}px "Montserrat", sans-serif`;
      ctx.fillStyle = UI.inkSoft;
      ctx.fillText(clientTypeLabel(form.clientType, form.clientName), w / 2, sigY + typeLineH * 0.72);
    }

    ctx.textAlign = "left";

    // Skip the agent headshot in the contact band when it's already shown
    // in the circle above, so the same photo doesn't appear twice.
    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo, !showCircle);
  };

  // ---- Big Number List: dark-tinted photo, giant numeral, headline, icon list ----
  const drawStatsStyle = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.145;

    if (photo.img) drawCover(ctx, photo.img, 0, 0, w, h, photo.focus.x, photo.focus.y, photo.zoom);
    else drawEmptyPhotoBackdrop(ctx, w, h);
    ctx.fillStyle = "rgba(20,14,10,0.45)";
    ctx.fillRect(0, 0, w, h - contactH);

    // Shrink to fit — a bare digit like "5" never needed this, but a market
    // stat like "$450,000" is several times wider at the same font size and
    // would otherwise run off the canvas.
    const numMaxW = w * 0.55;
    let numSize = h * 0.3;
    ctx.font = `900 ${numSize}px "Playfair Display", serif`;
    let numW = ctx.measureText(form.bigNumber).width;
    if (numW > numMaxW) {
      numSize *= numMaxW / numW;
      ctx.font = `900 ${numSize}px "Playfair Display", serif`;
      numW = ctx.measureText(form.bigNumber).width;
    }
    ctx.fillStyle = WHITE;
    ctx.textAlign = "left";
    const numX = w * 0.07;
    const numY = h * 0.4;
    ctx.fillText(form.bigNumber, numX, numY);

    const headX = numX + numW + w * 0.04;
    const headSize = h * 0.032;
    ctx.font = `700 ${headSize}px "Montserrat", sans-serif`;
    const headLines = wrapText(ctx, (form.subject || "").toUpperCase(), w - headX - w * 0.06);
    const headLineH = headSize * 1.3;
    headLines.forEach((line, i) => ctx.fillText(line, headX, h * 0.16 + i * headLineH));

    const items = (form.listItems || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 7);
    const itemSize = h * 0.021;
    const itemGap = h * 0.05;
    const iconSize = h * 0.026;
    const itemMaxY = h - contactH - h * 0.04;
    let itemY = h * 0.16 + headLines.length * headLineH + h * 0.05;
    items.forEach((item) => {
      if (itemY > itemMaxY) return;
      drawHouseIcon(ctx, headX, itemY - iconSize * 0.75, iconSize, form.accentColor);
      ctx.font = `600 ${itemSize}px "Montserrat", sans-serif`;
      ctx.fillStyle = WHITE;
      const lines = wrapText(ctx, item.toUpperCase(), w - headX - iconSize * 1.4 - w * 0.06);
      lines.forEach((line, li) => ctx.fillText(line, headX + iconSize * 1.4, itemY + li * itemSize * 1.3));
      itemY += Math.max(itemGap, lines.length * itemSize * 1.3 + h * 0.015);
    });

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // ---- Checklist: photo, agent tag top-right, headline card with checkmark list ----
  const drawChecklistStyle = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.145;

    if (photo.img) {
      ctx.save();
      ctx.filter = `blur(${Math.round(w * 0.012)}px)`;
      drawCover(ctx, photo.img, -w * 0.03, -h * 0.03, w * 1.06, h * 1.06, photo.focus.x, photo.focus.y, photo.zoom);
      ctx.restore();
    } else drawEmptyPhotoBackdrop(ctx, w, h);

    const cardW = w * 0.8, cardX = (w - cardW) / 2;
    const cardY = h * 0.26;
    const items = (form.listItems || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6);
    const headSize = h * 0.036;
    ctx.font = `700 ${headSize}px "Playfair Display", serif`;
    ctx.textAlign = "center";
    const headLines = wrapText(ctx, form.subject || "", cardW * 0.85);
    const headLineH = headSize * 1.25;
    const itemSize = h * 0.023;
    const itemGap = h * 0.07;
    const cardPadY = h * 0.045;
    const cardMaxH = h - contactH - h * 0.03 - cardY;
    const cardH = Math.min(cardMaxH, cardPadY * 2 + headLines.length * headLineH + h * 0.03 + items.length * itemGap);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = w * 0.015;
    ctx.fillStyle = WHITE;
    roundRect(ctx, cardX, cardY, cardW, cardH, w * 0.01);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = UI.ink;
    let cy = cardY + cardPadY + headSize * 0.85;
    headLines.forEach((line, i) => ctx.fillText(line, w / 2, cy + i * headLineH));
    cy += headLines.length * headLineH + h * 0.03;

    ctx.textAlign = "left";
    const iconR = h * 0.018;
    const textX = cardX + cardW * 0.12 + iconR * 2;
    items.forEach((item) => {
      drawCheckIcon(ctx, cardX + cardW * 0.12, cy - iconR * 0.3, iconR, form.accentColor);
      ctx.font = `600 ${itemSize}px "Montserrat", sans-serif`;
      ctx.fillStyle = UI.ink;
      const lines = wrapText(ctx, item.toUpperCase(), cardW * 0.7);
      lines.forEach((line, li) => ctx.fillText(line, textX, cy + li * itemSize * 1.3));
      cy += Math.max(itemGap, lines.length * itemSize * 1.3 + h * 0.02);
    });

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // ---- Quote Card: giant pull-quote mark, short message, optional dimmed photo backdrop ----
  const drawQuoteStyle = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.145;

    if (photo.img) {
      ctx.save();
      ctx.filter = `blur(${Math.round(w * 0.014)}px)`;
      drawCover(ctx, photo.img, -w * 0.03, -h * 0.03, w * 1.06, h * 1.06, photo.focus.x, photo.focus.y, photo.zoom);
      ctx.restore();
      ctx.fillStyle = "rgba(20,14,10,0.5)";
      ctx.fillRect(0, 0, w, h - contactH);
    } else {
      ctx.fillStyle = mixWithWhite(form.accentColor, 0.86);
      ctx.fillRect(0, 0, w, h - contactH);
    }

    const isOnPhoto = !!photo.img;
    const inkColor = isOnPhoto ? WHITE : UI.ink;
    const softColor = isOnPhoto ? "rgba(255,255,255,0.75)" : UI.inkSoft;

    const cardW = w * 0.82, cardX = (w - cardW) / 2;
    const markSize = h * 0.16;
    const markY = h * 0.15;
    ctx.font = `900 ${markSize}px Georgia, "Playfair Display", serif`;
    ctx.fillStyle = form.accentColor;
    ctx.fillText("“", cardX - cardW * 0.02, markY);

    let afterMarkY = markY + h * 0.05;
    if (form.quoteEyebrow) {
      const eyebrowSize = h * 0.022;
      ctx.font = `700 ${eyebrowSize}px "Montserrat", sans-serif`;
      ctx.fillStyle = form.accentColor;
      ctx.textAlign = "left";
      const eyebrow = form.quoteEyebrow.toUpperCase();
      ctx.fillText(eyebrow, cardX, afterMarkY, cardW);
      afterMarkY += eyebrowSize * 1.6;
    }

    ctx.textAlign = "left";
    let quoteSize = h * 0.048;
    ctx.font = `700 ${quoteSize}px "Playfair Display", serif`;
    let lines = wrapText(ctx, form.quoteText || "", cardW);
    const maxLines = 5;
    while (lines.length > maxLines && quoteSize > h * 0.026) {
      quoteSize *= 0.92;
      ctx.font = `700 ${quoteSize}px "Playfair Display", serif`;
      lines = wrapText(ctx, form.quoteText || "", cardW);
    }
    lines = ellipsizeLines(lines, maxLines);
    const lineH = quoteSize * 1.32;
    const textStartY = afterMarkY + quoteSize * 0.85;
    ctx.fillStyle = inkColor;
    lines.forEach((line, i) => ctx.fillText(line, cardX, textStartY + i * lineH));

    const ruleY = textStartY + lines.length * lineH + h * 0.035;
    ctx.strokeStyle = form.accentColor;
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.beginPath();
    ctx.moveTo(cardX, ruleY);
    ctx.lineTo(cardX + w * 0.09, ruleY);
    ctx.stroke();

    ctx.font = `600 ${h * 0.02}px "Montserrat", sans-serif`;
    ctx.fillStyle = softColor;
    ctx.fillText(`— ${firstNameOf(form.agentName)}`, cardX, ruleY + h * 0.04);

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // ---- This or That: split two-color card with a VS badge, for a quick engagement poll ----
  const drawPollStyle = (ctx, w, h) => {
    const contactH = Math.min(w, h) * 0.145;

    // Every size below is driven by width, not height: this is a two-column
    // layout, so what actually constrains it is how much text fits across
    // (or beside the badge), not the post's overall height. Sizing off `h`
    // instead would blow the type up on tall aspects like Story and either
    // push the headline off-canvas or run the options into the badge.
    let headSize = w * 0.052;
    ctx.font = `800 ${headSize}px "Montserrat", sans-serif`;
    const wrapHeadline = () => wrapText(ctx, (form.pollHeadline || "").toUpperCase(), w * 0.86);
    let headLines = wrapHeadline();
    while (headLines.length > 2 && headSize > w * 0.03) {
      headSize *= 0.9;
      ctx.font = `800 ${headSize}px "Montserrat", sans-serif`;
      headLines = wrapHeadline();
    }
    headLines = headLines.slice(0, 2);
    const headLineH = headSize * 1.3;
    const headPadY = h * 0.035;
    const headH = form.pollHeadline ? headLines.length * headLineH + headPadY * 2 : h * 0.06;

    ctx.fillStyle = UI.ink;
    ctx.fillRect(0, 0, w, headH);
    if (form.pollHeadline) {
      ctx.textAlign = "center";
      ctx.fillStyle = WHITE;
      const startY = (headH - headLines.length * headLineH) / 2 + headSize * 0.85;
      headLines.forEach((line, i) => ctx.fillText(line, w / 2, startY + i * headLineH));
    }

    const splitY0 = headH, splitH = h - contactH - headH;
    ctx.fillStyle = mixWithWhite(form.accentColor, 0.18);
    ctx.fillRect(0, splitY0, w / 2, splitH);
    ctx.fillStyle = mixWithWhite(form.accentColor, 0.55);
    ctx.fillRect(w / 2, splitY0, w / 2, splitH);

    const badgeR = w * 0.075;
    const badgeCX = w / 2, badgeCY = splitY0 + splitH / 2;
    // Options are centered in their half, so clearing the badge on one side
    // means the same margin on the other.
    const optionMaxW = (w / 4 - badgeR - w * 0.02) * 2;

    let optionSize = w * 0.052;
    ctx.font = `800 ${optionSize}px "Playfair Display", serif`;
    const wrapOption = (text) => wrapText(ctx, (text || "").toUpperCase(), optionMaxW);
    let aLines = wrapOption(form.optionA);
    let bLines = wrapOption(form.optionB);
    // A single long word can't wrap, so it has to shrink clear of the badge.
    const tooWide = () => [...aLines, ...bLines].some((l) => ctx.measureText(l).width > optionMaxW);
    while ((aLines.length > 3 || bLines.length > 3 || tooWide()) && optionSize > w * 0.026) {
      optionSize *= 0.92;
      ctx.font = `800 ${optionSize}px "Playfair Display", serif`;
      aLines = wrapOption(form.optionA);
      bLines = wrapOption(form.optionB);
    }
    const optLineH = optionSize * 1.2;
    ctx.textAlign = "center";
    const drawOption = (lines, cx, color) => {
      const blockH = lines.length * optLineH;
      const startY = badgeCY - blockH / 2 + optionSize * 0.85;
      ctx.fillStyle = color;
      lines.forEach((line, i) => ctx.fillText(line, cx, startY + i * optLineH));
    };
    drawOption(aLines, w * 0.25, WHITE);
    drawOption(bLines, w * 0.75, UI.ink);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = w * 0.015;
    ctx.beginPath();
    ctx.arc(badgeCX, badgeCY, badgeR, 0, Math.PI * 2);
    ctx.fillStyle = form.accentColor;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(badgeCX, badgeCY, badgeR, 0, Math.PI * 2);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.stroke();
    ctx.font = `900 ${badgeR * 0.85}px "Playfair Display", serif`;
    ctx.fillStyle = WHITE;
    ctx.fillText("VS", badgeCX, badgeCY + badgeR * 0.3);
    ctx.textAlign = "left";

    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  // The layouts in localLayouts.mjs, given the area above the contact band.
  const drawPhotoOn = (ctx) => (x, y, pw, ph) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, pw, ph);
    ctx.clip();
    if (photo.img) drawCover(ctx, photo.img, x, y, pw, ph, photo.focus.x, photo.focus.y, photo.zoom);
    else drawEmptyPhotoBackdrop(ctx, pw, ph);
    ctx.restore();
  };
  const drawListLayout = (draw, ctx, w, h, values = form) => {
    const contactH = Math.min(w, h) * 0.145;
    draw(ctx, { w, h: h - contactH, form: values, drawPhoto: drawPhotoOn(ctx), hasPhoto });
    drawContactBand(ctx, w, h - contactH, contactH, form, headshot, logo);
  };

  const drawCardStyle = (ctx, w, h) => {
    const addressH = h * 0.075;
    const contactH = Math.min(w, h) * 0.165;
    const bodyH = h * 0.16;
    const photoH = h - addressH - contactH - bodyH;

    // ---- Photo ----
    // Before a real photo is added, show the real house example (already
    // loaded for the full-bleed styles below) instead of a flat beige box —
    // an empty gray rectangle with placeholder text was the single biggest
    // thing making the preview look unfinished.
    if (photo.img) {
      drawCover(ctx, photo.img, 0, 0, w, photoH, photo.focus.x, photo.focus.y, photo.zoom);
    } else if (houseDefault) {
      drawCover(ctx, houseDefault, 0, 0, w, photoH);
      const labelH = photoH * 0.09;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(0, photoH - labelH, w, labelH);
      ctx.fillStyle = UI.inkSoft;
      ctx.font = `600 ${labelH * 0.42}px "Public Sans", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("Example photo — tap to add yours", w / 2, photoH - labelH / 2 + labelH * 0.15);
      ctx.textAlign = "left";
    } else {
      ctx.fillStyle = "#D8CFC9";
      ctx.fillRect(0, 0, w, photoH);

      // Empty state: a simple camera glyph above the label, drawn with
      // primitives so it matches the icon used in the upload box on the
      // left without pulling an image asset into the canvas render.
      const camSize = w * 0.09;
      const camCX = w / 2, camCY = photoH / 2 - camSize * 0.75;
      ctx.strokeStyle = UI.inkSoft;
      ctx.lineWidth = Math.max(2, camSize * 0.07);
      ctx.lineJoin = "round";
      roundRect(ctx, camCX - camSize / 2, camCY - camSize * 0.32, camSize, camSize * 0.64, camSize * 0.08);
      ctx.stroke();
      ctx.fillStyle = UI.inkSoft;
      ctx.fillRect(camCX - camSize * 0.22, camCY - camSize * 0.32 - camSize * 0.14, camSize * 0.44, camSize * 0.14);
      ctx.beginPath();
      ctx.arc(camCX, camCY, camSize * 0.18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = UI.inkSoft;
      ctx.font = `600 ${w * 0.03}px "Public Sans", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("Upload a photo", w / 2, photoH / 2 + camSize * 0.8);
      ctx.textAlign = "left";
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

    // ---- Corner badge ----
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

    // ---- Subject band (white) — business name / tip title / color name / recipe name ----
    // Overlaps 1px into the photo above and the body band below so a
    // sub-pixel rounding gap between adjacent fillRect calls can't leave a
    // hairline of the photo (or the accent-tinted band underneath) peeking
    // through the white band, which read as a stray line under the text.
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, photoH - 1, w, addressH + 2);
    ctx.fillStyle = BLACK;
    let subjSize = addressH * 0.44;
    const subjText = (form.subject || "").toUpperCase();
    const subjMaxW = w * 0.9;
    ctx.font = `800 ${subjSize}px "Montserrat", sans-serif`;
    const subjWidth = ctx.measureText(subjText).width;
    if (subjWidth > subjMaxW) {
      subjSize *= subjMaxW / subjWidth;
      ctx.font = `800 ${subjSize}px "Montserrat", sans-serif`;
    }
    ctx.fillText(subjText, w * 0.045, photoH + addressH / 2 + subjSize * 0.35);

    // ---- Body copy (the tip / recipe / description) — every wrapped line rendered, not just the first ----
    const bodyY0 = photoH + addressH;
    ctx.fillStyle = mixWithWhite(form.accentColor, 0.9);
    ctx.fillRect(0, bodyY0 - 1, w, bodyH + 2);
    if (form.body) {
      // Shrink a long description to fit four lines before cutting it, and
      // mark a cut with an ellipsis rather than silently dropping the end.
      let bodySize = bodyH * 0.135;
      let bodyLines;
      for (;;) {
        ctx.font = `500 ${bodySize}px "Montserrat", sans-serif`;
        bodyLines = wrapText(ctx, form.body, w * 0.9);
        if (bodyLines.length <= 4 || bodySize <= bodyH * 0.105) break;
        bodySize *= 0.94;
      }
      bodyLines = ellipsizeLines(bodyLines, 4);
      ctx.fillStyle = UI.ink;
      const lineH = bodySize * 1.38;
      const blockH = bodyLines.length * lineH;
      const startY = bodyY0 + (bodyH - blockH) / 2 + bodySize * 0.9;
      bodyLines.forEach((line, i) => ctx.fillText(line, w * 0.06, startY + i * lineH));
    }

    // ---- Contact band (brokerage-required, shared across every template) ----
    const contactY0 = bodyY0 + bodyH;
    drawContactBand(ctx, w, contactY0, contactH, form, headshot, logo);
  };

  const drawToCanvas = (canvas, aspectKey) => {
    const { w, h } = ASPECTS[aspectKey];
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    if (form.style === "tips") drawTipsStyle(ctx, w, h);
    else if (form.style === "testimonial") drawTestimonialStyle(ctx, w, h);
    else if (form.style === "stats") drawStatsStyle(ctx, w, h);
    else if (form.style === "checklist") drawChecklistStyle(ctx, w, h);
    else if (form.style === "quote") drawQuoteStyle(ctx, w, h);
    else if (form.style === "poll") drawPollStyle(ctx, w, h);
    else if (LIST_LAYOUTS[form.style]) drawListLayout(LIST_LAYOUTS[form.style], ctx, w, h);
    else drawCardStyle(ctx, w, h);
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawToCanvas(canvas, form.aspect);
  }, [form, photo.img, photo.focus, photo.zoom, headshot.img, headshot.frame, logo.img, houseDefault]);

  useEffect(() => { if (fontsReady) draw(); }, [draw, fontsReady]);

  // Small live thumbnails for the layout picker — each renders the current
  // content in that style, so picking a layout is a visual choice instead
  // of reading a description.
  const drawStyleThumb = (canvas, styleKey) => {
    if (!canvas) return;
    const { w, h } = ASPECTS.square;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (styleKey === "tips") drawTipsStyle(ctx, w, h);
    else if (styleKey === "testimonial") drawTestimonialStyle(ctx, w, h);
    else if (styleKey === "stats") drawStatsStyle(ctx, w, h);
    else if (styleKey === "checklist") drawChecklistStyle(ctx, w, h);
    else if (styleKey === "quote") drawQuoteStyle(ctx, w, h);
    else if (styleKey === "poll") drawPollStyle(ctx, w, h);
    // Shown with the example it would open with, as selectStyle does.
    else if (LIST_LAYOUTS[styleKey]) drawListLayout(LIST_LAYOUTS[styleKey], ctx, w, h, styleKey === form.style ? form : withStyleExample(form, styleKey, DEFAULT_TEXT));
    else drawCardStyle(ctx, w, h);
    // A real photo is busy/dark at full opacity and, shrunk to thumbnail
    // size, drowns out the very layout differences (band placement,
    // headline position, colors) these cards exist to show off. A light
    // wash mutes the photo without hurting the already-high-contrast
    // text/band elements drawn on top of it.
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(0, 0, w, h);
  };
  const styleThumbRefs = useRef({});
  // The holiday post in each background, for its picker. Drawn small, since
  // the layout scales, and without the contact band.
  const bgThumbRefs = useRef({});
  const drawBgThumb = (canvas, key) => {
    canvas.width = 288; canvas.height = 288;
    const ctx = canvas.getContext("2d");
    drawHoliday(ctx, { w: 288, h: 288, form: { ...form, holidayBg: key }, drawPhoto: drawPhotoOn(ctx), hasPhoto });
  };
  const holidayBackgrounds = hasPhoto ? [{ key: HOLIDAY_PHOTO, label: "Your Photo" }, ...HOLIDAY_BACKGROUNDS] : HOLIDAY_BACKGROUNDS;
  // Small live previews of the other sizes in the social set.
  const setThumbRefs = useRef({});

  const [showCustomize, setShowCustomize] = useState(false);
  const [showSocialSetPreview, setShowSocialSetPreview] = useState(false);

  // On phones, only one step's content is visible at a time so getting from
  // "what are you posting" to "download" doesn't mean scrolling through
  // every section. At the `lg` breakpoint desktop keeps everything visible.
  const [mobileStep, setMobileStep] = useState(1);

  // The layout thumbnails and social-set previews are over a dozen more full-size
  // renders on top of the main preview. Redrawing them all on every
  // keystroke made typing lag, so they wait for a pause in typing and skip
  // any that aren't on screen (a collapsed panel, another mobile step) —
  // mobileStep and showSocialSetPreview are deps so they draw once revealed.
  useEffect(() => {
    if (!fontsReady) return;
    const visible = (el) => el && el.offsetParent !== null;
    const timer = setTimeout(() => {
      Object.keys(STYLES).forEach((key) => {
        if (visible(styleThumbRefs.current[key])) drawStyleThumb(styleThumbRefs.current[key], key);
      });
      Object.entries(bgThumbRefs.current).forEach(([key, el]) => {
        if (visible(el)) drawBgThumb(el, key);
      });
      THUMB_ASPECTS.forEach((key) => {
        if (visible(setThumbRefs.current[key])) drawToCanvas(setThumbRefs.current[key], key);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [form, photo.img, photo.focus, photo.zoom, headshot.img, headshot.frame, logo.img, houseDefault, fontsReady, mobileStep, showSocialSetPreview]);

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

  // On desktop, style and details sit on one continuous page rather than
  // behind separate steps, so picking a style scrolls straight to its
  // details instead of leaving the agent to notice and scroll themselves.
  // Mobile keeps its explicit "Continue to Make It Yours" step as-is.
  const selectStyle = (key) => {
    // Several layouts share the title and list fields, so the first switch to
    // one would show another's leftovers ("The Kettle & Vine" as a market
    // update). While those are untouched, the new layout's own example goes
    // in; once the agent has typed something, it's kept.
    setForm((f) => (f.style === key ? f : { ...withStyleExample(f, key, DEFAULT_TEXT), style: key }));
    scrollToDetails();
  };

  const scrollToDetails = () => {
    const el = sectionRefs.current[2];
    if (el && window.matchMedia("(min-width: 768px)").matches) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Ready-made templates replace what's in the fields, typed or not, so the
  // form from just before is kept to go back to until the next edit.
  const [starterGroup, setStarterGroup] = useState(null);
  const [starterUndo, setStarterUndo] = useState(null);
  const applyStarter = (title) => {
    const next = { ...form, ...starterForm(LOCAL_STARTERS[title], form.agentName) };
    setStarterUndo({ title, before: form, after: next });
    setForm(next);
    scrollToDetails();
  };
  const activeStarter = starterUndo && starterUndo.after === form ? starterUndo : null;
  const openGroup = STARTER_GROUPS.find((g) => g.category === starterGroup);

  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState(false);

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
        category: postTypeLabel(form),
        headline: postTitle(form),
        template: form.style === "card" ? form.template : form.style,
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

    const filename = `${postFileBase(postTitle(form), postTypeLabel(form))}.png`;

    try {
      const blob = await canvasToPngBlob(canvas);
      savePostToHistory(canvas);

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
    const filename = `${postFileBase(postTitle(form), postTypeLabel(form))}.png`;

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
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const downloadMenuRef = useRef(null);
  useEffect(() => {
    if (!showDownloadMenu) return;
    const onPointer = (e) => { if (!downloadMenuRef.current?.contains(e.target)) setShowDownloadMenu(false); };
    const onKey = (e) => { if (e.key === "Escape") setShowDownloadMenu(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [showDownloadMenu]);

  const downloadAllSizes = async () => {
    setDownloadingAll(true);
    setDownloadError("");
    const base = postFileBase(postTitle(form), postTypeLabel(form));
    const offscreen = document.createElement("canvas");

    // A blocked canvas (a cross-origin logo or headshot) throws on export —
    // without this the button stayed stuck on "Preparing…" with no message.
    try {
      for (const aspectKey of Object.keys(ASPECTS)) {
        drawToCanvas(offscreen, aspectKey);
        if (aspectKey === "square") savePostToHistory(offscreen);
        const blob = await canvasToPngBlob(offscreen);
        downloadBlob(blob, `${base}-${aspectKey}.png`);
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch {
      setDownloadError(canvasBlockedMessage("download"));
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <div className="min-h-dvh" style={{ background: UI.page, color: UI.ink }}>
      <TopNav active="community" onSwitch={onSwitchTool} userName={user?.fullName} onLogout={logout} onLogoClick={onGoHome} />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-10">
        {/* PAGE HEADER */}
        <div className={mobileStep === 1 ? "mb-3 sm:mb-6" : "hidden md:block md:mb-6"}>
          <h1 className="font-display font-bold" style={{ color: UI.ink, fontSize: "1.85rem" }}>Create a Local Post</h1>
          <p className="font-body text-sm mt-1 hidden sm:block" style={{ color: UI.inkSoft }}>Stay visible even when you don't have a listing to share.</p>
        </div>

        {/* STEP INDICATOR — connecting lines are flex-1 so the steps spread
            evenly across the full width instead of bunching together at
            the left edge on wide screens. */}
        <div className="flex items-center mb-5 sm:mb-8 md:mb-8" style={{ marginBottom: mobileStep === 1 ? undefined : "0.875rem" }}>
          {[{ n: 1, label: "Choose a Post Idea", color: ACCENT_PRESETS[0] }, { n: 2, label: "Make It Yours", color: ACCENT_PRESETS[1] }, { n: 3, label: "Post It", color: ACCENT_PRESETS[2] }].map((s, i, arr) => (
            <div key={s.n} className={`flex items-center min-w-0 ${i < arr.length - 1 ? "flex-1" : "flex-shrink-0"}`}>
              <button type="button" onClick={() => goToStep(s.n)} className="press-fx flex items-center gap-1.5 sm:gap-2 min-w-0 flex-shrink-0 py-2.5 -my-2.5">
                <span
                  className="flex items-center justify-center rounded-full font-body text-xs font-bold flex-shrink-0"
                  style={{
                    width: 24, height: 24,
                    background: mobileStep >= s.n ? s.color : "transparent",
                    color: mobileStep >= s.n ? WHITE : UI.inkSoft,
                    border: mobileStep >= s.n ? "none" : `1.5px solid ${UI.line}`,
                  }}
                >
                  {s.n}
                </span>
                <span
                  className={`font-body text-xs sm:text-sm font-semibold truncate ${mobileStep === s.n ? "" : "hidden sm:inline"}`}
                  style={{ color: mobileStep >= s.n ? UI.ink : UI.inkSoft }}
                >
                  {s.label}
                </span>
              </button>
              {i < arr.length - 1 && <div className="flex-1 mx-2 sm:mx-3" style={{ height: 1.5, background: UI.line }} />}
            </div>
          ))}
        </div>

        {/* MAIN GRID: controls + preview */}
        <div className="grid md:grid-cols-[2fr_3fr] gap-8 items-start">
          {/* LEFT: CONTROLS */}
          <div className={mobileStep === 3 ? "hidden md:flex md:flex-col md:gap-6 md:col-start-1" : "flex flex-col gap-6 md:col-start-1"}>
          <div className={`${mobileStep === 1 ? "grid gap-6" : "hidden"} md:contents`}>
            <section ref={(el) => { sectionRefs.current[1] = el; }} style={{ scrollMarginTop: "1.5rem" }}>
              <h3 className="font-body text-base font-semibold mb-3" style={{ color: UI.ink }}>What do you want to share?</h3>
              <div className="rounded-2xl p-3 mb-5" style={{ background: UI.card, border: `2px solid ${UI.line}` }}>
                <div className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Start from a ready-made template</div>
                <p className="font-body text-xs mt-0.5 mb-2.5" style={{ color: "#586171" }}>Pick a category, then a post. You can change every word.</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Template categories">
                  {STARTER_GROUPS.map((g) => {
                    const on = g.category === starterGroup;
                    return (
                      <button
                        key={g.category}
                        type="button"
                        onClick={() => setStarterGroup(on ? null : g.category)}
                        aria-expanded={on}
                        className="press-fx px-3 rounded-full font-body text-xs font-semibold transition"
                        style={{ minHeight: 44, background: on ? ACCENT : UI.stone, color: on ? WHITE : UI.ink, border: `1.5px solid ${on ? ACCENT : UI.line}` }}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
                {openGroup && (
                  <div className="rounded-lg overflow-y-auto mt-2.5" style={{ border: `1.5px solid ${UI.line}`, maxHeight: 280 }}>
                    {openGroup.ideas.map((title, i) => {
                      const on = activeStarter?.title === title;
                      return (
                        <button
                          key={title}
                          type="button"
                          onClick={() => applyStarter(title)}
                          aria-pressed={on}
                          className="flex items-center justify-between gap-3 w-full text-left px-3 py-2 font-body text-sm"
                          style={{ minHeight: 44, borderTop: i ? `1px solid ${UI.line}` : "none", color: UI.ink, background: on ? mixWithWhite(ACCENT, 0.92) : UI.card }}
                        >
                          {title}
                          <span className="flex items-center gap-1 text-xs flex-shrink-0" style={{ color: on ? ACCENT : "#586171" }}>
                            {on && <Check size={13} />}
                            {postTypeLabel(LOCAL_STARTERS[title])}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {activeStarter && (
                  <div className="flex items-center justify-between gap-2 mt-1.5" role="status">
                    <span className="font-body text-xs" style={{ color: "#586171" }}>Filled in “{activeStarter.title}”</span>
                    <button type="button" onClick={() => { setForm(activeStarter.before); setStarterUndo(null); }} className="press-fx font-body text-xs font-bold px-1" style={{ color: ACCENT, minHeight: 44 }}>Undo</button>
                  </div>
                )}
              </div>
              <div className="font-body text-sm font-semibold mb-2" style={{ color: UI.ink }}>Or choose a layout</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.entries(STYLES).map(([key, s]) => (
                  <button key={key} type="button" onClick={() => selectStyle(key)} aria-pressed={form.style === key}
                    className="relative text-left rounded-2xl overflow-hidden transition font-body flex flex-col"
                    style={{
                      borderStyle: "solid",
                      borderColor: form.style === key ? ACCENT : UI.line,
                      borderWidth: form.style === key ? 2.5 : 2,
                    }}>
                    {form.style === key && (
                      <span className="absolute flex items-center justify-center rounded-full" style={{ top: 8, right: 8, width: 20, height: 20, background: ACCENT, boxShadow: "0 1px 3px rgba(27,36,48,0.25)", zIndex: 1 }}>
                        <Check size={12} color={WHITE} strokeWidth={3.5} />
                      </span>
                    )}
                    <canvas
                      ref={(el) => { styleThumbRefs.current[key] = el; }}
                      aria-hidden="true"
                      style={{ display: "block", width: "100%", height: "auto", background: "#F1EFE8" }}
                    />
                    <span className="p-3">
                      <span className="font-semibold text-sm block leading-snug" style={{ color: UI.ink }}>{s.label}</span>
                      <span className="block mt-0.5 text-xs leading-snug" style={{ color: "#586171" }}>{s.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <button
              type="button"
              onClick={() => setMobileStep(2)}
              className="press-fx md:hidden w-full rounded-lg font-body font-semibold text-sm transition"
              style={{ background: ACCENT, color: WHITE, minHeight: 44 }}
            >
              Continue to Make It Yours
            </button>
          </div>

            <div className={`${mobileStep === 2 ? "grid gap-6" : "hidden"} md:contents`}>
            <section
              ref={(el) => { sectionRefs.current[2] = el; }}
              className="rounded-2xl p-4 sm:p-5"
              style={{ scrollMarginTop: "1.5rem", background: UI.card, border: `2px solid ${UI.ink}` }}
            >
              <h3 className="font-body text-base font-bold mb-3" style={{ color: UI.ink }}>Add the details</h3>
              <div className="grid gap-3">
                {form.style !== "testimonial" && !NO_PHOTO_STYLES.has(form.style) && (
                  <>
                    <UploadBox label={form.style === "holiday" ? "PHOTO (optional)" : "PHOTO"} icon={ImageIcon} state={photo} hint="Drop or click to add a photo" large required={form.style !== "holiday"} />
                    <PhotoReposition state={photo} aspect={form.aspect} />
                  </>
                )}

                {form.style === "holiday" && (
                  <>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HOLIDAY</span>
                      <select className="input" value={form.holiday} onChange={(e) => { const { value } = e.target; setForm((f) => withHoliday(f, value)); }}>
                        {HOLIDAY_GREETINGS.map((h) => <option key={h.name} value={h.name}>{h.name}</option>)}
                        <option value={OTHER_HOLIDAY}>Other (write your own)</option>
                      </select>
                    </label>
                    {/* min-w-0: a grid item otherwise grows to fit the whole
                        row instead of letting it scroll. */}
                    <div className="min-w-0">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BACKGROUND</span>
                      <div className="flex gap-2.5 overflow-x-auto snap-x pb-2" role="group" aria-label="Background">
                        {holidayBackgrounds.map(({ key, label }) => {
                          const on = form.holidayBg === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setForm((f) => ({ ...f, holidayBg: key }))}
                              aria-pressed={on}
                              className="snap-start flex-shrink-0 rounded-xl overflow-hidden font-body text-xs font-semibold"
                              style={{ width: 112, border: `2.5px solid ${on ? ACCENT : UI.line}`, background: UI.card, color: on ? ACCENT : UI.ink }}
                            >
                              <canvas ref={(el) => { bgThumbRefs.current[key] = el; }} aria-hidden="true" style={{ display: "block", width: "100%", aspectRatio: "1 / 1", background: UI.stone }} />
                              <span className="flex items-center justify-center gap-1 py-2">{on && <Check size={12} strokeWidth={3} />}{label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Swipe for more. These use your accent color, which you can change under Customize More.</span>
                    </div>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>GREETING</span>
                      <input className="input" maxLength={40} value={form.holidayGreeting} onChange={update("holidayGreeting")} placeholder="Happy Holidays" />
                    </label>
                    {holidayGreeting(form.holiday).greetings.length > 1 && (
                      <div className="flex flex-wrap gap-2" role="group" aria-label="Suggested greetings">
                        {holidayGreeting(form.holiday).greetings.map((g) => {
                          const on = form.holidayGreeting === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setForm((f) => ({ ...f, holidayGreeting: g }))}
                              aria-pressed={on}
                              className="press-fx px-3 rounded-full font-body text-xs font-semibold transition"
                              style={{ minHeight: 44, background: on ? ACCENT : UI.stone, color: on ? WHITE : UI.ink, border: `1.5px solid ${on ? ACCENT : UI.line}` }}
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>YOUR MESSAGE (optional)</span>
                      <textarea className="input" rows={3} maxLength={120} value={form.holidayMessage} onChange={update("holidayMessage")} placeholder="Wishing you a warm and happy season from my home to yours." />
                    </label>
                  </>
                )}

                {/* A div, not a <label>: a label with no control of its own
                    forwards clicks to its first button, so tapping the word
                    "TOPIC" reset the topic to Local Spotlight. */}
                {form.style === "card" && (
                  <div className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>TOPIC</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Topic">
                      {Object.entries(TEMPLATES).map(([key, t]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyTemplate(key)}
                          aria-pressed={form.template === key}
                          className="press-fx px-3 rounded-full font-body text-xs font-semibold transition"
                          style={{
                            minHeight: 44,
                            background: form.template === key ? ACCENT : UI.stone,
                            color: form.template === key ? WHITE : UI.ink,
                            border: `1.5px solid ${form.template === key ? ACCENT : UI.line}`,
                          }}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {form.style === "card" && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HEADLINE</span>
                    <HeadlineInput value={`${form.word1} ${form.script}`.trim()}
                      split={splitHeadlineLastWord}
                      onSplit={({ lead, emphasis }) => setForm((f) => ({ ...f, word1: lead, script: emphasis }))}
                      placeholder="Local Favorite!" />
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <span className="font-body text-xs" style={{ color: UI.inkSoft }}>The last word gets your accent color &amp; font:</span>
                      <span className="font-body text-sm font-bold flex-shrink-0" style={{ color: UI.ink }}>
                        {form.word1}{" "}
                        <span style={{ color: form.accentColor, fontFamily: `"${form.scriptFont}", cursive` }}>{form.script}</span>
                      </span>
                    </div>
                  </label>
                )}

                {form.style === "card" && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>{activeTemplate.subjectLabel}</span>
                    <input className="input" value={form.subject} onChange={update("subject")} placeholder={activeTemplate.subjectPlaceholder} />
                  </label>
                )}

                {form.style === "card" && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>{activeTemplate.bodyLabel}</span>
                    <textarea className="input" rows={3} maxLength={200} value={form.body} onChange={update("body")} placeholder={activeTemplate.bodyPlaceholder} />
                    <span className="font-body text-sm font-semibold block mt-1" style={{ color: form.body.length > 120 ? ERROR : "#586171" }}>
                      {form.body.length}/120 characters{form.body.length > 120 ? " — past this the text shrinks, then gets cut off" : ""}
                    </span>
                  </label>
                )}

                {["tips", "stats", "checklist", "steps", "schedule", "myth"].includes(form.style) && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>
                      {form.style === "tips" ? "TITLE" : "HEADLINE"}
                    </span>
                    <input
                      className="input"
                      value={form.subject}
                      onChange={update("subject")}
                      placeholder={STYLE_EXAMPLES[form.style]?.subject || "Summer Open House Tips"}
                    />
                  </label>
                )}

                {form.style === "stats" && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BIG NUMBER</span>
                    <input className="input" value={form.bigNumber} onChange={update("bigNumber")} placeholder="$450,000" />
                    <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Your headline stat — median sale price, days on market, homes sold…</span>
                  </label>
                )}

                {["tips", "stats", "checklist", "steps", "schedule"].includes(form.style) && (
                  <label className="block">
                    <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>
                      {form.style === "steps" ? "STEPS (one per line, up to 5)" : form.style === "schedule" ? "SCHEDULE (one per line, up to 6)" : "LIST ITEMS (one per line)"}
                    </span>
                    <textarea
                      className="input"
                      rows={4}
                      value={form.listItems}
                      onChange={update("listItems")}
                      placeholder={STYLE_EXAMPLES[form.style]?.listItems || DEFAULTS.listItems}
                    />
                    {form.style === "schedule" && (
                      <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Put a dash after the day or time, like “Sat 10 AM - Farmers market”.</span>
                    )}
                  </label>
                )}

                {form.style === "myth" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>TOP LABEL</span>
                        <input className="input" maxLength={24} value={form.mythLabel} onChange={update("mythLabel")} placeholder="Myth" />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BOTTOM LABEL</span>
                        <input className="input" maxLength={24} value={form.factLabel} onChange={update("factLabel")} placeholder="Fact" />
                      </label>
                    </div>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>TOP TEXT</span>
                      <textarea className="input" rows={2} maxLength={160} value={form.mythText} onChange={update("mythText")} placeholder="You need 20% down to buy a home." />
                    </label>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BOTTOM TEXT</span>
                      <textarea className="input" rows={3} maxLength={200} value={form.factText} onChange={update("factText")} placeholder="Many loan programs accept less. A lender can tell you what you qualify for." />
                    </label>
                  </>
                )}

                {form.style === "qa" && (
                  <>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>QUESTION</span>
                      <textarea className="input" rows={2} maxLength={140} value={form.question} onChange={update("question")} placeholder="What are closing costs?" />
                    </label>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>YOUR ANSWER</span>
                      <textarea className="input" rows={4} maxLength={320} value={form.answer} onChange={update("answer")} placeholder="Answer it the way you would for a client." />
                    </label>
                  </>
                )}

                {form.style === "quote" && (
                  <>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>EYEBROW LABEL (optional)</span>
                      <input className="input" value={form.quoteEyebrow} onChange={update("quoteEyebrow")} placeholder="Design Tip" />
                    </label>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>YOUR MESSAGE</span>
                      <textarea className="input" rows={4} value={form.quoteText} onChange={update("quoteText")} placeholder="A fresh coat of paint is still the highest-ROI update you can make before listing." />
                      <span className="font-body text-sm font-semibold block mt-1" style={{ color: form.quoteText.length > 140 ? "#C0392B" : "#586171" }}>
                        {form.quoteText.length}/140 characters{form.quoteText.length > 140 ? " — may get cut off" : ""}
                      </span>
                    </label>
                  </>
                )}

                {form.style === "poll" && (
                  <>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>HEADLINE</span>
                      <input className="input" value={form.pollHeadline} onChange={update("pollHeadline")} placeholder="Which Kitchen Style Do You Love?" />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>OPTION A</span>
                        <input className="input" value={form.optionA} onChange={update("optionA")} placeholder="Open Concept" />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>OPTION B</span>
                        <input className="input" value={form.optionB} onChange={update("optionB")} placeholder="Defined Rooms" />
                      </label>
                    </div>
                  </>
                )}

                {form.style === "testimonial" && (
                  <>
                    <label className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PASTE YOUR CLIENT'S REVIEW</span>
                      <textarea className="input" rows={4} value={form.quote} onChange={update("quote")} placeholder="Mariella was a joy to work with..." />
                      <span className="font-body text-sm font-semibold block mt-1" style={{ color: form.quote.length > 200 ? "#C0392B" : "#586171" }}>
                        {form.quote.length}/200 characters{form.quote.length > 200 ? " — may get cut off" : ""}
                      </span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>CLIENT NAME</span>
                        <input className="input" value={form.clientName} onChange={update("clientName")} placeholder="Mariella Torres" />
                      </label>
                      <label className="block">
                        <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BUYER OR SELLER</span>
                        <select className="input" value={form.clientType} onChange={update("clientType")}>
                          <option value="Buyer">Buyer</option>
                          <option value="Seller">Seller</option>
                        </select>
                      </label>
                    </div>
                    <UploadBox label="CLIENT / PROPERTY PHOTO (optional)" icon={ImageIcon} state={photo} hint="Drop or click to add a photo" />
                    <PhotoReposition state={photo} aspect={form.aspect} />
                    <label className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer focus-within:ring-2 focus-within:ring-blue-600" style={{ borderColor: UI.line }}>
                      <input type="checkbox" checked={form.useHeadshot} onChange={(e) => setForm((f) => ({ ...f, useHeadshot: e.target.checked }))} className="sr-only" />
                      <span className="flex-1 font-body text-xs font-semibold" style={{ color: UI.ink }}>
                        Show a photo in the circle
                        <span className="block font-normal mt-0.5" style={{ color: UI.inkSoft }}>Uses the photo above, or your headshot if none is added.</span>
                      </span>
                      <span className="flex-shrink-0 rounded-full transition" style={{ width: 34, height: 20, background: form.useHeadshot ? ACCENT : UI.line, position: "relative" }}>
                        <span className="absolute rounded-full transition" style={{ width: 14, height: 14, top: 3, left: form.useHeadshot ? 17 : 3, background: WHITE }} />
                      </span>
                    </label>
                    <div className="block">
                      <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>RATING</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button key={n} type="button" onClick={() => setForm((f) => ({ ...f, rating: n }))}
                            aria-label={`${n} star${n === 1 ? "" : "s"}`}
                            aria-pressed={n <= form.rating}
                            className="press-fx flex items-center justify-center"
                            style={{ color: n <= form.rating ? form.accentColor : UI.line, fontSize: "1.4rem", lineHeight: 1, minWidth: 40, minHeight: 44 }}>
                            ★
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>

            <button
              type="button"
              onClick={() => setShowCustomize((s) => !s)}
              className="flex items-center justify-center gap-2 py-2.5 rounded-lg border font-body text-sm font-semibold transition"
              style={{ borderColor: UI.line, color: UI.ink }}
            >
              <SlidersHorizontal size={15} />
              {showCustomize ? "Hide customize options" : "Customize More"}
            </button>

            {showCustomize && (
              <div className="grid gap-5">
                <Accordion title="Customize design" subtitle="Accent color, personal note, size, contact band" defaultOpen>
            <div className="md:col-span-2">
              <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ACCENT COLOR</span>
              <ColorSwatchPicker value={form.accentColor} onChange={(v) => setForm((f) => ({ ...f, accentColor: v }))} size="1.75rem" />
            </div>

            {["card", "testimonial", "holiday"].includes(form.style) && (
              <div className="md:col-span-2">
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>ACCENT FONT</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SCRIPT_FONTS.map((f) => (
                    <button key={f.name} onClick={() => setForm((prev) => ({ ...prev, scriptFont: f.name }))}
                      className="text-left p-2.5 rounded border transition"
                      style={{ borderColor: form.scriptFont === f.name ? ACCENT : UI.line, background: form.scriptFont === f.name ? UI.card : "transparent" }}>
                      <span style={{ fontFamily: `"${f.name}", ${f.fallback}`, fontWeight: f.weight, fontSize: "1.15rem", color: UI.ink, lineHeight: 1.2, display: "block" }}>
                        {f.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {form.style === "card" && (
              <label className="block md:col-span-2">
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PERSONAL NOTE</span>
                <textarea className="input" rows={3} value={form.badgeText} onChange={update("badgeText")} />
              </label>
            )}

            <div className="md:col-span-2">
              <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>SIZE (for single-image download)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(ASPECTS).map(([key, a]) => (
                  <button key={key} onClick={() => setForm((f) => ({ ...f, aspect: key }))}
                    className="p-2 rounded border font-body text-xs font-semibold transition whitespace-nowrap"
                    style={{ borderColor: form.aspect === key ? ACCENT : UI.line, background: form.aspect === key ? UI.card : "transparent" }}>
                    {a.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {form.style === "card" && (
              <div>
                <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>CONTACT BAND</span>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setForm((f) => ({ ...f, contactBg: "black" }))}
                    className="p-2 rounded border font-body text-xs font-semibold transition"
                    style={{ borderColor: form.contactBg === "black" ? ACCENT : UI.line, background: form.contactBg === "black" ? UI.card : "transparent" }}>
                    Black background
                  </button>
                  <button onClick={() => setForm((f) => ({ ...f, contactBg: "white" }))}
                    className="p-2 rounded border font-body text-xs font-semibold transition"
                    style={{ borderColor: form.contactBg === "white" ? ACCENT : UI.line, background: form.contactBg === "white" ? UI.card : "transparent" }}>
                    White background
                  </button>
                </div>
              </div>
            )}
                </Accordion>
              </div>
            )}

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
              <button type="button" onClick={() => setMobileStep(1)}
                className="press-fx px-4 rounded-lg border font-body font-semibold text-sm transition"
                style={{ borderColor: UI.line, color: UI.ink, minHeight: 44 }}>
                Back
              </button>
              <button type="button" onClick={() => setMobileStep(3)}
                className="press-fx flex-1 rounded-lg font-body font-semibold text-sm transition"
                style={{ background: ACCENT, color: WHITE, minHeight: 44 }}>
                Continue to Preview &amp; Download
              </button>
            </div>
          </div>
          </div>

          {/* RIGHT: PREVIEW */}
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
              <button type="button" onClick={() => setMobileStep(2)}
                className="press-fx md:hidden flex items-center gap-1.5 font-body text-sm font-semibold mb-2 -ml-2 px-2"
                style={{ color: UI.inkSoft, minHeight: 44 }}>
                ← Back to Make It Yours
              </button>
            )}
            <div className="md:flex-1">
            <div className="md:sticky" style={{ top: "calc(82px + 1.5rem)" }}>
            <div className="rounded-2xl p-2.5 sm:p-6" style={{ background: UI.card, border: `2.5px solid ${UI.ink}` }}>
              <div className="flex items-center justify-between mb-2.5 sm:mb-4 flex-wrap gap-2">
                <span className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Preview</span>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <span className="font-mono text-xs font-semibold" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>PREVIEW AS:</span>
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 rounded-xl" style={{ background: UI.stone }}>
                  {Object.entries(ASPECTS).map(([key, a]) => (
                    <button key={key} onClick={() => setForm((f) => ({ ...f, aspect: key }))}
                      className="press-fx px-3 rounded-lg font-body text-xs font-semibold transition text-center whitespace-nowrap"
                      style={{
                        minHeight: 44,
                        background: form.aspect === key ? ACCENT : "transparent",
                        color: form.aspect === key ? WHITE : UI.inkSoft,
                        boxShadow: form.aspect === key ? "0 1px 3px rgba(27,36,48,0.25)" : "none",
                      }}>
                      {a.shortLabel}
                    </button>
                  ))}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border flex items-center justify-center p-2 sm:p-4" style={{ background: UI.stone, borderColor: UI.line }}>
                <canvas
                  ref={canvasRef}
                  aria-label="Preview of your post graphic"
                  className="w-full max-w-[480px] md:w-auto md:max-w-[min(100%,480px)] md:max-h-[max(240px,calc(100dvh-500px))]"
                  style={{
                    display: "block",
                    height: "auto",
                    borderRadius: "4px",
                    boxShadow: "0 20px 40px rgba(27,36,48,0.22)",
                  }}
                />
              </div>
            </div>

            {/* CONSOLIDATED DOWNLOAD CARD — everything needed to finish and post lives here, next to the preview it belongs with */}
            <div className="rounded-2xl p-3.5 sm:p-6 mt-3 sm:mt-4" style={{ background: UI.card, border: `2.5px solid ${UI.ink}` }}>
              <div className="grid gap-2">
                <button
                  onClick={shareToFacebook}
                  disabled={sharingFacebook}
                  className="press-fx w-full py-3.5 rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-60"
                  style={{ background: "#1877F2", color: WHITE, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}`, minHeight: 44 }}
                >
                  <Facebook size={16} /> {sharingFacebook ? "Preparing…" : "Share to Facebook"}
                </button>

                <div className="flex items-center gap-1 justify-center">
                  <button
                    onClick={downloadImage}
                    disabled={downloading}
                    className="press-fx font-body text-xs font-semibold underline underline-offset-2 flex items-center justify-center gap-1.5 px-2 transition disabled:opacity-60"
                    style={{ color: UI.inkSoft, minHeight: 44 }}
                  >
                    <Download size={13} /> {downloading ? "Preparing…" : `Download image (${ASPECTS[form.aspect].label})`}
                  </button>

                  <div className="relative" ref={downloadMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowDownloadMenu((s) => !s)}
                      aria-expanded={showDownloadMenu}
                      className="press-fx font-body text-xs font-semibold flex items-center justify-center gap-1 px-2 transition"
                      style={{ color: UI.inkSoft, minHeight: 44 }}
                    >
                      More sizes <ChevronDown size={13} style={{ transform: showDownloadMenu ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
                    </button>
                    {showDownloadMenu && (
                      <div
                        className="absolute right-0 mt-2 rounded-lg border overflow-hidden z-10"
                        style={{ background: UI.card, borderColor: UI.line, boxShadow: "0 8px 24px rgba(27,36,48,0.18)", minWidth: 190 }}
                      >
                        <button
                          onClick={() => { setShowDownloadMenu(false); downloadAllSizes(); }}
                          disabled={downloadingAll}
                          className="press-fx w-full text-left px-3.5 py-2.5 font-body text-xs font-semibold flex items-center gap-2 transition disabled:opacity-60"
                          style={{ color: UI.ink, minHeight: 44 }}
                        >
                          <Download size={13} /> {downloadingAll ? "Preparing…" : "Download all sizes"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-center mt-1">
                  <SaveForLaterButton
                    tool="community"
                    label={postTitle(form)}
                    typeLabel={postTypeLabel(form)}
                    form={form}
                    draftId={draftId}
                    setDraftId={setDraftId}
                  />
                </div>
              </div>

              {downloadError && (
                <p className="font-body text-xs mt-3" style={{ color: ERROR }}>{downloadError}</p>
              )}
            </div>
            </div>
            </div>

            <div className="mt-4">
              <PrivacyBadge />
            </div>

            <div className={mobileStep === 3 ? "mt-4 rounded-2xl border" : "hidden md:block mt-4 rounded-2xl border"} style={{ background: UI.card, borderColor: UI.line }}>
              <button
                type="button"
                onClick={() => setShowSocialSetPreview((s) => !s)}
                className="w-full flex items-center justify-between gap-3 p-4 text-left"
              >
                <span className="font-body text-xs font-semibold" style={{ color: UI.inkSoft }}>Download your complete social set</span>
                <ChevronDown size={16} style={{ color: UI.inkSoft, transform: showSocialSetPreview ? "rotate(180deg)" : "none", transition: "transform 0.15s", flexShrink: 0 }} />
              </button>
              {/* Canvases stay mounted (just hidden); the thumbnail effect
                  skips them while hidden and draws them when this opens. */}
              <div className={showSocialSetPreview ? "px-4 pb-4 grid grid-cols-3 gap-2" : "hidden"}>
                {THUMB_ASPECTS.map((key) => (
                  <div key={key}>
                    <div className="rounded-lg border overflow-hidden flex items-center justify-center p-1.5" style={{ background: UI.stone, borderColor: UI.line }}>
                      <canvas
                        ref={(el) => { setThumbRefs.current[key] = el; }}
                        aria-hidden="true"
                        style={{ display: "block", width: "100%", height: "auto", borderRadius: "3px" }}
                      />
                    </div>
                    <p className="font-body text-xs font-semibold mt-1.5" style={{ color: UI.ink }}>{ASPECTS[key].label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
