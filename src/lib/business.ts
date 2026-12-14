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
}

export function isDemo(b: Pick<Business, 'status'>): boolean {
  return b.status === 'demo'
}

export function isDemoExpired(b: Pick<Business, 'status' | 'demo_expires_at'>): boolean {
  return b.status === 'demo' && !!b.demo_expires_at && new Date(b.demo_expires_at) < new Date()
}

/** Prefixa um caminho interno com o slug do negócio: tenantPath('loja', '/login') → '/loja/login'. */
export function tenantPath(slug: string, path = ''): string {
  if (!path || path === '/') return `/${slug}`
  return `/${slug}${path.startsWith('/') ? path : `/${path}`}`
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

const PALETTES = {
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

/** CSS com as variáveis de cor do negócio (aplicado no layout do negócio). */
export function themeCss(b: Pick<Business, 'theme' | 'primary_color' | 'accent_color' | 'background_url' | 'category'>): string {
  const p = PALETTES[b.theme] ?? PALETTES.dark
  const onPrimary = luminance(b.primary_color) > 0.45 ? '#141414' : '#ffffff'
  const vars = Object.entries(p).map(([k, v]) => `--color-${k}:${v};`).join('')
  const bg = b.background_url
    ? `url("${b.background_url.replace(/"/g, '')}")`
    : b.theme === 'dark' && b.category === 'barbearia'
      ? `url('/bck-desktop.webp')`
      : 'none'
  const bgMobile = !b.background_url && b.theme === 'dark' && b.category === 'barbearia' ? `url('/bck-mobile.webp')` : bg
  const gradient = b.theme === 'light'
    ? `radial-gradient(1200px 600px at 100% -10%, ${b.accent_color}22, transparent 60%), radial-gradient(900px 500px at -10% 110%, ${b.primary_color}1a, transparent 60%)`
    : 'none'
  return `:root{${vars}--color-primary:${b.primary_color};--color-accent:${b.accent_color};--color-on-primary:${onPrimary};--font-heading:${b.theme === 'light' ? 'var(--font-playfair)' : 'var(--font-bebas)'};}
body{background-color:var(--color-bg);background-image:${bg === 'none' ? gradient : bg};}
@media (max-width:768px){body{background-image:${bgMobile === 'none' ? gradient : bgMobile};}}`
}
