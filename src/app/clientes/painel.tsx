'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/client'
import { PLANOS, brl, renovacao } from '@/lib/plans'
import { hojeSP, somarDias } from '@/lib/prospeccao'
import {
  AVISO_RENOVACAO,
  METODOS,
  SITUACAO,
  STATUS,
  contatoDono,
  dataCurta,
  diasAte,
  enderecoSite,
  fimDoPeriodo,
  inicioSugerido,
  mensagemRenovacao,
  planoDoCliente,
  situacao,
  valorSugerido,
  vencimento,
  type Cliente,
  type MetodoPagamento,
  type Situacao,
  type StatusNegocio,
} from '@/lib/clientes'
import RegistroDeVisitas from '@/components/registro-visitas'
import { gerarIconeDoNegocio } from '@/lib/icone-app'
import { MenuAdmin } from '@/components/admin-plataforma'
import { ARTIGOS } from '@/conteudo/ajuda'
import { VIDEOS_A_GRAVAR } from '@/conteudo/ajuda/videos-a-gravar'
import { videosAGravar, videosARefazer } from '@/lib/ajuda/videos'

const VIDEOS_A_REFAZER = videosARefazer(ARTIGOS)
const VIDEOS_NOVOS = videosAGravar(ARTIGOS, VIDEOS_A_GRAVAR)

type Filtro = 'ativos' | 'renovar' | 'demo' | 'inativos' | 'todos'

const PRECISA_ACAO: Situacao[] = ['vencido', 'sem_pagamento', 'vencendo']
const PESO: Record<Situacao, number> = { sem_pagamento: 0, vencido: 1, vencendo: 2, em_dia: 3, nao_cobra: 4 }

const campo = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-500'
const rotulo = 'block text-xs font-medium text-stone-500 mb-1'

function mensagemErro(e: { message?: string } | null) {
  const m = e?.message ?? ''
  if (m.includes('acesso_negado')) return 'Sua sessão não tem acesso de administrador. Entre de novo.'
  if (m.includes('period_end') || m.includes('check')) return 'Confira as datas: o fim do período precisa ser depois do início.'
  if (m.includes('custom_domain') || m.includes('duplicate')) return 'Esse domínio já está em uso por outro negócio.'
  return 'Não foi possível salvar. Tente de novo.'
}

