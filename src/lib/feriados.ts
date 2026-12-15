/**
 * Feriados nacionais do Brasil (fixos e os que dependem da Páscoa).
 * Carnaval e Corpus Christi são ponto facultativo, mas muitos comércios fecham: entram como aviso também.
 * Feriados estaduais e municipais não entram (variam por cidade).
 */
export interface Feriado {
  data: string // AAAA-MM-DD
  nome: string
  facultativo: boolean
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function pascoa(ano: number): { mes: number; dia: number } {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return { mes, dia }
}

function aPartirDaPascoa(ano: number, dias: number): string {
  const p = pascoa(ano)
  const dt = new Date(Date.UTC(ano, p.mes - 1, p.dia + dias))
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export function feriadosDoAno(ano: number): Feriado[] {
  const lista: Feriado[] = [
    { data: iso(ano, 1, 1), nome: 'Confraternização Universal', facultativo: false },
    { data: aPartirDaPascoa(ano, -48), nome: 'Carnaval (segunda)', facultativo: true },
    { data: aPartirDaPascoa(ano, -47), nome: 'Carnaval (terça)', facultativo: true },
    { data: aPartirDaPascoa(ano, -2), nome: 'Sexta-feira Santa', facultativo: false },
    { data: iso(ano, 4, 21), nome: 'Tiradentes', facultativo: false },
    { data: iso(ano, 5, 1), nome: 'Dia do Trabalho', facultativo: false },
    { data: aPartirDaPascoa(ano, 60), nome: 'Corpus Christi', facultativo: true },
    { data: iso(ano, 9, 7), nome: 'Independência', facultativo: false },
    { data: iso(ano, 10, 12), nome: 'Nossa Senhora Aparecida', facultativo: false },
    { data: iso(ano, 11, 2), nome: 'Finados', facultativo: false },
    { data: iso(ano, 11, 15), nome: 'Proclamação da República', facultativo: false },
    { data: iso(ano, 11, 20), nome: 'Consciência Negra', facultativo: false },
    { data: iso(ano, 12, 25), nome: 'Natal', facultativo: false },
  ]
  return lista.sort((x, y) => x.data.localeCompare(y.data))
}

/** Feriados entre duas datas (inclusive), em ordem. */
export function feriadosEntre(de: string, ate: string): Feriado[] {
  const anoDe = Number(de.slice(0, 4))
  const anoAte = Number(ate.slice(0, 4))
  const todos: Feriado[] = []
  for (let a = anoDe; a <= anoAte; a++) todos.push(...feriadosDoAno(a))
  return todos.filter((f) => f.data >= de && f.data <= ate)
}
