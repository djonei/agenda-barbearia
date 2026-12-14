'use client'

import Link from 'next/link'
import { useBusiness } from '@/components/business-context'

/** Faixa fixa que deixa claro que a página é uma demonstração, não o site oficial do negócio. */
export default function DemoBanner() {
  const b = useBusiness()
  return (
    <div
      role="note"
      className="sticky top-0 z-50 w-full px-4 py-2 text-center text-xs leading-snug"
      style={{ backgroundColor: '#fff4d6', color: '#5c4400', borderBottom: '1px solid #f0d78c' }}
    >
      {b.demo_expires_at ? (
        <>
          <strong>Demonstração</strong> criada para {b.name} pelo <Link href="/" className="underline">meunegocio.vip</Link>. Não é o site oficial: serviços e preços são exemplos e nenhum agendamento é real.
        </>
      ) : (
        <>
          <strong>Site de exemplo</strong> do <Link href="/" className="underline">meunegocio.vip</Link>. Os agendamentos aqui não são reais.
        </>
      )}
    </div>
  )
}
