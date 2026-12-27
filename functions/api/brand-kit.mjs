import { requireUser } from "../_lib/session.mjs";
import { json } from "../_lib/auth.mjs";

// The headshot/logo are stored as data URLs and handed back on every
// /api/auth/me, so an oversized one slows down every page load for that
// agent. The uploader downscales to 640px before it ever gets here (see
// useAgentAsset in shared.jsx) — this is the backstop that keeps one odd
// client from writing an unbounded row anyway.
const MAX_ASSET_DATA_LENGTH = 2_000_000;

// Headshot framing: drag position 0–1 on each axis, zoom 0.85–2.5. Anything
// else (missing, NaN, out of range) keeps the stored value rather than
// writing something the canvas would draw off the photo.
function frameValue(value, min, max) {
  const n = typeof value === "number" ? value : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

function text(value, max, fallback = "") {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

export async function onRequestPut({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const body = await request.json().catch(() => null);
  if (!body) return json({ error: "Invalid request." }, { status: 400 });
  for (const field of ["headshotUrl", "logoUrl"]) {
    if (typeof body[field] === "string" && body[field].length > MAX_ASSET_DATA_LENGTH) {
      return json({ error: "That image is too large. Try a smaller file." }, { status: 400 });
    }
  }
  const agentName = text(body.agentName, 120);
  const agentPhone = text(body.agentPhone, 40);
  const agentEmail = text(body.agentEmail, 254);
  const brokerageName = text(body.brokerageName, 200);
  const brokerageCity = text(body.brokerageCity, 120);
  const officePhone = text(body.officePhone, 40);
  const website = text(body.website, 300);
  const licenseNumber = text(body.licenseNumber, 60);
  // A tab loaded before this field existed doesn't send it: keep what's stored.
  const agentTitle = text(body.agentTitle, 60, null);
  const accentColor = text(body.accentColor, 40, "#E0298C");
  const scriptFont = text(body.scriptFont, 60, "Dancing Script");
  // Only strings: anything else would skip the size check above.
  const headshotUrl = typeof body.headshotUrl === "string" ? body.headshotUrl : null;
  const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl : null;
  const onboarded = typeof body.onboarded === "boolean" ? body.onboarded : null;
  const showLicenseOnPosts = typeof body.showLicenseOnPosts === "boolean" ? body.showLicenseOnPosts : null;
  const profileReminderDismissed = typeof body.profileReminderDismissed === "boolean" ? body.profileReminderDismissed : null;

  const focusX = frameValue(body.headshotFocusX, 0, 1);
  const focusY = frameValue(body.headshotFocusY, 0, 1);
  const zoom = frameValue(body.headshotZoom, 0.85, 2.5);

  await db.sql`
    UPDATE brand_kits SET
      agent_name = ${agentName},
      agent_title = COALESCE(${agentTitle}, agent_title),
      agent_phone = ${agentPhone},
      agent_email = ${agentEmail},
      brokerage_name = ${brokerageName},
      brokerage_city = ${brokerageCity},
      office_phone = ${officePhone},
      website = ${website},
      license_number = ${licenseNumber},
      show_license_on_posts = COALESCE(${showLicenseOnPosts}, show_license_on_posts),
      accent_color = ${accentColor},
      script_font = ${scriptFont},
      headshot_url = ${headshotUrl},
      headshot_focus_x = COALESCE(${focusX}, headshot_focus_x),
      headshot_focus_y = COALESCE(${focusY}, headshot_focus_y),
      headshot_zoom = COALESCE(${zoom}, headshot_zoom),
      logo_url = ${logoUrl},
      onboarded = COALESCE(${onboarded}, onboarded),
      profile_reminder_dismissed = COALESCE(${profileReminderDismissed}, profile_reminder_dismissed),
      updated_at = NOW()
    WHERE user_id = ${userId}
  `;
  return json({ ok: true });
}

export async function onRequestGet({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const [kit] = await db.sql`SELECT * FROM brand_kits WHERE user_id = ${userId}`;
  return json({ brandKit: kit || null });
}
