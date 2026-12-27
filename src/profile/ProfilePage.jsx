import { useState, useEffect, useCallback, useRef } from "react";
import { User, Building2, Check, Download, Trash2, ImageOff, Loader2, CalendarClock, FileEdit, Pencil, Share2, X, Heart, MessageCircle, Send, Bookmark } from "lucide-react";
import {
  UI, ACCENT, WHITE, ColorSwatchPicker, SCRIPT_FONTS, scriptFontCss,
  DEFAULT_HEADSHOT_URL, DEFAULT_LOGO_URL, mixWithWhite,
  useAgentAsset, UploadBox, TopNav, HeadshotAdjuster, headshotFrameFromKit, drawHeadshotCircle,
  ASPECTS, firstNameOf, drawContactBand, useDefaultImage,
  loadPostDrafts, deletePostDraft, syncPostDrafts, writeDraftHandoff,
} from "../shared.jsx";
import { drawBoldLayout } from "../boldLayout.mjs";
import { useAuth, api } from "../auth/AuthContext.jsx";
import { LOCAL_STYLE_LABELS } from "../lib/localPost.mjs";

function formatPostDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function shareOrDownloadDataUrl(dataUrl, filename) {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (navigator.canShare) {
      const file = new File([blob], filename, { type: blob.type || "image/png" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return "shared";
      }
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
  }
  downloadDataUrl(dataUrl, filename);
  return "downloaded";
}

// The listing only carries thumbnails, so the full-resolution image is
// pulled per post the first time something actually needs it (preview,
// download, or share) and kept for the rest of the session.
function PostThumb({ post, onDelete, fullImage, loadFullImage }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [imageError, setImageError] = useState("");

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(post.id);
    } finally {
      setDeleting(false);
    }
  };

  const safeCategory = (post.category || post.template || "post").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const filename = `${safeCategory}-${post.id}.png`;

  const openPreview = () => {
    setPreview(true);
    setImageError("");
    loadFullImage(post.id).catch(() => setImageError("Couldn't load the full image."));
  };

  const withFullImage = async (action) => {
    setBusy(true);
    setImageError("");
    try {
      const dataUrl = await loadFullImage(post.id);
      await action(dataUrl);
    } catch {
      setImageError("Couldn't load the full image — try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => withFullImage((dataUrl) => downloadDataUrl(dataUrl, filename));
  const handleShare = () => withFullImage((dataUrl) => shareOrDownloadDataUrl(dataUrl, filename));

  return (
    <>
      <div className="rounded-xl overflow-hidden border flex flex-col" style={{ borderColor: UI.line, background: UI.card }}>
        <button
          type="button"
          onClick={openPreview}
          className="relative flex items-center justify-center w-full text-left"
          style={{ aspectRatio: "4 / 5", background: mixWithWhite(UI.ink, 0.95) }}
          aria-label={`Preview ${post.headline || post.category || "post"}`}
        >
          {/* Posts saved before thumbnails existed have none, so they show
              the full image once the background backfill has fetched it. */}
          {post.thumbData || fullImage ? (
            <img src={post.thumbData || fullImage} alt={post.headline || post.category || "Saved post"} className="w-full h-full object-cover" />
          ) : (
            <Loader2 size={18} className="animate-spin" style={{ color: UI.inkSoft }} />
          )}
        </button>

        <div className="px-2.5 pt-2 pb-1 min-h-[2.5rem]">
          <p className="font-body text-xs font-semibold truncate" style={{ color: UI.ink }}>
            {post.headline || post.category || "Untitled post"}
          </p>
          <p className="font-mono text-[0.6rem] truncate" style={{ color: UI.inkSoft }}>
            {(post.category || post.template || "Post")} · {formatPostDate(post.createdAt)}
          </p>
        </div>

        <div className="px-2 pb-2 pt-1 flex items-center gap-1.5">
          {confirming ? (
            <>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="press-fx flex-1 font-body text-xs font-semibold rounded-full px-2 disabled:opacity-60"
                style={{ minHeight: 40, background: "#C0392B", color: WHITE }}
              >
                {deleting ? "…" : "Delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="press-fx flex-1 font-body text-xs font-semibold rounded-full px-2"
                style={{ minHeight: 40, background: UI.stone, color: UI.ink }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label="Download"
                disabled={busy}
                onClick={handleDownload}
                className="press-fx flex-1 flex items-center justify-center gap-1 font-body text-xs font-semibold rounded-full disabled:opacity-60"
                style={{ minHeight: 40, background: ACCENT, color: WHITE }}
              >
                <Download size={13} /> Save
              </button>
              <button
                type="button"
                aria-label="Share"
                disabled={busy}
                onClick={handleShare}
                className="press-fx flex items-center justify-center rounded-full disabled:opacity-60"
                style={{ width: 40, height: 40, background: UI.stone, color: UI.ink }}
              >
                <Share2 size={14} />
              </button>
              <button
                type="button"
                aria-label="Delete"
                onClick={() => setConfirming(true)}
                className="press-fx flex items-center justify-center rounded-full"
                style={{ width: 40, height: 40, background: UI.stone, color: "#C0392B" }}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {preview && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          style={{ background: "rgba(27,36,48,0.65)" }}
          onClick={() => setPreview(false)}
        >
          <div
            className="modal-sheet rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-5"
            style={{ background: WHITE, paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="min-w-0">
                <p className="font-display font-bold text-base truncate" style={{ color: UI.ink }}>
                  {post.headline || post.category || "Saved post"}
                </p>
                <p className="font-body text-xs" style={{ color: UI.inkSoft }}>
                  {(post.category || post.template || "Post")} · {formatPostDate(post.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(false)}
                aria-label="Close"
                className="press-fx flex items-center justify-center flex-shrink-0"
                style={{ color: UI.inkSoft, width: 44, height: 44 }}
              >
                <X size={20} />
              </button>
            </div>
            {/* Falls back to the thumbnail while the full image loads, so
                the sheet shows the right post instead of an empty box. */}
            <img
              src={fullImage || post.thumbData || ""}
              alt={post.headline || post.category || "Saved post"}
              className="w-full rounded-xl border"
              style={{ borderColor: UI.line, background: mixWithWhite(UI.ink, 0.95) }}
            />
            {imageError && (
              <p className="font-body text-xs mt-2" style={{ color: "#C0392B" }}>{imageError}</p>
            )}
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                disabled={busy}
                onClick={handleDownload}
                className="press-fx flex-1 flex items-center justify-center gap-1.5 font-body text-sm font-semibold rounded-full disabled:opacity-60"
                style={{ minHeight: 44, background: ACCENT, color: WHITE }}
              >
                <Download size={15} /> Download
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleShare}
                className="press-fx flex-1 flex items-center justify-center gap-1.5 font-body text-sm font-semibold rounded-full disabled:opacity-60"
                style={{ minHeight: 44, background: UI.stone, color: UI.ink }}
              >
                <Share2 size={15} /> Share
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PostsSection({ onSwitchTool }) {
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  // id -> full-resolution data URL, populated on demand. Kept here rather
  // than per-card so a post keeps its image across filter changes (which
  // remount the cards) and is only ever fetched once per session.
  const [fullImages, setFullImages] = useState({});
  // How many posts the server keeps per user. Comes from the API rather than
  // a copy of the constant here, so the number shown can never disagree with
  // the one actually enforced.
  const [limit, setLimit] = useState(null);
  const inFlight = useRef({});

  useEffect(() => {
    let cancelled = false;
    api("/api/posts")
      .then((data) => {
        if (cancelled) return;
        // Local posts saved before the tool stored readable names carry the
        // bare style key ("card", "poll") — show those as the style's name.
        setPosts((data.posts || []).map((p) => (LOCAL_STYLE_LABELS[p.category] ? { ...p, category: LOCAL_STYLE_LABELS[p.category] } : p)));
        setLimit(data.limit ?? null);
      })
      .catch(() => { if (!cancelled) setError("Couldn't load your posts — try refreshing."); });
    return () => { cancelled = true; };
  }, []);

  const loadFullImage = useCallback((id) => {
    if (fullImages[id]) return Promise.resolve(fullImages[id]);
    // De-duped so opening the preview and hitting Download don't each fire
    // their own request for the same multi-megabyte image.
    if (!inFlight.current[id]) {
      inFlight.current[id] = api(`/api/posts?id=${id}`)
        .then((data) => {
          setFullImages((cur) => ({ ...cur, [id]: data.imageData }));
          return data.imageData;
        })
        .finally(() => { delete inFlight.current[id]; });
    }
    return inFlight.current[id];
  }, [fullImages]);

  // Posts saved before thumbnails existed have nothing to draw in the grid.
  // Fetch those full images one at a time in the background so the page stays
  // usable, instead of the single huge response this listing used to return.
  useEffect(() => {
    if (!posts) return;
    let cancelled = false;
    (async () => {
      for (const post of posts) {
        if (cancelled) return;
        if (post.thumbData || fullImages[post.id]) continue;
        try {
          await loadFullImage(post.id);
        } catch {
          return; // offline or the request failed — stop rather than hammering
        }
      }
    })();
    return () => { cancelled = true; };
    // Keyed on the post list alone on purpose: adding fullImages/loadFullImage
    // here would restart the loop after every image it fetches.
  }, [posts]); // eslint-disable-line react-hooks/exhaustive-deps

  const deletePost = async (id) => {
    await api(`/api/posts?id=${id}`, { method: "DELETE" });
    setPosts((p) => p.filter((post) => post.id !== id));
  };

  if (error) {
    return <p className="font-body text-sm py-8 text-center" style={{ color: "#C0392B" }}>{error}</p>;
  }

  if (posts === null) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={22} className="animate-spin" style={{ color: UI.inkSoft }} />
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-14 px-2">
        <ImageOff size={28} style={{ color: UI.inkSoft }} />
        <p className="font-display font-bold text-base mt-3" style={{ color: UI.ink }}>No saved posts yet</p>
        <p className="font-body text-sm mt-1.5 max-w-sm" style={{ color: UI.inkSoft }}>
          When you download a listing or local graphic, it lands here so you can re-download it anytime.
        </p>
        {onSwitchTool && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
            <button
              type="button"
              onClick={() => onSwitchTool("listings")}
              className="press-fx font-body text-xs font-semibold rounded-full px-4"
              style={{ minHeight: 44, background: ACCENT, color: WHITE }}
            >
              Create a listing post
            </button>
            <button
              type="button"
              onClick={() => onSwitchTool("community")}
              className="press-fx font-body text-xs font-semibold rounded-full px-4"
              style={{ minHeight: 44, background: UI.stone, color: UI.ink }}
            >
              Create a local post
            </button>
          </div>
        )}
      </div>
    );
  }

  // 90% of the way there — far enough along that the oldest post is a real
  // candidate for removal soon, not a hypothetical.
  const nearLimit = limit !== null && posts.length >= limit * 0.9;

  const categories = Array.from(
    new Set(posts.map((p) => p.category || p.template || "Post").filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const visible = filter === "all"
    ? posts
    : posts.filter((p) => (p.category || p.template || "Post") === filter);

  return (
    <div>
      <p className="font-body text-xs mb-4" style={{ color: UI.inkSoft }}>
        {posts.length} saved post{posts.length === 1 ? "" : "s"} — tap a thumbnail to preview, or download again below.
      </p>

      {/* Only once it's close enough to matter. Saying "100 max" to someone
          with four saved posts is noise; saying nothing to someone at 96 and
          then silently dropping their oldest post is worse. */}
      {nearLimit && (
        <p className="font-body text-xs mb-4 rounded-xl px-3 py-2" style={{ color: UI.inkSoft, background: UI.stone }}>
          Your library holds the {limit} most recent posts. Saving a new one
          {posts.length >= limit ? " removes" : " will start removing"} the oldest, so download anything you want to keep.
        </p>
      )}

      {categories.length > 1 && (
        <div className="scroll-touch no-scrollbar flex items-center gap-1.5 mb-4 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="press-fx flex-shrink-0 px-3 rounded-full font-body text-xs font-semibold"
            style={{
              minHeight: 36,
              background: filter === "all" ? UI.ink : UI.stone,
              color: filter === "all" ? WHITE : UI.inkSoft,
            }}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setFilter(c)}
              className="press-fx flex-shrink-0 px-3 rounded-full font-body text-xs font-semibold whitespace-nowrap"
              style={{
                minHeight: 36,
                background: filter === c ? UI.ink : UI.stone,
                color: filter === c ? WHITE : UI.inkSoft,
              }}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="font-body text-sm py-8 text-center" style={{ color: UI.inkSoft }}>No posts in this category.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {visible.map((post) => (
            <PostThumb
              key={post.id}
              post={post}
              onDelete={deletePost}
              fullImage={fullImages[post.id]}
              loadFullImage={loadFullImage}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const PLANNED_POST_TYPES = {
  listing: { label: "Listing", color: "#0043FF" },
  buyer: { label: "Buyer tips", color: "#0B8A9E" },
  seller: { label: "Seller tips", color: "#B8860B" },
  community: { label: "Community", color: "#0F9D58" },
  promo: { label: "Promo", color: "#E8792E" },
  bts: { label: "Behind the scenes", color: "#7B3FE4" },
};

function formatPlannedDate(dateKey) {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

// Posts confirmed on the Content Calendar — suggested-but-unconfirmed
// posts (from auto-fill or an added idea) aren't real plans yet, so
// they're left out of this list entirely rather than mixed in.
function PlannedPostsSection() {
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/content/posts")
      .then((data) => setEntries((data.posts || []).filter((p) => p.status === "confirmed")))
      .catch((err) => setError(err.message || "Couldn't load your planned posts."));
  }, []);

  const plannedPosts = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const togglePosted = async (id) => {
    const next = entries.map((e) => (e.id === id ? { ...e, posted: !e.posted } : e));
    setEntries(next);
    const post = next.find((e) => e.id === id);
    try {
      await api(`/api/content/posts?id=${id}`, { method: "PATCH", body: JSON.stringify({ posted: post.posted }) });
    } catch (err) {
      setEntries(entries);
      setError(err.message || "Couldn't update that post.");
    }
  };

  const deletePost = async (id) => {
    const prev = entries;
    setEntries(entries.filter((e) => e.id !== id));
    try {
      await api(`/api/content/posts?id=${id}`, { method: "DELETE" });
    } catch (err) {
      setEntries(prev);
      setError(err.message || "Couldn't delete that post.");
    }
  };

  // A failed save used to just put the row back with no explanation, which
  // read as "the button does nothing". Say what went wrong instead.
  const errorBanner = error && (
    <div role="alert" className="flex items-start gap-2 rounded-lg p-3 mb-4 font-body text-sm" style={{ background: mixWithWhite("#C0392B", 0.9), color: "#C0392B" }}>
      <span className="flex-1">{error}</span>
      <button onClick={() => setError("")} className="press-fx flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44, margin: "-12px -12px -12px 0" }} aria-label="Dismiss error">
        <X size={14} />
      </button>
    </div>
  );

  if (plannedPosts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16">
        {errorBanner}
        <CalendarClock size={28} style={{ color: UI.inkSoft }} />
        <p className="font-body text-sm mt-3" style={{ color: UI.inkSoft }}>
          Posts you plan with a date on the Content Calendar will show up here.
        </p>
      </div>
    );
  }

  return (
    <div>
      {errorBanner}
      <p className="font-body text-xs mb-5" style={{ color: UI.inkSoft }}>
        Every post you've scheduled on the Content Calendar, earliest first.
      </p>
      <ul className="grid gap-2">
        {plannedPosts.map((post) => {
          const t = PLANNED_POST_TYPES[post.category] || PLANNED_POST_TYPES.community;
          return (
            <li
              key={post.id}
              className="flex items-center gap-3 rounded-xl border px-3.5 py-3"
              style={{ borderColor: UI.line, background: UI.card }}
            >
              <span className="rounded-full flex-shrink-0" style={{ width: 8, height: 8, background: t.color }} />
              <div className="min-w-0 flex-1">
                <span
                  className="block font-body text-sm font-semibold truncate"
                  style={{ color: post.posted ? UI.inkSoft : UI.ink, textDecoration: post.posted ? "line-through" : "none" }}
                >
                  {post.title}
                </span>
                <span className="block font-body text-xs" style={{ color: UI.inkSoft }}>
                  {formatPlannedDate(post.date)} · {t.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => togglePosted(post.id)}
                className="press-fx font-body text-xs font-semibold rounded-full px-3 flex-shrink-0 transition"
                style={{ minHeight: 40, background: post.posted ? UI.stone : mixWithWhite(ACCENT, 0.88), color: post.posted ? UI.inkSoft : ACCENT }}
              >
                {post.posted ? "Posted" : "Mark posted"}
              </button>
              <button
                aria-label="Delete"
                onClick={() => deletePost(post.id)}
                className="press-fx flex items-center justify-center rounded-full flex-shrink-0 transition"
                style={{ width: 44, height: 44, color: "#C0392B", margin: "-8px" }}
              >
                <Trash2 size={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const DRAFT_TOOL_LABELS = { listings: "Listing", community: "Community", description: "Caption" };

function DraftsSection({ onSwitchTool }) {
  // Seeded from the local cache so the list paints immediately, then
  // reconciled — someone who opens this tab straight after signing in on a
  // second device would otherwise see an empty list until the next reload.
  const { user } = useAuth();
  const [drafts, setDrafts] = useState(() => loadPostDrafts());

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    syncPostDrafts(user.id)
      .then((synced) => { if (!cancelled) setDrafts(synced); })
      .catch(() => { /* offline — the cached list stands */ });
    return () => { cancelled = true; };
  }, [user?.id]);

  const sorted = [...drafts].sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date);
    if (a.date) return -1;
    if (b.date) return 1;
    return (b.updatedAt || "").localeCompare(a.updatedAt || "");
  });

  const editDraft = (draft) => {
    writeDraftHandoff(draft.id);
    onSwitchTool(draft.tool);
  };

  const deleteDraft = (id) => {
    setDrafts((current) => current.filter((d) => d.id !== id));
    // Removes it locally and tells the server, so it doesn't come back the
    // next time this account syncs on another device.
    deletePostDraft(id);
  };

  if (drafts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16">
        <FileEdit size={28} style={{ color: UI.inkSoft }} />
        <p className="font-body text-sm mt-3" style={{ color: UI.inkSoft }}>
          Posts and captions you save for later from Listings, Local or Captions will show up here.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="font-body text-xs mb-5" style={{ color: UI.inkSoft }}>
        Rough out a batch of posts, then come back and finish each one — photos aren't saved, so you'll re-add those to Listing and Local posts.
      </p>
      <ul className="grid gap-2">
        {sorted.map((draft) => (
          <li
            key={draft.id}
            className="flex items-center gap-3 rounded-xl border px-3.5 py-3"
            style={{ borderColor: UI.line, background: UI.card }}
          >
            <div className="min-w-0 flex-1">
              <span className="block font-body text-sm font-semibold truncate" style={{ color: UI.ink }}>
                {draft.label || "Untitled post"}
              </span>
              <span className="block font-body text-xs" style={{ color: UI.inkSoft }}>
                {DRAFT_TOOL_LABELS[draft.tool] || draft.tool}{draft.typeLabel ? ` · ${draft.typeLabel}` : ""}
                {draft.date ? ` · ${formatPlannedDate(draft.date)}` : " · No date set"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => editDraft(draft)}
              className="press-fx font-body text-xs font-semibold rounded-full px-3 flex-shrink-0 flex items-center justify-center gap-1.5 transition"
              style={{ minHeight: 40, background: mixWithWhite(ACCENT, 0.88), color: ACCENT }}
            >
              <Pencil size={12} /> Edit
            </button>
            <button
              aria-label="Delete"
              onClick={() => deleteDraft(draft.id)}
              className="press-fx flex items-center justify-center rounded-full flex-shrink-0 transition"
              style={{ width: 44, height: 44, color: "#C0392B", margin: "-8px" }}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The made-up listing in the preview, and stand-ins for the contact details
// every post needs until they're filled in. Office phone and website have no
// stand-in: a post simply leaves them out.
const SAMPLE_LISTING = { word1: "Just", script: "Listed!", address: "123 Example St, Your Town", price: "$750,000", beds: "4", baths: "3", contactBg: "white" };
const SAMPLE_CONTACT = { agentName: "Your Name, Realtor", agentPhone: "(555) 123-4567", agentEmail: "you@example.com", brokerageName: "Your Brokerage" };
const SAMPLE_FRAME = { focus: { x: 0.35, y: 0.5 }, zoom: 1 };

// A sample post as it would look in a feed, drawn by the Listings tool's own
// Bold layout, so what's typed here appears exactly as it will on a post.
function BrandPreview({ data, headshot, logo }) {
  const canvasRef = useRef(null);
  const bandRef = useRef(null);
  const house = useDefaultImage("/homes/craftsman.webp");
  const [fontPass, setFontPass] = useState(0);
  const filled = Object.fromEntries(Object.entries(SAMPLE_CONTACT).map(([key, sample]) => [key, data[key].trim() || sample]));

  // On a first visit this can run before the post fonts' stylesheet arrives,
  // and load() then finds nothing to wait for. So draw with what's there, and
  // keep asking for a few seconds until every font has really loaded.
  useEffect(() => {
    let timer;
    let cancelled = false;
    const load = async (triesLeft) => {
      const fonts = ['900 60px "Playfair Display"', ...[600, 700, 800].map((weight) => `${weight} 30px "Montserrat"`), scriptFontCss(data.scriptFont, 40)];
      const faces = await Promise.all(fonts.map((font) => document.fonts.load(font).catch(() => [])));
      if (cancelled) return;
      setFontPass((n) => n + 1);
      if (triesLeft > 0 && faces.some((found) => found.length === 0)) timer = setTimeout(() => load(triesLeft - 1), 300);
    };
    load(20);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [data.scriptFont]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const band = bandRef.current;
    if (!canvas || !band || !fontPass) return;
    const form = { ...data, ...filled, ...SAMPLE_LISTING, badgeText: `New on the\nMarket${data.agentName.trim() ? ` with\n${firstNameOf(filled.agentName)}` : "!"}` };
    // The same contact strip, drawn taller so its small print can be read.
    band.width = 1080;
    band.height = 300;
    drawContactBand(band.getContext("2d"), 1080, 0, 300, form, headshot, logo);
    if (!house) return;
    const { w, h } = ASPECTS.square;
    canvas.width = w;
    canvas.height = h;
    drawBoldLayout(canvas.getContext("2d"), { w, h, form, photo: { img: house, ...SAMPLE_FRAME }, headshot, logo });
  });

  return (
    <>
    <div className="rounded-2xl overflow-hidden border w-full" style={{ borderColor: UI.line, background: UI.card, boxShadow: "0 12px 30px rgba(27,36,48,0.12)" }}>
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        <HeadshotThumb headshot={headshot} size={34} />
        <div className="min-w-0 flex-1">
          <div className="font-body text-sm font-semibold truncate" style={{ color: UI.ink }}>{filled.agentName}</div>
          <div className="font-body text-xs truncate" style={{ color: UI.inkSoft }}>{filled.brokerageName}</div>
        </div>
      </div>
      <canvas ref={canvasRef} role="img" aria-label="Sample Just Listed post with your branding" style={{ display: "block", width: "100%", aspectRatio: "1 / 1", background: UI.stone }} />
      <div className="flex items-center gap-4 px-3.5 py-3" aria-hidden="true" style={{ color: UI.ink }}>
        <Heart size={20} /><MessageCircle size={20} /><Send size={20} /><Bookmark size={20} className="ml-auto" />
      </div>
    </div>
    <span className="font-mono text-xs block mt-5 mb-2" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>YOUR CONTACT INFO, UP CLOSE</span>
    <canvas ref={bandRef} role="img" aria-label="Your contact info as it appears on posts" className="rounded-xl border" style={{ display: "block", width: "100%", aspectRatio: "1080 / 300", borderColor: UI.line }} />
    </>
  );
}

// A small circle drawn with the same framing the templates use.
function HeadshotThumb({ headshot, size }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !headshot.img) return;
    const px = size * 2;
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, px, px);
    drawHeadshotCircle(ctx, headshot.img, px / 2, px / 2, px, headshot.frame);
  }, [headshot.img, headshot.frame, size]);
  return <canvas ref={ref} className="rounded-full flex-shrink-0" style={{ width: size, height: size }} />;
}

function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="font-mono text-xs block mb-2" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>{label}</span>
      <input className="input" style={{ fontSize: "0.95rem", padding: "0.7rem 0.9rem" }} {...props} />
    </label>
  );
}

export function BrandSection({ brandKit, saveBrandKit }) {
  const [data, setData] = useState(() => ({
    agentName: brandKit?.agentName || "",
    agentTitle: brandKit?.agentTitle || "",
    agentPhone: brandKit?.agentPhone || "",
    agentEmail: brandKit?.agentEmail || "",
    brokerageName: brandKit?.brokerageName || "",
    brokerageCity: brandKit?.brokerageCity || "",
    officePhone: brandKit?.officePhone || "",
    website: brandKit?.website || "",
    licenseNumber: brandKit?.licenseNumber || "",
    showLicenseOnPosts: !!brandKit?.showLicenseOnPosts,
    accentColor: brandKit?.accentColor || "#1B2430",
    scriptFont: brandKit?.scriptFont || SCRIPT_FONTS[0].name,
  }));
  const hasLicense = !!data.licenseNumber.trim();
  const [status, setStatus] = useState("idle");
  const update = (key) => (e) => { setData((d) => ({ ...d, [key]: e.target.value })); setStatus("idle"); };

  const headshot = useAgentAsset(DEFAULT_HEADSHOT_URL, "Headshot", brandKit?.headshotUrl, headshotFrameFromKit(brandKit));
  const logo = useAgentAsset(DEFAULT_LOGO_URL, "Brokerage logo", brandKit?.logoUrl);

  const save = async () => {
    setStatus("saving");
    try {
      await saveBrandKit({
        ...data,
        headshotUrl: headshot.source === "custom" ? headshot.url : null,
        headshotFocusX: headshot.frame.x,
        headshotFocusY: headshot.frame.y,
        headshotZoom: headshot.frame.zoom,
        logoUrl: logo.source === "custom" ? logo.url : null,
        onboarded: true,
      });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-8 items-start">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
        <div className="grid grid-cols-2 gap-3 md:col-span-2">
          <UploadBox label="HEADSHOT" icon={User} state={headshot} hint="Your photo" />
          <UploadBox label="LOGO" icon={Building2} state={logo} hint="Brokerage logo" />
        </div>
        <HeadshotAdjuster headshot={headshot} onChange={() => setStatus("idle")} />
        <Field label="AGENT NAME" value={data.agentName} onChange={update("agentName")} placeholder="Jane Doe" />
        <Field label="TITLE LINE" value={data.agentTitle} onChange={update("agentTitle")} maxLength={60} placeholder="REALTOR® | 20 Years of Experience" />
        <Field label="CELL PHONE" value={data.agentPhone} onChange={update("agentPhone")} placeholder="(555) 123-4567" />
        <Field label="EMAIL" value={data.agentEmail} onChange={update("agentEmail")} placeholder="you@example.com" />
        <Field label="WEBSITE" value={data.website} onChange={update("website")} placeholder="yourname.com" />
        <Field label="BROKERAGE" value={data.brokerageName} onChange={update("brokerageName")} placeholder="Your Brokerage" />
        <Field label="OFFICE CITY" value={data.brokerageCity} onChange={update("brokerageCity")} placeholder="Your City" />
        <Field label="OFFICE PHONE" value={data.officePhone} onChange={update("officePhone")} placeholder="(555) 867-5309" />
        <div>
          <Field label="LICENSE NUMBER" value={data.licenseNumber} onChange={update("licenseNumber")} placeholder="Optional" />
          <label className="flex items-center gap-2.5 mt-1" style={{ minHeight: 44, cursor: hasLicense ? "pointer" : "default", opacity: hasLicense ? 1 : 0.55 }}>
            <input
              type="checkbox"
              checked={hasLicense && data.showLicenseOnPosts}
              disabled={!hasLicense}
              onChange={(e) => { const on = e.target.checked; setData((d) => ({ ...d, showLicenseOnPosts: on })); setStatus("idle"); }}
              className="flex-shrink-0"
              style={{ width: 18, height: 18, accentColor: ACCENT }}
              aria-describedby="license-help"
            />
            <span className="font-body text-sm" style={{ color: UI.ink }}>Show it on my posts</span>
          </label>
          <p id="license-help" className="font-body text-xs" style={{ color: UI.inkSoft }}>Some states require it in ads. Ask your broker if you're not sure.</p>
        </div>

        <div className="md:col-span-2">
          <span className="font-mono text-xs block mb-2" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>BRAND COLOR</span>
          <ColorSwatchPicker value={data.accentColor} onChange={(v) => { setData((d) => ({ ...d, accentColor: v })); setStatus("idle"); }} size="2.2rem" />
        </div>

        <div className="md:col-span-2">
          <span className="font-mono text-xs block mb-2" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>SCRIPT FONT</span>
          <select className="input" style={{ fontSize: "0.95rem", padding: "0.7rem 0.9rem" }} value={data.scriptFont} onChange={update("scriptFont")}>
            {SCRIPT_FONTS.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
          </select>
        </div>

        <div className="md:col-span-2 flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={save}
            disabled={status === "saving"}
            className="press-fx font-body text-sm font-semibold rounded px-5 transition disabled:opacity-60"
            style={{ minHeight: 44, background: ACCENT, color: WHITE }}
          >
            {status === "saving" ? "Saving…" : "Save brand settings"}
          </button>
          {status === "saved" && <span className="font-body text-xs flex items-center gap-1" style={{ color: UI.inkSoft }}><Check size={14} /> Saved to your account.</span>}
          {status === "error" && <span className="font-body text-xs" style={{ color: "#C0392B" }}>Couldn't save — try again.</span>}
        </div>
      </div>

      {/* Stays in view beside the form, so each field's effect is visible. */}
      <div className="w-full max-w-[420px] mx-auto lg:sticky lg:top-24">
        <span className="font-mono text-xs block mb-2" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>POST PREVIEW</span>
        <BrandPreview data={data} headshot={headshot} logo={logo} />
        <p className="font-body text-xs mt-2.5" style={{ color: UI.inkSoft }}>
          A sample Just Listed post with your details. Real posts use your own photos and the layout you choose.
        </p>
      </div>
    </div>
  );
}

// Separate from the password form: signing out everywhere is its own
// decision (a lost phone, a shared computer), not a step in changing a
// password — though changing the password does it for every other device too.
function SignOutEverywhere() {
  const { logoutEverywhere } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    if (!window.confirm("Log out of PostKey on every device, including this one?")) return;
    setError("");
    setBusy(true);
    try {
      await logoutEverywhere();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-3">
      <h3 className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Log out of all devices</h3>
      <p className="font-body text-xs" style={{ color: UI.inkSoft }}>
        Lost a phone, or stayed signed in on a shared computer? This signs you out everywhere, including here.
      </p>
      {error && <div className="font-body text-xs" style={{ color: "#C0392B" }}>{error}</div>}
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="press-fx font-body text-sm font-semibold rounded px-5 transition disabled:opacity-60 justify-self-start"
        style={{ minHeight: 44, background: UI.stone, color: UI.ink }}
      >
        {busy ? "Logging out…" : "Log out everywhere"}
      </button>
    </div>
  );
}

function AccountSection() {
  const { user, changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setDone(false);
    if (newPassword !== confirm) { setError("New passwords don't match."); return; }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword(""); setNewPassword(""); setConfirm("");
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 max-w-sm">
      {user?.email && (
        <div>
          <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>EMAIL</span>
          <p className="font-body text-sm" style={{ color: UI.ink }}>{user.email}</p>
        </div>
      )}

      {user?.isAdmin && (
        <a
          href="/admin"
          className="press-fx font-body text-sm font-semibold rounded px-5 transition justify-self-start flex items-center"
          style={{ minHeight: 44, background: UI.stone, color: UI.ink }}
        >
          Open admin dashboard →
        </a>
      )}

      <form onSubmit={submit} className="grid gap-4">
        <h3 className="font-body text-sm font-semibold" style={{ color: UI.ink }}>Change password</h3>
        <Field label="CURRENT PASSWORD" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
        <Field label="NEW PASSWORD" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required />
        <Field label="CONFIRM NEW PASSWORD" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
        {error && <div className="font-body text-xs" style={{ color: "#C0392B" }}>{error}</div>}
        {done && <div className="font-body text-xs" style={{ color: UI.inkSoft }}>Password updated. Any other devices have been signed out.</div>}
        <button
          type="submit"
          disabled={busy}
          className="press-fx font-body text-sm font-semibold rounded px-5 transition disabled:opacity-60 justify-self-start"
          style={{ minHeight: 44, background: ACCENT, color: WHITE }}
        >
          {busy ? "Saving…" : "Update password"}
        </button>
      </form>

      <SignOutEverywhere />
    </div>
  );
}

const PROFILE_TABS = [
  { id: "brand", label: "Brand" },
  { id: "drafts", label: "Drafts" },
  { id: "planned", label: "Planned Posts" },
  { id: "posts", label: "Post Library" },
  { id: "account", label: "Account" },
];

export function ProfilePage({ onSwitchTool, onGoHome }) {
  const { user, brandKit, logout, saveBrandKit } = useAuth();
  const [tab, setTab] = useState(() => {
    try {
      if (sessionStorage.getItem("postkey_open_library") === "1") {
        sessionStorage.removeItem("postkey_open_library");
        return "posts";
      }
    } catch {
      /* private mode */
    }
    return "brand";
  });

  return (
    <div className="min-h-dvh" style={{ background: UI.page }}>
      <TopNav active="profile" onSwitch={onSwitchTool} userName={user?.fullName} onLogout={logout} onLogoClick={onGoHome} />
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6 sm:py-10">
        <h1 className="font-display font-bold text-2xl mb-1" style={{ color: UI.ink }}>Profile</h1>
        <p className="font-body text-sm mb-6" style={{ color: UI.inkSoft }}>
          Brand kit, drafts, planned posts, and every graphic you've downloaded.
        </p>

        <div className="scroll-touch no-scrollbar flex items-center gap-1 p-1 rounded-full mb-6 max-w-full overflow-x-auto sm:w-fit" style={{ background: UI.stone }}>
          {PROFILE_TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className="press-fx flex-shrink-0 px-4 rounded-full font-body text-xs font-semibold transition whitespace-nowrap"
              style={{
                minHeight: 44,
                background: tab === id ? UI.card : "transparent",
                color: tab === id ? UI.ink : UI.inkSoft,
                boxShadow: tab === id ? "0 1px 3px rgba(27,36,48,0.15)" : "none",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="rounded-2xl border p-5 sm:p-8" style={{ background: UI.card, borderColor: UI.line }}>
          {tab === "brand" && <BrandSection brandKit={brandKit} saveBrandKit={saveBrandKit} />}
          {tab === "drafts" && <DraftsSection onSwitchTool={onSwitchTool} />}
          {tab === "planned" && <PlannedPostsSection />}
          {tab === "posts" && <PostsSection onSwitchTool={onSwitchTool} />}
          {tab === "account" && <AccountSection />}
        </div>
      </div>
    </div>
  );
}
