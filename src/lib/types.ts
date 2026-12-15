export interface Barber {
  id: string
  name: string
  slug: string | null
  business_id: string
  staff_id: string | null
  active: boolean
  avatar_url: string | null
  created_at: string
}

/** Serviço do negócio (catálogo): cadastrado uma vez, feito por um ou mais profissionais */
export interface CatalogoServico {
  id: string
  business_id: string
  name: string
  description: string | null
  duration_minutes: number
  price: number
  active: boolean
  position: number
}

/**
 * Serviço feito por um profissional (item do catálogo + profissional).
 * name, price, duration_minutes e active já vêm calculados pelo banco a partir do catálogo.
 */
export interface Service {
  id: string
  barber_id: string
  catalogo_id: string
  name: string
  duration_minutes: number
  price: number
  /** Ativo para agendar: o profissional faz (oferece) e o serviço do catálogo está ativo */
  active: boolean
  oferece: boolean
  preco_proprio: boolean
  duracao_propria: boolean
}

export interface Client {
  id: string
  name: string
  email: string
  phone: string | null
  avatar_url: string | null
}

export interface BarberSchedule {
  id: string
  barber_id: string
  day_of_week: number
  start_time: string
  end_time: string
  slot_duration_minutes: number
  active: boolean
  morning_active: boolean
  morning_start: string
  morning_end: string
  afternoon_active: boolean
  afternoon_start: string
  afternoon_end: string
}

export interface BlockedSlot {
  id: string
  barber_id: string
  date: string
  start_time: string
  end_time: string
  reason: string | null
  all_day: boolean
}

export interface Appointment {
  id: string
  barber_id: string
  client_id: string | null
  client_name: string | null
  client_phone: string | null
  service_id: string
  date: string
  start_time: string
  end_time: string
  status: 'active' | 'cancelled'
  created_by: 'client' | 'barber'
  cancelled_by: 'client' | 'barber' | null
  created_at: string
  /** Chave do link que o cliente recebe para ver, remarcar ou cancelar */
  token_cliente?: string
  /** 'faltou' marcado pela equipe; horário passado e ativo sem marcação conta como atendido */
  presenca?: 'faltou' | null
  // Joined fields
  service?: Service
  barber?: Barber
  client?: Client | null
}

export interface TimeSlot {
  time: string // HH:MM format
  available: boolean
}
