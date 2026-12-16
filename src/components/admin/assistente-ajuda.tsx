'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useTenantHref } from '@/components/business-context'
import { TextoAjuda } from '@/components/admin/texto-ajuda'
import { artigoPorSlug } from '@/conteudo/ajuda'
import { normalizarResposta } from '@/lib/ajuda/texto-ia'

interface Mensagem {
  papel: 'usuario' | 'assistente'
  texto: string
  fontes?: string[]
  /** Pergunta registrada (para confirmar a mudança proposta) */
  id?: string
  /** Mudanças propostas pelo assistente (uma por tela do painel), que só valem depois de Confirmar */
  acoes?: { titulo: string; linhas: string[] }[] | null
  estadoAcao?: 'pendente' | 'salvando' | 'feito' | 'cancelado' | 'erro'
}

const ERROS: Record<string, string> = {
  limite: 'Você já fez muitas perguntas hoje. Amanhã o assistente volta a responder. Os artigos abaixo continuam disponíveis.',
  pergunta_invalida: 'Escreva a pergunta com até 500 letras.',
  acesso_negado: 'Seu acesso a este painel não permite usar o assistente.',
  sem_login: 'Sua sessão expirou. Entre de novo no painel.',
}

/** Abre o assistente da ajuda, com uma pergunta já feita ou sem pergunta (fornecido pelo layout da Ajuda) */
export const AbrirAssistente = createContext<(pergunta?: string) => void>(() => {})
export const useAbrirAssistente = () => useContext(AbrirAssistente)

/** Pedido para o assistente responder (da busca da Ajuda): o id muda a cada pedido, mesmo com o mesmo texto */
export interface PedidoAssistente { id: number; texto: string }

/**
 * Assistente da Central de Ajuda: conversa com a IA (Edge Function perguntar-ajuda), que lê a ajuda inteira,
 * responde só com o que está nos artigos e indica de onde tirou a resposta. Fica aberto em painel sobre qualquer
 * tela da Ajuda (layout da Ajuda); a conversa continua enquanto a pessoa navega entre os artigos.
 */
