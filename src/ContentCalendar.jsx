import { useState, useEffect, useMemo, useCallback, useRef, useSyncExternalStore } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Sparkles, Info, X, Pencil, Trash2, PartyPopper, Repeat, Shuffle, Circle, CheckCircle2, Check,
  HeartHandshake, Heart, Landmark, Clover, Egg, Flower2, Flag, Trophy, Star, Rocket, Hammer, Ghost, Medal, Drumstick, TreePine, Wine,
  Apple, Feather, Flame, Lamp, Moon, MoonStar, Music, Ship, Sprout, Wheat } from "lucide-react";
import { UI, ACCENT, WHITE, mixWithWhite, TopNav, writePostHandoff, RotatingTip } from "./shared.jsx";
import { PLANNER_TIPS } from "./lib/tips.mjs";
import { firstHoliday, holidayLabelsByDate, upcomingHolidays } from "./lib/holidays.mjs";
import { agendaWeeks, groupAgendaDays, formatDateRange, monthWeeks, newPostFor, weekIndexOf, withCategory, withDate } from "./lib/planner.mjs";
import { HOLIDAY_GREETINGS } from "./lib/holidayGreetings.mjs";
import { IDEA_GROUPS, PLAN_CATEGORY_KEYS, randomIdea } from "./lib/postIdeas.mjs";
import { useAuth, api } from "./auth/AuthContext.jsx";
import { ContentDay, ContentDayCard, readOpenContentDay, writeOpenContentDay } from "./ContentDay.jsx";

// Purely a planning/tracking calendar — PostKey has no social API
// integration, so nothing here actually publishes anything. It just helps
// an agent decide what to post and when.

// One color for every holiday, shared only with the Holiday category, so a
// marked day reads as "holiday" before the icon says which.
const HOLIDAY_COLOR = "#C81E5B";

const CATEGORIES = {
  listing: { label: "Listing", color: ACCENT },
  buyer: { label: "Buyer tips", color: "#0B8A9E" },
  seller: { label: "Seller tips", color: "#B8860B" },
  community: { label: "Community", color: "#0F9D58" },
  holiday: { label: "Holiday", color: HOLIDAY_COLOR },
  promo: { label: "Promo", color: "#E8792E" },
  bts: { label: "Behind the scenes", color: "#7B3FE4" },
};
const CATEGORY_KEYS = PLAN_CATEGORY_KEYS;
// Recurring topics repeat monthly, which no holiday does.
const RECURRING_CATEGORY_KEYS = CATEGORY_KEYS.filter((key) => key !== "holiday");
// The idea picker also lists the holidays. They stay out of IDEA_GROUPS itself
// so auto-fill and "Random idea" never suggest one on the wrong day.
const PICKER_GROUPS = [
  ...IDEA_GROUPS,
  { category: "holiday", label: "Holidays", ideas: HOLIDAY_GREETINGS.map((h) => h.name) },
];
// Only these categories map to a tool PostKey can actually build the
// post in — Promo has nowhere to hand off to yet.
const HANDOFF_TOOL = { listing: "listings", buyer: "community", seller: "community", community: "community", holiday: "community", bts: "community" };
const HANDOFF_FIELD = { listing: "address", buyer: "subject", seller: "subject", community: "subject", holiday: "holiday", bts: "subject" };

// Keyed by the names in lib/holidays.mjs. Anything missing gets the party popper.
const HOLIDAY_ICONS = {
  "New Year's Day": PartyPopper,
  "Martin Luther King Jr. Day": HeartHandshake,
  "Valentine's Day": Heart,
  "Presidents' Day": Landmark,
  "St. Patrick's Day": Clover,
  "Easter": Egg,
  "Mother's Day": Flower2,
  "Memorial Day": Flag,
  "Father's Day": Trophy,
  "Juneteenth": Star,
  "Independence Day": Rocket,
  "Labor Day": Hammer,
  "Halloween": Ghost,
  "Veterans Day": Medal,
  "Thanksgiving": Drumstick,
  "Christmas": TreePine,
  "New Year's Eve": Wine,
  "Lunar New Year": Sparkles,
  "Ramadan": Moon,
  "Eid al-Fitr": MoonStar,
  "Passover": Sprout,
  "Cinco de Mayo": Music,
  "Rosh Hashanah": Apple,
  "Columbus Day": Ship,
  "Indigenous Peoples' Day": Feather,
  "Diwali": Lamp,
  "Hanukkah": Flame,
  "Kwanzaa": Wheat,
};

function pad2(n) { return String(n).padStart(2, "0"); }
function toDateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function monthKeyOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; }
function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }

// "Thu, Nov 26 · in 12 days" — the countdown is the part that makes a
// holiday actionable, since "is that soon enough to still plan for?" is the
// actual question being asked.
function formatHolidayDate(iso, todayKey) {
  const d = new Date(iso + "T00:00:00");
  const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const days = Math.round((Date.parse(iso + "T00:00:00") - Date.parse(todayKey + "T00:00:00")) / 86_400_000);
  if (days <= 0) return `${label} · today`;
  if (days === 1) return `${label} · tomorrow`;
  return `${label} · in ${days} days`;
}

function formatDay(iso, todayKey) {
  const d = new Date(iso + "T00:00:00");
  return {
    num: `${d.toLocaleDateString("en-US", { weekday: "short" })} ${d.getDate()}`,
    dow: iso === todayKey ? "Today" : d.toLocaleDateString("en-US", { weekday: "long" }),
  };
}

function formatShortDate(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// "20th", "1st", "22nd" — for labeling a recurring topic's day of month.
function ordinal(n) {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function CategoryDot({ category, size = 8, hollow = false }) {
  const c = CATEGORIES[category] || CATEGORIES.community;
  return (
    <span
      className="inline-block rounded-full flex-shrink-0"
      style={{ width: size, height: size, backgroundColor: hollow ? "transparent" : c.color, border: hollow ? `1.5px solid ${c.color}` : "none" }}
    />
  );
}

function categoryLabel(category) {
  return (CATEGORIES[category] || CATEGORIES.community).label;
}

// The week view needs room for seven columns of post cards, so it's only
// offered on screens at least this wide (Tailwind's `sm`).
const WIDE_QUERY = "(min-width: 640px)";
function subscribeWide(onChange) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useIsWide() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false);
}

// Drag-to-move, shared by the agenda, week and month views. Native HTML5
// drag and drop, so it's a mouse/trackpad nicety — on touch screens the
// date field in the edit sheet is how a post moves.
const DRAG_TYPE = "application/x-postkey-post";
function postDragProps(post) {
  return {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData(DRAG_TYPE, String(post.id));
      e.dataTransfer.effectAllowed = "move";
    },
  };
}

