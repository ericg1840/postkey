-- Full schema for a fresh Postgres database (Vercel Postgres / Neon / Supabase, etc).
-- This is the combined result of every migration in netlify/database/migrations/ —
-- run this once against a brand-new, empty database to get the same tables.

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  -- NULL for accounts created via Sign in with Google, which never set one.
  password_hash TEXT,
  full_name TEXT NOT NULL,
  -- Google's stable per-account subject id, set only for accounts created
  -- via Sign in with Google.
  google_id TEXT UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  reset_token_hash TEXT,
  reset_token_expires TIMESTAMP,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  account_status TEXT NOT NULL DEFAULT 'active', -- active | disabled | suspended
  last_login_at TIMESTAMP,
  zillow_pulls_count INTEGER NOT NULL DEFAULT 0,
  -- NULL until the address is confirmed. See migrations/008_email_verification.sql.
  email_verified_at TIMESTAMP,
  verify_token_hash TEXT,
  verify_token_expires TIMESTAMP,
  -- Bumped to revoke every existing session. See
  -- migrations/011_session_version_and_recurring_ledger.sql.
  session_version INTEGER NOT NULL DEFAULT 0
);

-- One row per user; the admin dashboard's source of truth for tier and MRR.
CREATE TABLE subscriptions (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'free', -- free | paid
  status TEXT NOT NULL DEFAULT 'active', -- active | canceled
  monthly_amount_cents INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Every trackable user action (signups, logins, bio-page saves,
-- subscription changes, public page views, ...) — powers the admin feed
-- and, later, usage analytics. `details` carries event-specific context
-- as JSON so it stays queryable without a schema change per event type.
CREATE TABLE activity_events (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX activity_events_created_at_idx ON activity_events(created_at DESC);
CREATE INDEX activity_events_event_type_idx ON activity_events(event_type);

CREATE TABLE brand_kits (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL DEFAULT '',
  agent_phone TEXT NOT NULL DEFAULT '',
  agent_email TEXT NOT NULL DEFAULT '',
  brokerage_name TEXT NOT NULL DEFAULT '',
  brokerage_city TEXT NOT NULL DEFAULT '',
  office_phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  license_number TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#E0298C',
  script_font TEXT NOT NULL DEFAULT 'Dancing Script',
  onboarded BOOLEAN NOT NULL DEFAULT false,
  profile_reminder_dismissed BOOLEAN NOT NULL DEFAULT false,
  headshot_url TEXT,
  headshot_focus_x REAL NOT NULL DEFAULT 0.5,
  headshot_focus_y REAL NOT NULL DEFAULT 0.15,
  headshot_zoom REAL NOT NULL DEFAULT 1,
  logo_url TEXT,
  updated_at TIMESTAMP DEFAULT NOW(),
  -- link-in-bio page settings
  bio_handle TEXT UNIQUE,
  bio_tagline TEXT NOT NULL DEFAULT '',
  bio_bg_color TEXT NOT NULL DEFAULT '#1B2430',
  bio_box_color TEXT NOT NULL DEFAULT '#003DA5', -- the page's accent color
  bio_name_font TEXT NOT NULL DEFAULT '',
  bio_name_size TEXT NOT NULL DEFAULT 'md',
  bio_brokerage TEXT NOT NULL DEFAULT '',
  bio_button_style TEXT NOT NULL DEFAULT 'rounded',
  bio_bg_image_url TEXT,
  bio_bg_tint INTEGER NOT NULL DEFAULT 40,
  -- Opt-in contact buttons and licensing disclosures on the public page.
  -- See migrations/012_bio_contact.sql.
  bio_show_contact BOOLEAN NOT NULL DEFAULT false,
  bio_show_license BOOLEAN NOT NULL DEFAULT false,
  bio_show_eho BOOLEAN NOT NULL DEFAULT false,
  -- Shown before the brokerage, e.g. "REALTOR®". See
  -- migrations/013_bio_redesign.sql.
  bio_title TEXT NOT NULL DEFAULT ''
);

-- One row per link on an agent's link-in-bio page.
CREATE TABLE bio_links (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  -- zillow-specific, unused for other link types
  address TEXT,
  price TEXT,
  beds TEXT,
  baths TEXT,
  photo_url TEXT,
  -- See migrations/013_bio_redesign.sql.
  sqft TEXT,
  status TEXT -- just_listed | open_house | under_contract | sold
);

CREATE INDEX bio_links_user_id_idx ON bio_links(user_id);

-- One row per downloaded post, so an agent can revisit or re-download
-- something they made earlier. image_data holds a data: URL, same
-- pattern as brand_kits.headshot_url/logo_url.
CREATE TABLE posts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL DEFAULT '',
  template TEXT NOT NULL DEFAULT '',
  image_data TEXT NOT NULL,
  -- Small (~400px) copy for the Post Library grid, so listing saved posts
  -- doesn't ship every full-size image. See migrations/007_post_thumbnails.sql.
  thumb_data TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX posts_user_id_idx ON posts(user_id, created_at DESC);

-- Capped per user (MAX_POSTS_PER_USER in functions/api/posts.mjs): saving a
-- post trims the owner's history back to the newest N rows. Full images are
-- megabytes each, so an unbounded history is the fastest way to fill the
-- database and break saving for everyone. No migration needed — it's enforced
-- on write, not by a constraint.

-- Recurring content topics — e.g. "the 20th of every month, post a
-- this-or-that". A lazy generator (see functions/api/content/posts.mjs)
-- materializes one content_posts row per rule per month, the first time
-- that month's posts are fetched. See migrations/010_recurring_topics.sql.
CREATE TABLE content_recurring_topics (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX content_recurring_topics_user_id_idx ON content_recurring_topics(user_id);

-- Content Planner: dated posts (confirmed or still-suggested) and dateless
-- ideas waiting to be scheduled. See migrations/005_content_calendar.sql.
CREATE TABLE content_ideas (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  target_date TEXT,
  added_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX content_ideas_user_id_idx ON content_ideas(user_id);

-- (content_ideas comes first: content_posts.idea_id references it.)
CREATE TABLE content_posts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  source TEXT NOT NULL DEFAULT 'manual',
  posted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  -- Set when this row was generated from a content_recurring_topics rule.
  -- See migrations/010_recurring_topics.sql.
  recurring_topic_id INTEGER REFERENCES content_recurring_topics(id) ON DELETE SET NULL,
  -- Set when this row was made from a saved idea, so dismissing the
  -- suggestion can restore the idea. See migrations/014_content_post_idea.sql.
  idea_id INTEGER REFERENCES content_ideas(id) ON DELETE SET NULL
);

CREATE INDEX content_posts_user_id_date_idx ON content_posts(user_id, date);

-- One row per (recurring topic, month) that has already had its post
-- generated, so a dismissed or moved suggestion isn't regenerated. See
-- migrations/011_session_version_and_recurring_ledger.sql.
CREATE TABLE content_recurring_generated (
  topic_id INTEGER NOT NULL REFERENCES content_recurring_topics(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  PRIMARY KEY (topic_id, month)
);

-- "Save for later" drafts, synced across a user's devices. See
-- migrations/009_post_drafts.sql. `id` is generated by the client and
-- `deleted_at` is a tombstone, so a delete on one device isn't undone by a
-- stale copy on another.
CREATE TABLE post_drafts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  tool TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  type_label TEXT NOT NULL DEFAULT '',
  target_date TEXT,
  form JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX post_drafts_user_updated_idx ON post_drafts(user_id, updated_at DESC);

-- Fixed-window rate limiting for auth endpoints. See migrations/006_rate_limits.sql.
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Which files in migrations/ have been applied. Maintained by
-- `npm run migrate` (scripts/migrate.mjs), which creates this itself if it's
-- missing — so a database built from this file and one built by running the
-- migrations end up the same.
--
-- A database created from this schema is already at the latest migration, so
-- mark them all applied rather than letting the runner replay them:
--   INSERT INTO schema_migrations (name)
--   SELECT unnest(ARRAY['002_admin_dashboard.sql', ...]) ON CONFLICT DO NOTHING;
CREATE TABLE schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMP NOT NULL DEFAULT NOW()
);
