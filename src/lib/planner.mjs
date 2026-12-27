// Pure helpers for the Planner (src/ContentCalendar.jsx), kept out of the
// component so they can be tested without a DOM.

import { holidayOn, holidaysByDate, holidaysOn } from "./holidays.mjs";

// A new post planned on a holiday starts as that holiday's post, unless the
// day already has one. `holiday` picks between two that share the day.
export function newPostFor(date, posts, holiday = holidayOn(date)) {
  const covered = posts.some((p) => p.date === date && (p.category === "holiday" || p.title === holiday));
  return holiday && !covered
    ? { date, title: holiday, category: "holiday" }
    : { date, title: "", category: "listing" };
}

// Changing a new post's category or date keeps a title the Planner filled in
// matched to the holiday. A title the agent typed, or a saved post's, is left
// alone.
export function withCategory(post, category) {
  const holiday = holidayOn(post.date);
  let { title } = post;
  if (!post.id && holiday) {
    if (category === "holiday" && !title.trim()) title = holiday;
    else if (category !== "holiday" && holidaysOn(post.date).includes(title)) title = "";
  }
  return { ...post, title, category };
}

export function withDate(post, date) {
  const next = holidayOn(date);
  const filledIn = !post.id && post.category === "holiday" && (!post.title.trim() || holidaysOn(post.date).includes(post.title));
  return { ...post, date, title: filledIn && next ? next : post.title };
}

// The agenda lists every day of the month, and in a thinly planned month
// that's a wall of identical "No post planned" rows the agent has to scroll
// past to find anything. Runs of two or more empty days collapse into a
// single "gap" row instead. A day stays on its own row when it has posts,
// is a holiday (worth seeing by name), or is today (the anchor the agent is
// looking for).
//
// `days` is [{ date, posts, holiday }] in date order. Returns a list of
// { type: "day", day } and { type: "gap", days } entries.
export function groupAgendaDays(days, todayKey) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length === 1) out.push({ type: "day", day: run[0] });
    else if (run.length > 1) out.push({ type: "gap", days: run });
    run = [];
  };
  for (const day of days) {
    const empty = day.posts.length === 0 && !day.holiday && day.date !== todayKey;
    if (empty) {
      run.push(day);
    } else {
      flush();
      out.push({ type: "day", day });
    }
  }
  flush();
  return out;
}

// "Oct 3 – 6", or "Oct 30 – Nov 2" if a range ever spans months.
export function formatDateRange(fromIso, toIso) {
  const from = new Date(fromIso + "T00:00:00");
  const to = new Date(toIso + "T00:00:00");
  const fromLabel = from.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const toLabel = from.getMonth() === to.getMonth()
    ? String(to.getDate())
    : to.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${fromLabel} – ${toLabel}`;
}

function pad2(n) { return String(n).padStart(2, "0"); }

// Where each day of the month (index 0 is the 1st, always 31 entries) puts a
// recurring topic. Days past the end of a short month use its last day, and a
// holiday is left to its own post: the topic moves to the next day that isn't
// one, or the day before when the month runs out.
export function recurringDays(monthKey) {
  const [year, mo] = monthKey.split("-").map(Number);
  const last = new Date(year, mo, 0).getDate();
  const holidays = holidaysByDate(year);
  const isHoliday = (d) => holidays.has(`${monthKey}-${pad2(d)}`);
  return Array.from({ length: 31 }, (_, i) => {
    const wanted = Math.min(i + 1, last);
    let day = wanted;
    while (day <= last && isHoliday(day)) day++;
    if (day > last) for (day = wanted; isHoliday(day);) day--;
    return day;
  });
}

// The month's calendar grid as Sunday-first weeks: each week is seven date
// keys, with null for the days that belong to the neighbouring months. The
// week view pages through these, so it never needs another month's posts.
export function monthWeeks(monthKey) {
  const [year, mo] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(year, mo, 0).getDate();
  const cells = Array(new Date(year, mo - 1, 1).getDay()).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${monthKey}-${pad2(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Which of monthWeeks(month of dateKey) holds dateKey.
export function weekIndexOf(dateKey) {
  const [year, mo, day] = dateKey.split("-").map(Number);
  return Math.floor((new Date(year, mo - 1, 1).getDay() + day - 1) / 7);
}

// Splits the agenda's days into the calendar weeks they fall in, each with the
// counts its header shows. `index` matches monthWeeks/weekIndexOf, and `label`
// is only set for the weeks people name rather than date.
export function agendaWeeks(days, todayKey) {
  const currentWeek = days.some((d) => d.date === todayKey) ? weekIndexOf(todayKey) : null;
  const weeks = [];
  for (const day of days) {
    const index = weekIndexOf(day.date);
    let week = weeks[weeks.length - 1];
    if (week?.index !== index) {
      const label = currentWeek === null ? null : ["This week", "Next week"][index - currentWeek] || null;
      week = { index, label, days: [], planned: 0, suggested: 0 };
      weeks.push(week);
    }
    week.days.push(day);
    for (const post of day.posts) week[post.status === "suggested" ? "suggested" : "planned"] += 1;
  }
  return weeks;
}
