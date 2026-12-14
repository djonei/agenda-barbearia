import Image from 'next/image'
import Link from 'next/link'

/** Paleta das páginas da plataforma (página inicial e Quem faz). */
export const C = {
  paper: '#f5f8f5',
  paper2: '#e9f1eb',
  ink: '#18202a',
  muted: '#5b6670',
  line: '#d9e3dc',
  /** Verde da logo, escurecido para texto e botões legíveis (contraste AA). */
  accent: '#0f7a33',
  /** Verde vivo da logo, para detalhes e textos grandes. */
  brand: '#15913b',
  accentSoft: '#dff2e4',
  deep: '#121a22',
}

export const SERIF = 'var(--font-playfair), Georgia, serif'

export function Wordmark({ small = false }: { small?: boolean }) {
  const h = small ? 20 : 28
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2 ${small ? 'text-base' : 'text-xl'} font-bold tracking-tight`}
      style={{ color: C.ink }}
      aria-label="meunegocio.vip, página inicial"
    >
      <Image src="/marca/simbolo.png" alt="" width={Math.round(h * 1.575)} height={h} style={{ height: h, width: 'auto' }} priority={!small} />
      <span>
        meunegocio<span style={{ color: C.brand }}>.vip</span>
      </span>
    </Link>
  )
}

export function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="max-w-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] mb-4" style={{ color: C.accent }}>{kicker}</p>
      <h2 className="text-3xl md:text-5xl leading-tight" style={{ fontFamily: SERIF, fontWeight: 600 }}>
        {title}
      </h2>
    </div>
  )
}

/**
 * Cartão curto "Quem faz", com foto e link para a página completa.
 * Usa as cores do contexto (inherit) para servir na página inicial e na de cada negócio.
 */
export function QuemFazCartao({ cor, borda, fundo, destaque }: { cor: string; borda: string; fundo: string; destaque: string }) {
  return (
    <a
      href="https://www.meunegocio.vip/quem-faz"
      className="flex items-center gap-4 rounded-2xl p-4 md:p-5 text-left"
      style={{ backgroundColor: fundo, border: `1px solid ${borda}`, color: cor }}
    >
      <Image
        src="/djonei-avatar.jpeg"
        alt="Foto de Djonei Schlindwein"
        width={64}
        height={64}
        className="rounded-full object-cover shrink-0"
        style={{ width: 64, height: 64 }}
      />
      <span className="min-w-0">
        <span className="block text-xs font-semibold uppercase tracking-[0.14em] mb-1" style={{ color: destaque }}>Quem faz</span>
        <span className="block text-sm leading-snug">
          Djonei Schlindwein, de Brusque. Você fala direto comigo, do primeiro contato ao suporte.
        </span>
        <span className="block text-sm font-semibold mt-1" style={{ color: destaque }}>Conheça →</span>
      </span>
    </a>
  )
}
