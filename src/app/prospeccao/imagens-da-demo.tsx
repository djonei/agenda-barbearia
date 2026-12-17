'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { luminance, PALETTES } from '@/lib/business'

export type TipoImagem = 'logo' | 'icone'

interface Imagens {
  nome: string
  theme: 'dark' | 'light'
  primary_color: string
  logo_url: string | null
  logo_options: string[] | null
  icone_url: string | null
  icone_opcoes: string[] | null
}

/**
 * Modal "Ver imagens" do cartão da Prospecção: logos e ícones gerados para a demo, sobre o fundo do site dela.
 * Clicar numa imagem passa a usá-la no site; Refazer logo (logos e, depois, ícones) e Refazer ícones aceitam um pedido
 * de mudança. A geração fica com o cartão (fila e estado), para continuar mesmo com o modal fechado.
 */
export function ImagensDaDemo({
  businessId,
  gerando,
  emCurso,
  refazer,
  aoFechar,
}: {
  businessId: string
  gerando: 'fila' | 'demo' | TipoImagem | null
  /** O que está na fila ou sendo gerado agora (Refazer logo ou Refazer ícones). */
  emCurso: TipoImagem | null
  refazer: (tipo: TipoImagem, instrucoes: string) => Promise<string | null>
  aoFechar: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [dados, setDados] = useState<Imagens | null>(null)
  const [pedido, setPedido] = useState<Record<TipoImagem, string>>({ logo: '', icone: '' })
  const [erro, setErro] = useState<string | null>(null)
  const [trocando, setTrocando] = useState(false)

  // Carrega ao abrir e de novo quando uma geração termina (mesmo que o modal tenha sido aberto no meio dela).
  useEffect(() => {
    if (gerando) return
    let vivo = true
    ;(async () => {
      const { data } = await supabase
        .from('businesses')
        .select('name, theme, primary_color, logo_url, logo_options, icone_url, icone_opcoes')
        .eq('id', businessId)
        .maybeSingle()
      if (data && vivo) setDados({ ...(data as Omit<Imagens, 'nome'> & { name: string }), nome: data.name })
    })()
    return () => { vivo = false }
  }, [supabase, businessId, gerando])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aoFechar])

  const ocupado = !!gerando || trocando

  async function pedir(tipo: TipoImagem) {
    if (ocupado) return
    setErro(null)
    const falha = await refazer(tipo, pedido[tipo])
    if (falha) setErro(falha)
    else setPedido((p) => ({ ...p, [tipo]: '' }))
  }

  async function usar(tipo: TipoImagem, url: string) {
    if (!dados || ocupado) return
    if (url === (tipo === 'logo' ? dados.logo_url : dados.icone_url)) return
    setErro(null)
    setTrocando(true)
    const { error } =
      tipo === 'logo'
        ? await supabase.rpc('admin_usar_logo', { p_business: businessId, p_url: url })
        : await supabase.rpc('admin_salvar_icones', { p_business: businessId, p_opcoes: dados.icone_opcoes, p_escolhido: url })
    setTrocando(false)
    if (error) setErro(error.message)
    else setDados({ ...dados, ...(tipo === 'logo' ? { logo_url: url } : { icone_url: url }) })
  }

  const cores = PALETTES[dados?.theme === 'light' ? 'light' : 'dark']
  const destaque = dados?.primary_color ?? cores.text
  const sobreDestaque = luminance(destaque) > 0.45 ? '#141414' : '#ffffff'
  const campo = {
    backgroundColor: cores.surface,
    borderColor: cores.border,
    color: cores.text,
  }

  function rotuloDoBotao(tipo: TipoImagem, texto: string) {
    if (emCurso !== tipo) return texto
    return gerando === 'fila' ? 'Na fila' : 'Gerando…'
  }

  function Bloco({ tipo, titulo, botao }: { tipo: TipoImagem; titulo: string; botao: string }) {
    if (!dados) return null
    const opcoes = (tipo === 'logo' ? dados.logo_options : dados.icone_opcoes) ?? []
    const emUso = tipo === 'logo' ? dados.logo_url : dados.icone_url
    return (
      <section className="mt-5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: cores.gray }}>{titulo}</h3>
        {opcoes.length === 0 && (
          <p className="mb-2 text-sm font-semibold" style={{ color: '#be123c' }}>
            {tipo === 'logo' ? 'Nenhuma logo gravada.' : 'Nenhum ícone gravado.'}
          </p>
        )}
        {opcoes.length > 0 && (
          <div className={tipo === 'logo' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'flex flex-wrap gap-3'}>
            {opcoes.map((url) => {
              const usada = url === emUso
              return (
                <button
                  key={url}
                  type="button"
                  onClick={() => usar(tipo, url)}
                  disabled={ocupado}
                  aria-pressed={usada}
                  className={`relative rounded-xl border-2 p-2 disabled:cursor-default ${tipo === 'logo' ? 'h-32' : 'h-28 w-28'}`}
                  style={{ borderColor: usada ? destaque : cores.border }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt=""
                    className={tipo === 'logo' ? 'h-full w-full object-contain' : 'h-full w-full rounded-2xl object-cover'}
                  />
                  {usada && (
                    <span
                      className="absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: destaque, color: sobreDestaque }}
                    >
                      Em uso
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
        <label className="mt-3 mb-1 block text-xs font-semibold" style={{ color: cores.gray }} htmlFor={`pedido-${tipo}`}>
          O que mudar? (opcional)
        </label>
        <textarea
          id={`pedido-${tipo}`}
          value={pedido[tipo]}
          onChange={(e) => setPedido((p) => ({ ...p, [tipo]: e.target.value }))}
          rows={2}
          maxLength={600}
          disabled={ocupado}
          className="w-full rounded-lg border px-3 py-2 text-sm font-[inherit]"
          style={campo}
        />
        <button
          type="button"
          onClick={() => pedir(tipo)}
          disabled={ocupado}
          className="mt-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
          style={{ borderColor: cores.border, color: cores.text }}
        >
          {rotuloDoBotao(tipo, botao)}
        </button>
      </section>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="imagens-demo-titulo">
      <div className="absolute inset-0 bg-black/50" onClick={aoFechar} />
      <div
        className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 shadow-xl"
        style={{ backgroundColor: cores.bg, color: cores.text }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="imagens-demo-titulo" className="text-lg font-semibold">{dados?.nome ?? ''}</h2>
          <button type="button" onClick={aoFechar} className="rounded-full px-3 py-1 text-sm font-semibold" style={{ color: cores.gray }}>
            Fechar
          </button>
        </div>

        {!dados ? (
          <p className="mt-3 text-sm" style={{ color: cores.gray }}>Carregando…</p>
        ) : (
          <>
            {Bloco({ tipo: 'logo', titulo: 'Logos', botao: 'Refazer logo' })}
            {Bloco({ tipo: 'icone', titulo: 'Ícones do app', botao: 'Refazer ícones' })}
          </>
        )}

        {erro && <p className="mt-4 text-sm" style={{ color: cores.error }}>{erro}</p>}
      </div>
    </div>
  )
}
