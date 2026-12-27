import { useState } from "react";
import { Camera, Check, Copy } from "lucide-react";
import { UI, ACCENT, WHITE, mixWithWhite } from "./shared.jsx";
import { buildShotList, contentDayPosts, madeKey, shotListText } from "./lib/contentDay.mjs";

// Which month's Content Day is open. Kept for the tab, so making a post in
// Listings or Local and coming back to the Planner picks up where it left off.
const OPEN_KEY = "postkey.contentDay.open";

export function readOpenContentDay() {
  try {
    const month = sessionStorage.getItem(OPEN_KEY);
    return /^\d{4}-\d{2}$/.test(month || "") ? month : null;
  } catch {
    return null;
  }
}

export function writeOpenContentDay(month) {
  try {
    if (month) sessionStorage.setItem(OPEN_KEY, month);
    else sessionStorage.removeItem(OPEN_KEY);
  } catch {
    // Storage unavailable — the Planner just opens on the calendar.
  }
}

// Ticked boxes live on this device: they're a scratch list for one outing,
// not part of the plan.
const ticksKey = (month) => `postkey.contentDay.${month}`;

function readTicks(month) {
  try {
    const saved = JSON.parse(localStorage.getItem(ticksKey(month)) || "[]");
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function Step({ n, title, detail, action, children }) {
  return (
    <section className="rounded-2xl p-4 mb-4" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
      <div className="flex items-start gap-3">
        <span className="flex items-center justify-center rounded-full font-body text-sm font-bold flex-shrink-0" style={{ width: 28, height: 28, background: ACCENT, color: WHITE }}>{n}</span>
        <div className="flex-1 min-w-0">
          <h2 className="font-display font-bold text-base leading-tight" style={{ color: UI.ink, marginTop: 3 }}>{title}</h2>
          <p className="font-body text-xs mt-1" style={{ color: UI.inkSoft }}>{detail}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function CheckRow({ checked, onChange, children }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0 py-1" style={{ minHeight: 44 }}>
      <input type="checkbox" checked={checked} onChange={onChange} className="flex-shrink-0" style={{ width: 18, height: 18, accentColor: ACCENT }} />
      <span className="font-body text-sm leading-snug min-w-0" style={{ color: checked ? UI.inkSoft : UI.ink, textDecoration: checked ? "line-through" : "none" }}>{children}</span>
    </label>
  );
}

const shortDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Mounted with key={month}, so each month reads its own ticks.
// `children` is the Planner's own auto-fill and suggestion controls.
export function ContentDay({ month, monthLabel, posts, todayKey, loading, canCreate, onCreate, children }) {
  const [ticks, setTicks] = useState(() => readTicks(month));
  const [copyNote, setCopyNote] = useState("");

  const queue = contentDayPosts(posts, todayKey);
  const shotList = buildShotList(queue);
  const shotKeys = shotList.flatMap((p) => p.items.flatMap((i) => i.shots.map((s) => s.key)));
  const shotsDone = shotKeys.filter((k) => ticks.has(k)).length;
  const madeCount = queue.filter((p) => ticks.has(madeKey(p))).length;

  function toggle(key) {
    const next = new Set(ticks);
    if (!next.delete(key)) next.add(key);
    setTicks(next);
    try {
      localStorage.setItem(ticksKey(month), JSON.stringify([...next]));
    } catch {
      // Storage unavailable — ticks last until the page closes.
    }
  }

  async function copyList() {
    try {
      await navigator.clipboard.writeText(shotListText(shotList, `Shot list: ${monthLabel}`));
      setCopyNote("Copied. Paste it into your notes or a message.");
    } catch {
      setCopyNote("Couldn't copy the list on this browser.");
    }
  }

  if (loading) return <p className="font-body text-sm" style={{ color: UI.inkSoft }}>Loading…</p>;

  return (
    <>
      <Step
        n="1"
        title="Choose your posts"
        detail={queue.length
          ? `${plural(queue.length, "post")} ready to shoot for ${monthLabel}. Add more, or move on.`
          : `Auto-fill ${monthLabel} or plan your own, then confirm the ones you want.`}
      >
        <div className="mt-3">{children}</div>
      </Step>

      <Step
        n="2"
        title="Take your photos"
        detail={queue.length
          ? `${shotsDone} of ${plural(shotKeys.length, "photo")} done, grouped by where you'll be. Already have a photo? Just check it off.`
          : "Your shot list appears here once you've confirmed a post."}
        action={queue.length > 0 && (
          <button type="button" onClick={copyList} className="press-fx inline-flex items-center gap-1 font-body text-xs font-bold whitespace-nowrap flex-shrink-0 px-1" style={{ color: ACCENT, minHeight: 44, marginTop: -8 }}>
            <Copy size={13} /> Copy list
          </button>
        )}
      >
        <p role="status" className="font-body text-xs" style={{ color: UI.ink, marginTop: copyNote ? 8 : 0 }}>{copyNote}</p>
        {shotList.map((place) => (
          <div key={place.key} className="mt-4">
            <h3 className="font-body text-xs font-bold rounded-md px-2.5 py-1.5" style={{ background: mixWithWhite(ACCENT, 0.9), color: UI.ink }}>{place.label}</h3>
            {place.items.map(({ post, shots }) => (
              <div key={post.id} className="px-2.5 pt-2.5">
                <div className="font-body text-xs font-semibold break-words" style={{ color: UI.inkSoft }}>{post.title}</div>
                {shots.map((shot) => (
                  <CheckRow key={shot.key} checked={ticks.has(shot.key)} onChange={() => toggle(shot.key)}>{shot.text}</CheckRow>
                ))}
              </div>
            ))}
          </div>
        ))}
      </Step>

      <Step
        n="3"
        title="Make your posts"
        detail={queue.length
          ? `${madeCount} of ${queue.length} made. Create opens the post with its title filled in; come back to the Planner for the next one.`
          : "Your confirmed posts line up here, ready to create one after another."}
      >
        {queue.length > 0 && (
          <div className="mt-2">
            {queue.map((post) => {
              const made = ticks.has(madeKey(post));
              return (
                <div key={post.id} className="flex items-center gap-3 py-1" style={{ borderTop: `1px solid ${UI.line}` }}>
                  <CheckRow checked={made} onChange={() => toggle(madeKey(post))}>
                    <span className="block break-words">{post.title}</span>
                    <span className="inline-block font-body text-xs" style={{ color: UI.inkSoft }}>{shortDate(post.date)}</span>
                  </CheckRow>
                  {canCreate(post) && !made && (
                    <button type="button" onClick={() => onCreate(post)} aria-label={`Create ${post.title}`} className="press-fx font-body text-xs font-bold rounded-md px-3 flex-shrink-0" style={{ minHeight: 44, border: `1px solid ${ACCENT}`, color: ACCENT, background: UI.card }}>
                      Create
                    </button>
                  )}
                </div>
              );
            })}
            {madeCount === queue.length && (
              <p className="flex items-center gap-1.5 font-body text-sm font-semibold mt-3" style={{ color: UI.ink }}>
                <Check size={16} style={{ color: ACCENT }} /> That's {monthLabel} made. Post each one on its day.
              </p>
            )}
          </div>
        )}
      </Step>
    </>
  );
}

export function ContentDayCard({ onStart }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl p-4 mb-4" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
      <span className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 36, height: 36, background: mixWithWhite(ACCENT, 0.85) }}>
        <Camera size={18} style={{ color: ACCENT }} />
      </span>
      <div className="flex-1 min-w-0">
        <h3 className="font-display font-bold text-[15px] leading-tight" style={{ color: UI.ink }}>Content Day</h3>
        <p className="font-body text-xs mt-0.5" style={{ color: UI.inkSoft }}>Get a photo list for the month and make your posts in one sitting.</p>
      </div>
      <button type="button" onClick={onStart} className="press-fx font-body text-xs font-bold px-4 rounded-full flex-shrink-0" style={{ minHeight: 44, background: ACCENT, color: WHITE }}>
        Start
      </button>
    </div>
  );
}
