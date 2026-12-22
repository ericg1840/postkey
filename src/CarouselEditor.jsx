import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Crop, Images, Trash2 } from "lucide-react";
import { UI, ACCENT, WHITE, ERROR, mixWithWhite, PhotoReposition } from "./shared.jsx";
import { MAX_SLIDES, defaultClosingLine } from "./lib/carousel.mjs";

// Slides are at most 1920px, and a phone photo decoded at full size takes
// about 50MB — several of those at once can crash a phone's browser.
const MAX_PHOTO_DIM = 1920;

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const done = (fn, value) => { URL.revokeObjectURL(url); fn(value); };
    const full = new Image();
    full.onload = () => {
      const scale = Math.min(1, MAX_PHOTO_DIM / Math.max(full.width, full.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(full.width * scale);
      canvas.height = Math.round(full.height * scale);
      canvas.getContext("2d").drawImage(full, 0, 0, canvas.width, canvas.height);
      const small = new Image();
      small.onload = () => done(resolve, small);
      small.onerror = () => done(reject, new Error("unreadable"));
      small.src = canvas.toDataURL("image/jpeg", 0.92);
    };
    full.onerror = () => done(reject, new Error("unreadable"));
    full.src = url;
  });
}

let nextId = 0;

// Photos added just for the carousel, each with a caption and its own crop.
export function useCarouselPhotos() {
  const [photos, setPhotos] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const patch = (id, changes) => setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...changes } : p)));
  const remove = (id) => setPhotos((all) => all.filter((p) => p.id !== id));
  const move = (id, by) => setPhotos((all) => {
    const from = all.findIndex((p) => p.id === id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= all.length) return all;
    const next = [...all];
    [next[from], next[to]] = [next[to], next[from]];
    return next;
  });

  const add = async (fileList, room) => {
    const files = [...fileList];
    const kept = files.slice(0, room);
    setLoading(true);
    const added = [];
    let unreadable = 0;
    // One at a time, so only one full-size photo is in memory.
    for (const file of kept) {
      try {
        const img = await readPhoto(file);
        added.push({ id: `photo-${nextId++}`, img, caption: "", focus: { x: 0.5, y: 0.5 }, zoom: 1 });
      } catch {
        unreadable += 1;
      }
    }
    setPhotos((all) => [...all, ...added]);
    setLoading(false);
    const count = (n) => `${n} photo${n === 1 ? "" : "s"}`;
    setError([
      files.length > kept.length && `A carousel holds ${MAX_SLIDES} slides, so ${count(files.length - kept.length)} didn't fit.`,
      unreadable > 0 && `Couldn't open ${count(unreadable)}. Try a JPG or PNG.`,
    ].filter(Boolean).join(" "));
  };

  return { photos, add, patch, remove, move, error, loading };
}

