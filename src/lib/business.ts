
export interface Business {
  id: string
  slug: string
  name: string
  category: 'barbearia' | 'manicure' | 'salao' | 'estetica' | 'sobrancelha' | 'outro'
  tagline: string | null
  description: string | null
  logo_url: string | null
  background_url: string | null
  theme: 'dark' | 'light'
  /** Tema para o qual as cores foram escolhidas; preenchido quando o dono troca o tema em Meu site (nulo = o tema atual). */
  tema_das_cores?: 'dark' | 'light' | null
  primary_color: string
  accent_color: string
  staff_label: string
  staff_label_plural: string
  address: string | null
  neighborhood: string | null
  city: string
  phone: string | null
  whatsapp: string | null
  instagram: string | null
  maps_url: string | null
  status: 'demo' | 'active' | 'inactive'
  demo_expires_at: string | null
  /** Máximo de profissionais ativos do plano; null = sem limite. */
  staff_limit: number | null
  /** Partes do nome usadas na logo gerada (quando não há logo própria). */
  brand_core: string | null
  brand_descriptor: string | null
  /** Variação da logo gerada exibida no site: 1 = selo, 2 = assinatura. */
  logo_variant: 1 | 2
  /** Logos criadas para o negócio escolher; a usada no site fica em logo_url. */
  logo_options: string[] | null
  /** Ícone do app (quadrado, PNG 512×512) criado pela plataforma; sem ele, o ícone é a inicial na cor do negócio. */
  icone_url: string | null
  /** Ícones do app gerados pela plataforma para o dono escolher em Meu site. */
  icone_opcoes: string[] | null
  /** Domínios .com.br livres na última consulta ao Registro.br. */
  domain_suggestions: string[] | null
  domains_checked_at: string | null
  /** Domínio próprio já ligado ao site (o endereço meunegocio.vip/<slug> continua funcionando). */
  custom_domain: string | null
  /** Cliente pode agendar informando só nome e telefone. */
  booking_guest: boolean
  /** Cliente pode agendar entrando com Google ou e-mail e senha. */
  booking_account: boolean
  /** Antecedência mínima para o cliente agendar pelo site, em minutos (padrão 60). */
  antecedencia_minutos: number
  /** Até quantos dias à frente o site aceita agendamento (padrão 30). */
  janela_dias: number
  /** Até quantas horas antes o cliente pode cancelar ou remarcar sozinho (padrão 1). */
  cancelar_ate_horas: number
}

/** Sites de demonstração usados nas apresentações: sem a faixa de "exemplo" no topo. */
const VITRINES = ['barbearia-modelo']
export function mostraFaixaDemo(b: Pick<Business, 'status' | 'slug'>): boolean {
  return isDemo(b) && !VITRINES.includes(b.slug)
}

export function isDemo(b: Pick<Business, 'status'>): boolean {
  return b.status === 'demo'
}

export function isDemoExpired(b: Pick<Business, 'status' | 'demo_expires_at'>): boolean {
  return b.status === 'demo' && !!b.demo_expires_at && new Date(b.demo_expires_at) < new Date()
}

/** Prefixa um caminho interno com o slug do negócio: tenantPath('loja', '/login') → '/loja/login'. */
/** Capas prontas (faixa de foto no topo do site): 3 por categoria, em public/capas. */
const CATEGORIAS_COM_CAPA = ['barbearia', 'manicure', 'salao', 'estetica', 'sobrancelha'] as const

export function capasDaCategoria(category: Business['category']): string[] {
  const cats = (CATEGORIAS_COM_CAPA as readonly string[]).includes(category) ? [category] : [...CATEGORIAS_COM_CAPA]
  return cats.flatMap((c) => [1, 2, 3].map((n) => `/capas/${c}-${n}.webp`))
}

export function tenantPath(slug: string, path = ''): string {
  if (!path || path === '/') return `/${slug}`
  return `/${slug}${path.startsWith('/') ? path : `/${path}`}`
}

/** Endereço do ícone do app no tamanho pedido; a versão no endereço faz o celular buscar o ícone novo quando ele muda. */
export function appIconPath(b: Pick<Business, 'slug' | 'icone_url'>, size: number): string {
  const versao = b.icone_url ? `&v=${encodeURIComponent(b.icone_url.split('/').pop()!.replace(/\.\w+$/, ''))}` : ''
  return tenantPath(b.slug, `/app-icon?s=${size}${versao}`)
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Escurece (ou clareia) a cor até ter contraste legível como texto sobre o fundo; se já é legível, fica igual. */
export function legivelSobre(cor: string, fundo: string, alvo = 3.2): string {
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

export const PALETTES = {
  dark: {
    bg: '#0a0a0a', surface: '#141414', 'surface-2': '#1e1e1e', 'surface-3': '#111111',
    border: '#222222', text: '#ffffff', gray: '#8a8a8a', faint: '#4a4a4a',
    error: '#e05252', 'error-bg': '#3a1a1a',
  },
  light: {
    bg: '#faf6f3', surface: '#ffffff', 'surface-2': '#f3ece8', 'surface-3': '#f7f1ee',
    border: '#e8dfda', text: '#1f1a17', gray: '#6f6662', faint: '#bdb3ae',
    error: '#c0392b', 'error-bg': '#fdecea',
  },
} as const

/**
 * Cor de destaque no tema atual. Depois que o dono troca o tema em Meu site, a cor escolhida para o outro fundo é
 * ajustada para continuar legível (se já é legível, fica igual). Sem troca de tema, fica a cor original.
 */
/** O dono trocou o tema em Meu site: as cores e a logo foram escolhidas para o outro fundo. */
export const temaTrocado = (b: Pick<Business, 'theme' | 'tema_das_cores'>) => !!b.tema_das_cores && b.tema_das_cores !== b.theme

export function corDeDestaque(b: Pick<Business, 'theme' | 'accent_color' | 'tema_das_cores'>): string {
  if (!temaTrocado(b)) return b.accent_color
  return legivelSobre(b.accent_color, (PALETTES[b.theme] ?? PALETTES.dark).bg)
}

/** CSS com as variáveis de cor do negócio (aplicado no layout do negócio). */
export function themeCss(b: Pick<Business, 'slug' | 'theme' | 'primary_color' | 'accent_color' | 'tema_das_cores' | 'background_url' | 'category'>): string {
  const p = PALETTES[b.theme] ?? PALETTES.dark
  const onPrimary = luminance(b.primary_color) > 0.45 ? '#141414' : '#ffffff'
  const vars = Object.entries(p).map(([k, v]) => `--color-${k}:${v};`).join('')
  // Fundo da página: a cor lisa com um brilho suave nas cores do negócio. A foto (background_url) vai só na capa do topo.
  const image = b.theme === 'light'
    ? `radial-gradient(1100px 620px at 100% -10%, ${b.accent_color}30, transparent 62%), radial-gradient(900px 560px at -10% 105%, ${b.primary_color}24, transparent 60%)`
    : `radial-gradient(900px 520px at 85% -10%, ${b.primary_color}33, transparent 62%), radial-gradient(800px 520px at -10% 110%, ${b.primary_color}1f, transparent 60%)`
  const size = 'auto, auto'
  const repeat = 'no-repeat'
  return `:root{${vars}--color-primary:${b.primary_color};--color-accent:${corDeDestaque(b)};--color-on-primary:${onPrimary};--font-heading:${b.theme === 'light' ? 'var(--font-playfair)' : 'var(--font-bebas)'};}
body{background-color:var(--color-bg);background-image:${image};background-size:${size};background-repeat:${repeat};background-attachment:scroll;}`
}
