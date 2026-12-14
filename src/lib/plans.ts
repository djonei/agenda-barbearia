/** Dados comerciais do meunegocio.vip, usados na home e na página explicativa de cada negócio. */

export const SITE_URL = 'https://www.meunegocio.vip'

/** WhatsApp comercial (só dígitos, com DDI). */
export const CONTATO_WHATSAPP = '5547999979000'

/** A renovação anual custa este percentual do valor do primeiro ano. */
export const RENEWAL_RATE = 0.85

export interface Plano {
  equipe: string
  /** Máximo de profissionais ativos. */
  limite: number
  /** Valor do primeiro ano, em reais. */
  preco: number
}

export const PLANOS: Plano[] = [
  { equipe: '1 profissional', limite: 1, preco: 297 },
  { equipe: 'Até 2 profissionais', limite: 2, preco: 397 },
  { equipe: '3 a 5 profissionais', limite: 5, preco: 597 },
  { equipe: '6 a 10 profissionais', limite: 10, preco: 797 },
]

export const renovacao = (preco: number) => Math.round(preco * RENEWAL_RATE * 100) / 100

/** Plano que cobre a equipe informada. */
export const planoPara = (profissionais: number) => PLANOS.find((p) => profissionais <= p.limite) ?? PLANOS[PLANOS.length - 1]

export const brl = (v: number, cents = !Number.isInteger(v)) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })

export const porMes = (v: number) => brl(Math.round((v / 12) * 100) / 100, true)

export const whatsappLink = (mensagem: string) => `https://wa.me/${CONTATO_WHATSAPP}?text=${encodeURIComponent(mensagem)}`

/** Custo aproximado de um domínio .com.br por ano no Registro.br. */
export const PRECO_DOMINIO = 40
