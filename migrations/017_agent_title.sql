-- An optional line under the agent's name on posts, e.g.
-- "REALTOR® | 20 Years of Experience". Separate from bio_title, which only
-- the public bio page shows.
ALTER TABLE brand_kits ADD COLUMN IF NOT EXISTS agent_title TEXT NOT NULL DEFAULT '';
