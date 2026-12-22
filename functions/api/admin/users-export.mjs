import { requireAdmin } from "../../_lib/admin.mjs";

// A cell starting with one of these is run as a formula by Excel/Sheets —
// and signup emails are user-controlled, so "=HYPERLINK(...)@x.com" is a
// valid one. A leading apostrophe makes the spreadsheet treat it as text.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (FORMULA_PREFIX.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Pulled into memory and built as one CSV string below, so an unbounded
// query would grow the Worker's memory and CPU time with the table forever.
// Comfortably past any user count this app has today — raise it, or move to
// a paginated/streaming export, only once it's actually been hit.
const EXPORT_ROW_LIMIT = 50_000;

export async function onRequestGet({ request, env }) {
  const admin = await requireAdmin(request, env);
  if (admin.error) return admin.error;
  const { db } = admin;

  const rows = await db.sql`
    SELECT u.email, u.created_at, u.last_login_at, u.account_status,
           COALESCE(s.tier, 'free') AS tier, COALESCE(s.monthly_amount_cents, 0) AS monthly_amount_cents
    FROM users u
    LEFT JOIN subscriptions s ON s.user_id = u.id
    ORDER BY u.created_at DESC
    LIMIT ${EXPORT_ROW_LIMIT + 1}
  `;
  const truncated = rows.length > EXPORT_ROW_LIMIT;
  if (truncated) {
    rows.length = EXPORT_ROW_LIMIT;
    console.error(`users-export hit the ${EXPORT_ROW_LIMIT}-row cap — raise EXPORT_ROW_LIMIT or add pagination`);
  }

  const header = ["Email", "Signup Date", "Last Login", "Subscription Tier", "Monthly Amount (USD)", "Account Status"];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.email,
        r.created_at ? new Date(r.created_at).toISOString() : "",
        r.last_login_at ? new Date(r.last_login_at).toISOString() : "",
        r.tier,
        (r.monthly_amount_cents / 100).toFixed(2),
        r.account_status,
      ]
        .map(csvCell)
        .join(",")
    );
  }

  return new Response(lines.join("\n") + "\n", {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="postkey-users-${new Date().toISOString().slice(0, 10)}.csv"`,
      "X-Export-Row-Count": String(rows.length),
      "X-Export-Truncated": String(truncated),
    },
  });
}
