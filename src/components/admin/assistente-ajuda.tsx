'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTenantHref } from '@/components/business-context'
import { TextoAjuda } from '@/components/admin/texto-ajuda'
import { artigoPorSlug } from '@/conteudo/ajuda'
import { normalizarResposta } from '@/lib/ajuda/texto-ia'

interface Mensagem {
  papel: 'usuario' | 'assistente'
  texto: string
  fontes?: string[]
}

const ERROS: Record<string, string> = {
  limite: 'Você já fez muitas perguntas hoje. Amanhã o assistente volta a responder. Os artigos abaixo continuam disponíveis.',
  pergunta_invalida: 'Escreva a pergunta com até 500 letras.',
  acesso_negado: 'Seu acesso a este painel não permite usar o assistente.',
  sem_login: 'Sua sessão expirou. Entre de novo no painel.',
}

/**
 * Assistente da Central de Ajuda: conversa com a IA (Edge Function perguntar-ajuda), que responde só com o
 * que está nos artigos e indica de onde tirou a resposta. A conversa vive só nesta tela.
 */
export function AssistenteAjuda({ businessId, perguntaInicial, aoFechar }: { businessId: string; perguntaInicial: string; aoFechar: () => void }) {
  const tenantHref = useTenantHref()
  const [supabase] = useState(() => createClient())
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const iniciou = useRef(false)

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
        body: { business_id: businessId, pergunta: p, historico },
      })
      if (error) {
        const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
        throw new Error(corpo?.erro || 'falha')
      }
      setMensagens((m) => [...m, { papel: 'assistente', texto: normalizarResposta(data.resposta), fontes: data.fontes }])
    } catch (e) {
      const motivo = (e as Error).message
      setErro(ERROS[motivo] ?? 'O assistente não conseguiu responder agora. Tente de novo em instantes ou procure nos artigos.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (iniciou.current) return
    iniciou.current = true
    // A pergunta que veio da busca vai direto (uma vez só, ao abrir)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (perguntaInicial.trim()) perguntar(perguntaInicial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensagens, carregando])

  const fonte = (ref: string) => {
    const [slug, secao] = ref.split('#')
    const artigo = artigoPorSlug(slug)
    if (!artigo) return null
    const titulo = artigo.secoes.find((s) => s.id === secao)?.titulo
    return { href: tenantHref(`/admin/ajuda/${slug}${secao ? `#${secao}` : ''}`), rotulo: titulo ? `${artigo.titulo} · ${titulo}` : artigo.titulo }
  }

  const caixa = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Assistente da ajuda</p>
        <button type="button" onClick={aoFechar} className="text-sm px-3 py-2 rounded-lg min-h-[40px]" style={{ color: 'var(--color-accent)' }}>
          Voltar aos artigos
        </button>
      </div>

      {mensagens.length === 0 && !carregando && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-gray)' }}>
          Escreva sua dúvida do seu jeito. O assistente responde com base nos artigos desta ajuda e mostra onde ler mais.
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
            {m.fontes && m.fontes.length > 0 && (
              <div className="mt-3 pt-3 flex flex-col gap-1.5" style={{ borderTop: '1px solid var(--color-border)' }}>
                <p className="text-[10px] uppercase tracking-wide font-semibold" style={{ color: 'var(--color-gray)' }}>Leia mais</p>
                {m.fontes.map((f) => {
                  const l = fonte(f)
                  return l ? (
                    <Link key={f} href={l.href} className="text-sm underline underline-offset-2" style={{ color: 'var(--color-accent)' }}>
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

      <form
        onSubmit={(e) => { e.preventDefault(); perguntar(texto) }}
        className="flex gap-2 mt-1"
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={500}
          placeholder={mensagens.length ? 'Pergunte mais alguma coisa' : 'Ex.: como coloco comissão para a equipe?'}
          aria-label="Pergunta ao assistente"
          className="flex-1 rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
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

      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-gray)' }}>
        Respostas escritas por inteligência artificial a partir desta ajuda. Na dúvida, confira no artigo indicado.
      </p>
      <div ref={fim} />
    </div>
  )
}
