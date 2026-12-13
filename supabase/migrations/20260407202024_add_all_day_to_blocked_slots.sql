ALTER TABLE blocked_slots
  ADD COLUMN IF NOT EXISTS all_day boolean NOT NULL DEFAULT false;
