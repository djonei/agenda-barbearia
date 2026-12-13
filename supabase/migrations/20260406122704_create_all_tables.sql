-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================
-- TABLE: barbers
-- =====================
CREATE TABLE barbers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name text NOT NULL,
  slug text UNIQUE,
  email text NOT NULL UNIQUE,
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

-- =====================
-- TABLE: clients
-- =====================
CREATE TABLE clients (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

-- =====================
-- TABLE: services
-- =====================
CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  name text NOT NULL,
  duration_minutes int NOT NULL,
  price decimal(10,2) NOT NULL,
  active boolean NOT NULL DEFAULT true
);

-- =====================
-- TABLE: barber_schedules
-- =====================
CREATE TABLE barber_schedules (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  day_of_week int NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_duration_minutes int NOT NULL DEFAULT 30,
  active boolean NOT NULL DEFAULT true
);

-- =====================
-- TABLE: blocked_slots
-- =====================
CREATE TABLE blocked_slots (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  reason text
);

-- =====================
-- TABLE: appointments
-- =====================
CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  barber_id uuid NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  client_name text,
  client_phone text,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_by text NOT NULL CHECK (created_by IN ('client', 'barber')),
  created_at timestamptz DEFAULT now()
);

-- =====================
-- ROW LEVEL SECURITY
-- =====================

ALTER TABLE barbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE barber_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

-- Helper function: is the current user a barber?
CREATE OR REPLACE FUNCTION is_barber()
RETURNS boolean
LANGUAGE sql SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM barbers WHERE email = auth.jwt()->>'email'
  );
$$;

-- barbers: public read, barbers can manage
CREATE POLICY "barbers_public_read" ON barbers FOR SELECT USING (true);
CREATE POLICY "barbers_barber_manage" ON barbers FOR ALL USING (is_barber());

-- clients: each client sees only their own row; barbers see all
CREATE POLICY "clients_self_read" ON clients FOR SELECT USING (
  auth.uid() = id OR is_barber()
);
CREATE POLICY "clients_self_insert" ON clients FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "clients_self_update" ON clients FOR UPDATE USING (auth.uid() = id);

-- services: public read for active; barbers manage all
CREATE POLICY "services_public_read" ON services FOR SELECT USING (active = true OR is_barber());
CREATE POLICY "services_barber_manage" ON services FOR ALL USING (is_barber());

-- barber_schedules: public read; barbers manage
CREATE POLICY "schedules_public_read" ON barber_schedules FOR SELECT USING (true);
CREATE POLICY "schedules_barber_manage" ON barber_schedules FOR ALL USING (is_barber());

-- blocked_slots: public read; barbers manage
CREATE POLICY "blocked_public_read" ON blocked_slots FOR SELECT USING (true);
CREATE POLICY "blocked_barber_manage" ON blocked_slots FOR ALL USING (is_barber());

-- appointments: clients see their own; barbers see all; clients can insert/cancel their own
CREATE POLICY "appointments_client_read" ON appointments FOR SELECT USING (
  client_id = auth.uid() OR is_barber()
);
CREATE POLICY "appointments_client_insert" ON appointments FOR INSERT WITH CHECK (
  client_id = auth.uid() OR is_barber()
);
CREATE POLICY "appointments_client_update" ON appointments FOR UPDATE USING (
  client_id = auth.uid() OR is_barber()
);
CREATE POLICY "appointments_barber_delete" ON appointments FOR DELETE USING (is_barber());

-- =====================
-- INDEXES
-- =====================
CREATE INDEX idx_appointments_barber_date ON appointments(barber_id, date);
CREATE INDEX idx_appointments_client ON appointments(client_id);
CREATE INDEX idx_services_barber ON services(barber_id);
CREATE INDEX idx_schedules_barber ON barber_schedules(barber_id);
CREATE INDEX idx_blocked_barber_date ON blocked_slots(barber_id, date);
