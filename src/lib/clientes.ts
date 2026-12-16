import { PLANOS, brl, renovacao, type Plano } from '@/lib/plans'
import { somarDias, telefone } from '@/lib/prospeccao'

/** Dados da tela de gestão de clientes (RPC admin_clientes). */

export type StatusNegocio = 'demo' | 'active' | 'inactive'
export type MetodoPagamento = 'pix' | 'boleto' | 'cartao' | 'dinheiro' | 'transferencia' | 'outro'

export interface Pagamento {
  id: string
  paid_on: string
  amount: number
  period_start: string
  period_end: string
  kind: 'primeiro_ano' | 'renovacao'
  method: MetodoPagamento
  notes: string | null
}

export interface Cliente {
  id: string
  slug: string
  name: string
  category: string | null
  status: StatusNegocio
  staff_limit: number
  custom_domain: string | null
  /** Domínio escolhido que ainda não funciona (vira custom_domain no Verificar). */
  dominio_escolhido: string | null
  whatsapp: string | null
  phone: string | null
  created_at: string
  demo_expires_at: string | null
  owner_name: string | null
  owner_phone: string | null
  notes: string | null
  profissionais_ativos: number
  equipe: { email: string; role: string }[]
  agendamentos_30d: number
  agendamentos_futuros: number
  visitas_30d: number
  /** Do período mais recente para o mais antigo. */
  pagamentos: Pagamento[]
}

export const METODOS: { id: MetodoPagamento; label: string }[] = [
  { id: 'pix', label: 'Pix' },
  { id: 'boleto', label: 'Boleto' },
  { id: 'cartao', label: 'Cartão' },
  { id: 'transferencia', label: 'Transferência' },
  { id: 'dinheiro', label: 'Dinheiro' },
  { id: 'outro', label: 'Outro' },
]

export const STATUS: Record<StatusNegocio, { label: string; cor: string; fundo: string }> = {
  active: { label: 'Ativo', cor: '#166534', fundo: '#dcfce7' },
  demo: { label: 'Demonstração', cor: '#1e40af', fundo: '#dbeafe' },
  inactive: { label: 'Inativo', cor: '#57534e', fundo: '#e7e5e4' },
}

/** Dias de antecedência em que a renovação entra no radar. */
export const AVISO_RENOVACAO = 30

export type Situacao = 'em_dia' | 'vencendo' | 'vencido' | 'sem_pagamento' | 'nao_cobra'

export const SITUACAO: Record<Situacao, { label: string; cor: string; fundo: string }> = {
  em_dia: { label: 'Em dia', cor: '#166534', fundo: '#dcfce7' },
  vencendo: { label: 'Renovar em breve', cor: '#9a3412', fundo: '#ffedd5' },
  vencido: { label: 'Vencido', cor: '#991b1b', fundo: '#fee2e2' },
  sem_pagamento: { label: 'Sem pagamento registrado', cor: '#991b1b', fundo: '#fee2e2' },
  nao_cobra: { label: '', cor: '', fundo: '' },
}

/** Fim do período pago mais recente (data de renovação), ou null. */
export const vencimento = (c: Cliente) => c.pagamentos[0]?.period_end ?? null

export function diasAte(hoje: string, iso: string) {
  return Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000)
}

export function situacao(c: Cliente, hoje: string): Situacao {
  if (c.status !== 'active') return 'nao_cobra'
  const fim = vencimento(c)
  if (!fim) return 'sem_pagamento'
  const dias = diasAte(hoje, fim)
  if (dias < 0) return 'vencido'
  if (dias <= AVISO_RENOVACAO) return 'vencendo'
  return 'em_dia'
}

export const planoDoCliente = (c: Cliente): Plano => PLANOS.find((p) => p.limite === c.staff_limit) ?? PLANOS.find((p) => c.staff_limit <= p.limite) ?? PLANOS[PLANOS.length - 1]

/** Valor sugerido para o próximo pagamento: preço cheio no primeiro ano, desconto na renovação. */
export const valorSugerido = (c: Cliente) => {
  const plano = planoDoCliente(c)
  return c.pagamentos.length === 0 ? plano.preco : renovacao(plano.preco)
}

/** Período de 12 meses: termina um dia antes da mesma data no ano seguinte. */
export function fimDoPeriodo(inicio: string) {
  const d = new Date(`${inicio}T12:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + 1)
  return somarDias(d.toISOString().slice(0, 10), -1)
}

/** Próximo período começa no dia seguinte ao fim do atual (renovação sem buraco) ou hoje. */
export function inicioSugerido(c: Cliente, hoje: string) {
  const fim = vencimento(c)
  return fim ? somarDias(fim, 1) : hoje
}

export const dataCurta = (iso: string | null) => {
  if (!iso) return '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export const enderecoSite = (c: Cliente) => (c.custom_domain ? `https://${c.custom_domain}` : `https://www.meunegocio.vip/${c.slug}`)

export function contatoDono(c: Cliente) {
  return telefone(c.owner_phone) ?? telefone(c.whatsapp) ?? telefone(c.phone)
}

export function mensagemRenovacao(c: Cliente) {
  const nome = c.owner_name?.split(' ')[0]
  const fim = vencimento(c)
  const site = c.custom_domain ?? `meunegocio.vip/${c.slug}`
  return [
    `Oi${nome ? ` ${nome}` : ''}, tudo bem?`,
    `O plano do site de agendamento da ${c.name} (${site}) ${fim ? `vence em ${dataCurta(fim)}` : 'está para renovar'}.`,
    `A renovação por mais 12 meses fica em ${brl(valorSugerido(c))}. Posso te mandar a chave Pix?`,
  ].join('\n\n')
}