export function CarouselEditor({ form, setForm, carousel, slideCount, photosLeft, onShowPhoto, onShowContact }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [cropId, setCropId] = useState(null);
  const { photos } = carousel;
  const full = photosLeft === 0;
  const addFiles = (files) => { if (files.length) carousel.add(files, photosLeft); };
  const iconButton = { color: UI.inkSoft, width: 44, height: 44 };

  return (
    <div className="rounded-2xl p-4 sm:p-5 mt-5" style={{ background: UI.card, border: `2px solid ${form.carousel ? ACCENT : UI.ink}` }}>
      <button
        type="button"
        role="switch"
        aria-checked={form.carousel}
        onClick={() => setForm((f) => ({ ...f, carousel: !f.carousel }))}
        className="press-fx w-full flex items-center gap-3 text-left"
        style={{ minHeight: 44 }}
      >
        <span className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 36, height: 36, background: mixWithWhite(ACCENT, 0.88), color: ACCENT }}>
          <Images size={18} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="font-body text-sm font-semibold block" style={{ color: UI.ink }}>Make it a carousel</span>
          <span className="font-body text-xs block mt-0.5" style={{ color: UI.inkSoft }}>A swipeable set in this design: cover, photos, details and contact.</span>
        </span>
        <span className="rounded-full flex-shrink-0 p-0.5" style={{ width: 44, height: 26, background: form.carousel ? ACCENT : "#B9C1CC", transition: "background 0.15s" }} aria-hidden="true">
          <span className="block rounded-full" style={{ width: 22, height: 22, background: WHITE, transform: form.carousel ? "translateX(18px)" : "none", transition: "transform 0.15s" }} />
        </span>
      </button>

      {form.carousel && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono text-xs" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>MORE PHOTOS</span>
            <span className="font-body text-xs font-semibold" style={{ color: UI.inkSoft }}>{slideCount} of {MAX_SLIDES} slides</span>
          </div>

          {photos.map((p, i) => (
            <div key={p.id} className="py-2" style={{ borderTop: i ? `1px solid ${UI.line}` : "none" }}>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onShowPhoto(p.id)} className="press-fx flex-shrink-0 rounded-md overflow-hidden" style={{ width: 52, height: 52 }} aria-label={`Preview photo ${i + 1}`}>
                  <img src={p.img.src} alt="" className="w-full h-full object-cover" />
                </button>
                <input
                  className="input flex-1 min-w-0"
                  value={p.caption}
                  maxLength={60}
                  placeholder="Caption (optional)"
                  aria-label={`Caption for photo ${i + 1}`}
                  onFocus={() => onShowPhoto(p.id)}
                  onChange={(e) => carousel.patch(p.id, { caption: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-end">
                <button type="button" onClick={() => carousel.move(p.id, -1)} disabled={i === 0} className="press-fx flex items-center justify-center disabled:opacity-30" style={iconButton} aria-label={`Move photo ${i + 1} earlier`}><ChevronUp size={17} /></button>
                <button type="button" onClick={() => carousel.move(p.id, 1)} disabled={i === photos.length - 1} className="press-fx flex items-center justify-center disabled:opacity-30" style={iconButton} aria-label={`Move photo ${i + 1} later`}><ChevronDown size={17} /></button>
                <button type="button" onClick={() => { setCropId(cropId === p.id ? null : p.id); onShowPhoto(p.id); }} aria-expanded={cropId === p.id} className="press-fx flex items-center justify-center" style={{ ...iconButton, color: cropId === p.id ? ACCENT : UI.inkSoft }} aria-label={`Reposition photo ${i + 1}`}><Crop size={16} /></button>
                <button type="button" onClick={() => carousel.remove(p.id)} className="press-fx flex items-center justify-center" style={iconButton} aria-label={`Remove photo ${i + 1}`}><Trash2 size={16} /></button>
              </div>
              {cropId === p.id && (
                <PhotoReposition
                  aspect={form.aspect}
                  state={{ ...p, setFocus: (focus) => carousel.patch(p.id, { focus }), setZoom: (zoom) => carousel.patch(p.id, { zoom }) }}
                />
              )}
            </div>
          ))}

          <button
            type="button"
            disabled={full || carousel.loading}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); if (!full && !carousel.loading) addFiles(e.dataTransfer.files); }}
            className="press-fx w-full rounded-xl font-body text-sm font-semibold mt-1 disabled:opacity-60"
            style={{ minHeight: 56, border: `3px dashed ${dragOver ? ACCENT : "#B9C1CC"}`, background: dragOver ? mixWithWhite(ACCENT, 0.93) : UI.card, color: full ? UI.inkSoft : ACCENT }}
          >
            {carousel.loading ? "Adding photos…" : full ? "That's every slide used" : `Add photos (up to ${photosLeft} more)`}
          </button>
          <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          {carousel.error && <p className="font-body text-xs mt-1.5" role="status" style={{ color: ERROR }}>{carousel.error}</p>}

          <label className="block mt-4">
            <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>LAST SLIDE MESSAGE</span>
            <input
              className="input"
              value={form.closingLine}
              maxLength={90}
              placeholder={defaultClosingLine(form.template)}
              onFocus={onShowContact}
              onChange={(e) => { const closingLine = e.target.value; setForm((f) => ({ ...f, closingLine })); }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
