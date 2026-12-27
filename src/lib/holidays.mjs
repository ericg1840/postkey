// Holidays worth planning a post around, computed where they can be so the
// planner keeps working in future years without anyone editing a list.
//
// Everything here works in local calendar terms — dates are built with
// `new Date(y, m - 1, d)` and read back with the local getters, never through
// toISOString(), which would shift the day for anyone west of Greenwich (the
// same trap that made autofill skip the current day).

const WEEKDAY = { SUN: 0, MON: 1, THU: 4 };

// The n-th given weekday of a month, e.g. the 4th Thursday of November.
function nthWeekdayOf(year, month, weekday, n) {
  const first = new Date(year, month - 1, 1);
  const shift = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month - 1, 1 + shift + (n - 1) * 7);
}

// The last given weekday of a month, e.g. the last Monday of May.
function lastWeekdayOf(year, month, weekday) {
  // Day 0 of the following month is the last day of this one.
  const last = new Date(year, month, 0);
  const shift = (last.getDay() - weekday + 7) % 7;
  return new Date(year, month - 1, last.getDate() - shift);
}

// Anonymous Gregorian computus. Easter is the one date here that can't be
// expressed as "nth weekday of month" — it moves across March and April.
function easterFor(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function toDateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// `on` returns the date for a given year. Fixed-date holidays are a plain
// (y) => new Date(...); the rest compute their weekday.
const HOLIDAYS = [
  { name: "New Year's Day", on: (y) => new Date(y, 0, 1) },
  { name: "Martin Luther King Jr. Day", on: (y) => nthWeekdayOf(y, 1, WEEKDAY.MON, 3) },
  { name: "Valentine's Day", on: (y) => new Date(y, 1, 14) },
  { name: "Presidents' Day", on: (y) => nthWeekdayOf(y, 2, WEEKDAY.MON, 3) },
  { name: "St. Patrick's Day", on: (y) => new Date(y, 2, 17) },
  { name: "Easter", on: easterFor },
  { name: "Cinco de Mayo", on: (y) => new Date(y, 4, 5) },
  { name: "Mother's Day", on: (y) => nthWeekdayOf(y, 5, WEEKDAY.SUN, 2) },
  { name: "Memorial Day", on: (y) => lastWeekdayOf(y, 5, WEEKDAY.MON) },
  { name: "Father's Day", on: (y) => nthWeekdayOf(y, 6, WEEKDAY.SUN, 3) },
  { name: "Juneteenth", on: (y) => new Date(y, 5, 19) },
  { name: "Independence Day", on: (y) => new Date(y, 6, 4) },
  { name: "Labor Day", on: (y) => nthWeekdayOf(y, 9, WEEKDAY.MON, 1) },
  { name: "Columbus Day", on: (y) => nthWeekdayOf(y, 10, WEEKDAY.MON, 2) },
  { name: "Indigenous Peoples' Day", on: (y) => nthWeekdayOf(y, 10, WEEKDAY.MON, 2) },
  { name: "Halloween", on: (y) => new Date(y, 9, 31) },
  { name: "Veterans Day", on: (y) => new Date(y, 10, 11) },
  { name: "Thanksgiving", on: (y) => nthWeekdayOf(y, 11, WEEKDAY.THU, 4) },
  { name: "Christmas", on: (y) => new Date(y, 11, 25) },
  { name: "Kwanzaa", on: (y) => new Date(y, 11, 26) },
  { name: "New Year's Eve", on: (y) => new Date(y, 11, 31) },
];

// These follow lunar calendars, so their dates are listed through 2035 and
// stop there. Jewish and Muslim holidays are on their first full day; they
// begin at sundown the evening before. Diwali is the Lakshmi Puja day.
// Ramadan and Eid can fall twice in one year.
const LISTED = [
  { name: "Lunar New Year", dates: ["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03", "2031-01-23", "2032-02-11", "2033-01-31", "2034-02-19", "2035-02-08"] },
  { name: "Ramadan", dates: ["2026-02-18", "2027-02-08", "2028-01-28", "2029-01-16", "2030-01-05", "2030-12-26", "2031-12-16", "2032-12-04", "2033-11-23", "2034-11-12", "2035-11-01"] },
  { name: "Eid al-Fitr", dates: ["2026-03-20", "2027-03-09", "2028-02-26", "2029-02-14", "2030-02-04", "2031-01-24", "2032-01-14", "2033-01-03", "2033-12-23", "2034-12-12", "2035-12-01"] },
  { name: "Passover", dates: ["2026-04-02", "2027-04-22", "2028-04-11", "2029-03-31", "2030-04-18", "2031-04-08", "2032-03-27", "2033-04-14", "2034-04-04", "2035-04-24"] },
  { name: "Rosh Hashanah", dates: ["2026-09-12", "2027-10-02", "2028-09-21", "2029-09-10", "2030-09-28", "2031-09-18", "2032-09-06", "2033-09-24", "2034-09-14", "2035-10-04"] },
  { name: "Diwali", dates: ["2026-11-08", "2027-10-29", "2028-10-17", "2029-11-05", "2030-10-26", "2031-11-14", "2032-11-02", "2033-10-22", "2034-11-10", "2035-10-30"] },
  { name: "Hanukkah", dates: ["2026-12-05", "2027-12-25", "2028-12-13", "2029-12-02", "2030-12-21", "2031-12-10", "2032-11-28", "2033-12-17", "2034-12-07", "2035-12-26"] },
];

export function holidaysForYear(year) {
  return [
    ...HOLIDAYS.map((h) => ({ name: h.name, date: toDateKey(h.on(year)) })),
    ...LISTED.flatMap((h) => h.dates.filter((date) => date.startsWith(`${year}-`)).map((date) => ({ name: h.name, date }))),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const JOINER = " & ";

// The first holiday in a holidayLabelsByDate label, for picking its icon.
export function firstHoliday(label) {
  return label.split(JOINER)[0];
}

// Keyed by date so a calendar cell can ask "is anything on this day?" without
// scanning. Spans two years, since the next holiday from late December is in
// the following one. When two share a day this is the first; the calendar
// itself shows both, through holidayLabelsByDate.
export function holidaysByDate(year) {
  const map = new Map();
  for (const h of [...holidaysForYear(year), ...holidaysForYear(year + 1)]) {
    if (!map.has(h.date)) map.set(h.date, h.name);
  }
  return map;
}

export function holidayLabelsByDate(year) {
  const map = new Map();
  for (const h of [...holidaysForYear(year), ...holidaysForYear(year + 1)]) {
    map.set(h.date, map.has(h.date) ? map.get(h.date) + JOINER + h.name : h.name);
  }
  return map;
}

// Every holiday on one date.
export function holidaysOn(dateKey) {
  return holidaysForYear(Number(String(dateKey || "").slice(0, 4))).filter((h) => h.date === dateKey).map((h) => h.name);
}

// The holiday on one date, if there is one.
export function holidayOn(dateKey) {
  return holidaysByDate(Number(String(dateKey || "").slice(0, 4))).get(dateKey) || null;
}

// The next `count` holidays on or after `fromDateKey` — what the planner
// shows so an agent can see what's coming and plan around it.
export function upcomingHolidays(fromDateKey, count = 4) {
  const year = Number(fromDateKey.slice(0, 4));
  return [...holidaysForYear(year), ...holidaysForYear(year + 1)]
    .filter((h) => h.date >= fromDateKey)
    .slice(0, count);
}
