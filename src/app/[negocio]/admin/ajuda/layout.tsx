'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useBusiness } from '@/components/business-context'
import { AbrirAssistente, AssistenteAjuda, IconeAssistente, type PedidoAssistente } from '@/components/admin/assistente-ajuda'
import { useVisitante } from '@/components/admin/visitante'

/**
 * Toda tela da Central de Ajuda (lista e artigos) tem o botão do assistente. Ele abre um painel por cima
 * (de baixo no celular, do lado no computador) e a conversa continua ao trocar de artigo.
 */
export default function AjudaLayout({ children }: { children: React.ReactNode }) {
  const business = useBusiness()
  const visitante = useVisitante()
  const params = useParams<{ artigo?: string }>()
  const [aberto, setAberto] = useState(false)
  /** Montado depois da primeira abertura e mantido, para não perder a conversa ao fechar */
  const [montado, setMontado] = useState(false)
  const [pedido, setPedido] = useState<PedidoAssistente | null>(null)
  const contador = useRef(0)

  const abrir = useCallback((pergunta?: string) => {
    if (pergunta?.trim()) setPedido({ id: ++contador.current, texto: pergunta })
    setMontado(true)
    setAberto(true)
  }, [])

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aberto])

  return (
    <AbrirAssistente.Provider value={abrir}>
      {children}

      {!aberto && !visitante && (
        <button
          type="button"
          onClick={() => abrir()}
          className="fixed right-4 md:right-6 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 z-[25] flex items-center gap-2 rounded-full pl-4 pr-5 min-h-[52px] text-sm font-semibold shadow-lg"
          style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-primary)', color: 'var(--color-text)' }}
        >
          <IconeAssistente tamanho={20} />
          Perguntar
        </button>
      )}

      {montado && !visitante && (
        <div className={aberto ? 'fixed inset-0 z-50' : 'hidden'} role="dialog" aria-modal="true" aria-label="Assistente da ajuda">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <div
            className="absolute left-0 right-0 bottom-0 h-[85dvh] rounded-t-2xl md:left-auto md:top-0 md:h-auto md:w-[420px] md:rounded-none md:rounded-l-2xl overflow-hidden flex flex-col"
            style={{ backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
          >
            <AssistenteAjuda businessId={business.id} artigo={params?.artigo ?? null} pedido={pedido} aoFechar={() => setAberto(false)} />
          </div>
        </div>
      )}
    </AbrirAssistente.Provider>
  )
}
