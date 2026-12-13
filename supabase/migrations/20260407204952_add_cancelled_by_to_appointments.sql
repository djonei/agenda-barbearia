ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS cancelled_by text CHECK (cancelled_by IN ('client', 'barber')) DEFAULT NULL;
