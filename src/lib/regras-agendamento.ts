/**
 * Regras de agendamento do negócio (Meu site → Regras): o dono digita qualquer número, numa unidade
 * (minutos, horas, dias). O banco guarda na unidade base de cada campo e limita a faixa
 * (businesses_*_check): antecedência 0–10080 min (7 dias), agenda aberta 1–365 dias, cancelar 0–168 h (7 dias).
 */

export interface Unidade { id: string; singular: string; plural: string; fator: number }

export interface RegraNumerica {
  campo: 'antecedencia_minutos' | 'janela_dias' | 'cancelar_ate_horas'
  min: number
  max: number
  /** Da menor para a maior; fator = quantas unidades base cabem em uma */
  unidades: Unidade[]
}

const MINUTOS: Unidade = { id: 'minutos', singular: 'minuto', plural: 'minutos', fator: 1 }
const HORAS_EM_MIN: Unidade = { id: 'horas', singular: 'hora', plural: 'horas', fator: 60 }
const DIAS_EM_MIN: Unidade = { id: 'dias', singular: 'dia', plural: 'dias', fator: 1440 }
const DIAS: Unidade = { id: 'dias', singular: 'dia', plural: 'dias', fator: 1 }
const HORAS: Unidade = { id: 'horas', singular: 'hora', plural: 'horas', fator: 1 }
const DIAS_EM_HORAS: Unidade = { id: 'dias', singular: 'dia', plural: 'dias', fator: 24 }

export const REGRAS: Record<RegraNumerica['campo'], RegraNumerica> = {
  antecedencia_minutos: { campo: 'antecedencia_minutos', min: 0, max: 10080, unidades: [MINUTOS, HORAS_EM_MIN, DIAS_EM_MIN] },
  janela_dias: { campo: 'janela_dias', min: 1, max: 365, unidades: [DIAS] },
  cancelar_ate_horas: { campo: 'cancelar_ate_horas', min: 0, max: 168, unidades: [HORAS, DIAS_EM_HORAS] },
}

/** Maior unidade em que o valor fica inteiro (90 min → minutos; 120 min → 2 horas; 2880 min → 2 dias) */
export function unidadeDoValor(regra: RegraNumerica, valor: number): Unidade {
  if (valor === 0) return regra.unidades.length > 1 ? regra.unidades[1] : regra.unidades[0]
  return [...regra.unidades].reverse().find((u) => valor % u.fator === 0) ?? regra.unidades[0]
}

/** "2 horas", "1 dia", "30 minutos" */
export function descrever(regra: RegraNumerica, valor: number): string {
  const u = unidadeDoValor(regra, valor)
  const n = valor / u.fator
  return `${n} ${n === 1 ? u.singular : u.plural}`
}

/** Converte o que foi digitado para a unidade base; erro em texto quando fora da faixa ou não inteiro */
export function converter(regra: RegraNumerica, numero: number, unidade: Unidade): { valor: number } | { erro: string } {
  if (!Number.isFinite(numero) || numero < 0) return { erro: 'Digite um número.' }
  const valor = numero * unidade.fator
  if (!Number.isInteger(valor)) return { erro: `Use um número inteiro de ${regra.unidades[0].plural}.` }
  if (valor < regra.min) return { erro: `O mínimo é ${descrever(regra, regra.min)}.` }
  if (valor > regra.max) return { erro: `O máximo é ${descrever(regra, regra.max)}.` }
  return { valor }
}
