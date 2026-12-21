// Per-account ceilings, so one account can't fill the database. All far above
// what an agent planning their own posts would reach. Checked before the
// insert; two requests racing can overshoot by a row or so, which is fine.
export const MAX_CONTENT_POSTS = 2000;
export const MAX_CONTENT_IDEAS = 500;
export const MAX_RECURRING_TOPICS = 50;
export const MAX_BIO_LINKS = 50;

export async function hasRoomForPost(db, userId, adding = 1) {
  const [row] = await db.sql`SELECT COUNT(*)::int AS count FROM content_posts WHERE user_id = ${userId}`;
  return (row?.count ?? 0) + adding <= MAX_CONTENT_POSTS;
}

export async function hasRoomForIdea(db, userId) {
  const [row] = await db.sql`SELECT COUNT(*)::int AS count FROM content_ideas WHERE user_id = ${userId}`;
  return (row?.count ?? 0) < MAX_CONTENT_IDEAS;
}

export async function hasRoomForTopic(db, userId) {
  const [row] = await db.sql`SELECT COUNT(*)::int AS count FROM content_recurring_topics WHERE user_id = ${userId}`;
  return (row?.count ?? 0) < MAX_RECURRING_TOPICS;
}

export const PLAN_FULL = `Your planner is full (${MAX_CONTENT_POSTS} posts). Delete some old ones to add more.`;

// Recurring posts are created the first time a month is viewed, and the month
// comes from the URL — so without a window, asking for every month of every
// year would write rows without end.
export function isPlannableMonth(month, now = new Date()) {
  const [year, mo] = month.split("-").map(Number);
  if (mo < 1 || mo > 12) return false;
  const offset = (year - now.getUTCFullYear()) * 12 + (mo - 1 - now.getUTCMonth());
  return offset >= -1 && offset <= 24;
}
