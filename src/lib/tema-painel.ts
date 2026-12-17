import { luminance, PALETTES, type Business } from '@/lib/business'

/**
 * Tema dos painéis (admin do negócio, Prospecção e Clientes): segue o claro/escuro do aparelho,
 * e o botão sol/lua grava uma escolha manual em localStorage, aplicada em <html data-tema="claro|escuro">.
 * O site público do negócio não usa isto: mantém o tema escolhido pelo negócio.
 */
export const CHAVE_TEMA = 'tema-painel'
export type Tema = 'claro' | 'escuro'

/** Roda antes da pintura: aplica a escolha gravada, evitando piscar o tema errado. */
export const SCRIPT_TEMA = `try{var t=localStorage.getItem('${CHAVE_TEMA}');if(t==='claro'||t==='escuro')document.documentElement.dataset.tema=t}catch(e){}`

type Seletor = (forcado?: Tema) => string
type Regras = (escopo: string) => string

/** Claro por padrão, escuro se o aparelho estiver no escuro, e a escolha manual vence as duas. */
function porTema(sel: Seletor, claro: Regras, escuro: Regras): string {
  return `${claro(sel())}@media (prefers-color-scheme: dark){${escuro(sel())}}${claro(sel('claro'))}${escuro(sel('escuro'))}`
}

const vars = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}:${v};`).join('')

function contraste(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Escurece (ou clareia) a cor até ter contraste legível como texto sobre o fundo. */
function legivelSobre(cor: string, fundo: string, alvo = 3.2): string {
  const n = parseInt(cor.slice(1), 16)
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const destino = luminance(fundo) > 0.5 ? 0 : 255
  for (let i = 0; i <= 20; i++) {
    const t = i * 0.05
    const hex = '#' + rgb.map((c) => Math.round(c + (destino - c) * t).toString(16).padStart(2, '0')).join('')
    if (contraste(hex, fundo) >= alvo) return hex
  }
  return destino ? '#ffffff' : '#000000'
}

/** CSS do painel do negócio: troca só as cores neutras; a cor da marca fica nos dois temas. */
export function cssTemaAdmin(b: Pick<Business, 'theme' | 'accent_color'>): string {
  const marca = b.theme === 'light' ? 'light' : 'dark'
  const bloco = (t: 'light' | 'dark'): Regras => (escopo) => {
    const p = PALETTES[t]
    const neutras = Object.fromEntries(Object.entries(p).map(([k, v]) => [`--color-${k}`, v]))
    return `${escopo}{` + vars({
      ...neutras,
      // No tema oposto ao do negócio, o destaque é ajustado para continuar legível e a logo em imagem ganha um cartão na cor original.
      '--color-accent': t === marca ? b.accent_color : legivelSobre(b.accent_color, p.bg),
      '--logo-fundo': t === marca ? 'transparent' : PALETTES[marca].bg,
      'color-scheme': t,
    }) + '}'
  }
  const sel: Seletor = (f) => (f ? `html[data-tema="${f}"]:root` : 'html:root')
  const brilho = 'html body{background-image:radial-gradient(900px 520px at 85% -10%,color-mix(in srgb,var(--color-primary) 14%,transparent),transparent 62%);}'
  return porTema(sel, bloco('light'), bloco('dark')) + brilho
}

/** Cores do Tailwind trocadas no escuro da plataforma */
const ESCURO: Record<string, string> = {
  '--color-white': '#1c1a18',
  '--color-stone-50': '#201e1c',
  '--color-stone-100': '#272523',
  '--color-stone-200': '#34312e',
  '--color-stone-300': '#45413d',
  '--color-stone-400': '#7c7570',
  '--color-stone-500': '#a8a29e',
  '--color-stone-600': '#c4beb9',
  '--color-stone-700': '#d6d3d1',
  '--color-stone-800': '#e7e5e4',
  '--color-stone-900': '#f5f5f4',
  '--color-stone-950': '#fafaf9',
  '--color-red-50': '#3a1c1c', '--color-red-200': '#7f2a2a', '--color-red-700': '#fca5a5', '--color-red-800': '#fecaca',
  '--color-rose-50': '#3b1a22', '--color-rose-200': '#7a2a3c', '--color-rose-700': '#fda4af', '--color-rose-800': '#fecdd3',
  '--color-emerald-50': '#11301f', '--color-emerald-700': '#6ee7b7', '--color-emerald-800': '#a7f3d0',
  '--color-indigo-50': '#1e1f3f', '--color-indigo-700': '#a5b4fc', '--color-indigo-900': '#c7d2fe',
  '--color-blue-50': '#172340', '--color-blue-900': '#bfdbfe',
  '--color-amber-50': '#33270f', '--color-amber-200': '#6b4f14', '--color-amber-900': '#fcd34d',
  '--color-orange-700': '#fdba74',
}
const TROCADAS_NO_ESCURO = Object.keys(ESCURO)

/**
 * CSS de Prospecção e Clientes. As telas usam as cores stone/white do Tailwind; no escuro a escala é
 * invertida dentro de .tema-plataforma (e os tons pastel viram tons escuros), sem precisar de variantes dark: em cada classe.
 */
export function cssTemaPlataforma(): string {
  const claro: Regras = (e) =>
    // Escolha manual do claro com o aparelho no escuro: as cores trocadas no escuro voltam às do Tailwind (herdadas do :root)
    `${e}{${vars({ '--pl-fundo': '#f6f4f0', 'color-scheme': 'light', ...Object.fromEntries(TROCADAS_NO_ESCURO.map((k) => [k, 'inherit'])) })}}` +
    `${e} .selo{color:var(--selo-cor);background-color:var(--selo-fundo)}${e} .selo-texto{color:var(--selo-cor)}${e} .selo-fundo{background-color:var(--selo-fundo)}`
  const escuro: Regras = (e) =>
    `${e}{` + vars({
      '--pl-fundo': '#121110',
      'color-scheme': 'dark',
      ...ESCURO,
    }) + '}' +
    `${e} .selo{color:color-mix(in srgb,var(--selo-cor) 40%,#fff);background-color:color-mix(in srgb,var(--selo-cor) 30%,#1c1a18)}` +
    `${e} .selo-texto{color:color-mix(in srgb,var(--selo-cor) 40%,#fff)}` +
    `${e} .selo-fundo{background-color:color-mix(in srgb,var(--selo-cor) 22%,#1c1a18)}`
  const sel: Seletor = (f) => (f ? `html[data-tema="${f}"] .tema-plataforma` : '.tema-plataforma')
  return porTema(sel, claro, escuro)
}
