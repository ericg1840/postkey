import { requireUser } from "../../_lib/session.mjs";
import { json } from "../../_lib/auth.mjs";
import { logEvent } from "../../_lib/activity.mjs";
import { sendErrorAlert } from "../../_lib/alerts.mjs";
import { hasRoomForPost, isPlannableMonth, PLAN_FULL } from "../../_lib/limits.mjs";
import { PLAN_CATEGORY_KEYS } from "../../../src/lib/postIdeas.mjs";
import { recurringDays } from "../../../src/lib/planner.mjs";

const CATEGORIES = new Set(PLAN_CATEGORY_KEYS);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Materializes each active recurring topic into a suggested post for the
// requested month — run the first time someone looks at that month rather
// than on a cron, since there's no scheduler wired up for this Worker.
// recurringDays() clamps to the month's actual last day (the 31st in
// February lands on the 28th/29th) and steps off holidays, rather than
// skipping the topic.
//
// One statement: claim (topic, month) in content_recurring_generated, and
// insert a post only for the claims that were new. Deciding by the ledger
// rather than by "is the post still there" is what keeps a dismissed or
// moved suggestion from being regenerated, and the primary key on the ledger
// is what keeps two simultaneous views from each inserting a copy.
export async function generateRecurringPosts(db, userId, month) {
  const days = recurringDays(month);

  await db.sql`
    WITH claimed AS (
      INSERT INTO content_recurring_generated (topic_id, month)
      SELECT id, ${month} FROM content_recurring_topics
       WHERE user_id = ${userId} AND active = true
      ON CONFLICT DO NOTHING
      RETURNING topic_id
    )
    INSERT INTO content_posts (user_id, date, title, category, status, source, recurring_topic_id)
    SELECT ${userId},
           ${month} || '-' || lpad((${days}::int[])[t.day_of_month]::text, 2, '0'),
           t.title, t.category, 'suggested', 'recurring', t.id
      FROM claimed c
      JOIN content_recurring_topics t ON t.id = c.topic_id
  `;
}

// "?ids=1,2,3" on PATCH and DELETE: the suggestions "Confirm all" and "Clear
// all" act on. Named one by one rather than as "everything this month", so
// only what the agent was looking at is touched. Null when it isn't a list of
// ids; `undefined` when the request isn't a bulk one at all.
export function parseBulkIds(params) {
  if (!params.has("ids")) return undefined;
  const parts = params.get("ids").split(",");
  if (parts.length > 500 || !parts.every((p) => /^[1-9]\d{0,8}$/.test(p))) return null;
  return [...new Set(parts.map(Number))];
}

// Both only ever touch posts still in 'suggested', so one confirmed meanwhile
// in another tab is never cleared.
export async function confirmSuggestions(db, userId, ids) {
  await db.sql`
    UPDATE content_posts SET status = 'confirmed'
     WHERE id = ANY(${ids}) AND user_id = ${userId} AND status = 'suggested'
  `;
}

// Puts saved ideas back on the list, like dismissing them one at a time does.
export async function clearSuggestions(db, userId, ids) {
  await db.sql`
    WITH removed AS (
      DELETE FROM content_posts
       WHERE id = ANY(${ids}) AND user_id = ${userId} AND status = 'suggested'
      RETURNING idea_id
    )
    UPDATE content_ideas SET added_at = NULL
     WHERE user_id = ${userId}
       AND id IN (SELECT idea_id FROM removed WHERE idea_id IS NOT NULL)
  `;
}

function toPost(r) {
  return {
    id: r.id,
    date: r.date,
    title: r.title,
    category: r.category,
    status: r.status,
    source: r.source,
    posted: r.posted,
  };
}

export async function onRequestGet({ request, env, ctx }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const month = new URL(request.url).searchParams.get("month") || "";

  // Profile's "every post you've scheduled" list wants every post
  // regardless of month, so `month` is optional — the calendar itself
  // always passes one to keep its own queries scoped to what's on screen.
  if (!month) {
    const rows = await db.sql`
      SELECT id, date, title, category, status, source, posted
      FROM content_posts WHERE user_id = ${userId} ORDER BY date ASC, id ASC
    `;
    return json({ posts: rows.map(toPost) });
  }

  if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: "Invalid month." }, { status: 400 });

  // Generating this month's recurring suggestions is a nice-to-have on top
  // of the agent's own plan. If it fails (a missed migration did exactly
  // that once), the calendar still loads the posts that do exist, and the
  // failure is logged and alerted on rather than taking the whole page down.
  try {
    if (isPlannableMonth(month) && (await hasRoomForPost(db, userId))) {
      await generateRecurringPosts(db, userId, month);
    }
  } catch (error) {
    const ref = crypto.randomUUID().slice(0, 8);
    console.error(`Recurring post generation failed [ref ${ref}]:`, error);
    const alert = sendErrorAlert({ env, ref, pathname: "/api/content/posts (recurring generation)", method: "GET", error });
    if (ctx?.waitUntil) ctx.waitUntil(alert); else await alert;
  }

  const rows = await db.sql`
    SELECT id, date, title, category, status, source, posted
    FROM content_posts
    WHERE user_id = ${userId} AND date LIKE ${month + "-%"}
    ORDER BY date ASC, id ASC
  `;
  return json({ posts: rows.map(toPost) });
}

