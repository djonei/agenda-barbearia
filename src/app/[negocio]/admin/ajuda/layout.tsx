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

  // Painel de demonstração: o assistente (IA com custo por pergunta, e que grava configurações) fica desligado; abre um aviso
  const [avisoDemo, setAvisoDemo] = useState(false)

  const abrir = useCallback((pergunta?: string) => {
    if (visitante) {
      setAvisoDemo(true)
      return
    }
    if (pergunta?.trim()) setPedido({ id: ++contador.current, texto: pergunta })
    setMontado(true)
    setAberto(true)
  }, [visitante])

  useEffect(() => {
    if (!aberto && !avisoDemo) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); setAvisoDemo(false) } }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aberto, avisoDemo])

  return (
    <AbrirAssistente.Provider value={abrir}>
      {children}

      {!aberto && (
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

      {avisoDemo && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="aviso-demo-titulo">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAvisoDemo(false)} />
          <div
            className="relative w-full md:max-w-md rounded-t-2xl md:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
            style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <div className="flex items-center gap-2 mb-3">
              <IconeAssistente tamanho={20} />
              <h2 id="aviso-demo-titulo" className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>Assistente do painel</h2>
            </div>
            <p className="text-sm leading-relaxed mb-5" style={{ color: 'var(--color-gray)' }}>
              Nesta demonstração o assistente fica desligado. No seu painel, é só perguntar: ele explica como usar e também faz
              as configurações para você, como mudar preços, horários de atendimento ou as regras de agendamento. Antes de mudar
              qualquer coisa, ele mostra o que vai fazer e espera você confirmar.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => setAvisoDemo(false)}
              className="w-full rounded-xl py-3 text-sm font-semibold min-h-[48px]"
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
            >
              Entendi
            </button>
          </div>
        </div>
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