export function ContentCalendar({ onSwitchTool, onGoHome }) {
  const { user, logout } = useAuth();
  const [view, setView] = useState("agenda");
  // Reopens an unfinished Content Day after a trip to another tool, unless
  // its month has since gone by.
  const [contentDay, setContentDay] = useState(() => (readOpenContentDay() || "") >= monthKeyOf(new Date()));
  const [focusMonth, setFocusMonth] = useState(() => (
    contentDay ? new Date(`${readOpenContentDay()}-01T00:00:00`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  ));
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [autofillNote, setAutofillNote] = useState("");
  const [clearArmed, setClearArmed] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [autofillLoading, setAutofillLoading] = useState(false);
  const [posts, setPosts] = useState([]);
  const [ideas, setIdeas] = useState([]);
  const [recurringTopics, setRecurringTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [editingRecurring, setEditingRecurring] = useState(null);
  const [editingIdea, setEditingIdea] = useState(null);
  const [showEarlier, setShowEarlier] = useState(false);
  // Agenda weeks the agent has opened or closed, by week index. A week that
  // isn't in here is closed, except the first one listed.
  const [weekToggles, setWeekToggles] = useState({});
  const [openPostId, setOpenPostId] = useState(null);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const [weekIndex, setWeekIndex] = useState(() => weekIndexOf(toDateKey(new Date())));
  const [dropTarget, setDropTarget] = useState(null);
  const isWide = useIsWide();
  const activeView = view === "week" && !isWide ? "agenda" : view;

  const today = new Date();
  const todayKey = toDateKey(today);
  const monthKey = monthKeyOf(focusMonth);
  const isCurrentMonth = monthKey === todayKey.slice(0, 7);

  function goToMonth(next) {
    setFocusMonth(next);
    // The week containing today when landing on the current month,
    // otherwise the month's first week.
    const nextKey = monthKeyOf(next);
    setWeekIndex(nextKey === todayKey.slice(0, 7) ? weekIndexOf(todayKey) : 0);
    setSelectedDay(null);
    setShowEarlier(false);
    setWeekToggles({});
    setOpenPostId(null);
    setAutofillNote("");
    setClearArmed(false);
    if (contentDay) writeOpenContentDay(nextKey);
  }

  function toggleContentDay(open) {
    writeOpenContentDay(open ? monthKey : null);
    setContentDay(open);
    window.scrollTo(0, 0);
  }

  // Holidays are computed, not fetched — they're deterministic, so there's
  // nothing to store or keep in sync.
  const holidayLookup = useMemo(() => holidayLabelsByDate(focusMonth.getFullYear()), [focusMonth]);
  // Scoped to whatever month is on screen — not always "today" — so paging
  // forward to December actually surfaces Christmas instead of whatever's
  // nearest to the real current date. Within the current month, still start
  // from today rather than the 1st, so an already-passed holiday this month
  // doesn't linger in the list.
  const nextHolidays = useMemo(() => {
    const planned = new Set(posts.map((p) => p.date));
    const monthStart = `${monthKey}-01`;
    const monthEnd = `${monthKey}-31`;
    const lowerBound = monthKey === todayKey.slice(0, 7) ? todayKey : monthStart;
    return upcomingHolidays(lowerBound, 40)
      .filter((h) => h.date >= todayKey && h.date <= monthEnd && !planned.has(h.date));
  }, [monthKey, todayKey, posts]);

  // Paging through months quickly leaves several loads in flight, and they
  // can finish out of order — without this, a slow response for a month
  // already paged away from would overwrite the one on screen.
  const currentMonthRef = useRef(monthKey);
  useEffect(() => {
    currentMonthRef.current = monthKey;
  }, [monthKey]);

  const loadPosts = useCallback(async () => {
    try {
      const data = await api(`/api/content/posts?month=${monthKey}`);
      if (currentMonthRef.current !== monthKey) return;
      setPosts(data.posts || []);
    } catch (err) {
      if (currentMonthRef.current !== monthKey) return;
      setError(err.message || "Couldn't load your content calendar.");
    }
  }, [monthKey]);

  const loadIdeas = useCallback(async () => {
    try {
      const data = await api("/api/content/ideas");
      setIdeas(data.ideas || []);
    } catch (err) {
      // Ideas are a secondary panel — a failed load there shouldn't block the
      // calendar itself, but it must not vanish silently either: that's how
      // the recurring-topics route went missing unnoticed.
      console.error("Loading content ideas failed", err);
    }
  }, []);

  const loadRecurringTopics = useCallback(async () => {
    try {
      const data = await api("/api/content/recurring");
      setRecurringTopics(data.topics || []);
    } catch (err) {
      // Same secondary-panel treatment as ideas — don't block the calendar over this.
      console.error("Loading recurring topics failed", err);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([loadPosts(), loadIdeas(), loadRecurringTopics()]).finally(() => setLoading(false));
  }, [loadPosts, loadIdeas, loadRecurringTopics]);

  const confirmedPosts = useMemo(() => posts.filter((p) => p.status === "confirmed"), [posts]);
  const confirmedCount = confirmedPosts.length;
  const postedCount = confirmedPosts.filter((p) => p.posted).length;
  const suggestedPosts = posts.filter((p) => p.status === "suggested");
  const suggestedCount = suggestedPosts.length;
  // Recurring topics are generated once per month, so clearing one would lose
  // it for good. Those are only dismissed one at a time.
  const clearablePosts = suggestedPosts.filter((p) => p.source !== "recurring");

  const daysInMonth = new Date(focusMonth.getFullYear(), focusMonth.getMonth() + 1, 0).getDate();
  const monthDayKeys = Array.from({ length: daysInMonth }, (_, i) => `${monthKey}-${pad2(i + 1)}`);
  const plannedDates = new Set(posts.map((p) => p.date));
  const openDaysCount = monthDayKeys.filter((k) => k >= todayKey && !plannedDates.has(k)).length;

  const breakdown = useMemo(() => {
    const counts = {};
    confirmedPosts.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([category, count]) => ({ category, count, pct: Math.round((count / total) * 100) }));
  }, [confirmedPosts]);
  const topCategory = breakdown[0]?.category;

  async function runBulk(method, targets, note, failMessage) {
    setBulkBusy(true);
    setClearArmed(false);
    try {
      await api(`/api/content/posts?ids=${targets.map((p) => p.id).join(",")}`, { method, ...(method === "PATCH" ? { body: "{}" } : {}) });
      setAutofillNote(note);
      // Clearing puts any saved ideas back on their list.
      await Promise.all([loadPosts(), loadIdeas()]);
    } catch (err) {
      setError(err.message || failMessage);
    } finally {
      setBulkBusy(false);
    }
  }

  function confirmAllSuggested() {
    const n = suggestedPosts.length;
    return runBulk("PATCH", suggestedPosts, `${n} post${n === 1 ? "" : "s"} added to your plan.`, "Couldn't confirm those suggestions.");
  }

  function clearAllSuggested() {
    if (!clearArmed) { setClearArmed(true); return; }
    const n = clearablePosts.length;
    const kept = suggestedCount - n;
    return runBulk(
      "DELETE",
      clearablePosts,
      `Cleared ${n} suggestion${n === 1 ? "" : "s"}.${kept ? " Your recurring topics were kept." : ""}`,
      "Couldn't clear those suggestions.",
    );
  }

  async function runAutofill() {
    setAutofillNote("");
    setClearArmed(false);
    setAutofillLoading(true);
    try {
      // Send our own local date: the server runs in UTC, and picking open
      // days by the UTC date would skip the day the agent is actually
      // looking at for anyone west of Greenwich late in their evening.
      const data = await api("/api/content/autofill", { method: "POST", body: JSON.stringify({ month: monthKey, today: todayKey }) });
      const added = data.posts?.length || 0;
      setAutofillNote(
        added === 0
          ? "No open days left to fill this month."
          : `Added ${added} suggestion${added === 1 ? "" : "s"} to your open days. Swap any for another idea, edit it to make it yours, or dismiss it. Nothing is planned until you confirm it.`,
      );
      // Auto-fill draws on saved ideas, so the ones it used leave that list.
      await Promise.all([loadPosts(), loadIdeas()]);
    } catch (err) {
      setError(err.message || "Couldn't generate suggestions.");
    } finally {
      setAutofillLoading(false);
    }
  }

  async function patchPost(id, changes, failMessage) {
    const prev = posts;
    setPosts((cur) => cur.map((p) => (p.id === id ? { ...p, ...changes } : p)));
    try {
      await api(`/api/content/posts?id=${id}`, { method: "PATCH", body: JSON.stringify(changes) });
    } catch (err) {
      setPosts(prev);
      setError(err.message || failMessage);
    }
  }

  async function movePost(id, date) {
    const post = posts.find((p) => p.id === id);
    if (!post || post.date === date) return;
    await patchPost(id, { date }, "Couldn't move that post.");
  }

  // Handlers for anything a post can be dropped on — a day in any view.
  function dropProps(dateKey) {
    return {
      onDragOver: (e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (dropTarget !== dateKey) setDropTarget(dateKey);
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDropTarget((t) => (t === dateKey ? null : t));
      },
      onDrop: (e) => {
        e.preventDefault();
        setDropTarget(null);
        const id = Number(e.dataTransfer.getData(DRAG_TYPE));
        if (Number.isInteger(id)) movePost(id, dateKey);
      },
    };
  }

  function confirmSuggested(id) {
    setOpenPostId((cur) => (cur === id ? null : cur));
    return patchPost(id, { status: "confirmed" }, "Couldn't confirm that post.");
  }

  function togglePosted(post) {
    return patchPost(post.id, { posted: !post.posted }, "Couldn't update that post.");
  }

  // Trades an auto-fill suggestion for another random idea in the same
  // category, skipping anything already on the month. It stays a suggestion.
  async function swapSuggested(post) {
    const idea = randomIdea({ category: post.category, exclude: posts.map((p) => p.title) });
    if (!idea) {
      setAutofillNote(`Every ${categoryLabel(post.category)} idea is already on this month. Edit this one to choose from another category.`);
      return;
    }
    await patchPost(post.id, idea, "Couldn't swap that suggestion.");
  }

  async function dismissSuggested(post) {
    const prev = posts;
    setPosts((cur) => cur.filter((p) => p.id !== post.id));
    try {
      await api(`/api/content/posts?id=${post.id}`, { method: "DELETE" });
      // Dismissing a suggestion made from a saved idea puts the idea back.
      if (post.source === "idea") loadIdeas();
    } catch (err) {
      setPosts(prev);
      setError(err.message || "Couldn't dismiss that post.");
    }
  }

  async function addIdeaToPlan(idea) {
    const prevIdeas = ideas;
    setIdeas((cur) => cur.filter((i) => i.id !== idea.id));
    try {
      // The new post can land in any month (the idea's own date), so reload
      // rather than appending it to a list that's scoped to this one.
      await api(`/api/content/ideas?id=${idea.id}`, { method: "PATCH", body: JSON.stringify({ today: todayKey }) });
      await loadPosts();
    } catch (err) {
      setIdeas(prevIdeas);
      setError(err.message || "Couldn't add that idea to your plan.");
    }
  }

  async function saveIdea() {
    const title = editingIdea.title.trim();
    if (!title) return;
    try {
      const data = await api("/api/content/ideas", {
        method: "POST",
        body: JSON.stringify({ title, category: editingIdea.category, targetDate: editingIdea.targetDate || null }),
      });
      setIdeas((cur) => [...cur, data.idea]);
      setEditingIdea(null);
    } catch (err) {
      setError(err.message || "Couldn't save that idea.");
    }
  }

  async function deleteIdea(id) {
    const prev = ideas;
    setIdeas((cur) => cur.filter((i) => i.id !== id));
    try {
      await api(`/api/content/ideas?id=${id}`, { method: "DELETE" });
    } catch (err) {
      setIdeas(prev);
      setError(err.message || "Couldn't delete that idea.");
    }
  }

  function openNewRecurring() {
    setEditingRecurring({ dayOfMonth: "1", title: "", category: "community" });
  }

  function openEditRecurring(topic) {
    setEditingRecurring({ ...topic, dayOfMonth: String(topic.dayOfMonth) });
  }

  async function saveRecurring() {
    if (!editingRecurring.title.trim()) return;
    // Kept as a string while typing so the field can be cleared and retyped;
    // only clamped to a real day here.
    const dayOfMonth = Math.min(31, Math.max(1, Math.round(Number(editingRecurring.dayOfMonth)) || 1));
    const fields = { dayOfMonth, title: editingRecurring.title.trim(), category: editingRecurring.category };
    try {
      if (editingRecurring.id) {
        // Edits apply to months not generated yet — posts already on the
        // calendar are left as they are, so only the list needs updating.
        const data = await api(`/api/content/recurring?id=${editingRecurring.id}`, { method: "PATCH", body: JSON.stringify(fields) });
        setRecurringTopics((cur) => cur.map((t) => (t.id === data.topic.id ? data.topic : t)).sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.id - b.id));
        setEditingRecurring(null);
        return;
      }
      await api("/api/content/recurring", { method: "POST", body: JSON.stringify(fields) });
      setEditingRecurring(null);
      // A new rule may cover a day already in the currently-viewed month —
      // reload both so it shows up immediately instead of on next fetch.
      await Promise.all([loadRecurringTopics(), loadPosts()]);
    } catch (err) {
      setError(err.message || "Couldn't save that recurring topic.");
    }
  }

  async function toggleRecurring(topic) {
    const prev = recurringTopics;
    setRecurringTopics((cur) => cur.map((t) => (t.id === topic.id ? { ...t, active: !t.active } : t)));
    try {
      await api(`/api/content/recurring?id=${topic.id}`, { method: "PATCH", body: JSON.stringify({ active: !topic.active }) });
    } catch (err) {
      setRecurringTopics(prev);
      setError(err.message || "Couldn't update that recurring topic.");
    }
  }

  async function deleteRecurring(id) {
    const prev = recurringTopics;
    setRecurringTopics((cur) => cur.filter((t) => t.id !== id));
    try {
      await api(`/api/content/recurring?id=${id}`, { method: "DELETE" });
    } catch (err) {
      setRecurringTopics(prev);
      setError(err.message || "Couldn't delete that recurring topic.");
    }
  }

  function dayInfo(dateKey) {
    return {
      date: dateKey,
      ...formatDay(dateKey, todayKey),
      posts: posts.filter((p) => p.date === dateKey),
      holiday: holidayLookup.get(dateKey),
    };
  }

  // In the current month the agenda starts at today, but posts from earlier
  // in the month still need marking as posted — they're one tap away rather
  // than only reachable from the Profile page.
  const earlierDays = isCurrentMonth
    ? monthDayKeys.filter((k) => k < todayKey).map(dayInfo).filter((d) => d.posts.length > 0)
    : [];
  const earlierPostCount = earlierDays.reduce((n, d) => n + d.posts.length, 0);
  const days = monthDayKeys.filter((k) => !isCurrentMonth || k >= todayKey).map(dayInfo);
  const weeks = agendaWeeks(days, todayKey);
  const isWeekOpen = (week) => weekToggles[week.index] ?? week === weeks[0];
  const allWeeksOpen = weeks.every(isWeekOpen);

  function setWeekOpen(index, open) {
    setWeekToggles((cur) => ({ ...cur, [index]: open }));
  }

  // A post that was just planned or moved shouldn't land out of sight in a
  // closed week.
  function showWeekOf(dateKey) {
    if (dateKey.startsWith(monthKey)) setWeekOpen(weekIndexOf(dateKey), true);
  }

  function openNewPost(dateKey, holiday) {
    setEditing(newPostFor(dateKey || todayKey, posts, holiday));
  }

  function openEditPost(post) {
    setEditing({ ...post });
  }

  // Saving an edit to a suggestion also confirms it — adjusting the title or
  // date is the agent deciding to keep it.
  function postBody() {
    const body = { title: editing.title.trim(), date: editing.date, category: editing.category };
    if (editing.id) {
      body.posted = !!editing.posted;
      if (editing.status === "suggested") body.status = "confirmed";
    } else {
      body.status = "confirmed";
    }
    return body;
  }

  function persistPost() {
    return editing.id
      ? api(`/api/content/posts?id=${editing.id}`, { method: "PATCH", body: JSON.stringify(postBody()) })
      : api("/api/content/posts", { method: "POST", body: JSON.stringify(postBody()) });
  }

  async function savePost() {
    if (!editing.title.trim()) return;
    try {
      await persistPost();
      setEditing(null);
      showWeekOf(editing.date);
      await loadPosts();
    } catch (err) {
      setError(err.message || "Couldn't save that post.");
    }
  }

  async function deletePost() {
    try {
      await api(`/api/content/posts?id=${editing.id}`, { method: "DELETE" });
      setPosts((cur) => cur.filter((p) => p.id !== editing.id));
      setEditing(null);
    } catch (err) {
      setError(err.message || "Couldn't delete that post.");
    }
  }

  async function createPostInTool() {
    if (!editing.title.trim()) return;
    const tool = HANDOFF_TOOL[editing.category];
    if (!tool) return;
    try {
      await persistPost();
    } catch (err) {
      // Stay put rather than leave the planner with the entry silently unsaved.
      setError(err.message || "Couldn't save that post.");
      setEditing(null);
      return;
    }
    setEditing(null);
    openInTool(editing);
  }

  // Opens the tool that builds this kind of post, with its title filled in.
  function openInTool({ category, title, date }) {
    const tool = HANDOFF_TOOL[category];
    writePostHandoff({ tool, field: HANDOFF_FIELD[category], value: title.trim(), date });
    onSwitchTool(tool);
  }

  const rowHandlers = { onConfirm: confirmSuggested, onDismiss: dismissSuggested, onSwap: swapSuggested, onEdit: openEditPost, onTogglePosted: togglePosted };
  const dnd = { dropProps, dropTarget, enabled: isWide };
  const agendaProps = {
    todayKey,
    onAdd: openNewPost,
    openPostId,
    onTogglePost: (id) => setOpenPostId((cur) => (cur === id ? null : id)),
    handlers: rowHandlers,
    dnd,
  };
  const selected = selectedDay && selectedDay.startsWith(monthKey) ? dayInfo(selectedDay) : null;

  // Shared by the calendar and Content Day.
  const monthNav = (
    <div className="flex items-center justify-center gap-2 mb-4 sm:mb-6">
      <button type="button" onClick={() => goToMonth(addMonths(focusMonth, -1))} disabled={contentDay && isCurrentMonth} className="press-fx flex items-center justify-center rounded-lg disabled:opacity-30" style={{ border: `2px solid ${UI.ink}`, width: 44, height: 44 }} aria-label="Previous month">
        <ChevronLeft size={16} color={UI.ink} />
      </button>
      <h2 className="font-body text-sm font-semibold text-center" style={{ minWidth: "9rem" }} aria-live="polite">
        {focusMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
      </h2>
      <button type="button" onClick={() => goToMonth(addMonths(focusMonth, 1))} className="press-fx flex items-center justify-center rounded-lg" style={{ border: `2px solid ${UI.ink}`, width: 44, height: 44 }} aria-label="Next month">
        <ChevronRight size={16} color={UI.ink} />
      </button>
      {!isCurrentMonth && (
        <button
          type="button"
          onClick={() => goToMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
          className="press-fx font-body text-xs font-bold px-3 rounded-lg"
          style={{ minHeight: 44, color: ACCENT, border: `1.5px solid ${UI.line}` }}
        >
          Today
        </button>
      )}
    </div>
  );

  const errorBox = error && (
    <div role="alert" className="flex items-start gap-2 rounded-lg p-3 mb-4 font-body text-sm" style={{ background: mixWithWhite("#C0392B", 0.9), color: "#C0392B" }}>
      <span className="flex-1">{error}</span>
      <button onClick={() => setError("")} className="press-fx flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44, margin: "-12px -12px -12px 0" }} aria-label="Dismiss error">
        <X size={14} />
      </button>
    </div>
  );

  const planActions = (
    <div className="flex items-center gap-3.5 mb-2">
      <button
        onClick={() => openNewPost(selected?.date && selected.date >= todayKey ? selected.date : contentDay && !isCurrentMonth ? monthDayKeys[0] : todayKey)}
        className="press-fx flex-1 rounded-lg font-body text-sm font-bold transition"
        style={{ minHeight: 44, background: ACCENT, color: WHITE, border: `2.5px solid ${UI.ink}`, boxShadow: `3px 3px 0 ${UI.ink}` }}
      >
        + Plan a post
      </button>
      <button
        onClick={runAutofill}
        disabled={autofillLoading || openDaysCount === 0}
        className="press-fx flex items-center justify-center gap-1 font-body text-sm font-semibold whitespace-nowrap disabled:opacity-50 px-1"
        style={{ color: ACCENT, minHeight: 44 }}
        title="Adds about 3 suggested posts a week to open days, mixed across categories, with holidays kept for their own post — nothing is planned until you confirm each one"
      >
        <Sparkles size={14} />
        {autofillLoading ? "Filling…" : "Auto-fill month"}
      </button>
    </div>
  );

  const autofillNoteBox = autofillNote && (
    <div className="flex items-start gap-2 rounded-lg p-3 mb-4" role="status" style={{ background: mixWithWhite(ACCENT, 0.93), border: `1px solid ${mixWithWhite(ACCENT, 0.5)}` }}>
      <Info size={15} className="flex-shrink-0 mt-0.5" style={{ color: ACCENT }} />
      <p className="font-body text-xs leading-relaxed flex-1" style={{ color: UI.ink }}>{autofillNote}</p>
      <button onClick={() => setAutofillNote("")} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-12px -12px -12px 0" }} aria-label="Dismiss">
        <X size={13} />
      </button>
    </div>
  );

  const suggestionBar = !loading && suggestedCount > 0 && (
    <div className="flex items-center gap-2 mb-4 flex-wrap">
      <span className="font-body text-xs font-semibold flex-1 whitespace-nowrap" style={{ color: UI.inkSoft }}>
        {suggestedCount} suggestion{suggestedCount === 1 ? "" : "s"}
      </span>
      <button type="button" onClick={confirmAllSuggested} disabled={bulkBusy} className="press-fx inline-flex items-center gap-1 font-body text-xs font-bold rounded-md px-3 disabled:opacity-50" style={{ minHeight: 44, background: ACCENT, color: WHITE }}>
        <Check size={13} /> Confirm all
      </button>
      {clearablePosts.length > 0 && (
        <button
          type="button"
          onClick={clearAllSuggested}
          onBlur={() => setClearArmed(false)}
          disabled={bulkBusy}
          className="press-fx font-body text-xs font-bold rounded-md px-3 disabled:opacity-50"
          style={{ minHeight: 44, border: `1px solid ${clearArmed ? "#C0392B" : UI.line}`, color: clearArmed ? "#C0392B" : UI.ink, background: UI.card }}
        >
          {clearArmed ? `Tap again to clear ${clearablePosts.length}` : "Clear all"}
        </button>
      )}
    </div>
  );

  const postModal = editing && (
    <PostModal
      editing={editing}
      setEditing={setEditing}
      onSave={savePost}
      onDelete={editing.id ? deletePost : null}
      onCreatePost={HANDOFF_TOOL[editing.category] ? createPostInTool : null}
      onClose={() => setEditing(null)}
    />
  );

  if (contentDay) {
    const monthLabel = focusMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    return (
      <div className="min-h-dvh" style={{ background: UI.page, color: UI.ink }}>
        <TopNav active="calendar" onSwitch={onSwitchTool} userName={user?.fullName} onLogout={logout} onLogoClick={onGoHome} />
        <main className="max-w-3xl mx-auto px-3 sm:px-6 py-4 sm:py-10">
          <button type="button" onClick={() => toggleContentDay(false)} className="press-fx inline-flex items-center gap-1 font-body text-xs font-bold" style={{ color: ACCENT, minHeight: 44 }}>
            <ChevronLeft size={14} /> Back to calendar
          </button>
          <div className="mb-4">
            <h1 className="font-display font-bold" style={{ color: UI.ink, fontSize: "1.85rem" }}>Content Day</h1>
            <p className="font-body text-sm mt-1" style={{ color: UI.inkSoft }}>
              Set aside one day, and get a month of posts ready to go.
            </p>
          </div>
          {monthNav}
          {errorBox}
          <ContentDay
            key={monthKey}
            month={monthKey}
            monthLabel={monthLabel}
            posts={posts}
            todayKey={todayKey}
            loading={loading}
            canCreate={(post) => !!HANDOFF_TOOL[post.category]}
            onCreate={openInTool}
          >
            {planActions}
            {autofillNoteBox}
            {suggestionBar}
            {suggestedPosts.map((post) => (
              <div key={post.id}>
                <div className="font-body text-xs font-semibold mt-3" style={{ color: UI.inkSoft }}>{formatDay(post.date, todayKey).num}</div>
                <PostRow post={post} {...rowHandlers} />
              </div>
            ))}
          </ContentDay>
        </main>
        {postModal}
      </div>
    );
  }

  return (
    <div className="min-h-dvh" style={{ background: UI.page, color: UI.ink }}>
      <TopNav active="calendar" onSwitch={onSwitchTool} userName={user?.fullName} onLogout={logout} onLogoClick={onGoHome} />

      <main className={`${activeView === "week" ? "max-w-5xl" : "max-w-3xl"} mx-auto px-3 sm:px-6 py-4 sm:py-10`}>
        <div className="mb-4">
          <h1 className="font-display font-bold" style={{ color: UI.ink, fontSize: "1.85rem" }}>Planner</h1>
          <p className="font-body text-sm mt-1" style={{ color: UI.inkSoft }}>
            Plan your content and stay consistent — publishing still happens on your social platforms.
          </p>
        </div>

        <RotatingTip tips={PLANNER_TIPS} storageKey="postkey.tip.planner" />

        {monthNav}
        {errorBox}

        {/* View toggle */}
        <div className="flex rounded-lg p-1 mb-4" style={{ background: UI.stone, border: `2px solid ${UI.ink}` }} role="tablist">
          {(isWide ? ["agenda", "week", "month"] : ["agenda", "month"]).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={activeView === v}
              onClick={() => setView(v)}
              className="press-fx flex-1 font-body text-sm font-bold rounded-md capitalize transition"
              style={{ minHeight: 44, background: activeView === v ? ACCENT : "transparent", color: activeView === v ? WHITE : UI.inkSoft }}
            >
              {v}
            </button>
          ))}
        </div>

        {/* Summary */}
        <div className="rounded-2xl p-4 mb-4" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
          <button className="w-full flex items-start justify-between text-left" onClick={() => setSummaryOpen((v) => !v)} aria-expanded={summaryOpen}>
            <div>
              <div className="font-body text-sm font-semibold" style={{ color: UI.ink }}>
                {confirmedCount} planned
                <span className="mx-1.5" style={{ color: UI.line }}>·</span>
                {postedCount} posted
                <span className="mx-1.5" style={{ color: UI.line }}>·</span>
                {openDaysCount} open day{openDaysCount === 1 ? "" : "s"}
              </div>
              <div className="font-body text-xs mt-0.5" style={{ color: UI.inkSoft }}>
                {suggestedCount > 0
                  ? `${suggestedCount} suggestion${suggestedCount === 1 ? "" : "s"} waiting for you to confirm`
                  : "Open days have no post scheduled yet"}
              </div>
            </div>
            <ChevronDown size={18} style={{ color: UI.inkSoft, flexShrink: 0, transform: summaryOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
          </button>

          {summaryOpen && (
            <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${UI.line}` }}>
              <div className="font-body text-xs mb-2" style={{ color: UI.inkSoft }}>
                {topCategory ? `Your planned content is mostly ${categoryLabel(topCategory)}` : "No posts planned yet"}
              </div>
              {breakdown.map(({ category, count, pct }) => (
                <div key={category} className="flex items-center gap-2 py-1 font-body text-sm">
                  <CategoryDot category={category} />
                  <span className="flex-1" style={{ color: UI.ink }}>{categoryLabel(category)}</span>
                  <span className="flex-1 h-1.5 rounded-full overflow-hidden max-w-[80px]" style={{ background: UI.stone }}>
                    <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: CATEGORIES[category]?.color }} />
                  </span>
                  <span className="tabular-nums w-4 text-right" style={{ color: UI.inkSoft }}>{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {monthKey >= todayKey.slice(0, 7) && <ContentDayCard onStart={() => toggleContentDay(true)} />}

        {/* Upcoming holidays — the ones with nothing planned yet, since a
            holiday already covered isn't a prompt to act on. */}
        {nextHolidays.length > 0 && (
          <div className="rounded-2xl p-4 mb-4" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="flex items-center justify-center rounded-full flex-shrink-0" style={{ width: 26, height: 26, background: mixWithWhite(ACCENT, 0.85) }}>
                <PartyPopper size={14} style={{ color: ACCENT }} />
              </span>
              <div>
                <h3 className="font-display font-bold text-[15px] leading-tight" style={{ color: UI.ink }}>Post-worthy days ahead</h3>
                <p className="font-body text-xs mt-0.5" style={{ color: UI.inkSoft }}>Nothing planned for these yet — worth grabbing before they pass.</p>
              </div>
            </div>
            {nextHolidays.map((holiday) => (
              <div
                key={`${holiday.date} ${holiday.name}`}
                className="flex items-center gap-2 py-1.5"
                style={{ borderTop: `1px solid ${UI.line}` }}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-body text-sm font-medium truncate" style={{ color: UI.ink }}>{holiday.name}</div>
                  <div className="font-body text-xs" style={{ color: UI.inkSoft }}>{formatHolidayDate(holiday.date, todayKey)}</div>
                </div>
                <button
                  onClick={() => openNewPost(holiday.date, holiday.name)}
                  className="press-fx font-body text-xs font-bold px-3 rounded-full flex-shrink-0"
                  style={{ minHeight: 40, background: UI.stone, color: ACCENT }}
                >
                  Plan it
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Actions */}
        {planActions}
        {autofillNoteBox}
        {suggestionBar}

        {loading ? (
          <p className="font-body text-sm" style={{ color: UI.inkSoft }}>Loading…</p>
        ) : activeView === "agenda" ? (
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-body text-[13px] font-semibold" style={{ color: UI.ink }}>{isCurrentMonth ? "Upcoming posts" : "Posts this month"}</h3>
              {weeks.length > 1 && (
                <button
                  type="button"
                  onClick={() => setWeekToggles(Object.fromEntries(weeks.map((w) => [w.index, !allWeeksOpen])))}
                  className="press-fx font-body text-xs font-bold px-1"
                  style={{ color: ACCENT, minHeight: 44 }}
                >
                  {allWeeksOpen ? "Close all weeks" : "Open all weeks"}
                </button>
              )}
            </div>

            {earlierPostCount > 0 && (
              <div className="mb-1">
                <button
                  onClick={() => setShowEarlier((v) => !v)}
                  className="press-fx flex items-center gap-1 font-body text-xs font-bold"
                  style={{ color: ACCENT, minHeight: 44 }}
                  aria-expanded={showEarlier}
                >
                  <ChevronDown size={14} style={{ transform: showEarlier ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
                  {showEarlier ? "Hide" : "Show"} earlier this month ({earlierPostCount} post{earlierPostCount === 1 ? "" : "s"})
                </button>
                {showEarlier && (
                  <div className="rounded-2xl overflow-hidden mb-3" style={{ border: `1.5px solid ${UI.line}`, background: UI.card }}>
                    {earlierDays.map((day) => <AgendaDay key={day.date} day={day} {...agendaProps} />)}
                  </div>
                )}
              </div>
            )}

            {weeks.length > 0 ? (
              <div className="rounded-2xl overflow-hidden" style={{ border: `2px solid ${UI.ink}`, background: UI.card }}>
                {weeks.map((week, i) => (
                  <AgendaWeek
                    key={week.index}
                    week={week}
                    first={i === 0}
                    open={isWeekOpen(week)}
                    onSetOpen={(open) => setWeekOpen(week.index, open)}
                    {...agendaProps}
                  />
                ))}
              </div>
            ) : <p className="font-body text-sm" style={{ color: UI.inkSoft }}>Nothing left this month.</p>}
          </div>
        ) : activeView === "week" ? (
          <WeekView
            posts={posts}
            focusMonth={focusMonth}
            weekIndex={weekIndex}
            setWeekIndex={setWeekIndex}
            todayKey={todayKey}
            holidayLookup={holidayLookup}
            onAdd={openNewPost}
            handlers={rowHandlers}
            dnd={dnd}
          />
        ) : (
          <>
            <MonthView
              posts={posts}
              focusMonth={focusMonth}
              todayKey={todayKey}
              holidayLookup={holidayLookup}
              selectedDay={selected?.date}
              onDayClick={setSelectedDay}
              dnd={dnd}
            />
            {selected ? (
              <div className="rounded-xl p-3 mt-3" style={{ border: `1.5px solid ${UI.line}`, background: UI.card }}>
                <DayDetail day={selected} todayKey={todayKey} onAdd={openNewPost} handlers={rowHandlers} />
                {selected.posts.length > 0 && (
                  <button onClick={() => openNewPost(selected.date)} className="press-fx font-body text-xs font-bold px-1" style={{ color: ACCENT, minHeight: 44 }}>+ Add another post</button>
                )}
              </div>
            ) : (
              <p className="font-body text-xs text-center mt-2.5" style={{ color: UI.inkSoft }}>
                {isWide ? "Click a day to see or plan its posts, or drag a post onto another day to move it" : "Tap a day to see or plan its posts"}
              </p>
            )}
          </>
        )}

        {/* Ideas */}
        <FoldSection
          title="Saved ideas"
          count={ideas.length}
          open={ideasOpen}
          onToggle={() => setIdeasOpen((v) => !v)}
          onAdd={() => { setIdeasOpen(true); setEditingIdea({ title: "", category: "community", targetDate: "" }); }}
        >
        {ideas.length === 0 ? (
          <p className="font-body text-sm" style={{ color: UI.inkSoft }}>
            No saved ideas yet — jot down anything you want to post about someday, and add it to your plan when you're ready.
          </p>
        ) : ideas.map((idea) => (
          <div key={idea.id} className="flex items-center gap-3 rounded-xl p-3 mb-2" style={{ border: `1px solid ${UI.line}` }}>
            <div className="flex-1 min-w-0">
              <div className="font-body text-[13.5px] font-medium leading-snug" style={{ color: UI.ink }}>{idea.title}</div>
              <span className="inline-flex items-center gap-1.5 font-body text-xs mt-1" style={{ color: UI.inkSoft }}>
                <CategoryDot category={idea.category} />
                {categoryLabel(idea.category)}
                {idea.targetDate && ` · ${formatShortDate(idea.targetDate)}`}
              </span>
            </div>
            <button
              onClick={() => addIdeaToPlan(idea)}
              className="press-fx font-body text-xs font-bold rounded-md px-2.5 whitespace-nowrap flex-shrink-0"
              style={{ minHeight: 44, border: `1px solid ${ACCENT}`, color: ACCENT, background: UI.card }}
              title={idea.targetDate ? `Adds a suggestion on ${formatShortDate(idea.targetDate)}` : "Adds a suggestion for today"}
            >
              Add to plan
            </button>
            <button onClick={() => deleteIdea(idea.id)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-10px -10px -10px 0" }} aria-label="Delete idea">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        </FoldSection>

        {/* Recurring topics */}
        <FoldSection
          title="Recurring topics"
          count={recurringTopics.length}
          open={recurringOpen}
          onToggle={() => setRecurringOpen((v) => !v)}
          onAdd={() => { setRecurringOpen(true); openNewRecurring(); }}
        >
        {recurringTopics.length === 0 ? (
          <p className="font-body text-sm" style={{ color: UI.inkSoft }}>
            No recurring topics yet — e.g. "the 20th of every month, post a this-or-that."
          </p>
        ) : recurringTopics.map((topic) => (
          <div key={topic.id} className="flex items-center gap-3 rounded-xl p-3 mb-2" style={{ border: `1px solid ${UI.line}`, opacity: topic.active ? 1 : 0.55 }}>
            <Repeat size={15} className="flex-shrink-0" style={{ color: UI.inkSoft }} />
            <div className="flex-1 min-w-0">
              <div className="font-body text-[13.5px] font-medium leading-snug" style={{ color: UI.ink }}>{topic.title}</div>
              <span className="inline-flex items-center gap-1.5 font-body text-xs mt-1" style={{ color: UI.inkSoft }}>
                <CategoryDot category={topic.category} />
                {categoryLabel(topic.category)} · {ordinal(topic.dayOfMonth)} of every month
              </span>
            </div>
            <button
              onClick={() => toggleRecurring(topic)}
              className="press-fx font-body text-xs font-bold rounded-md px-2.5 whitespace-nowrap flex-shrink-0"
              style={{ minHeight: 44, border: `1px solid ${UI.line}`, color: UI.ink, background: UI.card }}
            >
              {topic.active ? "Pause" : "Resume"}
            </button>
            <button onClick={() => openEditRecurring(topic)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-10px 0" }} aria-label="Edit recurring topic">
              <Pencil size={15} />
            </button>
            <button onClick={() => deleteRecurring(topic.id)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-10px -10px -10px 0" }} aria-label="Delete recurring topic">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        </FoldSection>
      </main>

      {postModal}

      {editingRecurring && (
        <RecurringTopicModal
          editing={editingRecurring}
          setEditing={setEditingRecurring}
          onSave={saveRecurring}
          onClose={() => setEditingRecurring(null)}
        />
      )}

      {editingIdea && (
        <IdeaModal
          editing={editingIdea}
          setEditing={setEditingIdea}
          onSave={saveIdea}
          onClose={() => setEditingIdea(null)}
        />
      )}
    </div>
  );
}

// A titled list that starts closed, so the planner's side lists don't add to
// the length of the page until they're wanted.
function FoldSection({ title, count, open, onToggle, onAdd, children }) {
  return (
    <section className="mt-3">
      <div className="flex items-center justify-between">
        <h3 className="flex-1">
          <button type="button" onClick={onToggle} aria-expanded={open} className="press-fx w-full flex items-center gap-1.5 text-left font-body text-[13px] font-semibold" style={{ color: UI.ink, minHeight: 44 }}>
            <ChevronDown size={15} style={{ color: UI.inkSoft, transform: open ? "none" : "rotate(-90deg)", transition: "transform 0.15s" }} />
            {title}
            {count > 0 && <span className="font-normal" style={{ color: UI.inkSoft }}>({count})</span>}
          </button>
        </h3>
        <button type="button" onClick={onAdd} className="press-fx font-body text-xs font-bold px-2" style={{ color: ACCENT, minHeight: 44 }} aria-label={`Add to ${title.toLowerCase()}`}>+ Add</button>
      </div>
      {open && <div className="mt-1">{children}</div>}
    </section>
  );
}

// One week of the agenda: a header that sums the week up, and its days when open.
function AgendaWeek({ week, first, open, onSetOpen, ...dayProps }) {
  const { todayKey, onAdd, dnd } = dayProps;
  const { days, label, planned, suggested } = week;
  const from = days[0].date;
  const to = days[days.length - 1].date;
  const range = from === to ? formatShortDate(from) : formatDateRange(from, to);
  const holidays = days.filter((d) => d.holiday);
  // Dragging a post over a closed week opens it, so its days can be dropped on.
  const openOnDrag = dnd.enabled && !open
    ? { onDragEnter: (e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) onSetOpen(true); } }
    : {};

  return (
    <section style={first ? undefined : { borderTop: `1px solid ${UI.line}` }}>
      <h4>
        <button
          type="button"
          onClick={() => onSetOpen(!open)}
          aria-expanded={open}
          className="w-full flex items-center gap-2 px-3 py-2 text-left"
          style={{ minHeight: 52, background: open ? UI.stone : "transparent" }}
          {...openOnDrag}
        >
          <ChevronDown size={16} className="flex-shrink-0" style={{ color: UI.inkSoft, transform: open ? "none" : "rotate(-90deg)", transition: "transform 0.15s" }} />
          <span className="flex-1 min-w-0 font-body text-sm font-semibold" style={{ color: UI.ink }}>
            {label || range}
            {label && <span className="font-normal text-xs ml-1.5 whitespace-nowrap" style={{ color: UI.inkSoft }}>{range}</span>}
          </span>
          {!open && holidays.map((d) => <span key={d.date} title={d.holiday}><HolidayBadge name={d.holiday} /><span className="sr-only">{d.holiday}</span></span>)}
          <span className="font-body text-xs text-right flex-shrink-0" style={{ color: UI.inkSoft }}>
            {planned > 0 && `${planned} planned`}
            {planned > 0 && suggested > 0 && " · "}
            {suggested > 0 && <span className="font-bold" style={{ color: ACCENT }}>{suggested} to review</span>}
            {planned + suggested === 0 && "Nothing planned"}
          </span>
        </button>
      </h4>
      {open && groupAgendaDays(days, todayKey).map((item) => (
        item.type === "day" ? (
          <AgendaDay key={item.day.date} day={item.day} {...dayProps} />
        ) : (
          <AgendaOpenRow
            key={item.days[0].date}
            label={formatDateRange(item.days[0].date, item.days[item.days.length - 1].date)}
            note={`${item.days.length} open days`}
            onAdd={item.days[0].date >= todayKey ? () => onAdd(item.days[0].date) : null}
          />
        )
      ))}
    </section>
  );
}

function AgendaOpenRow({ label, note, onAdd }) {
  return (
    <div className="flex items-center gap-2.5 pl-3 pr-1" style={{ borderTop: `1px solid ${UI.line}`, minHeight: 44 }}>
      <span className="font-body text-[13px] font-semibold whitespace-nowrap" style={{ color: UI.inkSoft }}>{label}</span>
      <span className="flex-1 font-body text-xs" style={{ color: UI.inkSoft }}>{note}</span>
      {onAdd && <button type="button" onClick={onAdd} className="press-fx font-body text-xs font-bold px-2" style={{ color: ACCENT, minHeight: 44 }} aria-label={`Plan a post, ${label}`}>+ Add</button>}
    </div>
  );
}

// One day of the agenda: the date down the left, one line per post beside it.
function AgendaDay({ day, todayKey, onAdd, openPostId, onTogglePost, handlers, dnd }) {
  const isToday = day.date === todayKey;
  const isDrop = dnd.dropTarget === day.date;
  // The holiday's own post already names it.
  const showHoliday = day.holiday && !day.posts.some((p) => p.title === day.holiday);
  const canAdd = day.date >= todayKey;
  return (
    <div
      className="flex gap-2 pl-3"
      style={{
        borderTop: `1px solid ${UI.line}`,
        background: isDrop ? mixWithWhite(ACCENT, 0.88) : day.holiday ? mixWithWhite(HOLIDAY_COLOR, 0.93) : undefined,
      }}
      {...(dnd.enabled ? dnd.dropProps(day.date) : {})}
    >
      <div className="flex-shrink-0 font-body text-[13px] font-semibold leading-tight flex flex-col justify-center" style={{ width: 50, height: 44, color: isToday ? ACCENT : UI.ink }}>
        {day.num}
        {isToday && <span className="text-[10.5px] font-bold">Today</span>}
      </div>
      <div className="flex-1 min-w-0">
        {(showHoliday || day.posts.length === 0) && (
          <div className="flex items-center gap-2 pr-1" style={{ minHeight: 44 }}>
            {showHoliday && <HolidayBadge name={day.holiday} />}
            <span className="flex-1 min-w-0 font-body text-sm" style={showHoliday ? { color: HOLIDAY_COLOR, fontWeight: 700 } : { color: UI.inkSoft }}>
              {showHoliday ? day.holiday : "No post planned"}
            </span>
            {day.posts.length === 0 && canAdd && (
              <button type="button" onClick={() => onAdd(day.date)} className="press-fx font-body text-xs font-bold px-2" style={{ color: ACCENT, minHeight: 44 }} aria-label={`Plan a post, ${day.num}`}>+ Add</button>
            )}
          </div>
        )}
        {day.posts.map((post) => (
          <AgendaRow key={post.id} post={post} open={openPostId === post.id} onToggle={() => onTogglePost(post.id)} draggable={dnd.enabled} {...handlers} />
        ))}
      </div>
    </div>
  );
}

// A post as one line with its most likely action on the right. Tapping the
// line shows the full title and everything else that can be done with it.
function AgendaRow({ post, open, onToggle, draggable, onConfirm, onDismiss, onSwap, onEdit, onTogglePosted }) {
  const suggested = post.status === "suggested";
  const secondary = { minHeight: 44, border: `1px solid ${UI.line}`, color: UI.ink, background: UI.card };
  const buttonClass = "press-fx inline-flex items-center gap-1 font-body text-xs font-bold rounded-md px-2 sm:px-3";
  const sourceLabel = post.source === "recurring" ? "Recurring" : post.source === "idea" ? "From your ideas" : "Suggested";
  return (
    <div {...(draggable ? postDragProps(post) : {})} style={{ cursor: draggable ? "grab" : undefined }}>
      <div className="flex items-center" style={{ minHeight: 44 }}>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-2 text-left" style={{ minHeight: 44 }}>
          <CategoryDot category={post.category} size={9} hollow={suggested} />
          <span
            className={`flex-1 min-w-0 font-body text-sm font-medium ${open ? "py-2 leading-snug break-words" : "truncate"}`}
            style={{ color: post.posted ? UI.inkSoft : UI.ink, textDecoration: post.posted ? "line-through" : "none" }}
          >
            {post.title}
          </span>
          {suggested && (
            <span className="inline-flex items-center gap-1 font-body text-[10.5px] font-bold rounded px-1.5 py-0.5 flex-shrink-0" style={{ background: mixWithWhite(ACCENT, 0.88), color: ACCENT }}>
              {post.source === "recurring" ? <Repeat size={10} aria-hidden="true" /> : <Sparkles size={10} aria-hidden="true" />}
              <span className="sr-only sm:not-sr-only">{sourceLabel}</span>
            </span>
          )}
        </button>
        {suggested ? (
          <button type="button" onClick={() => onConfirm(post.id)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44 }} aria-label={`Confirm ${post.title}`} title="Confirm">
            <span className="flex items-center justify-center rounded-md" style={{ width: 26, height: 26, background: ACCENT, color: WHITE }}><Check size={15} /></span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onTogglePosted(post)}
            className="press-fx flex items-center justify-center flex-shrink-0"
            style={{ color: post.posted ? "#0F9D58" : UI.inkSoft, width: 44, height: 44 }}
            aria-pressed={!!post.posted}
            aria-label={`${post.posted ? "Mark as not posted" : "Mark as posted"}: ${post.title}`}
            title={post.posted ? "Posted" : "Mark as posted"}
          >
            {post.posted ? <CheckCircle2 size={18} /> : <Circle size={18} />}
          </button>
        )}
      </div>
      {open && (
        <div className="pb-2.5 pr-3 pl-[17px]">
          <div className="font-body text-xs mb-2" style={{ color: UI.inkSoft }}>
            {categoryLabel(post.category)}{suggested ? ` · ${sourceLabel}` : post.posted ? " · Posted" : ""}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {suggested ? (
              <>
                <button type="button" onClick={() => onConfirm(post.id)} className={buttonClass} style={{ minHeight: 44, background: ACCENT, color: WHITE }}>Confirm</button>
                {canSwap(post) && (
                  <button type="button" onClick={() => onSwap(post)} className={buttonClass} style={secondary} title="Swap for another idea in this category"><Shuffle size={12} className="hidden sm:block" /> Swap</button>
                )}
                <button type="button" onClick={() => onEdit(post)} className={buttonClass} style={secondary}>Edit</button>
                <button type="button" onClick={() => onDismiss(post)} className={buttonClass} style={secondary}>Dismiss</button>
              </>
            ) : (
              <button type="button" onClick={() => onEdit(post)} className={buttonClass} style={secondary}><Pencil size={12} /> Edit post</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// The panel under the month grid for the day that's selected there.
function DayDetail({ day, todayKey, onAdd, handlers }) {
  return (
    <div className={`py-0.5 rounded-md ${day.holiday ? "-mx-2 px-2" : ""}`} style={day.holiday ? { background: mixWithWhite(HOLIDAY_COLOR, 0.9) } : undefined}>
      <div className={`flex ${day.holiday ? "items-center" : "items-baseline"} gap-2 py-2 flex-wrap`}>
        <span className="font-body text-[13.5px] font-semibold" style={{ color: day.date === todayKey ? ACCENT : UI.ink }}>{day.num}</span>
        <span className="font-body text-xs" style={{ color: UI.inkSoft }}>{day.dow}</span>
        {day.holiday && (
          <span className="inline-flex items-center gap-1.5 font-body text-xs font-bold" style={{ color: HOLIDAY_COLOR }}>
            <HolidayBadge name={day.holiday} />
            {day.holiday}
          </span>
        )}
      </div>

      {day.posts.length === 0 && (
        <div className="flex items-center justify-between py-2">
          <span className="font-body text-sm" style={{ color: UI.inkSoft }}>No post planned</span>
          {day.date >= todayKey && (
            <button onClick={() => onAdd(day.date)} className="press-fx flex items-center justify-center font-body text-xs font-bold px-2" style={{ color: ACCENT, minHeight: 44 }}>+ Add</button>
          )}
        </div>
      )}

      {day.posts.map((post) => <PostRow key={post.id} post={post} {...handlers} />)}
    </div>
  );
}

// A holiday's own post has no alternative to swap to: anything else would put
// an unrelated post on the holiday.
function canSwap(post) {
  return post.source === "autofill" && post.category !== "holiday";
}

function PostRow({ post, onConfirm, onDismiss, onSwap, onEdit, onTogglePosted }) {
  const color = CATEGORIES[post.category]?.color || UI.inkSoft;
  if (post.status === "suggested") {
    return (
      <div className="relative flex items-start gap-2.5 rounded-lg p-2.5 my-1.5" style={{ background: mixWithWhite(ACCENT, 0.94), border: `1.5px dashed ${ACCENT}` }}>
        <div className="flex-1 min-w-0">
          <div className="font-body text-sm font-medium leading-snug" style={{ color: UI.ink }}>{post.title}</div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className="inline-flex items-center gap-1 font-body text-xs" style={{ color: UI.inkSoft }}>
              <CategoryDot category={post.category} />
              {categoryLabel(post.category)}
            </span>
            <span className="inline-flex items-center gap-1 font-body text-[10.5px] font-bold rounded px-1.5 py-0.5" style={{ background: ACCENT, color: WHITE }}>
              {post.source === "recurring" ? <Repeat size={9} /> : <Sparkles size={9} />}
              {post.source === "recurring" ? "Recurring" : post.source === "idea" ? "From your ideas" : "Suggested"}
            </span>
          </div>
          <div className="flex gap-1.5 mt-1.5">
            <button onClick={() => onConfirm(post.id)} className="press-fx font-body text-xs font-bold rounded-md px-2.5" style={{ minHeight: 44, background: ACCENT, color: WHITE }}>Confirm</button>
            {canSwap(post) && (
              <button onClick={() => onSwap(post)} className="press-fx inline-flex items-center gap-1 font-body text-xs font-bold rounded-md px-2.5" style={{ minHeight: 44, border: `1px solid ${UI.line}`, color: UI.ink, background: UI.card }} title="Swap for another idea in this category">
                <Shuffle size={12} /> Swap
              </button>
            )}
            <button onClick={() => onDismiss(post)} className="press-fx font-body text-xs font-bold rounded-md px-2.5" style={{ minHeight: 44, border: `1px solid ${UI.line}`, color: UI.ink, background: UI.card }}>Dismiss</button>
          </div>
        </div>
        <button onClick={() => onEdit(post)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-10px -10px -10px 0" }} aria-label="Edit suggestion">
          <Pencil size={15} />
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5 py-2">
      <span className="w-[3px] self-stretch rounded mt-0.5" style={{ background: color }} />
      <div className="flex-1 min-w-0">
        <div className="font-body text-sm font-medium leading-snug" style={{ color: post.posted ? UI.inkSoft : UI.ink, textDecoration: post.posted ? "line-through" : "none" }}>{post.title}</div>
        <span className="inline-flex items-center gap-1.5 font-body text-xs mt-1" style={{ color: UI.inkSoft }}>
          <CategoryDot category={post.category} />
          {categoryLabel(post.category)}
          {post.posted && " · Posted"}
        </span>
      </div>
      <button
        onClick={() => onTogglePosted(post)}
        className="press-fx flex items-center justify-center flex-shrink-0"
        style={{ color: post.posted ? "#0F9D58" : UI.inkSoft, width: 44, height: 44, margin: "-10px 0" }}
        aria-pressed={!!post.posted}
        aria-label={post.posted ? "Mark as not posted" : "Mark as posted"}
        title={post.posted ? "Posted" : "Mark as posted"}
      >
        {post.posted ? <CheckCircle2 size={18} /> : <Circle size={18} />}
      </button>
      <button onClick={() => onEdit(post)} className="press-fx flex items-center justify-center flex-shrink-0" style={{ color: UI.inkSoft, width: 44, height: 44, margin: "-10px -10px -10px 0" }} aria-label="Edit post">
        <Pencil size={15} />
      </button>
    </div>
  );
}

function usePostsByDate(posts) {
  // Keyed by the full date, not the day number, so a post that's briefly in
  // the list from another month can never be drawn on the wrong day.
  return useMemo(() => {
    const map = {};
    posts.forEach((p) => { (map[p.date] ||= []).push(p); });
    return map;
  }, [posts]);
}

function dayAriaLabel(dateKey, holiday, count) {
  const date = new Date(dateKey + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return `${date}${holiday ? `, ${holiday}` : ""}, ${count ? `${count} post${count === 1 ? "" : "s"}` : "nothing planned"}`;
}

// A post's title as a one-line chip — what the month grid shows per post on
// wider screens, where there's room for more than a dot. Draggable there.
function PostChip({ post, draggable }) {
  const color = CATEGORIES[post.category]?.color || UI.inkSoft;
  const suggested = post.status === "suggested";
  return (
    <span
      {...(draggable ? postDragProps(post) : {})}
      className="block truncate rounded px-1 font-body text-[10.5px] leading-[16px] text-left"
      style={{
        background: suggested ? UI.card : mixWithWhite(color, 0.85),
        border: suggested ? `1px dashed ${color}` : "1px solid transparent",
        color: post.posted ? UI.inkSoft : UI.ink,
        textDecoration: post.posted ? "line-through" : "none",
        cursor: draggable ? "grab" : undefined,
      }}
      title={post.title}
    >
      {post.title}
    </span>
  );
}

function HolidayBadge({ name }) {
  const Icon = HOLIDAY_ICONS[firstHoliday(name)] || PartyPopper;
  return (
    <span className="flex items-center justify-center rounded-full flex-shrink-0 w-5 h-5 sm:w-6 sm:h-6" style={{ background: HOLIDAY_COLOR }}>
      <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" color={WHITE} strokeWidth={2.5} aria-hidden="true" />
    </span>
  );
}

function MonthView({ posts, focusMonth, todayKey, holidayLookup, selectedDay, onDayClick, dnd }) {
  const postsByDate = usePostsByDate(posts);
  const cells = monthWeeks(monthKeyOf(focusMonth)).flat();

  return (
    <div className="rounded-xl overflow-hidden" style={{ border: `2px solid ${UI.ink}` }}>
      <div className="grid grid-cols-7" style={{ background: UI.stone }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="text-center font-mono text-[10.5px] py-1.5" style={{ color: UI.inkSoft }}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((dateKey, i) => {
          const cellStyle = {
            borderTop: `1px solid ${UI.line}`,
            borderRight: (i + 1) % 7 === 0 ? "none" : `1px solid ${UI.line}`,
          };
          if (!dateKey) return <div key={i} className="aspect-square" style={cellStyle} />;

          const d = Number(dateKey.slice(8));
          const dayPosts = postsByDate[dateKey] || [];
          const holiday = holidayLookup.get(dateKey);
          const isToday = dateKey === todayKey;
          const isSelected = dateKey === selectedDay;
          const isPast = dateKey < todayKey;
          const isDrop = dnd?.dropTarget === dateKey;
          const firstConfirmed = dayPosts.find((p) => p.status === "confirmed");
          const tint = firstConfirmed ? (CATEGORIES[firstConfirmed.category]?.color || UI.inkSoft) + "14" : undefined;
          // A div rather than a <button>: the chips inside are draggable, and
          // Firefox won't start a drag from inside a button.
          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => onDayClick(dateKey)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onDayClick(dateKey); } }}
              aria-label={dayAriaLabel(dateKey, holiday, dayPosts.length)}
              aria-pressed={isSelected}
              title={holiday || undefined}
              className="aspect-square flex flex-col items-center justify-center gap-1 relative cursor-pointer overflow-hidden sm:items-stretch sm:justify-start sm:gap-0.5 sm:p-1"
              style={{
                ...cellStyle,
                background: isDrop ? mixWithWhite(ACCENT, 0.8) : isToday ? mixWithWhite(ACCENT, 0.9) : holiday ? mixWithWhite(HOLIDAY_COLOR, 0.9) : tint,
                boxShadow: isSelected || isDrop ? `inset 0 0 0 2px ${ACCENT}` : "none",
              }}
              {...(dnd?.enabled ? dnd.dropProps(dateKey) : {})}
            >
              <div className="flex items-center gap-0.5 sm:justify-between">
                <span className="text-xs sm:px-0.5" style={{ fontWeight: isToday || holiday ? 700 : 400, color: isToday ? ACCENT : isPast ? UI.inkSoft : UI.ink }}>{d}</span>
                {holiday && <HolidayBadge name={holiday} />}
              </div>
              {/* The name gives way once two posts need the room; the icon stays. */}
              {holiday && dayPosts.length < 2 && (
                <span
                  className={`hidden sm:block font-body text-[10.5px] font-bold leading-tight px-0.5 ${dayPosts.length ? "truncate" : ""}`}
                  style={{ color: HOLIDAY_COLOR }}
                >
                  {holiday}
                </span>
              )}
              {dayPosts.length > 0 && (
                <>
                  <div className="flex items-center gap-0.5 sm:hidden">
                    {dayPosts.slice(0, 3).map((p) => <CategoryDot key={p.id} category={p.category} size={5} hollow={p.status === "suggested"} />)}
                    {dayPosts.length > 1 && <span className="font-bold" style={{ fontSize: "8.5px", color: UI.inkSoft, marginLeft: 2 }}>{dayPosts.length}</span>}
                  </div>
                  <div className="hidden sm:flex flex-col gap-0.5 min-w-0">
                    {dayPosts.slice(0, 2).map((p) => <PostChip key={p.id} post={p} draggable={!!dnd?.enabled} />)}
                    {dayPosts.length > 2 && (
                      <span className="font-body text-[10px] font-bold px-0.5" style={{ color: UI.inkSoft }}>+{dayPosts.length - 2} more</span>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Seven columns of post cards for one week of the month on screen — the
// view for arranging a week, with room to read titles and drag between days.
// Pages through this month's weeks only; the month arrows move further.
function WeekView({ posts, focusMonth, weekIndex, setWeekIndex, todayKey, holidayLookup, onAdd, handlers, dnd }) {
  const postsByDate = usePostsByDate(posts);
  const weeks = monthWeeks(monthKeyOf(focusMonth));
  const index = Math.min(Math.max(weekIndex, 0), weeks.length - 1);
  const week = weeks[index];
  const inMonth = week.filter(Boolean);
  const navButton = { border: `1.5px solid ${UI.line}`, width: 36, height: 36 };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => setWeekIndex(index - 1)} disabled={index === 0} className="press-fx flex items-center justify-center rounded-lg disabled:opacity-30" style={navButton} aria-label="Previous week">
          <ChevronLeft size={15} color={UI.ink} />
        </button>
        <span className="font-body text-sm font-semibold" style={{ color: UI.ink }}>
          Week of {formatDateRange(inMonth[0], inMonth[inMonth.length - 1])}
        </span>
        <button type="button" onClick={() => setWeekIndex(index + 1)} disabled={index === weeks.length - 1} className="press-fx flex items-center justify-center rounded-lg disabled:opacity-30" style={navButton} aria-label="Next week">
          <ChevronRight size={15} color={UI.ink} />
        </button>
      </div>

      <div className="grid grid-cols-7 rounded-xl overflow-hidden" style={{ border: `2px solid ${UI.ink}` }}>
        {week.map((dateKey, i) => {
          const colStyle = { borderRight: i === 6 ? "none" : `1px solid ${UI.line}`, minHeight: 280 };
          if (!dateKey) return <div key={i} style={{ ...colStyle, background: UI.stone }} />;

          const date = new Date(dateKey + "T00:00:00");
          const dayPosts = postsByDate[dateKey] || [];
          const holiday = holidayLookup.get(dateKey);
          const isToday = dateKey === todayKey;
          const isDrop = dnd?.dropTarget === dateKey;
          return (
            <div
              key={dateKey}
              className="flex flex-col min-w-0"
              style={{ ...colStyle, background: isDrop ? mixWithWhite(ACCENT, 0.88) : isToday ? mixWithWhite(ACCENT, 0.95) : UI.card }}
              aria-label={dayAriaLabel(dateKey, holiday, dayPosts.length)}
              {...(dnd?.enabled ? dnd.dropProps(dateKey) : {})}
            >
              <div className="px-2 py-1.5 relative" style={{ background: holiday ? mixWithWhite(HOLIDAY_COLOR, 0.85) : UI.stone, borderBottom: `1px solid ${UI.line}` }}>
                <div className="font-mono text-[10.5px] uppercase" style={{ color: UI.inkSoft }}>{date.toLocaleDateString("en-US", { weekday: "short" })}</div>
                <div className="font-body text-sm font-bold" style={{ color: isToday ? ACCENT : dateKey < todayKey ? UI.inkSoft : UI.ink }}>{date.getDate()}</div>
                {holiday && <span className="absolute top-2 right-2"><HolidayBadge name={holiday} /></span>}
              </div>
              <div className="flex-1 flex flex-col gap-1.5 p-1.5">
                {holiday && (
                  <span className="font-body text-[11px] font-bold leading-tight px-0.5" style={{ color: HOLIDAY_COLOR }}>
                    {holiday}
                  </span>
                )}
                {dayPosts.map((post) => <WeekCard key={post.id} post={post} draggable={!!dnd?.enabled} {...handlers} />)}
                {dateKey >= todayKey && (
                  <button
                    type="button"
                    onClick={() => onAdd(dateKey)}
                    className="press-fx mt-auto rounded-md font-body text-xs font-bold"
                    style={{ minHeight: 32, color: ACCENT, border: `1px dashed ${UI.line}` }}
                    aria-label={`Plan a post on ${date.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`}
                  >
                    +
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="font-body text-xs text-center mt-2.5" style={{ color: UI.inkSoft }}>Drag a post onto another day to move it</p>
    </div>
  );
}

function WeekCard({ post, draggable, onConfirm, onDismiss, onSwap, onEdit, onTogglePosted }) {
  const color = CATEGORIES[post.category]?.color || UI.inkSoft;
  const suggested = post.status === "suggested";
  const iconButton = { width: 28, height: 28 };
  return (
    <div
      {...(draggable ? postDragProps(post) : {})}
      className="rounded-md p-1.5"
      style={{
        background: suggested ? mixWithWhite(ACCENT, 0.94) : mixWithWhite(color, 0.9),
        border: suggested ? `1.5px dashed ${ACCENT}` : `1px solid ${mixWithWhite(color, 0.6)}`,
        cursor: draggable ? "grab" : undefined,
      }}
    >
      <button type="button" onClick={() => onEdit(post)} className="block w-full text-left" title="Edit">
        <span
          className="block font-body text-xs font-medium leading-snug line-clamp-3 break-words"
          style={{ color: post.posted ? UI.inkSoft : UI.ink, textDecoration: post.posted ? "line-through" : "none" }}
        >
          {post.title}
        </span>
        <span className="flex items-center gap-1 mt-1 font-body text-[10.5px] truncate" style={{ color: UI.inkSoft }}>
          <CategoryDot category={post.category} size={6} hollow={suggested} />
          {suggested ? "Suggested" : categoryLabel(post.category)}
        </span>
      </button>
      <div className="flex justify-end gap-0.5 mt-0.5">
        {suggested ? (
          <>
            <button type="button" onClick={() => onConfirm(post.id)} className="press-fx flex items-center justify-center rounded" style={{ ...iconButton, color: WHITE, background: ACCENT }} aria-label="Confirm suggestion" title="Confirm">
              <Check size={14} />
            </button>
            {canSwap(post) && (
              <button type="button" onClick={() => onSwap(post)} className="press-fx flex items-center justify-center rounded" style={{ ...iconButton, color: UI.inkSoft }} aria-label="Swap for another idea" title="Swap for another idea">
                <Shuffle size={13} />
              </button>
            )}
            <button type="button" onClick={() => onDismiss(post)} className="press-fx flex items-center justify-center rounded" style={{ ...iconButton, color: UI.inkSoft }} aria-label="Dismiss suggestion" title="Dismiss">
              <X size={14} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onTogglePosted(post)}
            className="press-fx flex items-center justify-center"
            style={{ ...iconButton, color: post.posted ? "#0F9D58" : UI.inkSoft }}
            aria-pressed={!!post.posted}
            aria-label={post.posted ? "Mark as not posted" : "Mark as posted"}
            title={post.posted ? "Posted" : "Mark as posted"}
          >
            {post.posted ? <CheckCircle2 size={15} /> : <Circle size={15} />}
          </button>
        )}
      </div>
    </div>
  );
}

// Shared bottom-sheet / dialog chrome for the planner's modals. The body is a
// form so Enter in a text field saves, and Escape closes like the backdrop does.
function ModalShell({ title, subtitle, onClose, onSubmit, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop fixed inset-0 flex items-end sm:items-center justify-center sm:p-6" style={{ background: "rgba(27,36,48,0.45)", zIndex: 100 }} onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal-sheet rounded-t-2xl sm:rounded-2xl w-full"
        style={{ maxWidth: 420, background: UI.card, border: `2.5px solid ${UI.ink}`, boxShadow: "0 20px 50px rgba(27,36,48,0.25)", maxHeight: "90dvh", overflowY: "auto", paddingBottom: "env(safe-area-inset-bottom)" }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      >
        <div className="flex items-center justify-between px-6 pt-5">
          <div>
            <h2 className="font-display font-bold text-base" style={{ color: UI.ink }}>{title}</h2>
            {subtitle && <p className="font-body text-xs mt-0.5" style={{ color: UI.inkSoft }}>{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="press-fx flex items-center justify-center" style={{ color: UI.inkSoft, minWidth: 44, minHeight: 44, margin: "-13px -13px -13px 0" }} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </form>
    </div>
  );
}

function FieldLabel({ children }) {
  return <span className="font-mono text-xs block mb-1.5" style={{ color: UI.inkSoft, letterSpacing: "0.04em" }}>{children}</span>;
}

function CategoryPicker({ value, onChange, keys = CATEGORY_KEYS }) {
  return (
    <div>
      <FieldLabel>CATEGORY</FieldLabel>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Category">
        {keys.map((key) => {
          const c = CATEGORIES[key];
          const on = value === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(key)}
              className="press-fx flex items-center justify-center gap-1.5 rounded-lg font-body text-xs font-bold transition"
              style={{
                minHeight: 44,
                borderStyle: "solid",
                borderWidth: on ? 2 : 1.5,
                borderColor: on ? c.color : UI.line,
                background: on ? mixWithWhite(c.color, 0.88) : "transparent",
              }}
            >
              <span className="rounded-full flex-shrink-0" style={{ width: 8, height: 8, background: c.color }} />
              {c.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PRIMARY_BUTTON_STYLE = { minHeight: 44, background: ACCENT, color: WHITE, border: `2px solid ${UI.ink}`, boxShadow: `2px 2px 0 ${UI.ink}` };

function RecurringTopicModal({ editing, setEditing, onSave, onClose }) {
  return (
    <ModalShell title={editing.id ? "Edit recurring topic" : "Recurring topic"} subtitle="Repeats every month, on the same day" onClose={onClose} onSubmit={onSave}>
      <div className="px-6 py-4 grid gap-4">
        <label className="block">
          <FieldLabel>TITLE</FieldLabel>
          <input
            className="input"
            value={editing.title}
            onChange={(e) => setEditing((f) => ({ ...f, title: e.target.value }))}
            placeholder="This or That"
            maxLength={200}
            autoFocus
          />
        </label>

        <label className="block">
          <FieldLabel>DAY OF MONTH</FieldLabel>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="input"
            value={editing.dayOfMonth}
            onChange={(e) => setEditing((f) => ({ ...f, dayOfMonth: e.target.value }))}
          />
          <span className="font-body text-xs mt-1 block" style={{ color: UI.inkSoft }}>
            In shorter months, this lands on the last day instead. If it falls on a holiday, it moves to the next day.
          </span>
        </label>

        <CategoryPicker value={editing.category} onChange={(category) => setEditing((f) => ({ ...f, category }))} keys={RECURRING_CATEGORY_KEYS} />
      </div>

      <div className="px-6 pb-5">
        {editing.id && (
          <p className="font-body text-xs mb-3" style={{ color: UI.inkSoft }}>
            Changes apply to months you haven't opened yet. Posts already on your calendar stay as they are.
          </p>
        )}
        <button type="submit" disabled={!editing.title.trim()} className="press-fx w-full rounded-lg font-body font-bold text-sm transition disabled:opacity-50" style={PRIMARY_BUTTON_STYLE}>
          {editing.id ? "Save changes" : "Add recurring topic"}
        </button>
      </div>
    </ModalShell>
  );
}

function IdeaModal({ editing, setEditing, onSave, onClose }) {
  return (
    <ModalShell title="Save an idea" subtitle="Keep it here until you're ready to plan it" onClose={onClose} onSubmit={onSave}>
      <div className="px-6 py-4 grid gap-4">
        <label className="block">
          <FieldLabel>IDEA</FieldLabel>
          <input
            className="input"
            value={editing.title}
            onChange={(e) => setEditing((f) => ({ ...f, title: e.target.value }))}
            placeholder="Best coffee shops near downtown"
            maxLength={200}
            autoFocus
          />
        </label>

        <label className="block">
          <FieldLabel>TARGET DATE (OPTIONAL)</FieldLabel>
          <input
            type="date"
            className="input"
            value={editing.targetDate}
            onChange={(e) => setEditing((f) => ({ ...f, targetDate: e.target.value }))}
          />
        </label>

        <CategoryPicker value={editing.category} onChange={(category) => setEditing((f) => ({ ...f, category }))} />
      </div>

      <div className="px-6 pb-5">
        <button type="submit" disabled={!editing.title.trim()} className="press-fx w-full rounded-lg font-body font-bold text-sm transition disabled:opacity-50" style={PRIMARY_BUTTON_STYLE}>
          Save idea
        </button>
      </div>
    </ModalShell>
  );
}

// The built-in idea library, one category at a time. Picking an idea fills in
// the title and category, both still editable afterwards.
function IdeaPicker({ title, category, onPick }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(category);
  const group = PICKER_GROUPS.find((g) => g.category === tab) || PICKER_GROUPS[0];

  function toggle() {
    if (!open) setTab(category);
    setOpen(!open);
  }

  function surprise() {
    // Any category while the library is closed; the one on screen once it's open.
    const from = open ? group.category : IDEA_GROUPS[Math.floor(Math.random() * IDEA_GROUPS.length)].category;
    const idea = randomIdea({ category: from, exclude: [title] });
    if (idea) onPick(idea);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={toggle} className="press-fx flex items-center gap-1 font-body text-xs font-bold" style={{ color: ACCENT, minHeight: 44 }} aria-expanded={open}>
          <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
          Browse post ideas
        </button>
        <button type="button" onClick={surprise} className="press-fx flex items-center gap-1 font-body text-xs font-bold" style={{ color: ACCENT, minHeight: 44 }}>
          <Shuffle size={13} /> Random idea
        </button>
      </div>
      {open && (
        <div className="rounded-lg overflow-hidden" style={{ border: `1.5px solid ${UI.line}` }}>
          <div className="flex flex-wrap gap-1.5 p-2" style={{ background: UI.stone }} role="group" aria-label="Idea categories">
            {PICKER_GROUPS.map((g) => {
              const on = g === group;
              const { color } = CATEGORIES[g.category];
              return (
                <button
                  key={g.category}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTab(g.category)}
                  className="press-fx inline-flex items-center gap-1.5 rounded-full px-2.5 font-body text-xs font-bold"
                  style={{ minHeight: 36, background: on ? mixWithWhite(color, 0.85) : UI.card, border: `1.5px solid ${on ? color : UI.line}`, color: UI.ink }}
                >
                  <CategoryDot category={g.category} size={7} />
                  {g.label}
                </button>
              );
            })}
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: 220 }}>
            {group.ideas.map((idea) => {
              const on = idea === title;
              return (
                <button
                  key={idea}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick({ title: idea, category: group.category })}
                  className="flex items-center justify-between gap-2 w-full text-left px-3 font-body text-sm"
                  style={{ minHeight: 44, borderTop: `1px solid ${UI.line}`, color: UI.ink, background: on ? mixWithWhite(ACCENT, 0.92) : UI.card }}
                >
                  {idea}
                  {on && <Check size={14} className="flex-shrink-0" style={{ color: ACCENT }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PostModal({ editing, setEditing, onSave, onDelete, onCreatePost, onClose }) {
  const dateLabel = editing.date
    ? new Date(`${editing.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : "";
  const isSuggestion = editing.status === "suggested";
  const canSave = !!editing.title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(editing.date || "");
  const title = !editing.id ? "Plan a post" : isSuggestion ? "Edit suggestion" : "Edit post";
  return (
    <ModalShell title={title} subtitle={dateLabel} onClose={onClose} onSubmit={() => canSave && onSave()}>
      <div className="px-6 py-4 grid gap-4">
        <label className="block">
          <FieldLabel>TITLE</FieldLabel>
          <input
            className="input"
            value={editing.title}
            onChange={(e) => setEditing((f) => ({ ...f, title: e.target.value }))}
            placeholder="419 Tall Oaks Dr — Just Listed"
            maxLength={200}
            autoFocus
          />
        </label>

        <IdeaPicker title={editing.title} category={editing.category} onPick={(idea) => setEditing((f) => ({ ...f, ...idea }))} />

        <label className="block">
          <FieldLabel>DATE</FieldLabel>
          <input
            type="date"
            className="input"
            value={editing.date}
            onChange={(e) => { const { value } = e.target; setEditing((f) => withDate(f, value)); }}
          />
        </label>

        <CategoryPicker value={editing.category} onChange={(category) => setEditing((f) => withCategory(f, category))} />

        {editing.id && !isSuggestion && (
          <label className="flex items-center gap-2 cursor-pointer" style={{ minHeight: 44 }}>
            <input
              type="checkbox"
              checked={!!editing.posted}
              onChange={(e) => setEditing((f) => ({ ...f, posted: e.target.checked }))}
              className="flex-shrink-0"
            />
            <span className="font-body text-sm" style={{ color: UI.ink }}>Mark as posted</span>
          </label>
        )}
      </div>

      <div className="px-6 pb-5 grid gap-2">
        {onCreatePost && (
          <button
            type="button"
            onClick={onCreatePost}
            disabled={!canSave}
            className="press-fx w-full rounded-lg font-body font-bold text-sm transition disabled:opacity-50"
            style={{ minHeight: 44, border: `2px solid ${ACCENT}`, color: ACCENT }}
          >
            Create this post →
          </button>
        )}
        <div className="flex items-center gap-2">
          {onDelete && (
            <button type="button" onClick={onDelete} className="press-fx flex items-center gap-1.5 px-3 rounded-lg font-body text-xs font-semibold transition" style={{ minHeight: 44, border: `1.5px solid ${UI.line}`, color: "#C0392B" }}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          <button type="submit" disabled={!canSave} className="press-fx flex-1 rounded-lg font-body font-bold text-sm transition disabled:opacity-50" style={PRIMARY_BUTTON_STYLE}>
            {!editing.id ? "Add to calendar" : isSuggestion ? "Confirm & save" : "Save changes"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