export function AssistenteAjuda({ businessId, artigo, pedido, aoFechar }: {
  businessId: string
  /** Artigo que a pessoa está lendo (ajuda a entender "isso", "aqui"); o assistente lê a ajuda inteira */
  artigo: string | null
  pedido: PedidoAssistente | null
  aoFechar: () => void
}) {
  const tenantHref = useTenantHref()
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const atendido = useRef<number | null>(null)

  async function perguntar(pergunta: string) {
    const p = pergunta.trim()
    if (!p || carregando) return
    const historico = mensagens.map(({ papel, texto }) => ({ papel, texto }))
    setMensagens((m) => [...m, { papel: 'usuario', texto: p }])
    setTexto('')
    setErro(null)
    setCarregando(true)
    try {
      const { data, error } = await supabase.functions.invoke('perguntar-ajuda', {
        body: { business_id: businessId, pergunta: p, historico, artigo },
      })
      if (error) {
        const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
        throw new Error(corpo?.erro || 'falha')
      }
      setMensagens((m) => [
        ...m,
        { papel: 'assistente', texto: normalizarResposta(data.resposta), fontes: data.fontes, id: data.id, acoes: data.acoes, estadoAcao: data.acoes?.length ? 'pendente' : undefined },
      ])
    } catch (e) {
      const motivo = (e as Error).message
      setErro(ERROS[motivo] ?? 'O assistente não conseguiu responder agora. Tente de novo em instantes ou procure nos artigos.')
    } finally {
      setCarregando(false)
    }
  }

  const mudarEstado = (i: number, estadoAcao: Mensagem['estadoAcao']) =>
    setMensagens((m) => m.map((x, j) => (j === i ? { ...x, estadoAcao } : x)))

  async function confirmar(i: number) {
    const id = mensagens[i]?.id
    if (!id) return
    mudarEstado(i, 'salvando')
    const { error } = await supabase.rpc('ajuda_ia_executar', { p_id: id })
    if (error) {
      mudarEstado(i, error.message.includes('ja_feito') ? 'feito' : 'erro')
      return
    }
    mudarEstado(i, 'feito')
    router.refresh()
  }

  useEffect(() => {
    // A pergunta que veio da busca vai direto, uma vez por pedido
    if (!pedido || atendido.current === pedido.id) return
    atendido.current = pedido.id
    perguntar(pedido.texto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensagens, carregando])

  const fonte = (ref: string) => {
    const [slug, secao] = ref.split('#')
    const a = artigoPorSlug(slug)
    if (!a) return null
    const titulo = a.secoes.find((s) => s.id === secao)?.titulo
    return { href: tenantHref(`/admin/ajuda/${slug}${secao ? `#${secao}` : ''}`), rotulo: titulo ? `${a.titulo} · ${titulo}` : a.titulo }
  }

  const caixa = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-3 px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--color-border)' }}>
        <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
          <IconeAssistente />
          Assistente da ajuda
        </p>
        <button type="button" onClick={aoFechar} aria-label="Fechar o assistente" className="w-10 h-10 -mr-2 flex items-center justify-center rounded-lg" style={{ color: 'var(--color-gray)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {mensagens.length === 0 && !carregando && (
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-gray)' }}>
            Escreva sua dúvida do seu jeito. O assistente responde com base em toda a ajuda do painel e também faz configurações por você (comissão, horários, serviços, regras, ausências e outras): ele mostra a mudança e só grava quando você tocar em Confirmar.
          </p>
        )}

        {mensagens.map((m, i) =>
          m.papel === 'usuario' ? (
            <div key={i} className="self-end max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm"
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
              {m.texto}
            </div>
          ) : (
            <div key={i} className="max-w-[95%] rounded-2xl rounded-bl-md px-4 py-3" style={caixa}>
              <TextoAjuda texto={m.texto} />
              {m.acoes && m.acoes.length > 0 && (
                <div className="mt-3 rounded-xl p-3" style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-primary)' }}>
                  <div className="flex flex-col gap-3">
                    {m.acoes.map((a, k) => (
                      <div key={k}>
                        <p className="text-xs uppercase tracking-wide font-semibold mb-1.5" style={{ color: 'var(--color-accent)' }}>{a.titulo}</p>
                        <ul className="flex flex-col gap-1 text-sm" style={{ color: 'var(--color-text)' }}>
                          {a.linhas.map((l) => <li key={l}>{l}</li>)}
                        </ul>
                      </div>
                    ))}
                  </div>
                  {m.estadoAcao === 'pendente' || m.estadoAcao === 'salvando' || m.estadoAcao === 'erro' ? (
                    <>
                      {m.estadoAcao === 'erro' && (
                        <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>Não foi possível fazer a mudança (nada foi alterado). Tente de novo ou faça pela tela.</p>
                      )}
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => confirmar(i)}
                          disabled={m.estadoAcao === 'salvando'}
                          className="flex-1 rounded-lg px-3 text-sm font-semibold min-h-[44px] disabled:opacity-50"
                          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                        >
                          {m.estadoAcao === 'salvando' ? 'Salvando…' : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => mudarEstado(i, 'cancelado')}
                          disabled={m.estadoAcao === 'salvando'}
                          className="rounded-lg px-3 text-sm min-h-[44px]"
                          style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        >
                          Cancelar
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm font-semibold mt-2" style={{ color: m.estadoAcao === 'feito' ? 'var(--color-accent)' : 'var(--color-gray)' }}>
                      {m.estadoAcao === 'feito' ? 'Feito. Já vale a partir de agora.' : 'Cancelado. Nada foi alterado.'}
                    </p>
                  )}
                </div>
              )}
              {m.fontes && m.fontes.length > 0 && (
                <div className="mt-3 pt-3 flex flex-col gap-1.5" style={{ borderTop: '1px solid var(--color-border)' }}>
                  <p className="text-[10px] uppercase tracking-wide font-semibold" style={{ color: 'var(--color-gray)' }}>Leia mais</p>
                  {m.fontes.map((f) => {
                    const l = fonte(f)
                    return l ? (
                      <Link key={f} href={l.href} onClick={aoFechar} className="text-sm underline underline-offset-2" style={{ color: 'var(--color-accent)' }}>
                        {l.rotulo}
                      </Link>
                    ) : null
                  })}
                </div>
              )}
            </div>
          ),
        )}

        {carregando && (
          <div className="rounded-2xl rounded-bl-md px-4 py-3 text-sm self-start" style={{ ...caixa, color: 'var(--color-gray)' }}>
            Procurando na ajuda…
          </div>
        )}

        {erro && (
          <div className="rounded-xl px-4 py-3 text-sm" style={{ ...caixa, color: 'var(--color-text)' }} role="alert">{erro}</div>
        )}
        <div ref={fim} />
      </div>

      <div className="shrink-0 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]" style={{ borderTop: '1px solid var(--color-border)' }}>
        <form onSubmit={(e) => { e.preventDefault(); perguntar(texto) }} className="flex gap-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={500}
            placeholder={mensagens.length ? 'Pergunte mais alguma coisa' : 'Ex.: como coloco comissão para a equipe?'}
            aria-label="Pergunta ao assistente"
            className="flex-1 min-w-0 rounded-xl px-4 py-3 text-base md:text-sm outline-none min-h-[48px]"
            style={{ ...caixa, color: 'var(--color-text)' }}
          />
          <button
            type="submit"
            disabled={carregando || !texto.trim()}
            className="rounded-xl px-4 text-sm font-semibold min-h-[48px] disabled:opacity-50"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            Perguntar
          </button>
        </form>
        <p className="text-[11px] leading-relaxed mt-2" style={{ color: 'var(--color-gray)' }}>
          Respostas escritas por inteligência artificial a partir da ajuda. Na dúvida, confira no artigo indicado.
        </p>
      </div>
    </div>
  )
}

/** Brilho do assistente (botão, título e cartão da busca) */
export function IconeAssistente({ tamanho = 18 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z" />
    </svg>
  )
}
