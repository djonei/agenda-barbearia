'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useBusiness, useTenantHref } from '@/components/business-context'

/** Faixa fixa que deixa claro que a página é uma demonstração e leva à explicação da plataforma. */
export default function DemoBanner() {
  const b = useBusiness()
  const href = useTenantHref()
  const pathname = usePathname()
  const explainer = href('/como-funciona')
  const onExplainer = pathname === explainer

  return (
    <div
      role="note"
      className="sticky top-0 z-50 w-full px-4 py-2 text-xs leading-snug"
      style={{ backgroundColor: '#fff4d6', color: '#5c4400', borderBottom: '1px solid #f0d78c' }}
    >
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-center">
        <span>
          {b.demo_expires_at ? (
            <>
              <strong>Demonstração</strong> criada para {b.name} pelo <Link href="/" className="underline">meunegocio.vip</Link>. Serviços e preços são exemplos e nenhum agendamento é real.
            </>
          ) : (
            <>
              <strong>Site de exemplo</strong> do <Link href="/" className="underline">meunegocio.vip</Link>. Os agendamentos aqui não são reais.
            </>
          )}
        </span>
        <Link
          href={onExplainer ? href() : explainer}
          className="shrink-0 rounded-full px-3 py-1 font-semibold whitespace-nowrap"
          style={{ backgroundColor: '#5c4400', color: '#fff4d6' }}
        >
          {onExplainer ? '← Voltar para o site' : 'Como funciona para o seu negócio →'}
        </Link>
      </div>
    </div>
  )
}
