'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { SITE_URL, planoPara } from '@/lib/plans'
import type { Prospect } from '@/lib/prospeccao'

interface Dados {
  businessId: string
  nome: string
  slug: string
  whatsapp: string | null
  sugestoes: string[]
  equipe: { id: string; name: string }[]
  donaDaFicha: string | null
}

const OUTRA = 'outra'

/** Mensagem pronta para a dona, com o site e o painel (o e-mail é o acesso). */
export function mensagemParaDona(dona: string, slug: string, email: string) {
  const site = `${SITE_URL}/${slug}`.replace(/^https?:\/\//, '')
  return [
    `Oi, ${dona.split(' ')[0]}! Seu site já está valendo.`,
    `Site: ${site}`,
    `Painel: ${site}/admin`,
    `Para entrar no painel, use o e-mail ${email}, pela conta Google ou em "Criar conta", criando uma senha.`,
    'Qualquer dúvida, é só me chamar por aqui.',
  ].join('\n')
}

function mensagemDeErro(m: string, minimo: number) {
  if (m.includes('email_invalido')) return 'Confira o e-mail.'
  if (m.includes('nome_invalido')) return 'Informe o nome da dona.'
  if (m.includes('limite_invalido')) return `O plano precisa ter pelo menos ${minimo} profissionais.`
  if (m.includes('dominio_em_uso')) return 'Esse domínio já está em uso por outro negócio.'
  if (m.includes('dominio_invalido')) return 'Confira o endereço do site.'
  return `Não foi possível concluir. ${m}`
}

/**
 * Prospect → Cliente: a demo passa a valer. Pede o e-mail e quem é a dona, o plano e o domínio (opcional),
 * chama admin_virar_cliente e mostra a mensagem pronta para mandar à dona.
 */
export function VirarCliente({ p, aoFechar, aoConcluir }: { p: Prospect; aoFechar: () => void; aoConcluir: () => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [dados, setDados] = useState<Dados | null>(null)
  const [email, setEmail] = useState('')
  const [dona, setDona] = useState('')
  const [nomeOutra, setNomeOutra] = useState('')
  const [atende, setAtende] = useState(true)
  const [limite, setLimite] = useState('')
  const [dominio, setDominio] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pronto, setPronto] = useState<{ mensagem: string; nome: string } | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data: b } = await supabase
        .from('businesses').select('id, name, slug, whatsapp, domain_suggestions').eq('slug', p.demo_slug!).maybeSingle()
      if (!b || !vivo) return
      const [{ data: eq }, { data: pr }] = await Promise.all([
        supabase.from('barbers').select('id, name').eq('business_id', b.id).eq('active', true).order('created_at'),
        supabase.from('prospects').select('profissionais:demo_ficha->profissionais').eq('id', p.id).maybeSingle(),
      ])
      if (!vivo) return
      const equipe = (eq ?? []) as { id: string; name: string }[]
      const pros = ((pr as { profissionais?: { nome: string; dono?: boolean }[] } | null)?.profissionais ?? [])
      const nomeDona = pros.find((x) => x.dono)?.nome ?? null
      const marcada = equipe.find((x) => nomeDona && x.name === nomeDona)?.id ?? (equipe.length === 1 ? equipe[0].id : '')
      setDados({
        businessId: b.id, nome: b.name, slug: b.slug, whatsapp: b.whatsapp,
        sugestoes: b.domain_suggestions ?? [], equipe, donaDaFicha: nomeDona,
      })
      setDona(marcada)
      setLimite(String(p.plan_staff ?? planoPara(Math.max(equipe.length, 1)).limite))
    })()
    return () => { vivo = false }
  }, [supabase, p.id, p.demo_slug, p.plan_staff])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !salvando) aoFechar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aoFechar, salvando])

  const outra = dona === OUTRA
  const minimo = Math.max((dados?.equipe.length ?? 0) + (outra && atende ? 1 : 0), 1)
  const n = Number(limite)
  const limiteOk = Number.isInteger(n) && n >= minimo && n <= 100
  const pode = !!dados && email.trim() !== '' && dona !== '' && (!outra || nomeOutra.trim().length >= 2) && limiteOk && !salvando

  async function confirmar() {
    if (!dados || !pode) return
    setSalvando(true)
    setErro(null)
    const { data, error } = await supabase.rpc('admin_virar_cliente', {
      p_prospect: p.id,
      p_email: email.trim(),
      p_dono: outra ? null : dona,
      p_dono_nome: outra ? nomeOutra.trim() : null,
      p_dono_atende: outra ? atende : null,
      p_limite: n,
      p_dominio: dominio.trim() || null,
    })
    setSalvando(false)
    if (error) {
      setErro(mensagemDeErro(error.message, minimo))
      return
    }
    const r = data as { slug: string; dono: string }
    setPronto({ nome: dados.nome, mensagem: mensagemParaDona(r.dono, r.slug, email.trim().toLowerCase()) })
    aoConcluir()
  }

  const campo = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm'
  const rotulo = 'mb-1 block text-xs font-semibold uppercase tracking-wider text-stone-500'

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="virar-cliente-titulo">
      <div className="absolute inset-0 bg-black/50" onClick={() => !salvando && aoFechar()} />
      <div className="relative w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 text-stone-900 shadow-xl">
        {pronto ? (
          <>
            <h2 id="virar-cliente-titulo" className="text-lg font-semibold mb-3">
              Pronto! O site da {pronto.nome} já está valendo.
            </h2>
            <textarea readOnly value={pronto.mensagem} rows={6} className={`${campo} mb-3 font-[inherit]`} />
            <div className="flex flex-wrap gap-2">
              {dados?.whatsapp && (
                <a
                  href={`https://wa.me/${dados.whatsapp}?text=${encodeURIComponent(pronto.mensagem)}`}
                  target="_blank"
                  rel="noopener"
                  className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Abrir no WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(pronto.mensagem)}
                className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold"
              >
                Copiar mensagem
              </button>
              <button type="button" onClick={aoFechar} className="ml-auto rounded-full px-4 py-2 text-sm font-semibold text-stone-600">
                Fechar
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="virar-cliente-titulo" className="text-lg font-semibold mb-1">
              Virar cliente: {dados?.nome ?? p.business?.name ?? p.name}
            </h2>
            <p className="text-sm text-stone-600 mb-4">
              O site sai da demonstração e passa a valer: os agendamentos ficam de verdade e o painel passa a pedir login.
            </p>

            {!dados ? (
              <p className="text-sm text-stone-500">Carregando…</p>
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <label className={rotulo} htmlFor="vc-email">E-mail da dona</label>
                  <input id="vc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} autoFocus />
                  <p className="mt-1 text-xs text-stone-500">É com ele que ela entra no painel, pela conta Google ou criando uma senha.</p>
                </div>

                <fieldset>
                  <legend className={rotulo}>Quem é a dona</legend>
                  <div className="flex flex-col gap-1.5">
                    {[...dados.equipe.map((x) => ({ id: x.id, nome: x.name })), { id: OUTRA, nome: 'Outra pessoa' }].map((o) => (
                      <label key={o.id} className="flex items-center gap-2 text-sm">
                        <input type="radio" name="vc-dona" checked={dona === o.id} onChange={() => setDona(o.id)} />
                        {o.nome}
                      </label>
                    ))}
                  </div>
                  {outra && (
                    <div className="mt-2 ml-6 flex flex-col gap-2">
                      <div>
                        <label className={rotulo} htmlFor="vc-nome">Nome</label>
                        <input id="vc-nome" value={nomeOutra} onChange={(e) => setNomeOutra(e.target.value)} className={campo} />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={atende} onChange={(e) => setAtende(e.target.checked)} />
                        Atende clientes (aparece no site)
                      </label>
                    </div>
                  )}
                </fieldset>

                <div>
                  <label className={rotulo} htmlFor="vc-limite">Profissionais no plano</label>
                  <input
                    id="vc-limite"
                    type="number"
                    min={minimo}
                    max={100}
                    value={limite}
                    onChange={(e) => setLimite(e.target.value)}
                    className={`${campo} max-w-[8rem]`}
                  />
                  <p className={`mt-1 text-xs ${limiteOk ? 'text-stone-500' : 'text-rose-700'}`}>
                    {limiteOk
                      ? `Plano: ${planoPara(n).equipe}`
                      : `O plano precisa ter pelo menos ${minimo} profissionais.`}
                  </p>
                </div>

                <div>
                  <label className={rotulo} htmlFor="vc-dominio">Endereço do site (opcional)</label>
                  {dados.sugestoes.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {dados.sugestoes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setDominio(dominio === s ? '' : s)}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold ${dominio === s ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300'}`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                  <input id="vc-dominio" value={dominio} onChange={(e) => setDominio(e.target.value)} className={campo} />
                  <p className="mt-1 text-xs text-stone-500">Pode deixar em branco e preencher depois em Clientes, quando o registro estiver pronto.</p>
                </div>

                {erro && <p className="text-sm text-rose-700">{erro}</p>}

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={aoFechar} disabled={salvando} className="rounded-full px-4 py-2 text-sm font-semibold text-stone-600">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={confirmar}
                    disabled={!pode}
                    className="rounded-full bg-stone-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
