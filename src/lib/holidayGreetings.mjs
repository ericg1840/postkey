// The Holiday Greeting post's picker: what each holiday says and which shapes
// decorate it, listed roughly in calendar order. The planner's holidays
// (holidays.mjs) are all here under the same names, so "Create this post" on
// one opens it already chosen. Only "Happy Holidays", which has no date of
// its own, isn't on the planner.
//
// The first greeting is the one filled in. Days of remembrance don't get a
// "Happy": those thank or honor instead.
import { holidayOn, upcomingHolidays } from "./holidays.mjs";

export const HOLIDAY_GREETINGS = [
  { name: "New Year's Day", motif: "confetti", greetings: ["Happy New Year", "Cheers to a New Year"], message: "Wishing you a year full of good news and happy homecomings.", aliases: ["New Year", "New Years", "New Year's"] },
  { name: "Martin Luther King Jr. Day", motif: "stars", greetings: ["Honoring Dr. King", "Celebrating Dr. King's Legacy"], message: "Today we reflect on Dr. King's legacy of service, courage and equality.", aliases: ["MLK Day", "Martin Luther King Day"] },
  { name: "Lunar New Year", motif: "confetti", greetings: ["Happy Lunar New Year"], message: "Wishing you good fortune, good health and happiness in the year ahead." },
  { name: "Valentine's Day", motif: "hearts", greetings: ["Happy Valentine's Day", "Love Where You Live"], message: "Sending a little extra love to my clients, friends and neighbors today.", aliases: ["Valentines Day"] },
  { name: "Presidents' Day", motif: "stars", greetings: ["Happy Presidents' Day"], message: "Wishing you a relaxing long weekend.", aliases: ["Presidents Day", "President's Day"] },
  { name: "Ramadan", motif: "sparkles", greetings: ["Ramadan Mubarak", "Ramadan Kareem"], message: "Wishing you a peaceful and blessed month." },
  { name: "St. Patrick's Day", motif: "clovers", greetings: ["Happy St. Patrick's Day"], message: "May your day be lucky and your home be full of laughter.", aliases: ["St Patricks Day", "Saint Patrick's Day"] },
  { name: "Eid al-Fitr", motif: "sparkles", greetings: ["Eid Mubarak"], message: "Wishing you joy, peace and time together with the people you love.", aliases: ["Eid"] },
  { name: "Passover", motif: "sparkles", greetings: ["Happy Passover", "Chag Sameach"], message: "Wishing you a meaningful holiday around the table." },
  { name: "Easter", motif: "flowers", greetings: ["Happy Easter"], message: "Wishing you a bright day and a beautiful spring.", aliases: ["Easter Sunday"] },
  { name: "Cinco de Mayo", motif: "confetti", greetings: ["Happy Cinco de Mayo", "Feliz Cinco de Mayo"], message: "Wishing you good food, good music and great company." },
  { name: "Mother's Day", motif: "flowers", greetings: ["Happy Mother's Day"], message: "To everyone who makes a house feel like home: thank you.", aliases: ["Mothers Day"] },
  { name: "Memorial Day", motif: "stars", greetings: ["Remember and Honor", "We Remember"], message: "Today we remember those who gave their lives for our country." },
  { name: "Juneteenth", motif: "stars", greetings: ["Happy Juneteenth", "Celebrating Juneteenth"], message: "Today we celebrate freedom, history and community." },
  { name: "Father's Day", motif: "stars", greetings: ["Happy Father's Day"], message: "To the grill masters, fixers and dads of every kind: enjoy your day.", aliases: ["Fathers Day"] },
  { name: "Independence Day", motif: "stars", greetings: ["Happy 4th of July", "Happy Independence Day"], message: "Wishing you a safe and happy Fourth with the people you love.", aliases: ["4th of July", "Fourth of July", "July 4th"] },
  { name: "Labor Day", motif: "stars", greetings: ["Happy Labor Day"], message: "You've earned it. Enjoy the long weekend!" },
  { name: "Rosh Hashanah", motif: "sparkles", greetings: ["Shanah Tovah"], message: "Wishing you a sweet and happy new year." },
  { name: "Columbus Day", motif: "stars", greetings: ["Happy Columbus Day"], message: "Wishing you a relaxing long weekend." },
  { name: "Indigenous Peoples' Day", motif: "stars", greetings: ["Honoring Indigenous Peoples' Day"], message: "Today we honor the history and cultures of Indigenous peoples.", aliases: ["Indigenous Peoples Day"] },
  { name: "Diwali", motif: "sparkles", greetings: ["Happy Diwali", "Shubh Diwali"], message: "May your home be filled with light, joy and good fortune." },
  { name: "Halloween", motif: "ghosts", greetings: ["Happy Halloween", "Trick or Treat"], message: "Wishing you a safe night and plenty of treats." },
  { name: "Veterans Day", motif: "stars", greetings: ["Thank You, Veterans", "Honoring Our Veterans"], message: "To all who served, and the families beside them: thank you.", aliases: ["Veteran's Day", "Veterans' Day"] },
  { name: "Thanksgiving", motif: "leaves", greetings: ["Happy Thanksgiving", "Grateful for You"], message: "I'm so grateful for my clients, friends and neighbors.", aliases: ["Thanksgiving Day"] },
  { name: "Hanukkah", motif: "sparkles", greetings: ["Happy Hanukkah", "Chag Sameach"], message: "Wishing you eight nights of light, warmth and joy.", aliases: ["Chanukah"] },
  { name: "Christmas", motif: "snow", greetings: ["Merry Christmas", "Merry & Bright"], message: "Wishing you a warm and joyful day at home with the people you love.", aliases: ["Christmas Day", "Xmas"] },
  { name: "Kwanzaa", motif: "sparkles", greetings: ["Happy Kwanzaa"], message: "Wishing you a week of unity, purpose and joy." },
  { name: "New Year's Eve", motif: "confetti", greetings: ["Happy New Year's Eve", "Cheers to the New Year"], message: "Here's to everything we celebrated this year, and all that comes next.", aliases: ["New Years Eve", "NYE"] },
  { name: "Happy Holidays", motif: "snow", greetings: ["Happy Holidays", "Season's Greetings", "Warmest Wishes"], message: "Wishing you a warm and happy season from my home to yours.", aliases: ["Holidays"] },
];

