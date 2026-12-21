-- How the agent framed their headshot (drag position and zoom), applied on
-- every template's headshot circle. The defaults equal the crop used before
-- this existed, so nobody's graphics change until they adjust it.
ALTER TABLE brand_kits ADD COLUMN IF NOT EXISTS headshot_focus_x REAL NOT NULL DEFAULT 0.5;
ALTER TABLE brand_kits ADD COLUMN IF NOT EXISTS headshot_focus_y REAL NOT NULL DEFAULT 0.15;
ALTER TABLE brand_kits ADD COLUMN IF NOT EXISTS headshot_zoom REAL NOT NULL DEFAULT 1;
