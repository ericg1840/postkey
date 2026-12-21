import { requireUser } from "../_lib/session.mjs";
import { json } from "../_lib/auth.mjs";
import { logEvent } from "../_lib/activity.mjs";
import { MAX_BIO_LINKS } from "../_lib/limits.mjs";

const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

const LINK_TYPES = new Set(["website", "facebook", "instagram", "tiktok", "linkedin", "zillow", "realtor", "broker", "review", "custom"]);
const LISTING_STATUSES = new Set(["just_listed", "open_house", "under_contract", "sold"]);
const NAME_SIZES = new Set(["sm", "md", "lg", "xl"]);
const BUTTON_STYLES = new Set(["rounded", "pill", "square"]);

// A handle is what makes a page public. Publishing on our domain takes a
// confirmed email; editing links without a handle doesn't.
export function mayPublish(user, handle) {
  return !handle || !!user.email_verified_at;
}

export async function onRequestGet({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, db } = auth;

  const [kit] = await db.sql`SELECT bio_handle, bio_tagline, bio_brokerage, bio_bg_color, bio_box_color, bio_name_font, bio_name_size, bio_button_style, bio_bg_image_url, bio_bg_tint, bio_show_contact, bio_show_license, bio_show_eho, bio_title FROM brand_kits WHERE user_id = ${userId}`;
  const links = await db.sql`SELECT id, type, label, url, address, price, beds, baths, photo_url, sqft, status FROM bio_links WHERE user_id = ${userId} ORDER BY sort_order ASC, id ASC`;

  return json({
    profile: {
      handle: kit?.bio_handle || "",
      tagline: kit?.bio_tagline || "",
      brokerage: kit?.bio_brokerage || "",
      bgColor: kit?.bio_bg_color || "#1B2430",
      boxColor: kit?.bio_box_color || "#2E3B4C",
      nameFont: kit?.bio_name_font || "",
      nameSize: kit?.bio_name_size || "md",
      buttonStyle: kit?.bio_button_style || "rounded",
      bgImageUrl: kit?.bio_bg_image_url || "",
      bgTint: kit?.bio_bg_tint ?? 40,
      showContact: !!kit?.bio_show_contact,
      showLicense: !!kit?.bio_show_license,
      showEho: !!kit?.bio_show_eho,
      title: kit?.bio_title || "",
    },
    links: links.map((l) => ({
      id: String(l.id),
      type: l.type,
      label: l.label,
      url: l.url,
      address: l.address || "",
      price: l.price || "",
      beds: l.beds || "",
      baths: l.baths || "",
      photoUrl: l.photo_url || "",
      sqft: l.sqft || "",
      status: l.status || "just_listed",
    })),
  });
}

