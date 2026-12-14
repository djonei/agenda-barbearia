import type { Business } from '@/lib/business'
import { brandParts, categoryIcon, ICONS, initials } from '@/lib/brand'

type BrandBusiness = Pick<Business, 'name' | 'category' | 'theme' | 'brand_core' | 'brand_descriptor'>

const SCALE = { sm: 0.62, md: 1, lg: 1.55, xl: 2.1 } as const

/**
 * Logo gerada a partir do nome e do ramo, para negócios que ainda não têm logo.
 * Variação 1 = selo com monograma; variação 2 = assinatura.
 * Usa as variáveis de cor do tema do negócio.
 */
export default function BrandLogo({
  business,
  variant,
  size = 'md',
  align = 'left',
}: {
  business: BrandBusiness
  variant: 1 | 2
  size?: keyof typeof SCALE
  align?: 'left' | 'center'
}) {
  const k = SCALE[size]
  const { core, descriptor } = brandParts(business)
  const dark = business.theme === 'dark'
  const icon = ICONS[categoryIcon(business.category)]

  if (variant === 1) {
    const mono = initials(core)
    const seal = 58 * k
    return (
      <span className={`inline-flex items-center ${align === 'center' ? 'justify-center' : ''}`} style={{ gap: 12 * k }}>
        <svg width={seal} height={seal} viewBox="0 0 100 100" aria-hidden="true" className="shrink-0">
          {dark ? (
            <>
              <circle cx="50" cy="50" r="47" fill="none" stroke="var(--color-primary)" strokeWidth="2.6" />
              <circle cx="50" cy="50" r="40.5" fill="none" stroke="var(--color-primary)" strokeWidth="0.9" strokeOpacity="0.7" />
            </>
          ) : (
            <>
              <circle cx="50" cy="50" r="47" fill="var(--color-surface)" stroke="var(--color-primary)" strokeWidth="1.4" />
              <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-primary)" strokeWidth="0.6" strokeDasharray="1.5 3" />
            </>
          )}
          <text
            x="50"
            y={mono.length > 1 ? 57 : 59}
            textAnchor="middle"
            fill={dark ? 'var(--color-text)' : 'var(--color-primary)'}
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              fontSize: mono.length > 1 ? 33 : 42,
              fontWeight: dark ? 700 : 400,
              fontStyle: dark ? 'normal' : 'italic',
              letterSpacing: mono.length > 1 ? '-0.02em' : 0,
            }}
          >
            {mono}
          </text>
          <g
            transform="translate(42.5 66) scale(0.62)"
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            dangerouslySetInnerHTML={{ __html: icon }}
          />
        </svg>
        <span className={`flex flex-col min-w-0 ${align === 'center' ? 'items-start' : ''}`} style={{ gap: 3 * k }}>
          <span
            className="leading-none truncate"
            style={{
              fontFamily: dark ? 'var(--font-bebas)' : 'var(--font-playfair), Georgia, serif',
              fontSize: (dark ? 31 : 25) * k,
              fontWeight: dark ? 400 : 600,
              letterSpacing: dark ? '0.04em' : '-0.01em',
              color: 'var(--color-text)',
            }}
          >
            {core}
          </span>
          {descriptor && (
            <span
              className="leading-none uppercase truncate"
              style={{ fontSize: 9.5 * k, letterSpacing: '0.24em', color: 'var(--color-primary)', fontWeight: 600 }}
            >
              {descriptor}
            </span>
          )}
        </span>
      </span>
    )
  }

  // Variação 2: assinatura
  if (dark) {
    return (
      <span className={`inline-flex flex-col ${align === 'center' ? 'items-center' : 'items-start'}`} style={{ gap: 4 * k }}>
        {descriptor && (
          <span className="leading-none uppercase" style={{ fontSize: 9 * k, letterSpacing: '0.34em', color: 'var(--color-primary)', fontWeight: 600 }}>
            {descriptor}
          </span>
        )}
        <span className="leading-[0.9]" style={{ fontFamily: 'var(--font-bebas)', fontSize: 38 * k, letterSpacing: '0.03em', color: 'var(--color-text)' }}>
          {core}
        </span>
        <span className="flex items-center w-full" style={{ gap: 6 * k }}>
          <span className="flex-1 h-px" style={{ backgroundColor: 'var(--color-primary)', opacity: 0.7 }} />
          <svg
            width={14 * k}
            height={14 * k}
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: icon }}
          />
          <span className="flex-1 h-px" style={{ backgroundColor: 'var(--color-primary)', opacity: 0.7 }} />
        </span>
      </span>
    )
  }

  return (
    <span className={`inline-flex flex-col ${align === 'center' ? 'items-center' : 'items-start'}`}>
      <span className="leading-none" style={{ fontFamily: 'var(--font-script), cursive', fontSize: 44 * k, color: 'var(--color-text)', paddingRight: 6 * k }}>
        {core}
      </span>
      {descriptor && (
        <span className="flex items-center leading-none uppercase" style={{ gap: 7 * k, marginTop: 2 * k, fontSize: 9 * k, letterSpacing: '0.3em', color: 'var(--color-primary)', fontWeight: 600 }}>
          <span className="h-px" style={{ width: 16 * k, backgroundColor: 'var(--color-primary)' }} />
          {descriptor}
          <span className="h-px" style={{ width: 16 * k, backgroundColor: 'var(--color-primary)' }} />
        </span>
      )}
    </span>
  )
}
