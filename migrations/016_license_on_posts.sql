-- Whether the agent's license number is drawn on their posts. Off by default:
-- only some states require it in advertising, so it's the agent's choice.
-- Separate from bio_show_license, which covers the public bio page.
ALTER TABLE brand_kits ADD COLUMN IF NOT EXISTS show_license_on_posts BOOLEAN NOT NULL DEFAULT false;