// Backgrounds to choose from, each painted in the agent's accent color by
// localLayouts.mjs. The agent's own photo is one more once they've added it.
export const HOLIDAY_BACKGROUNDS = [
  { key: "gradient", label: "Classic" },
  { key: "soft", label: "Soft Tint" },
  { key: "night", label: "Night Glow" },
  { key: "lights", label: "Lights" },
  { key: "burst", label: "Sunburst" },
  { key: "framed", label: "Framed" },
  { key: "stripes", label: "Stripes" },
  { key: "plaid", label: "Plaid" },
];
export const HOLIDAY_PHOTO = "photo";

// The picker's last choice: the agent writes the greeting themselves.
export const OTHER_HOLIDAY = "Other";
const OTHER = { name: OTHER_HOLIDAY, motif: "confetti", greetings: ["Your Greeting Here"], message: "Add a short message for your clients and neighbors." };

const BY_NAME = new Map([...HOLIDAY_GREETINGS, OTHER].map((h) => [h.name, h]));
const BY_TITLE = new Map();
for (const h of HOLIDAY_GREETINGS) {
  for (const title of [h.name, ...h.greetings, ...(h.aliases || [])]) {
    const key = titleKey(title);
    if (!BY_TITLE.has(key)) BY_TITLE.set(key, h);
  }
}

// Phones type a curly apostrophe, so "Mother’s Day" has to match too.
function titleKey(title) {
  return String(title || "").trim().toLowerCase().replace(/’/g, "'");
}

export function holidayGreeting(name) {
  return BY_NAME.get(name) || OTHER;
}

// The form values for a holiday.
export function holidayFields(name) {
  const h = holidayGreeting(name);
  return { holiday: h.name, holidayGreeting: h.greetings[0], holidayMessage: h.message };
}

// A post planned as "Christmas" (or "Merry Christmas") opens as that
// holiday's greeting. Null for any other title.
export function holidayPostFor(title) {
  const h = BY_TITLE.get(titleKey(title));
  return h ? { style: "holiday", ...holidayFields(h.name) } : null;
}

// What a post planned under the Holiday category opens as. Its title may be in
// the agent's own words, so the day it's planned for decides the holiday next;
// failing both, the title becomes the greeting.
export function plannedHolidayPost(title, date) {
  const byTitle = holidayPostFor(title);
  if (byTitle) return byTitle;
  const onDay = holidayOn(date);
  if (onDay) return { style: "holiday", ...holidayFields(onDay) };
  return { style: "holiday", ...holidayFields(OTHER_HOLIDAY), holidayGreeting: String(title || "").trim().slice(0, 40) };
}

// What the layout opens with: the next holiday coming up.
export function nextHolidayFields(todayKey) {
  return holidayFields(upcomingHolidays(todayKey, 1)[0].name);
}

// The form with another holiday chosen. The greeting always follows the
// holiday; the message does too unless the agent has written their own.
export function withHoliday(form, name) {
  const next = holidayFields(name);
  const written = form.holidayMessage && form.holidayMessage !== holidayGreeting(form.holiday).message;
  return { ...form, ...next, ...(written ? { holidayMessage: form.holidayMessage } : null) };
}
