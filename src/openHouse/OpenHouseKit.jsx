import { useEffect, useMemo, useRef, useState } from "react";
import { X, Download, ImagePlus, AlertTriangle, Loader2 } from "lucide-react";
import { UI, ACCENT, WHITE, ERROR, mixWithWhite, downloadBlob, isMobileDevice, loadPostDrafts, loadCaptionWorkingCopy } from "../shared.jsx";
import { api, useAuth } from "../auth/AuthContext.jsx";
import { seedFromText } from "../lib/description.mjs";
import { buildDescription, buildFacebookPost } from "../lib/descriptionCopy.mjs";
import {
  DESCRIPTION_WORD_LIMIT, SIGN_IN_PRIVACY_NOTE, countWords, defaultDescription, defaultFooter,
  statsLine, formatOpenHouseDate, formatTimeRange, kitAccent, fileSlug,
  FLYER_TEMPLATES, DEFAULT_FLYER_TEMPLATE, displayWebsite, cleanPostText, LISTING_HEADLINES,
} from "../lib/openHouse.mjs";
import { layoutFlyer, layoutFlyerModern, layoutSignIn, layoutBrochure, BROCHURE_MAX_PHOTOS } from "../lib/openHouseLayout.mjs";
import { AVOID, scanFairHousing } from "../lib/fairHousing.mjs";
import { layoutTrifold, TRIFOLD_MAX_PHOTOS, TRI_W, TRI_H } from "../lib/trifoldLayout.mjs";
import { loadMetrics, isReadable, makeImageCache, drawToCanvas, buildPdf, makeQr } from "./render.js";

// Listing Kit: a branded listing flyer, a two-page brochure, and an open
// house flyer with its sign-in sheet, built from what's already in the
// Listing tool plus the write-up the agent posted elsewhere. All are made
// entirely in the browser. Nothing here is saved, and the sign-in sheet is
// paper only: the app never sees visitor details.
//
// Loaded with React.lazy from ListingTool, so this file, render.js and
// pdf-lib download only when an agent opens the kit.

// Flyers take a hero plus up to four smaller photos; the brochure has room
// for more (BROCHURE_MAX_PHOTOS).
const FLYER_MAX_PHOTOS = 5;

const PIECES = [
  { key: "flyer", label: "Listing flyer" },
  { key: "brochure", label: "Brochure" },
  { key: "openHouse", label: "Open house" },
];

// Captions from the description tool, newest work first: the one in progress
// on this device, then saved drafts. Rebuilt the same way the tool builds
// them, so the wording matches what the agent saw there.
function savedWriteUps(userId) {
  const working = loadCaptionWorkingCopy(userId);
  const sources = [
    working && { id: "working", form: working.form, variantOffset: working.variantOffset },
    ...loadPostDrafts()
      .filter((d) => d.tool === "description" && d.id !== working?.draftId)
      .map((d) => ({ id: d.id, form: d.form, variantOffset: d.form?.variantOffset })),
  ].filter((x) => x && x.form?.address);
  return sources.map(({ id, form, variantOffset }) => {
    const build = form.format === "facebook" ? buildFacebookPost : buildDescription;
    const text = build(form, seedFromText(form.address) + (Number(variantOffset) || 0));
    return { id, text, label: `${form.address} (${form.format === "facebook" ? "Facebook" : "MLS / Zillow"})` };
  }).filter((x) => x.text);
}

const label = "font-mono text-xs block mb-1.5";
const labelStyle = { color: UI.inkSoft, letterSpacing: "0.04em" };

