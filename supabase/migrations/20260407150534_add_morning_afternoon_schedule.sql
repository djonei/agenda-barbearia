ALTER TABLE barber_schedules
  ADD COLUMN IF NOT EXISTS morning_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS morning_start time NOT NULL DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS morning_end time NOT NULL DEFAULT '12:00',
  ADD COLUMN IF NOT EXISTS afternoon_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS afternoon_start time NOT NULL DEFAULT '13:00',
  ADD COLUMN IF NOT EXISTS afternoon_end time NOT NULL DEFAULT '19:00';
