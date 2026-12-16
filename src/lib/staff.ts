import type { SupabaseClient } from '@supabase/supabase-js'

export interface StaffMembership {
  business_id: string
  business_slug: string
  role: 'owner' | 'staff'
  barber_id: string | null
  /** Só a própria agenda, vê a da equipe (sem alterar) ou gerencia a da equipe. O dono sempre gerencia. */
  agenda_access: AcessoAgenda
  /** Administrador da plataforma entrando num negócio que não é dele (acesso de suporte, com poderes de dono) */
  suporte: boolean
  /** Visitante sem login no painel de uma demonstração: vê tudo como o dono, mas nada é salvo */
  visitante?: boolean
}

export type AcessoAgenda = 'propria' | 'ver_equipe' | 'gerenciar_equipe'

export const ACESSOS_AGENDA: { id: AcessoAgenda; titulo: string; texto: string }[] = [
  { id: 'propria', titulo: 'Só a própria agenda', texto: 'Vê e mexe apenas nos próprios agendamentos.' },
  { id: 'ver_equipe', titulo: 'Vê a agenda da equipe', texto: 'Consulta os horários dos colegas, sem o telefone dos clientes e sem alterar nada.' },
  { id: 'gerenciar_equipe', titulo: 'Gerencia a agenda da equipe', texto: 'Marca, cancela e lança ausências para qualquer pessoa da equipe. Ideal para recepção.' },
]

/** Negócios em que o usuário logado faz parte da equipe (vazio se for cliente ou anônimo). */
export async function getMemberships(supabase: SupabaseClient): Promise<StaffMembership[]> {
  const { data, error } = await supabase.rpc('my_staff_memberships')
  if (error || !data) return []
  return data as StaffMembership[]
}

export async function getMembershipFor(supabase: SupabaseClient, businessId: string): Promise<StaffMembership | null> {
  const list = await getMemberships(supabase)
  const m = list.find((x) => x.business_id === businessId)
  if (m) return m
  // Sem login, numa demonstração no prazo: painel só para ver, com a visão do dono
  const { data: visitante } = await supabase.rpc('painel_visitante', { p_business: businessId })
  if (visitante !== true) return null
  return { business_id: businessId, business_slug: '', role: 'owner', barber_id: null, agenda_access: 'gerenciar_equipe', suporte: false, visitante: true }
}