function readImageFile(file) {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith("image/")) return resolve(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/**
 * @param listing   listing + agent fields, with the Listing tool's example
 *                  values already blanked out (see ListingTool)
 * @param photos    the Listing tool's photo states (useUploadedImage)
 * @param headshot  useAgentAsset state; only a "custom" (uploaded) one prints
 * @param logo      useAgentAsset state; same
 * @param accentColor the brand kit color, or "" for the neutral theme
 * @param website   the brand kit website, printed by the modern template
 * @param schedule  { date, start, end } entered on the Listing tool's Open
 *                  House post type; only the starting values here
 * @param missing   labels of listing fields still on example values
 * @param initialPiece which of PIECES opens first
 * @param initialHeadline which of LISTING_HEADLINES the listing pieces lead with
 */
export default function OpenHouseKit({ listing, photos, headshot, logo, accentColor, website = "", schedule = {}, missing = [], initialPiece = "flyer", initialHeadline = LISTING_HEADLINES[0], onClose }) {
  const { user } = useAuth();
  const [date, setDate] = useState(schedule.date || "");
  const [start, setStart] = useState(schedule.start || "");
  const [end, setEnd] = useState(schedule.end || "");
  // Most Listing tool layouts don't ask for square footage, so it's
  // editable here, starting from whatever the tool has.
  const [sqft, setSqft] = useState(listing.sqft || "");
  const [piece, setPiece] = useState(initialPiece);
  const [headline, setHeadline] = useState(initialHeadline);
  const [fold, setFold] = useState("trifold");
  // Each piece keeps its own write-up: the brochure has room for the whole
  // post, the flyers for about 60 words.
  const [descriptions, setDescriptions] = useState(() => {
    const listingCopy = defaultDescription(listing, { openHouse: false });
    return { flyer: listingCopy, brochure: listingCopy, openHouse: defaultDescription(listing) };
  });
  const description = descriptions[piece];
  const setDescription = (value) => setDescriptions((cur) => ({ ...cur, [piece]: value }));
  const [writeUps] = useState(() => savedWriteUps(user?.id));
  const [footer, setFooter] = useState(() => defaultFooter(listing));
  const [extraPhotos, setExtraPhotos] = useState([]);
  const [template, setTemplate] = useState(DEFAULT_FLYER_TEMPLATE);
  const [showSignIn, setShowSignIn] = useState(false);
  const [metrics, setMetrics] = useState(null);
  const [qr, setQr] = useState(null);
  const [qrState, setQrState] = useState("loading"); // loading | ready | none
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [previewWidth, setPreviewWidth] = useState(0);
  const previewBoxRef = useRef(null);
  const canvasRefs = useRef([]);
  const closeRef = useRef(null);
  const getPrepared = useMemo(() => makeImageCache(), []);

  useEffect(() => {
    let cancelled = false;
    loadMetrics().then((m) => { if (!cancelled) setMetrics(m); }).catch(() => {
      if (!cancelled) setError("Couldn't load the PDF tools. Check your connection and try again.");
    });
    return () => { cancelled = true; };
  }, []);

  // The QR code points at the agent's public bio page, so it only goes on
  // the flyer once they've picked a handle for it.
  useEffect(() => {
    let cancelled = false;
    api("/api/bio")
      .then(async (data) => {
        const handle = data?.profile?.handle;
        if (!handle) { if (!cancelled) setQrState("none"); return; }
        const matrix = await makeQr(`${window.location.origin}/u/${handle}`);
        if (!cancelled) { setQr(matrix); setQrState("ready"); }
      })
      .catch(() => { if (!cancelled) setQrState("none"); });
    return () => { cancelled = true; };
  }, []);

  // Sheet behavior: Escape closes, the page behind doesn't scroll, and focus
  // starts on the close button so keyboard users land inside the dialog.
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setPreviewWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Photos that can actually be printed, in order: the Listing tool's, then
  // any added here. One that can't be read back (see isReadable) is skipped.
  const trifold = piece === "brochure" && fold === "trifold";
  const maxPhotos = trifold ? TRIFOLD_MAX_PHOTOS : piece === "brochure" ? BROCHURE_MAX_PHOTOS : FLYER_MAX_PHOTOS;
  const printablePhotos = useMemo(
    () => [...photos.filter((p) => p?.img), ...extraPhotos].filter((p) => isReadable(p.img)).slice(0, maxPhotos),
    [photos, extraPhotos, maxPhotos],
  );
  const headshotOk = headshot?.source === "custom" && isReadable(headshot.img);
  const logoOk = logo?.source === "custom" && isReadable(logo.img);
  const brandImageSkipped = (headshot?.source === "custom" && !headshotOk) || (logo?.source === "custom" && !logoOk);

  const images = useMemo(() => {
    const map = {};
    printablePhotos.forEach((p, i) => { map[i === 0 ? "hero" : `thumb${i - 1}`] = p; });
    if (headshotOk) map.headshot = { img: headshot.img };
    if (logoOk) map.logo = { img: logo.img };
    return map;
  }, [printablePhotos, headshotOk, logoOk, headshot?.img, logo?.img]);

  const dateLine = formatOpenHouseDate(date);
  const timeLine = formatTimeRange(start, end);
  const accent = kitAccent(accentColor);

  // The pages of the chosen piece, plus the sign-in sheet for an open house.
  const built = useMemo(() => {
    if (!metrics) return null;
    const s = metrics.sanitize;
    const phone = listing.agentPhone || listing.officePhone;
    const isOpenHouse = piece === "openHouse";
    // Line breaks survive for the brochure; sanitize() would flatten them.
    const copy = cleanPostText(description).split("\n").map(s);
    const data = {
      accent,
      website: s(displayWebsite(website)),
      price: s(listing.price),
      address: s(listing.address),
      stats: s(statsLine({ ...listing, sqft })),
      title: isOpenHouse ? "OPEN HOUSE" : headline.toUpperCase(),
      dateLine: isOpenHouse ? dateLine : "",
      timeLine: isOpenHouse ? timeLine : "",
      description: copy.join(piece === "brochure" ? "\n" : " ").trim(),
      footer: s(footer),
      agent: { name: s(listing.agentName), brokerage: s(listing.brokerageName), phone: s(phone), email: s(listing.agentEmail) },
      heroAspect: images.hero ? images.hero.img.width / images.hero.img.height : null,
      thumbCount: Math.max(0, printablePhotos.length - 1),
      hasHeadshot: !!images.headshot,
      logoAspect: images.logo ? images.logo.img.width / images.logo.img.height : null,
      qr,
    };
    if (piece === "brochure") {
      const brochure = (fold === "trifold" ? layoutTrifold : layoutBrochure)(data, metrics);
      return { pages: brochure.pages, truncated: brochure.descriptionTruncated, signIn: null };
    }
    const flyer = (template === "modern" ? layoutFlyerModern : layoutFlyer)(data, metrics);
    const hostLine = s([listing.agentName && `Hosted by ${listing.agentName}`, listing.brokerageName, phone].filter(Boolean).join(" · "));
    const signIn = isOpenHouse ? layoutSignIn({
      accent,
      address: s(listing.address),
      dateLine,
      timeLine,
      hostLine,
      privacyNote: SIGN_IN_PRIVACY_NOTE,
      footer: s(footer),
      logoAspect: data.logoAspect,
    }, metrics) : null;
    return { pages: [flyer.ops], truncated: flyer.descriptionTruncated, signIn: signIn?.ops || null };
  }, [metrics, listing, sqft, piece, fold, headline, template, website, accent, dateLine, timeLine, description, footer, images, printablePhotos.length, qr]);

  const signInView = piece === "openHouse" && showSignIn;
  const previewPages = useMemo(
    () => (!built ? [] : signInView ? [built.signIn] : built.pages),
    [built, signInView],
  );

  useEffect(() => {
    if (!previewWidth) return;
    previewPages.forEach((ops, i) => {
      const canvas = canvasRefs.current[i];
      if (canvas && ops) drawToCanvas(canvas, ops, images, getPrepared, Math.min(previewWidth, trifold ? 640 : 520), trifold ? [TRI_W, TRI_H] : undefined);
    });
  }, [previewPages, images, getPrepared, previewWidth, trifold]);

  const words = countWords(cleanPostText(description));
  const flags = scanFairHousing(cleanPostText(description));
  const footerFlags = scanFairHousing(footer);

  const addPhotos = async (fileList) => {
    const room = maxPhotos - printablePhotos.length;
    const files = [...(fileList || [])].slice(0, Math.max(0, room));
    const loaded = (await Promise.all(files.map(readImageFile))).filter(Boolean);
    setExtraPhotos((cur) => [...cur, ...loaded.map((img) => ({ img, extra: true }))]);
  };
  const removeExtra = (photo) => setExtraPhotos((cur) => cur.filter((p) => p !== photo));

  const download = async (kind) => {
    if (!built || busy) return;
    setBusy(kind);
    setError("");
    const names = {
      flyer: ["listing-flyer", headline],
      brochure: ["brochure", headline],
      openHouse: ["open-house-flyer", "Open House"],
      signIn: ["open-house-sign-in", "Open House Sign-In"],
    };
    const [prefix, heading] = names[kind];
    const filename = `${prefix}-${fileSlug(listing.address)}.pdf`;
    const ops = kind === "signIn" ? built.signIn : built.pages;
    let blob;
    try {
      blob = await buildPdf(ops, images, getPrepared, {
        title: `${heading}${listing.address ? ` – ${metrics.sanitize(listing.address)}` : ""}`,
        author: metrics.sanitize(listing.agentName),
        pageSize: kind === "brochure" && trifold ? [TRI_W, TRI_H] : undefined,
      });
    } catch {
      setError("Couldn't create the PDF. Try removing a photo and downloading again.");
      setBusy("");
      return;
    }
    try {
      // On phones the share sheet is the dependable way to keep a file (iOS
      // offers Save to Files and Print there); a plain download link often
      // just opens the PDF in a viewer with no obvious way to save it.
      if (isMobileDevice() && navigator.canShare) {
        const file = new File([blob], filename, { type: "application/pdf" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename });
          setBusy("");
          return;
        }
      }
      downloadBlob(blob, filename);
    } catch (e) {
      if (!e || e.name !== "AbortError") {
        // Share failed for some other reason: fall back to opening the PDF,
        // where the browser's own viewer can save or print it.
        const url = URL.createObjectURL(blob);
        if (!window.open(url, "_blank")) downloadBlob(blob, filename);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    }
    setBusy("");
  };

  const notes = [
    ...(missing.length ? [`Still using example details: ${missing.join(", ")}. Those are left off. Fill them in on the Listing tool.`] : []),
    ...(piece === "openHouse" && !date ? ["Add the open house date so it prints on both pages."] : []),
    ...(piece === "openHouse" && date && !start ? ["Add a start time so visitors know when to come."] : []),
    ...(printablePhotos.length === 0 ? ["No photos yet, so this prints without any. Add photos below or in the Listing tool."] : []),
    ...(qrState === "none" ? ["No QR code: set up your Link in bio page to add one that links to it."] : []),
    ...(piece !== "brochure" && template === "modern" && !displayWebsite(website) ? ["No website to print. Add yours in Profile to show it in the bottom bar."] : []),
    ...(piece !== "brochure" && template === "modern" && !logoOk && !brandImageSkipped ? ["No logo on the flyer. Upload your company logo in Profile to show it in the corner."] : []),
    ...(brandImageSkipped ? ["Your headshot or logo couldn't be added. Re-upload it in Profile."] : []),
    ...(built?.truncated ? ["The description is too long for the space and will be cut off. Shorten it a little."] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-stretch md:items-center justify-center md:p-6" style={{ background: "rgba(27,36,48,0.55)" }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ohk-title"
        className="relative flex flex-col w-full md:max-w-5xl h-dvh md:h-auto md:max-h-[calc(100dvh-3rem)] md:rounded-2xl overflow-hidden"
        style={{ background: UI.page, border: `2.5px solid ${UI.ink}` }}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2 border-b flex-shrink-0" style={{ borderColor: UI.line, background: UI.card }}>
          <div className="min-w-0">
            <h2 id="ohk-title" className="font-display font-bold text-lg sm:text-xl" style={{ color: UI.ink }}>Listing Kit</h2>
            <p className="font-body text-xs truncate" style={{ color: UI.inkSoft }}>Print pieces for {listing.address || "this listing"}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close Listing Kit"
            className="press-fx flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 44, height: 44, color: UI.ink }}>
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5 md:gap-6 p-4 sm:p-6">
            {/* ---- Details ---- */}
            <div className="grid gap-4 content-start">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl" style={{ background: UI.stone }} role="group" aria-label="What to make">
                {PIECES.map((p) => (
                  <button key={p.key} type="button" aria-pressed={piece === p.key} onClick={() => setPiece(p.key)}
                    className="press-fx rounded-lg font-body text-xs font-semibold"
                    style={{ minHeight: 44, background: piece === p.key ? UI.card : "transparent", color: piece === p.key ? UI.ink : UI.inkSoft, boxShadow: piece === p.key ? "0 1px 3px rgba(27,36,48,0.15)" : "none" }}>
                    {p.label}
                  </button>
                ))}
              </div>
              {piece !== "openHouse" && (
                <label className="block">
                  <span className={label} style={labelStyle}>HEADLINE</span>
                  <select className="input" value={headline} onChange={(e) => setHeadline(e.target.value)}>
                    {LISTING_HEADLINES.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              )}
              {piece === "brochure" && (
                <label className="block">
                  <span className={label} style={labelStyle}>BROCHURE STYLE</span>
                  <select className="input" value={fold} onChange={(e) => setFold(e.target.value)}>
                    <option value="trifold">Trifold (one sheet, folded in thirds)</option>
                    <option value="flat">Front and back (two pages)</option>
                  </select>
                </label>
              )}
              {piece !== "brochure" && (
                <label className="block">
                  <span className={label} style={labelStyle}>FLYER TEMPLATE</span>
                  <select className="input" value={template} onChange={(e) => setTemplate(e.target.value)}>
                    {FLYER_TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                  </select>
                  <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>
                    Both use your brand color. Modern also prints your logo and website.
                  </span>
                </label>
              )}
              {piece === "openHouse" && (
                <>
                  <label className="block">
                    <span className={label} style={labelStyle}>OPEN HOUSE DATE</span>
                    <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className={label} style={labelStyle}>START TIME</span>
                      <input type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
                    </label>
                    <label className="block">
                      <span className={label} style={labelStyle}>END TIME</span>
                      <input type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
                    </label>
                  </div>
                </>
              )}

              <label className="block">
                <span className={label} style={labelStyle}>SQ FT (optional)</span>
                <input className="input" inputMode="numeric" value={sqft} onChange={(e) => setSqft(e.target.value)} placeholder="e.g. 2,400" />
              </label>

              <label className="block">
                <span className="flex items-baseline justify-between">
                  <span className={label} style={labelStyle}>DESCRIPTION</span>
                  <span className="font-mono text-xs" style={{ color: piece !== "brochure" && words > DESCRIPTION_WORD_LIMIT ? ERROR : UI.inkSoft }}>
                    {piece === "brochure" ? `${words} words` : `${words}/${DESCRIPTION_WORD_LIMIT} words`}
                  </span>
                </span>
                <textarea className="input" rows={piece === "brochure" ? 10 : 5} value={description} onChange={(e) => setDescription(e.target.value)} />
                <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>
                  Paste your Zillow or Facebook post here. Hashtags and emoji are left off the print. Describe the home, not who it suits or who lives nearby.
                  {" "}
                  <button type="button" className="underline" style={{ color: ACCENT }} onClick={() => setDescription(defaultDescription({ ...listing, sqft }, { openHouse: piece === "openHouse" }))}>Reset</button>
                </span>
              </label>
              {writeUps.length > 0 && (
                <label className="block">
                  <span className={label} style={labelStyle}>OR USE A SAVED CAPTION</span>
                  {/* Stays on the prompt, so the same caption can be picked again after edits. */}
                  <select className="input" value="" onChange={(e) => {
                    const found = writeUps.find((w) => w.id === e.target.value);
                    if (found) setDescription(found.text);
                  }}>
                    <option value="">Choose from your descriptions…</option>
                    {writeUps.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
                  </select>
                </label>
              )}
              {[...flags, ...footerFlags].length > 0 && (
                <div className="rounded-lg p-3 font-body text-xs grid gap-1.5" role="status" style={{ background: mixWithWhite("#E8792E", 0.88), color: UI.ink }}>
                  <strong>Fair housing check</strong>
                  {[...flags, ...footerFlags].map((f, i) => (
                    <span key={`${f.id}-${i}`}>
                      {f.severity === AVOID ? "Avoid" : "Review"} “{f.phrase}”: {f.note} {f.suggestion}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <span className={label} style={labelStyle}>PHOTOS ({printablePhotos.length}/{maxPhotos})</span>
                <div className="flex flex-wrap gap-2">
                  {printablePhotos.map((p, i) => (
                    <div key={i} className="relative rounded-lg overflow-hidden flex-shrink-0" style={{ width: 64, height: 64, border: `1px solid ${UI.line}` }}>
                      <img src={p.img.src} alt={i === 0 ? "Main photo" : `Photo ${i + 1}`} className="w-full h-full object-cover" />
                      {i === 0 && (
                        <span className="absolute left-0 right-0 bottom-0 text-center font-mono" style={{ fontSize: 9, background: "rgba(27,36,48,0.7)", color: WHITE }}>MAIN</span>
                      )}
                      {p.extra && (
                        // The 22px visible dot sits in a 44px hit area that overhangs the corner.
                        <button type="button" onClick={() => removeExtra(p)} aria-label={`Remove photo ${i + 1}`}
                          className="press-fx absolute flex items-start justify-end" style={{ top: 0, right: 0, width: 44, height: 44, padding: 3 }}>
                          <span className="flex items-center justify-center rounded-full" style={{ width: 22, height: 22, background: "rgba(27,36,48,0.75)", color: WHITE }}>
                            <X size={12} />
                          </span>
                        </button>
                      )}
                    </div>
                  ))}
                  {printablePhotos.length < maxPhotos && (
                    <label className="press-fx flex flex-col items-center justify-center rounded-lg border border-dashed cursor-pointer flex-shrink-0 font-body text-[11px] text-center"
                      style={{ width: 64, height: 64, borderColor: UI.inkSoft, color: UI.inkSoft }}>
                      <ImagePlus size={18} />
                      Add
                      <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
                    </label>
                  )}
                </div>
                <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>
                  The first photo is the main one. Photos added here are only used for this download.
                </span>
              </div>

              <label className="block">
                <span className={label} style={labelStyle}>FOOTER LINE</span>
                <textarea className="input" rows={3} value={footer} onChange={(e) => setFooter(e.target.value)} />
                <span className="font-body text-xs block mt-1" style={{ color: UI.inkSoft }}>Printed small at the bottom of the page, for brokerage and Equal Housing text.</span>
              </label>
            </div>

            {/* ---- Preview ---- */}
            <div className="grid gap-3 content-start">
              {piece === "openHouse" && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: UI.stone }} role="tablist" aria-label="Preview">
                  {[[false, "Flyer"], [true, "Sign-in sheet"]].map(([key, text]) => (
                    <button key={text} type="button" role="tab" aria-selected={showSignIn === key} onClick={() => setShowSignIn(key)}
                      className="press-fx rounded-lg font-body text-xs font-semibold"
                      style={{ minHeight: 44, background: showSignIn === key ? UI.card : "transparent", color: showSignIn === key ? UI.ink : UI.inkSoft, boxShadow: showSignIn === key ? "0 1px 3px rgba(27,36,48,0.15)" : "none" }}>
                      {text}
                    </button>
                  ))}
                </div>
              )}
              <div ref={previewBoxRef} className="rounded-lg border flex flex-col items-center justify-center gap-3 p-2 sm:p-4" style={{ background: UI.stone, borderColor: UI.line }}>
                {!built && !error && (
                  <div className="flex items-center gap-2 font-body text-sm py-24" style={{ color: UI.inkSoft }}>
                    <Loader2 size={16} className="animate-spin" /> Preparing preview…
                  </div>
                )}
                {previewPages.map((_, i) => (
                  <canvas key={i} ref={(el) => { canvasRefs.current[i] = el; }} role="img"
                    aria-label={signInView ? "Sign-in sheet preview" : piece === "brochure" ? `Brochure page ${i + 1} preview` : "Flyer preview"}
                    style={{ display: "block", maxWidth: "100%", boxShadow: "0 12px 30px rgba(27,36,48,0.2)" }} />
                ))}
              </div>
              <p className="font-body text-xs text-center" style={{ color: UI.inkSoft }}>{trifold ? "Outside, then inside. Print double-sided on US Letter, flipped on the short edge, at 100% scale, and fold in thirds." : piece === "brochure" ? "Two US Letter pages. Print double-sided, flipped on the long edge, at 100% scale." : "US Letter, ready to print at 100% scale."}</p>
              {notes.length > 0 && (
                <ul className="grid gap-1.5 font-body text-xs" style={{ color: UI.ink }}>
                  {notes.map((n) => (
                    <li key={n} className="flex items-start gap-2">
                      <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" style={{ color: "#B9641F" }} /> {n}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="flex-shrink-0 border-t px-4 sm:px-6 py-3" style={{ borderColor: UI.line, background: UI.card, paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {error && <p className="font-body text-xs mb-2" role="alert" style={{ color: ERROR }}>{error}</p>}
          <div className={`grid grid-cols-1 gap-2 ${piece === "openHouse" ? "sm:grid-cols-2" : ""}`}>
            <button type="button" onClick={() => download(piece)} disabled={!built || !!busy}
              className="press-fx rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ minHeight: 44, background: ACCENT, color: WHITE, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}>
              {busy === piece ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {busy === piece ? "Preparing…" : piece === "brochure" ? "Download brochure (PDF)" : "Download flyer (PDF)"}
            </button>
            {piece === "openHouse" && (
              <button type="button" onClick={() => download("signIn")} disabled={!built || !!busy}
                className="press-fx rounded-lg font-body font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ minHeight: 44, background: WHITE, color: UI.ink, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}>
                {busy === "signIn" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                {busy === "signIn" ? "Preparing…" : "Download sign-in sheet (PDF)"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
