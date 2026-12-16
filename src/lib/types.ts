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
  /** Minutos de folga depois do atendimento (limpeza, preparo) */
  intervalo_minutos: number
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
  /** Folga depois do atendimento, vinda do catálogo */
  intervalo_minutos?: number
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
  /** Preço do serviço na hora em que foi agendado (o banco preenche) */
  preco?: number | null
  /** Até quando ocupa a agenda (fim + intervalo do serviço) */
  fim_ocupado?: string
  /** Outros serviços feitos na mesma visita (além de service_id), na ordem */
  extras?: string[]
  /** "Corte + Barba": o banco preenche quando há extras */
  servicos_descricao?: string | null
  // Joined fields
  service?: Service
  barber?: Barber
  client?: Client | null
}

export interface TimeSlot {
  time: string // HH:MM format
  available: boolean
}

/** Situação do cliente na lista de clientes (calculada no banco, em clientes_do_negocio) */
export type SituacaoCliente = 'novo' | 'frequente' | 'atrasado' | 'sumiu'

/** Cliente do negócio: agrupado pelo telefone a partir dos agendamentos que quem consulta pode ver */
export interface ClienteResumo {
  /** Telefone só com dígitos, sem o 55: é a identidade do cliente */
  fone: string
  nome: string
  /** Telefone como foi digitado no agendamento mais recente */
  telefone: string
  atendimentos: number
  faltas: number
  cancelamentos: number
  primeira_visita: string | null
  ultima_visita: string | null
  /** Próximo horário marcado (AAAA-MM-DDTHH:MM:SS) */
  proximo: string | null
  gasto: number
  profissional: string | null
  servico: string | null
  /** Intervalo médio entre as visitas, em dias */
  intervalo: number | null
  dias_sem_vir: number | null
  situacao: SituacaoCliente
}

export interface HistoricoCliente {
  observacao: string | null
  agendamentos: {
    id: string
    barber_id: string
    client_name: string | null
    date: string
    start_time: string
    end_time: string
    status: 'active' | 'cancelled'
    presenca: 'faltou' | null
    cancelled_by: 'client' | 'barber' | null
    created_by: 'client' | 'barber'
    preco: number | null
    profissional: string
    servico: string | null
    passado: boolean
  }[]
}

/** Colunas do agendamento que o painel lê (sem token_cliente: o link do cliente não aparece no painel, e o visitante da demonstração nem pode lê-lo) */
export const COLUNAS_AGENDAMENTO =
  'id, barber_id, service_id, client_id, client_name, client_phone, date, start_time, end_time, status, created_by, cancelled_by, created_at, extras, fim_ocupado, preco, presenca, presenca_em, servicos_descricao'