export async function onRequestPost({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const body = await request.json().catch(() => null);
  if (!body) return json({ error: "Invalid request." }, { status: 400 });

  const date = String(body.date || "");
  const title = String(body.title || "").trim().slice(0, 200);
  const category = String(body.category || "");
  const status = body.status === "suggested" ? "suggested" : "confirmed";
  const source = ["manual", "autofill", "idea"].includes(body.source) ? body.source : "manual";

  if (!DATE_RE.test(date)) return json({ error: "Invalid date." }, { status: 400 });
  if (!title) return json({ error: "Title is required." }, { status: 400 });
  if (!CATEGORIES.has(category)) return json({ error: "Invalid category." }, { status: 400 });

  if (!(await hasRoomForPost(db, userId))) return json({ error: PLAN_FULL }, { status: 409 });

  const [row] = await db.sql`
    INSERT INTO content_posts (user_id, date, title, category, status, source)
    VALUES (${userId}, ${date}, ${title}, ${category}, ${status}, ${source})
    RETURNING id, date, title, category, status, source, posted
  `;
  await logEvent(db, userId, "content_post_added", { category, status, source }).catch(() => {});
  return json({ post: toPost(row) });
}

export async function onRequestPatch({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const params = new URL(request.url).searchParams;
  const ids = parseBulkIds(params);
  if (ids === null) return json({ error: "Invalid post ids." }, { status: 400 });
  if (ids) {
    await confirmSuggestions(db, userId, ids);
    return json({ ok: true });
  }

  const id = Number(params.get("id"));
  if (!Number.isInteger(id)) return json({ error: "Invalid post id." }, { status: 400 });

  const body = await request.json().catch(() => null);
  if (!body) return json({ error: "Invalid request." }, { status: 400 });

  let status = null;
  if (body.status !== undefined) {
    if (body.status !== "confirmed" && body.status !== "suggested") {
      return json({ error: "Invalid status." }, { status: 400 });
    }
    status = body.status;
  }

  let title = null;
  if (body.title !== undefined) {
    title = String(body.title || "").trim().slice(0, 200);
    if (!title) return json({ error: "Title is required." }, { status: 400 });
  }

  let date = null;
  if (body.date !== undefined) {
    if (!DATE_RE.test(body.date)) return json({ error: "Invalid date." }, { status: 400 });
    date = body.date;
  }

  let category = null;
  if (body.category !== undefined) {
    if (!CATEGORIES.has(body.category)) return json({ error: "Invalid category." }, { status: 400 });
    category = body.category;
  }

  const posted = body.posted !== undefined ? !!body.posted : null;

  // Single statement covering every field the request touched — COALESCE
  // falls back to the existing column value for anything left null above,
  // so one UPDATE (plus the RETURNING) replaces what used to be up to
  // five sequential round trips per save.
  const [row] = await db.sql`
    UPDATE content_posts SET
      status = COALESCE(${status}, status),
      posted = COALESCE(${posted}, posted),
      title = COALESCE(${title}, title),
      date = COALESCE(${date}, date),
      category = COALESCE(${category}, category)
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING id, date, title, category, status, source, posted
  `;
  if (!row) return json({ error: "Post not found." }, { status: 404 });
  return json({ post: toPost(row) });
}

export async function onRequestDelete({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const params = new URL(request.url).searchParams;
  const ids = parseBulkIds(params);
  if (ids === null) return json({ error: "Invalid post ids." }, { status: 400 });
  if (ids) {
    await clearSuggestions(db, userId, ids);
    return json({ ok: true });
  }

  const id = Number(params.get("id"));
  if (!Number.isInteger(id)) return json({ error: "Invalid post id." }, { status: 400 });

  // Dismissing a suggestion that came from a saved idea puts the idea back
  // on the list — turning it down for that day isn't discarding the idea.
  // Deleting a confirmed post is a deliberate removal, so that one doesn't.
  await db.sql`
    WITH removed AS (
      DELETE FROM content_posts WHERE id = ${id} AND user_id = ${userId}
      RETURNING idea_id, status
    )
    UPDATE content_ideas SET added_at = NULL
     WHERE user_id = ${userId}
       AND id IN (SELECT idea_id FROM removed WHERE status = 'suggested' AND idea_id IS NOT NULL)
  `;
  return json({ ok: true });
}