export default function Painel({ inicial }: { inicial: Cliente[] }) {
  const supabase = useMemo(() => createClient(), [])
  const [hoje] = useState(hojeSP)
  const [lista, setLista] = useState(inicial)
  const [filtro, setFiltro] = useState<Filtro>('ativos')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  async function recarregar() {
    const { data, error } = await supabase.rpc('admin_clientes')
    if (error) setErro(mensagemErro(error))
    else setLista((data ?? []) as Cliente[])
  }

  const sit = (c: Cliente) => situacao(c, hoje)
  const ativos = lista.filter((c) => c.status === 'active')
  const renovar = ativos.filter((c) => PRECISA_ACAO.includes(sit(c)))
  const vencidos = ativos.filter((c) => ['vencido', 'sem_pagamento'].includes(sit(c)))
  const vencendo = ativos.filter((c) => sit(c) === 'vencendo')
  const umAnoAtras = somarDias(hoje, -365)
  const receita12m = lista.flatMap((c) => c.pagamentos).filter((p) => p.paid_on >= umAnoAtras).reduce((s, p) => s + Number(p.amount), 0)
  const aReceber = vencendo.reduce((s, c) => s + valorSugerido(c), 0)

  const chips: { id: Filtro; label: string; n: number; destaque?: boolean }[] = [
    { id: 'ativos', label: 'Ativos', n: ativos.length },
    { id: 'renovar', label: 'Precisa de ação', n: renovar.length, destaque: renovar.length > 0 },
    { id: 'demo', label: 'Demonstrações', n: lista.filter((c) => c.status === 'demo').length },
    { id: 'inativos', label: 'Inativos', n: lista.filter((c) => c.status === 'inactive').length },
    { id: 'todos', label: 'Todos', n: lista.length },
  ]

  const termo = busca.trim().toLowerCase()
  const visiveis = lista
    .filter((c) => {
      if (filtro === 'ativos') return c.status === 'active'
      if (filtro === 'renovar') return c.status === 'active' && PRECISA_ACAO.includes(sit(c))
      if (filtro === 'demo') return c.status === 'demo'
      if (filtro === 'inativos') return c.status === 'inactive'
      return true
    })
    .filter((c) => !termo || [c.name, c.slug, c.owner_name, c.custom_domain, c.category].some((v) => v?.toLowerCase().includes(termo)))
    .sort((a, b) => {
      // Ativos: quem precisa de ação primeiro, depois quem vence antes
      const p = PESO[sit(a)] - PESO[sit(b)]
      if (p !== 0) return p
      const va = vencimento(a) ?? a.demo_expires_at ?? '9999'
      const vb = vencimento(b) ?? b.demo_expires_at ?? '9999'
      return va.localeCompare(vb) || a.name.localeCompare(b.name)
    })

  return (
    <main className="tema-plataforma min-h-dvh pb-16" style={{ backgroundColor: 'var(--pl-fundo, #f6f4f0)', color: 'var(--color-stone-900, #1c1917)' }}>
      <RegistroDeVisitas slug={null} />
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-[color-mix(in_srgb,var(--pl-fundo,#f6f4f0)_95%,transparent)] backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 pt-4 pb-3">
          <div className="flex items-center justify-between gap-3 mb-3">
            <MenuAdmin atual="clientes" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar"
              className="w-36 sm:w-56 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm outline-none focus:border-stone-500"
            />
          </div>
          <div className="-mx-4 px-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:mx-0 md:px-0 md:flex-wrap md:overflow-visible">
            {chips.map((c) => {
              const ativo = filtro === c.id
              return (
                <button
                  key={c.id}
                  onClick={() => setFiltro(c.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium border transition-colors ${!ativo && c.destaque ? 'selo' : ''}`}
                  style={
                    ativo
                      ? { backgroundColor: 'var(--color-stone-900, #1c1917)', borderColor: 'var(--color-stone-900, #1c1917)', color: 'var(--color-white, #fff)' }
                      : c.destaque
                        ? ({ '--selo-cor': '#9a3412', '--selo-fundo': '#fde9dc', borderColor: 'color-mix(in srgb, #9a3412 30%, transparent)' } as CSSProperties)
                        : { backgroundColor: 'var(--color-white, #fff)', borderColor: 'var(--color-stone-200, #e7e5e4)', color: 'var(--color-stone-700, #44403c)' }
                  }
                >
                  {c.label} <span className="tabular-nums opacity-70">{c.n}</span>
                </button>
              )
            })}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-4">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <Indicador titulo="Clientes ativos" valor={String(ativos.length)} />
          <Indicador titulo="Recebido em 12 meses" valor={brl(receita12m)} />
          <Indicador
            titulo={`Renovam em ${AVISO_RENOVACAO} dias`}
            valor={String(vencendo.length)}
            detalhe={vencendo.length > 0 ? `${brl(aReceber)} a receber` : undefined}
            alerta={vencendo.length > 0}
          />
          <Indicador
            titulo="Vencidos ou sem pagamento"
            valor={String(vencidos.length)}
            alerta={vencidos.length > 0}
            critico
          />
        </section>

        {VIDEOS_A_REFAZER.length + VIDEOS_NOVOS.length > 0 && (
          <section className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 space-y-2">
            {VIDEOS_NOVOS.length > 0 && (
              <div>
                <p className="font-semibold mb-1">Vídeos da Ajuda para gravar ({VIDEOS_NOVOS.length})</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {VIDEOS_NOVOS.map((v) => (
                    <li key={v.slug}>
                      <b>{v.video}</b> ({v.artigo}): {v.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {VIDEOS_A_REFAZER.length > 0 && (
              <div>
                <p className="font-semibold mb-1">Vídeos da Ajuda para regravar ({VIDEOS_A_REFAZER.length})</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {VIDEOS_A_REFAZER.map((v) => (
                    <li key={v.slug}>
                      <b>{v.video}</b> ({v.artigo}): {v.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {erro && (
          <p className="mb-3 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
            {erro}{' '}
            <button className="underline" onClick={() => setErro(null)}>
              Fechar
            </button>
          </p>
        )}

        {visiveis.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-10 text-center text-sm text-stone-500">
            {filtro === 'ativos' && !termo
              ? 'Nenhum cliente ativo ainda. Quando fechar uma venda, abra a demonstração em "Demonstrações" e registre o pagamento: o site é ativado na hora.'
              : 'Nada por aqui.'}
          </p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2 items-start">
            {visiveis.map((c) => (
              <CartaoCliente key={c.id} c={c} hoje={hoje} onMudou={recarregar} onErro={setErro} />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

function Indicador({ titulo, valor, detalhe, alerta, critico }: { titulo: string; valor: string; detalhe?: string; alerta?: boolean; critico?: boolean }) {
  const cor = alerta ? (critico ? '#991b1b' : '#9a3412') : null
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <p className="text-xs text-stone-500">{titulo}</p>
      <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${cor ? 'selo-texto' : ''}`} style={cor ? ({ '--selo-cor': cor } as CSSProperties) : undefined}>
        {valor}
      </p>
      {detalhe && <p className="text-xs text-stone-500">{detalhe}</p>}
    </div>
  )
}

function Selo({ label, cor, fundo }: { label: string; cor: string; fundo: string }) {
  return (
    <span className="selo shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ '--selo-cor': cor, '--selo-fundo': fundo } as CSSProperties}>
      {label}
    </span>
  )
}

function prazo(hoje: string, iso: string) {
  const d = diasAte(hoje, iso)
  if (d === 0) return 'hoje'
  if (d === 1) return 'amanhã'
  if (d > 0) return `em ${d} dias`
  return d === -1 ? 'ontem' : `há ${-d} dias`
}

function CartaoCliente({
  c,
  hoje,
  onMudou,
  onErro,
}: {
  c: Cliente
  hoje: string
  onMudou: () => Promise<void>
  onErro: (m: string) => void
}) {
  const [modo, setModo] = useState<'pagar' | 'editar' | null>(null)
  const [dominioAtivado, setDominioAtivado] = useState(false)
  const s = situacao(c, hoje)
  const plano = planoDoCliente(c)
  const fim = vencimento(c)
  const contato = contatoDono(c)
  const site = enderecoSite(c)
  const clienteDesde = c.pagamentos.length ? c.pagamentos[c.pagamentos.length - 1].paid_on : null

  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold leading-tight truncate">{c.name}</h2>
          <a href={`${site}?interno=1`} target="_blank" rel="noreferrer" className="text-xs text-stone-500 underline underline-offset-2 break-all">
            {site.replace('https://', '')}
          </a>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Selo {...STATUS[c.status]} />
          {s !== 'nao_cobra' && <Selo {...SITUACAO[s]} />}
        </div>
      </div>

      {/* Renovação: a informação principal do cartão */}
      {c.status === 'active' && (
        <div
          className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${s === 'em_dia' ? 'bg-stone-100' : 'selo-fundo'}`}
          style={s === 'em_dia' ? undefined : ({ '--selo-cor': SITUACAO[s].cor, '--selo-fundo': SITUACAO[s].fundo } as CSSProperties)}
        >
          {fim ? (
            <p>
              <span className="text-stone-500">Renovação:</span> <strong>{dataCurta(somarDias(fim, 1))}</strong>{' '}
              <span className="text-stone-500">({prazo(hoje, somarDias(fim, 1))})</span>
              <span className="block text-xs text-stone-500 mt-0.5">
                Pago até {dataCurta(fim)} · renovação de {brl(renovacao(plano.preco))}
              </span>
            </p>
          ) : (
            <p className="selo-texto" style={{ '--selo-cor': SITUACAO.sem_pagamento.cor } as CSSProperties}>
              Site ativo sem pagamento registrado. Registre o pagamento para a data de renovação aparecer.
            </p>
          )}
        </div>
      )}
      {c.status === 'demo' && (
        <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2.5 text-sm text-blue-900">
          {c.demo_expires_at ? (
            <>
              Demonstração até <strong>{dataCurta(c.demo_expires_at)}</strong> ({prazo(hoje, c.demo_expires_at.slice(0, 10))})
            </>
          ) : (
            'Demonstração sem data de término'
          )}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
        <Dado rotulo="Plano" valor={`${plano.equipe.replace(' profissionais', '')} · ${brl(plano.preco)}`} />
        <Dado
          rotulo="Profissionais"
          valor={`${c.profissionais_ativos} de ${c.staff_limit}`}
          alerta={c.profissionais_ativos > c.staff_limit}
        />
        <Dado rotulo="Cliente desde" valor={dataCurta(clienteDesde)} />
        <Dado rotulo="Agendamentos 30 dias" valor={String(c.agendamentos_30d)} />
        <Dado rotulo="Agendados à frente" valor={String(c.agendamentos_futuros)} />
        <Dado rotulo="Visitas 30 dias" valor={String(c.visitas_30d)} />
      </dl>

      <div className="mt-3 border-t border-stone-100 pt-3 text-sm space-y-1">
        <p>
          <span className="text-stone-500">Responsável:</span> {c.owner_name ?? <em className="text-stone-400">não informado</em>}
          {c.owner_phone && <span className="text-stone-500"> · {c.owner_phone}</span>}
        </p>
        <p className="break-all">
          <span className="text-stone-500">Acesso ao painel:</span>{' '}
          {c.equipe.length ? c.equipe.map((e) => e.email).join(', ') : <em className="text-stone-400">ninguém ainda</em>}
        </p>
        {c.custom_domain && (
          <p>
            <span className="text-stone-500">Domínio próprio:</span> {c.custom_domain}
          </p>
        )}
        {c.notes && <p className="whitespace-pre-line rounded-lg bg-amber-50 px-3 py-2 text-stone-700">{c.notes}</p>}
      </div>

      {/* Fica na tela depois de ativar, com a mensagem para a dona */}
      {(c.dominio_escolhido || dominioAtivado) && (
        <DominioEscolhido
          c={c}
          onErro={onErro}
          onAtivo={async () => {
            setDominioAtivado(true)
            await onMudou()
          }}
        />
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => setModo(modo === 'pagar' ? null : 'pagar')} className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white">
          Registrar pagamento
        </button>
        <button onClick={() => setModo(modo === 'editar' ? null : 'editar')} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold">
          Editar
        </button>
        <GerarIcone c={c} onErro={onErro} />
        {contato && c.status === 'active' && PRECISA_ACAO.includes(s) && fim && (
          <a
            href={`https://wa.me/${contato.e164}?text=${encodeURIComponent(mensagemRenovacao(c))}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-[#15913b] px-4 py-2 text-sm font-semibold text-[#fff]"
          >
            Cobrar renovação
          </a>
        )}
        {contato && !(c.status === 'active' && PRECISA_ACAO.includes(s) && fim) && (
          <a href={`https://wa.me/${contato.e164}`} target="_blank" rel="noreferrer" className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold">
            WhatsApp
          </a>
        )}
      </div>

      {modo === 'pagar' && (
        <FormPagamento
          c={c}
          hoje={hoje}
          onFechar={() => setModo(null)}
          onSalvo={async () => {
            setModo(null)
            await onMudou()
          }}
          onErro={onErro}
        />
      )}
      {modo === 'editar' && (
        <FormEditar
          c={c}
          onFechar={() => setModo(null)}
          onSalvo={async () => {
            setModo(null)
            await onMudou()
          }}
          onErro={onErro}
        />
      )}

      {c.pagamentos.length > 0 && <Historico c={c} onMudou={onMudou} onErro={onErro} />}
    </article>
  )
}

/** Gera 3 ícones do app a partir da logo (Edge Function gerar-icone) e já deixa um em uso; o dono troca em Meu site. */
function GerarIcone({ c, onErro }: { c: Cliente; onErro: (m: string) => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [gerando, setGerando] = useState(false)
  const [versao, setVersao] = useState(0)

  async function gerar() {
    if (gerando || !window.confirm('Gera 3 ícones novos e troca o ícone atual do cliente. Continuar?')) return
    setGerando(true)
    try {
      await gerarIconeDoNegocio(supabase, c.id)
      setVersao(Date.now())
    } catch (e) {
      const m = (e as Error).message
      onErro(m === 'sem_chave' ? 'Falta a chave da OpenAI no Supabase.' : `Não foi possível gerar o ícone. ${m}`)
    } finally {
      setGerando(false)
    }
  }

  return (
    <button
      onClick={gerar}
      disabled={gerando}
      className="inline-flex items-center gap-2 rounded-full border border-stone-300 py-1.5 pl-1.5 pr-4 text-sm font-semibold disabled:opacity-60"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/${c.slug}/app-icon?s=96${versao ? `&r=${versao}` : ''}`} alt="" className="h-7 w-7 rounded-lg" />
      {gerando ? 'Gerando…' : 'Gerar ícone do app'}
    </button>
  )
}

function Dado({ rotulo: r, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{r}</dt>
      <dd className={`font-medium tabular-nums ${alerta ? 'text-orange-700' : ''}`}>{valor}</dd>
    </div>
  )
}

function FormPagamento({
  c,
  hoje,
  onFechar,
  onSalvo,
  onErro,
}: {
  c: Cliente
  hoje: string
  onFechar: () => void
  onSalvo: () => Promise<void>
  onErro: (m: string) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const inicio0 = inicioSugerido(c, hoje)
  const [pagoEm, setPagoEm] = useState(hoje)
  const [valor, setValor] = useState(String(valorSugerido(c)).replace('.', ','))
  const [inicio, setInicio] = useState(inicio0)
  const [fim, setFim] = useState(fimDoPeriodo(inicio0))
  const [metodo, setMetodo] = useState<MetodoPagamento>('pix')
  const [obs, setObs] = useState('')
  const [ativar, setAtivar] = useState(c.status !== 'active')
  const [salvando, setSalvando] = useState(false)
  const primeiro = c.pagamentos.length === 0

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(valor.replace(/\./g, '').replace(',', '.'))
    if (!(amount > 0)) return onErro('Informe o valor recebido.')
    if (fim <= inicio) return onErro('O fim do período precisa ser depois do início.')
    setSalvando(true)
    const { error } = await supabase.rpc('admin_registrar_pagamento', {
      p_business: c.id,
      p_paid_on: pagoEm,
      p_amount: amount,
      p_period_start: inicio,
      p_period_end: fim,
      p_method: metodo,
      p_notes: obs,
      p_ativar: ativar,
    })
    setSalvando(false)
    if (error) return onErro(mensagemErro(error))
    await onSalvo()
  }

  return (
    <form onSubmit={salvar} className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-3">
      <p className="text-sm font-semibold">{primeiro ? 'Primeiro pagamento (início do contrato)' : 'Renovação'}</p>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className={rotulo}>Recebido em</span>
          <input type="date" required value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} className={campo} />
        </label>
        <label>
          <span className={rotulo}>Valor (R$)</span>
          <input inputMode="decimal" required value={valor} onChange={(e) => setValor(e.target.value)} className={campo} />
        </label>
        <label>
          <span className={rotulo}>Vale de</span>
          <input
            type="date"
            required
            value={inicio}
            onChange={(e) => {
              setInicio(e.target.value)
              if (e.target.value) setFim(fimDoPeriodo(e.target.value))
            }}
            className={campo}
          />
        </label>
        <label>
          <span className={rotulo}>Até</span>
          <input type="date" required value={fim} onChange={(e) => setFim(e.target.value)} className={campo} />
        </label>
        <label>
          <span className={rotulo}>Forma</span>
          <select value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPagamento)} className={campo}>
            {METODOS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={rotulo}>Observação</span>
          <input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" className={campo} />
        </label>
      </div>
      {c.status !== 'active' && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ativar} onChange={(e) => setAtivar(e.target.checked)} className="h-4 w-4" />
          Ativar o site agora (sai do modo demonstração)
        </label>
      )}
      <div className="flex gap-2">
        <button disabled={salvando} className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {salvando ? 'Salvando…' : 'Salvar pagamento'}
        </button>
        <button type="button" onClick={onFechar} className="rounded-full px-4 py-2 text-sm text-stone-600">
          Cancelar
        </button>
      </div>
    </form>
  )
}

function FormEditar({
  c,
  onFechar,
  onSalvo,
  onErro,
}: {
  c: Cliente
  onFechar: () => void
  onSalvo: () => Promise<void>
  onErro: (m: string) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<StatusNegocio>(c.status)
  const [limite, setLimite] = useState(c.staff_limit)
  const [dominio, setDominio] = useState(c.custom_domain ?? '')
  const [dono, setDono] = useState(c.owner_name ?? '')
  const [fone, setFone] = useState(c.owner_phone ?? '')
  const [obs, setObs] = useState(c.notes ?? '')
  const [salvando, setSalvando] = useState(false)
  const limites = PLANOS.some((p) => p.limite === c.staff_limit) ? PLANOS : [...PLANOS, { equipe: `${c.staff_limit} profissionais`, limite: c.staff_limit, preco: 0 }]

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (status === 'inactive' && c.status !== 'inactive' && !confirm(`Desativar ${c.name}? O site sai do ar para os clientes dele.`)) return
    setSalvando(true)
    const { error } = await supabase.rpc('admin_salvar_cliente', {
      p_business: c.id,
      p_status: status,
      p_staff_limit: limite,
      p_custom_domain: dominio.replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
      p_owner_name: dono,
      p_owner_phone: fone,
      p_notes: obs,
    })
    setSalvando(false)
    if (error) return onErro(mensagemErro(error))
    await onSalvo()
  }

  return (
    <form onSubmit={salvar} className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className={rotulo}>Situação do site</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusNegocio)} className={campo}>
            <option value="active">Ativo</option>
            <option value="demo">Demonstração</option>
            <option value="inactive">Inativo (fora do ar)</option>
          </select>
        </label>
        <label>
          <span className={rotulo}>Plano</span>
          <select value={limite} onChange={(e) => setLimite(Number(e.target.value))} className={campo}>
            {limites.map((p) => (
              <option key={p.limite} value={p.limite}>
                {p.equipe}
                {p.preco ? ` · ${brl(p.preco)}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={rotulo}>Nome do responsável</span>
          <input value={dono} onChange={(e) => setDono(e.target.value)} className={campo} />
        </label>
        <label>
          <span className={rotulo}>WhatsApp do responsável</span>
          <input inputMode="tel" value={fone} onChange={(e) => setFone(e.target.value)} placeholder="(47) 99999-9999" className={campo} />
        </label>
        <label className="col-span-2">
          <span className={rotulo}>Domínio próprio</span>
          <input value={dominio} onChange={(e) => setDominio(e.target.value)} placeholder="ex.: barbeariadoze.com.br" className={campo} />
        </label>
        <label className="col-span-2">
          <span className={rotulo}>Anotações</span>
          <textarea rows={3} value={obs} onChange={(e) => setObs(e.target.value)} className={campo} />
        </label>
      </div>
      {limite < c.profissionais_ativos && (
        <p className="text-xs text-orange-700">
          Atenção: o negócio tem {c.profissionais_ativos} profissionais ativos, acima do plano escolhido. Os atuais continuam, mas não dá para cadastrar novos.
        </p>
      )}
      {dominio.trim() && dominio.trim().toLowerCase() !== (c.custom_domain ?? '') && (
        <p className="text-xs text-stone-500">
          O domínio só funciona depois de adicionado no projeto da Vercel e na lista de URLs de login do Supabase.
        </p>
      )}
      <div className="flex gap-2">
        <button disabled={salvando} className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" onClick={onFechar} className="rounded-full px-4 py-2 text-sm text-stone-600">
          Cancelar
        </button>
      </div>
    </form>
  )
}

function Historico({ c, onMudou, onErro }: { c: Cliente; onMudou: () => Promise<void>; onErro: (m: string) => void }) {
  const supabase = useMemo(() => createClient(), [])
  async function excluir(id: string) {
    if (!confirm('Excluir este pagamento? A data de renovação será recalculada.')) return
    const { error } = await supabase.rpc('admin_excluir_pagamento', { p_id: id })
    if (error) return onErro(mensagemErro(error))
    await onMudou()
  }
  const total = c.pagamentos.reduce((s, p) => s + Number(p.amount), 0)
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-stone-500">
        Pagamentos ({c.pagamentos.length}) · {brl(total)} no total
      </summary>
      <ul className="mt-2 divide-y divide-stone-100">
        {c.pagamentos.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 py-2">
            <div>
              <p className="font-medium tabular-nums">
                {brl(Number(p.amount))}{' '}
                <span className="font-normal text-stone-500">
                  · {p.kind === 'primeiro_ano' ? '1º ano' : 'renovação'} · {METODOS.find((m) => m.id === p.method)?.label}
                </span>
              </p>
              <p className="text-xs text-stone-500">
                Recebido em {dataCurta(p.paid_on)} · vale de {dataCurta(p.period_start)} a {dataCurta(p.period_end)}
              </p>
              {p.notes && <p className="text-xs text-stone-500">{p.notes}</p>}
            </div>
            <button onClick={() => excluir(p.id)} className="shrink-0 text-xs text-red-700 underline">
              Excluir
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

interface ResultadoDominio {
  dominio: string
  registrado: boolean | null
  vercel: { ok: boolean; erro: string | null }
  apontado: boolean
  registros: { tipo: string; nome: string; valor: string }[]
  ativo: boolean
}

function mensagemDominioNovo(c: Cliente, dominio: string) {
  const nome = c.owner_name?.split(' ')[0]
  return [
    `Oi${nome ? `, ${nome}` : ''}! Seu endereço novo já está funcionando: www.${dominio}`,
    'O endereço anterior continua abrindo o seu site, e o QR code que você já imprimiu também.',
  ].join('\n\n')
}

/** Domínio que a dona escolheu e ainda não funciona: registrar, ligar na Vercel, apontar e ativar. */
function DominioEscolhido({ c, onAtivo, onErro }: { c: Cliente; onAtivo: () => Promise<void>; onErro: (m: string) => void }) {
  const supabase = useMemo(() => createClient(), [])
  const [dominio] = useState(c.dominio_escolhido ?? '')
  const [res, setRes] = useState<ResultadoDominio | null>(null)
  const [verificando, setVerificando] = useState(false)
  const [passoAPasso, setPassoAPasso] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const contato = contatoDono(c)

  async function verificar(abrir = false) {
    if (verificando) return
    setVerificando(true)
    try {
      const { data, error } = await supabase.functions.invoke('verificar-dominio', { body: { business_id: c.id } })
      if (error) throw error
      const r = data as ResultadoDominio
      setRes(r)
      if (abrir && !r.ativo) setPassoAPasso(true)
      if (r.ativo) await onAtivo()
    } catch (e) {
      onErro(`Não foi possível verificar o domínio. ${(e as Error).message ?? ''}`)
    } finally {
      setVerificando(false)
    }
  }

  if (res?.ativo) {
    const msg = mensagemDominioNovo(c, dominio)
    return (
      <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
        <p className="font-semibold">Domínio ativo: www.{dominio}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {contato && (
            <a
              href={`https://wa.me/${contato.e164}?text=${encodeURIComponent(msg)}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-[#15913b] px-4 py-2 text-sm font-semibold text-[#fff]"
            >
              Abrir no WhatsApp
            </a>
          )}
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(msg)
              setCopiado(true)
              setTimeout(() => setCopiado(false), 2000)
            }}
            className="rounded-full border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold"
          >
            {copiado ? 'Copiada' : 'Copiar mensagem'}
          </button>
        </div>
      </div>
    )
  }

  const situacao = (ok: boolean | null | undefined, sim: string, nao: string) =>
    res == null || ok == null ? null : (
      <span className={`text-xs font-semibold ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>{ok ? sim : nao}</span>
    )

  return (
    <div className="mt-3 rounded-xl border border-stone-200 px-3 py-2.5 text-sm">
      <p className="font-semibold">Domínio escolhido: {dominio}</p>
      <ol className="mt-2 space-y-1.5">
        <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span>
            1. Registrar no Registro.br{' '}
            <a
              href={`https://registro.br/busca-dominio/?fqdn=${encodeURIComponent(dominio)}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-stone-500 underline underline-offset-2"
            >
              Abrir no Registro.br
            </a>
          </span>
          {situacao(res?.registrado, 'Registrado', 'Ainda não registrado')}
        </li>
        <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span>2. Ligar na Vercel</span>
          {situacao(res?.vercel.ok, 'Feito', 'Ainda não')}
        </li>
        <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span>
            3. Apontar no Registro.br{' '}
            <button
              onClick={() => (res ? setPassoAPasso(true) : verificar(true))}
              className="text-xs text-stone-500 underline underline-offset-2"
            >
              Ver o passo a passo
            </button>
          </span>
          {situacao(res?.apontado, 'Apontado', 'Ainda não apontado')}
        </li>
      </ol>
      <button
        onClick={() => verificar()}
        disabled={verificando}
        className="mt-3 rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {verificando ? 'Verificando…' : 'Verificar'}
      </button>
      {passoAPasso && res && <ApontarNoRegistro dominio={dominio} registros={res.registros} aoFechar={() => setPassoAPasso(false)} />}
    </div>
  )
}

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(texto)
        setOk(true)
        setTimeout(() => setOk(false), 1500)
      }}
      className="shrink-0 rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold"
    >
      {ok ? 'Copiado' : 'Copiar'}
    </button>
  )
}

/** Modal grande com o passo a passo para criar os registros na zona DNS do Registro.br. */
function ApontarNoRegistro({
  dominio,
  registros,
  aoFechar,
}: {
  dominio: string
  registros: ResultadoDominio['registros']
  aoFechar: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="apontar-titulo">
      <div className="absolute inset-0 bg-black/50" onClick={aoFechar} />
      <div className="relative w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 sm:p-7 text-stone-900 shadow-xl">
        <h2 id="apontar-titulo" className="text-xl font-semibold">
          Apontar {dominio} no Registro.br
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Isso faz o endereço {dominio} abrir o site do cliente. Faça uma vez só, no Registro.br, com a conta em que o domínio foi registrado.
        </p>

        <ol className="mt-5 space-y-5 text-sm">
          <li>
            <p className="font-semibold">1. Abra o domínio no Registro.br</p>
            <p className="mt-1 text-stone-600">
              Entre no{' '}
              <a href="https://registro.br/painel/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                painel do Registro.br
              </a>{' '}
              e clique em <strong>{dominio}</strong>.
            </p>
          </li>
          <li>
            <p className="font-semibold">2. Abra a zona DNS</p>
            <p className="mt-1 text-stone-600">
              Na parte <strong>DNS</strong>, clique em <strong>Configurar zona DNS</strong>. Se o Registro.br pedir para ativar o{' '}
              <strong>modo avançado</strong>, confirme e espere a ativação terminar.
            </p>
          </li>
          <li>
            <p className="font-semibold">3. Apague o que estiver no caminho</p>
            <p className="mt-1 text-stone-600">
              Se já existir uma entrada do tipo <strong>A</strong> com o nome em branco, ou qualquer entrada com o nome <strong>www</strong>, apague
              antes de criar as novas.
            </p>
          </li>
          <li>
            <p className="font-semibold">4. Crie estas entradas</p>
            <p className="mt-1 text-stone-600">
              Para cada linha, clique em <strong>Nova entrada</strong>, escolha o tipo e copie o nome e o valor.
            </p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-stone-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Tipo</th>
                    <th className="px-3 py-2 font-semibold">Nome</th>
                    <th className="px-3 py-2 font-semibold">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {registros.map((r) => (
                    <tr key={`${r.tipo}-${r.nome}-${r.valor}`} className="border-t border-stone-100 align-top">
                      <td className="px-3 py-3 font-semibold">{r.tipo}</td>
                      <td className="px-3 py-3">
                        {r.nome ? (
                          <span className="flex items-center gap-2">
                            <code className="break-all">{r.nome}</code>
                            <Copiar texto={r.nome} />
                          </span>
                        ) : (
                          <span className="text-stone-500">deixe em branco</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-2">
                          <code className="break-all">{r.valor}</code>
                          <Copiar texto={r.valor} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </li>
          <li>
            <p className="font-semibold">5. Salve</p>
            <p className="mt-1 text-stone-600">
              Clique em <strong>Salvar alterações</strong>.
            </p>
          </li>
          <li>
            <p className="font-semibold">6. Verifique aqui</p>
            <p className="mt-1 text-stone-600">
              Feche esta janela e clique em <strong>Verificar</strong>. O apontamento pode levar de alguns minutos a algumas horas para valer. Quando
              tudo estiver certo, o domínio passa a abrir o site sozinho e aparece a mensagem pronta para mandar ao cliente.
            </p>
          </li>
        </ol>

        <div className="mt-6 flex justify-end">
          <button onClick={aoFechar} className="rounded-full bg-stone-900 px-5 py-2 text-sm font-semibold text-white">
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