export async function onRequestPut({ request, env }) {
  const auth = await requireUser(request, env);
  if (auth.error) return auth.error;
  const { userId, user, db } = auth;

  const body = await request.json().catch(() => null);
  if (!body) return json({ error: "Invalid request." }, { status: 400 });

  const handle = String(body.handle || "").trim().toLowerCase();
  const tagline = String(body.tagline || "").slice(0, 200);
  const brokerage = String(body.brokerage || "").slice(0, 120);
  const bgColor = String(body.bgColor || "#1B2430");
  const boxColor = String(body.boxColor || "#2E3B4C");
  const nameFont = String(body.nameFont || "").slice(0, 40);
  const nameSize = NAME_SIZES.has(body.nameSize) ? body.nameSize : "md";
  const buttonStyle = BUTTON_STYLES.has(body.buttonStyle) ? body.buttonStyle : "rounded";
  const bgImageUrl = body.bgImageUrl ? String(body.bgImageUrl).slice(0, 4_000_000) : null;
  const bgTint = Number.isFinite(body.bgTint) ? Math.max(0, Math.min(100, Math.round(body.bgTint))) : 40;
  const links = Array.isArray(body.links) ? body.links : [];
  const showContact = body.showContact === true;
  const showLicense = body.showLicense === true;
  const showEho = body.showEho === true;
  const title = String(body.title || "").trim().slice(0, 40);

  if (handle && !HANDLE_RE.test(handle)) {
    return json({ error: "Handle can only use lowercase letters, numbers, and hyphens." }, { status: 400 });
  }
  if (!mayPublish(user, handle)) {
    return json({ error: "Confirm your email to publish your page. You can resend the link from the banner in the app." }, { status: 403 });
  }
  if (links.length > MAX_BIO_LINKS) return json({ error: `A page can have ${MAX_BIO_LINKS} links.` }, { status: 400 });
  for (const l of links) {
    if (!LINK_TYPES.has(l?.type)) return json({ error: "Invalid link type." }, { status: 400 });
  }

  if (handle) {
    const [taken] = await db.sql`SELECT user_id FROM brand_kits WHERE bio_handle = ${handle} AND user_id != ${userId}`;
    if (taken) return json({ error: "That handle is already taken." }, { status: 409 });
  }

  // Diffed against the pre-save set so a fresh zillow-type link (an agent
  // adding a listing to their public page) gets its own event, distinct
  // from the general "links were saved" one fired below.
  const existingZillowUrls = new Set(
    (await db.sql`SELECT url FROM bio_links WHERE user_id = ${userId} AND type = 'zillow'`).map((r) => r.url)
  );

  // Profile update, delete-all-links and re-insert run as one transaction:
  // as separate statements, an insert that failed after the delete left the
  // agent's public page with no links at all.
  const statements = [
    db.sql`
      UPDATE brand_kits SET
        bio_handle = ${handle || null},
        bio_tagline = ${tagline},
        bio_brokerage = ${brokerage},
        bio_bg_color = ${bgColor},
        bio_box_color = ${boxColor},
        bio_name_font = ${nameFont},
        bio_name_size = ${nameSize},
        bio_button_style = ${buttonStyle},
        bio_bg_image_url = ${bgImageUrl},
        bio_bg_tint = ${bgTint},
        bio_show_contact = ${showContact},
        bio_show_license = ${showLicense},
        bio_show_eho = ${showEho},
        bio_title = ${title},
        updated_at = NOW()
      WHERE user_id = ${userId}
    `,
    db.sql`DELETE FROM bio_links WHERE user_id = ${userId}`,
  ];
  if (links.length > 0) {
    // One INSERT ... SELECT FROM unnest() with parallel arrays instead of
    // one INSERT per link, so it's one statement regardless of link count.
    statements.push(db.sql`
      INSERT INTO bio_links (user_id, type, label, url, sort_order, address, price, beds, baths, photo_url, sqft, status)
      SELECT * FROM unnest(
        ${links.map(() => userId)}::int[],
        ${links.map((l) => l.type)}::text[],
        ${links.map((l) => String(l.label || "").slice(0, 200))}::text[],
        ${links.map((l) => String(l.url || "").slice(0, 2000))}::text[],
        ${links.map((_, i) => i)}::int[],
        ${links.map((l) => (l.address ? String(l.address).slice(0, 200) : null))}::text[],
        ${links.map((l) => (l.price ? String(l.price).slice(0, 50) : null))}::text[],
        ${links.map((l) => (l.beds ? String(l.beds).slice(0, 20) : null))}::text[],
        ${links.map((l) => (l.baths ? String(l.baths).slice(0, 20) : null))}::text[],
        ${links.map((l) => (l.photoUrl ? String(l.photoUrl).slice(0, 1000) : null))}::text[],
        ${links.map((l) => (l.sqft ? String(l.sqft).slice(0, 20) : null))}::text[],
        ${links.map((l) => (l.type === "zillow" && LISTING_STATUSES.has(l.status) ? l.status : null))}::text[]
      )
    `);
  }

  try {
    await db.sql.transaction(statements);
  } catch (err) {
    if (err?.code === "23505") return json({ error: "That handle is already taken." }, { status: 409 });
    throw err;
  }

  const newListings = links.filter((l) => l.type === "zillow" && !existingZillowUrls.has(String(l.url || "").slice(0, 2000)));
  await Promise.all([
    ...newListings.map((listing) =>
      logEvent(db, userId, "listing_created", { address: listing.address || "", url: listing.url || "" })
    ),
    logEvent(db, userId, "link_updated", { linkCount: links.length }),
  ]);

  return json({ ok: true });
}
