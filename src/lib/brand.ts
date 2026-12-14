import type { Business } from '@/lib/business'

/**
 * Identidade visual gerada para negócios sem logo nem foto própria:
 * ícones de linha por ramo, fundo com padrão nas cores do negócio e partes do nome para a logo.
 * Tudo é derivado dos dados do negócio, então cada demonstração nova já nasce com isso.
 */

type Category = Business['category']

/** Ícones de linha em grade 24×24 (traço, sem preenchimento). */
export const ICONS: Record<string, string> = {
  scissors:
    '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  razor:
    '<path d="M4 14.5 14.6 3.9c1-1 2.9-.6 3.4.8L9.2 15.4z"/><path d="m9.2 15.4 3.9 3.9c.8.8.8 2 0 2.6-.7.6-1.8.5-2.4-.2l-4-4.2"/><path d="M6.7 17.5 4 14.5"/>',
  comb: '<path d="M3 6.5h18v3.5H3z"/><path d="M5 10v7M8 10v7M11 10v7M14 10v7M17 10v7M20 10v5"/>',
  pole: '<path d="M9 4h6v16H9z"/><path d="M8 3h8M8 21h8M9 8.5l6-3M9 13l6-3M9 17.5l6-3"/>',
  mustache:
    '<path d="M12 12.5c-1.6-2.2-4.2-3-6.2-1.9-1.6.9-2.4 3-3.8 2.2 1 3 4.2 4.1 6.3 3 1.6-.8 2.7-2 3.7-3.3 1 1.3 2.1 2.5 3.7 3.3 2.1 1.1 5.3 0 6.3-3-1.4.8-2.2-1.3-3.8-2.2-2-1.1-4.6-.3-6.2 1.9z"/>',
  polish:
    '<path d="M10 2.5h4v5.5h-4zM9 8h6v3H9z"/><path d="M7.4 11h9.2l-.6 9.1a1 1 0 0 1-1 .9H9a1 1 0 0 1-1-.9z"/><path d="M10 15.5h4"/>',
  sparkle: '<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z"/><path d="M19 17v4M17 19h4"/>',
  nail: '<path d="M8 22V9.5a4 4 0 0 1 8 0V22"/><path d="M10 9.5a2 2 0 0 1 4 0V13a2 2 0 0 1-4 0z"/>',
  brow: '<path d="M2.5 12.5c4.2-5.2 11.3-6.2 19-3"/><path d="M4 14.2c4.2-3.6 10.2-4.5 16-2.2"/>',
  eye: '<path d="M2 12.5s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12.5" r="2.8"/><path d="m6 7.6-1.2-2M9.6 6.3 9 4M14.4 6.3 15 4M18 7.6l1.2-2"/>',
  tweezers: '<path d="M8.5 2 11.4 20.5M15.5 2 12.6 20.5M8.5 2h7"/><path d="M11.4 20.5h1.2"/>',
  dryer:
    '<path d="M14.5 5a4 4 0 0 1 0 8H8.8L3.5 10.4V7.6L8.8 5z"/><circle cx="14.5" cy="9" r="1.4"/><path d="m11.2 13-1 7.5h3.1l1-7.5M19.6 6.5h2M20 9h2.5M19.6 11.5h2"/>',
  mirror: '<ellipse cx="12" cy="9" rx="5.5" ry="6.5"/><path d="M12 15.5V22M9 22h6M9.5 6.5c.8-1 1.8-1.5 3-1.6"/>',
  wave: '<path d="M3 9.5c3-3.8 6-3.8 9 0s6 3.8 9 0"/><path d="M3 15c3-3.8 6-3.8 9 0s6 3.8 9 0"/>',
  drop: '<path d="M12 3c3.2 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.8-6.8 6-11z"/>',
  leaf: '<path d="M5 19C5 10.3 10.3 5 20 4c-1 9.7-6.3 15-15 15z"/><path d="m5 19 8-8"/>',
}

const CATEGORY_ICONS: Record<Category, string[]> = {
  barbearia: ['scissors', 'razor', 'comb', 'pole', 'mustache'],
  manicure: ['polish', 'nail', 'sparkle', 'polish', 'drop'],
  sobrancelha: ['brow', 'eye', 'tweezers', 'sparkle', 'brow'],
  salao: ['scissors', 'dryer', 'mirror', 'wave', 'comb', 'sparkle'],
  estetica: ['leaf', 'drop', 'sparkle', 'mirror'],
  outro: ['sparkle', 'scissors', 'drop'],
}

/** Ícone principal do ramo (usado na logo). */
export function categoryIcon(category: Category): string {
  return {
    barbearia: 'scissors',
    manicure: 'polish',
    sobrancelha: 'brow',
    salao: 'scissors',
    estetica: 'leaf',
    outro: 'sparkle',
  }[category]
}

/** Gerador pseudoaleatório determinístico: o mesmo negócio sempre recebe o mesmo desenho. */
function seeded(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

/** Padrão de fundo (SVG em data URI) com ícones do ramo espalhados, na cor do negócio. */
export function patternDataUri(b: Pick<Business, 'slug' | 'category' | 'theme' | 'primary_color'>): string {
  const rand = seeded(b.slug)
  const icons = CATEGORY_ICONS[b.category] ?? CATEGORY_ICONS.outro
  const tile = 360
  const cells = 3
  const step = tile / cells
  const opacity = b.theme === 'dark' ? 0.17 : 0.14
  let body = ''
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const name = icons[Math.floor(rand() * icons.length)]
      const scale = 1.55 + rand() * 0.6
      const size = 24 * scale
      const x = col * step + (step - size) * (0.2 + rand() * 0.6)
      const y = row * step + (step - size) * (0.2 + rand() * 0.6)
      const rot = Math.round(-28 + rand() * 56)
      body += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot} ${size / 2} ${size / 2}) scale(${scale.toFixed(2)})">${ICONS[name]}</g>`
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}" viewBox="0 0 ${tile} ${tile}"><g fill="none" stroke="${b.primary_color}" stroke-opacity="${opacity}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const LEADING = /^(barbearia|studio|est[uú]dio|sal[aã]o( de beleza)?|espa[cç]o)\s+/i
const TRAILING = /\s+(barbearia|beauty studio|beauty|studio|sal[aã]o de beleza|nail designer|sobrancelhas)$/i

/** Partes do nome usadas na logo: principal e complemento. */
export function brandParts(b: Pick<Business, 'name' | 'category' | 'brand_core' | 'brand_descriptor'>): { core: string; descriptor: string } {
  if (b.brand_core) return { core: b.brand_core, descriptor: b.brand_descriptor ?? '' }
  let core = b.name.trim()
  let descriptor = ''
  const lead = core.match(LEADING)
  if (lead) { descriptor = lead[1]; core = core.slice(lead[0].length) }
  const trail = core.match(TRAILING)
  if (trail && core.length > trail[0].length) { descriptor = trail[1]; core = core.slice(0, -trail[0].length) }
  if (!descriptor) {
    descriptor = { barbearia: 'Barbearia', manicure: 'Manicure', sobrancelha: 'Sobrancelhas', salao: 'Salão de beleza', estetica: 'Estética', outro: '' }[b.category]
  }
  return { core: core.trim(), descriptor: descriptor.replace(/^\w/, (c) => c.toUpperCase()) }
}

/** Iniciais para o monograma: "Baltazar Lacerda" → "BL", "Vaz" → "V". */
export function initials(core: string): string {
  const words = core.split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÀ-Ý]/.test(w)).filter((w) => !/^(de|da|do|das|dos|e)$/i.test(w))
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('')
}
