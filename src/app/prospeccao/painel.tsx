'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/client'
import { PLANOS, SITE_URL, brl } from '@/lib/plans'
import { naFila, refazerIcones, refazerLogo } from '@/lib/demo-prospect'
import {
  ENCERRADAS,
  ETAPAS,
  seloSemWhatsApp,
  semImagens,
  SELO_SEM_IMAGENS,
  SELO_GERANDO_IMAGENS,
  imagensEmAndamento,
  falhaDasImagens,
  demoNaFila,
  naColuna,
  type Coluna,
  semWhatsApp,
  naListaSemWhatsApp,
  naListaVerDepois,
  numeroDoCartao,
  esperandoConferencia,
  etapaDemo,
  FASE,
  FASES,
  grupoDoProspect,
  comRobo,
  naFilaDoRobo,
  urgencia,
  type Grupo,
  MOTIVOS_PERDA,
  PROSPECT_COLUMNS,
  RAMOS,
  haQuanto,
  linkMaps,
  nomeCurto,
  hojeSP,
  mensagemDeLinks,
  mensagemInicial,
  planoDoProspect,
  quandoRetorno,
  somarDias,
  telefone,
  type Fase,
  type Prospect,
  type VisitaPlataforma,
  type VisitasNegocio,
} from '@/lib/prospeccao'
import RegistroDeVisitas from '@/components/registro-visitas'
import { MenuAdmin } from '@/components/admin-plataforma'
import { VirarCliente } from './virar-cliente'
import { FichaDaDemo, type Ficha } from './ficha-da-demo'
import { ImagensDaDemo, type TipoImagem } from './imagens-da-demo'

type Filtro = Grupo | 'abriram' | 'todos'
type Sub = 'cliente' | 'perdido' | 'excluidos' | 'sem_whatsapp' | 'ver_depois'

/** Filtros que ficam no endereço da página (?filtro=encerrados&sub=perdido&ramo=barbearia), para o F5 não perdê-los. */
export interface FiltrosDaUrl {
  filtro?: string
  sub?: string
  ramo?: string
}

const FILTROS: Filtro[] = ['preparo', 'suavez', 'robo', 'abriram', 'encerrados', 'todos']
const ehFiltro = (v?: string): v is Filtro => !!v && (FILTROS as string[]).includes(v)
const ehSub = (v?: string): v is Sub => v === 'cliente' || v === 'perdido' || v === 'excluidos' || v === 'sem_whatsapp' || v === 'ver_depois'

interface Evento {
  id: string
  kind: 'status' | 'contato'
  from_status: Fase | null
  to_status: Fase | null
  created_at: string
}

const ORDEM = Object.fromEntries(FASES.map((f, i) => [f.id, i])) as Record<Fase, number>

const COLUNAS: Coluna[] = ['todos', 'preparo', 'suavez', 'sem_whatsapp', 'ver_depois', 'robo', 'abriram', 'encerrados', 'cliente', 'perdido', 'excluidos']
const DA_SUA_VEZ: Coluna[] = ['suavez', 'sem_whatsapp', 'ver_depois']

/** Colunas do kanban que podem ser escondidas (caixas na linha da busca); a escolha fica guardada no navegador. */
const OPCIONAIS: { id: Coluna; label: string }[] = [
  { id: 'sem_whatsapp', label: 'Sem WhatsApp' },
  { id: 'ver_depois', label: 'Ver depois' },
  { id: 'encerrados', label: 'Encerrados' },
  { id: 'perdido', label: 'Perdido' },
  { id: 'excluidos', label: 'Excluídos' },
]
const CHAVE_OCULTAS = 'prospeccao:colunas-ocultas'
const avisosOcultas = new Set<() => void>()
function lerOcultas() {
  try {
    return localStorage.getItem(CHAVE_OCULTAS) ?? ''
  } catch {
    return ''
  }
}
function useColunasOcultas() {
  const bruto = useSyncExternalStore(
    (avisar) => {
      avisosOcultas.add(avisar)
      window.addEventListener('storage', avisar)
      return () => {
        avisosOcultas.delete(avisar)
        window.removeEventListener('storage', avisar)
      }
    },
    lerOcultas,
    () => ''
  )
  const ocultas = useMemo(() => bruto.split(',').filter(Boolean) as Coluna[], [bruto])
  const mostrar = (c: Coluna, sim: boolean) => {
    const novo = sim ? ocultas.filter((x) => x !== c) : [...ocultas, c]
    try {
      localStorage.setItem(CHAVE_OCULTAS, novo.join(','))
    } catch {}
    avisosOcultas.forEach((a) => a())
  }
  return [ocultas, mostrar] as const
}

/** Computador (lg do Tailwind) mostra o kanban; celular, a lista. Só um dos dois é desenhado. */
const COMPUTADOR = '(min-width: 1024px)'
function useComputador() {
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia(COMPUTADOR)
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => window.matchMedia(COMPUTADOR).matches,
    () => false
  )
}

export default function Painel({
  inicial,
  visitas: visitasIniciais,
  plataforma,
  url,
}: {
  inicial: Prospect[]
  visitas: Record<string, VisitasNegocio>
  plataforma: VisitaPlataforma[]
  url: FiltrosDaUrl
}) {
  const supabase = useMemo(() => createClient(), [])
  const [hoje] = useState(hojeSP)
  const [lista, setLista] = useState(inicial)
  const [visitas, setVisitas] = useState(visitasIniciais)
  const [busca, setBusca] = useState('')
  const [ramo, setRamo] = useState(url.ramo && url.ramo in RAMOS ? url.ramo : '')
  const [erro, setErro] = useState<string | null>(null)

  // Excluídos ficam fora da lista, dos números e de Todos; aparecem só em Encerrados → Excluídos
  const ativos = useMemo(() => lista.filter((p) => !p.excluido_em), [lista])
  const excluidos = lista.length - ativos.length
  const [grupo, setGrupo] = useState<Filtro>(ehFiltro(url.filtro) ? url.filtro : 'suavez')
  // Dentro de Encerrados: Cliente, Perdido ou Excluídos; dentro de Sua vez: Sem WhatsApp
  const [sub, setSub] = useState<Sub | ''>(ehSub(url.sub) ? url.sub : '')

  // Guarda os filtros no endereço (sem recarregar a página)
  useEffect(() => {
    const q = new URLSearchParams()
    q.set('filtro', grupo)
    if (sub) q.set('sub', sub)
    if (ramo) q.set('ramo', ramo)
    window.history.replaceState(null, '', `${window.location.pathname}?${q}`)
  }, [grupo, sub, ramo])

  // Ao voltar para a aba, lê a lista de novo (a skill revisar-prospect e o robô mudam o banco por fora)
  const ultimaLeitura = useRef(0)
  useEffect(() => {
    async function atualizar() {
      if (document.visibilityState !== 'visible' || Date.now() - ultimaLeitura.current < 10_000) return
      ultimaLeitura.current = Date.now()
      const [{ data }, { data: porNegocio }] = await Promise.all([
        supabase.from('prospects').select(PROSPECT_COLUMNS),
        supabase.rpc('visitas_por_negocio'),
      ])
      if (data?.length) setLista(data as unknown as Prospect[])
      if (porNegocio) setVisitas(Object.fromEntries((porNegocio as VisitasNegocio[]).map((v) => [v.slug, v])))
    }
    ultimaLeitura.current = Date.now()
    document.addEventListener('visibilitychange', atualizar)
    window.addEventListener('focus', atualizar)
    return () => {
      document.removeEventListener('visibilitychange', atualizar)
      window.removeEventListener('focus', atualizar)
    }
  }, [supabase])

  const contagem = useMemo(() => {
    const c = Object.fromEntries(FASES.map((f) => [f.id, 0])) as Record<Fase, number>
    ativos.forEach((p) => c[p.status]++)
    return c
  }, [ativos])
  const porGrupo = useMemo(() => {
    const c: Record<Grupo, number> = { suavez: 0, robo: 0, preparo: 0, encerrados: 0 }
    ativos.forEach((p) => {
      const g = grupoDoProspect(p)
      if (g && !(g === 'suavez' && (naListaSemWhatsApp(p) || naListaVerDepois(p)))) c[g]++
    })
    return c
  }, [ativos])
  const nSemWhatsApp = useMemo(() => ativos.filter((p) => grupoDoProspect(p) === 'suavez' && naListaSemWhatsApp(p)).length, [ativos])
  const nVerDepois = useMemo(() => ativos.filter((p) => grupoDoProspect(p) === 'suavez' && naListaVerDepois(p)).length, [ativos])
  const visitasDe = (p: Prospect) => (p.demo_slug ? visitas[p.demo_slug] ?? null : null)
  const nAbriram = ativos.filter((p) => naColuna(p, 'abriram', !!visitasDe(p))).length
  const fechado = ativos.filter((p) => p.status === 'cliente').reduce((s, p) => s + (planoDoProspect(p)?.preco ?? 0), 0)

  // Busca e ramo valem para todas as colunas; cada coluna tem a sua ordem
  const porColuna = useMemo(() => {
    const q = busca.trim().toLowerCase()
    // Telefone: compara só os dígitos ("47 99999", "(47) 99999-0001" e "4799999" acham o mesmo)
    const qDigitos = q.replace(/\D/g, '')
    const filtrados = lista.filter((p) => {
      if (
        q &&
        !`${p.name} ${p.business?.name ?? ''}`.toLowerCase().includes(q) &&
        !(qDigitos.length >= 3 && telefone(p.phone)?.digitos.includes(qDigitos))
      )
        return false
      return !ramo || p.category === ramo
    })
    const ordem = (c: Coluna) => (a: Prospect, b: Prospect) => {
      // Abriram a demo: o acesso mais recente primeiro
      if (c === 'abriram') return (visitasDe(b)?.ultima ?? '').localeCompare(visitasDe(a)?.ultima ?? '')
      if (DA_SUA_VEZ.includes(c) && urgencia(a) !== urgencia(b)) return urgencia(a) - urgencia(b)
      const na = a.next_action_at ?? '9999', nb = b.next_action_at ?? '9999'
      if (na !== nb) return na < nb ? -1 : 1
      if (a.status !== b.status) return ORDEM[b.status] - ORDEM[a.status]
      return (b.reviews ?? 0) * (b.rating ?? 0) - (a.reviews ?? 0) * (a.rating ?? 0)
    }
    return Object.fromEntries(
      COLUNAS.map((c) => [c, filtrados.filter((p) => naColuna(p, c, !!visitasDe(p))).sort(ordem(c))])
    ) as Record<Coluna, Prospect[]>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista, busca, ramo, visitas])
  // Celular: a lista do grupo escolhido (ou do subfiltro dele)
  const visiveis = porColuna[grupo === 'todos' ? 'todos' : sub || grupo]
  const computador = useComputador()
  const [todosAberto, setTodosAberto] = useState(false)
  const [ocultas, mostrarColuna] = useColunasOcultas()
  const [visitasAberto, setVisitasAberto] = useState(false)

  /** Lê de novo um negócio do banco (depois de Gerar demo, que muda fase, demo e robô de uma vez). */
  async function recarregar(id: string) {
    const { data } = await supabase.from('prospects').select(PROSPECT_COLUMNS).eq('id', id).single()
    if (data) setLista((l) => l.map((p) => (p.id === id ? (data as unknown as Prospect) : p)))
  }

  async function salvar(id: string, mudancas: Partial<Prospect>) {
    setErro(null)
    const antes = lista
    setLista((l) => l.map((p) => (p.id === id ? { ...p, ...mudancas } : p)))
    const { data, error } = await supabase.from('prospects').update(mudancas).eq('id', id).select(PROSPECT_COLUMNS).single()
    if (error || !data) {
      setLista(antes)
      setErro(
        error?.message?.includes('demo_sem_imagens')
          ? 'A demo está sem logo ou sem ícone. Use Ver imagens para gerar antes de liberar.'
          : 'Não foi possível salvar. Verifique a conexão e tente de novo.'
      )
      return false
    }
    setLista((l) => l.map((p) => (p.id === id ? (data as unknown as Prospect) : p)))
    return true
  }

  function mudarFase(p: Prospect, status: Fase) {
    const m: Partial<Prospect> = { status }
    if (ENCERRADAS.includes(status)) m.next_action_at = null
    else if (status === 'mensagem_enviada' && !p.next_action_at) m.next_action_at = somarDias(hoje, 2)
    if (status !== 'perdido') m.lost_reason = null
    return salvar(p.id, m)
  }

  // Celular: os grupos na ordem do fluxo, como as colunas do computador; Fichas em preparo some quando a rotina acabar a fila
  const itens: { id: Filtro; label: string; n: number }[] = [
    { id: 'preparo', label: 'Fichas em preparo', n: porGrupo.preparo },
    { id: 'suavez', label: 'Sua vez', n: porGrupo.suavez },
    { id: 'robo', label: 'Com o robô', n: porGrupo.robo },
    { id: 'abriram', label: 'Abriram a demo', n: nAbriram },
    { id: 'encerrados', label: 'Encerrados', n: porGrupo.encerrados },
    { id: 'todos', label: 'Todos', n: ativos.length },
  ].filter((i) => i.id !== 'preparo' || i.n > 0 || grupo === 'preparo') as { id: Filtro; label: string; n: number }[]
  const subs: { id: Sub; label: string; n: number }[] =
    grupo === 'suavez'
      ? ([
          { id: 'sem_whatsapp', label: 'Sem WhatsApp', n: nSemWhatsApp },
          { id: 'ver_depois', label: 'Ver depois', n: nVerDepois },
        ] as { id: Sub; label: string; n: number }[]).filter((s) => s.n > 0 || sub === s.id)
      : [
          { id: 'cliente', label: 'Cliente', n: contagem.cliente },
          { id: 'perdido', label: 'Perdido', n: contagem.perdido },
          { id: 'excluidos', label: 'Excluídos', n: excluidos },
        ]
  const temSubs = grupo === 'encerrados' || (grupo === 'suavez' && subs.length > 0)
  const destaque = (id: Filtro, n: number) => id === 'suavez' && n > 0

  function escolher(id: Filtro) {
    setGrupo(id)
    setSub('')
  }

  const campos = (
    <div className="flex flex-wrap gap-2">
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar pelo nome ou telefone"
        className="min-w-0 flex-1 basis-48 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-stone-400"
      />
      <select value={ramo} onChange={(e) => setRamo(e.target.value)} className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm">
        <option value="">Todos os ramos</option>
        {Object.entries(RAMOS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => setVisitasAberto(true)}
        className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium"
      >
        Visitas ao meunegocio.vip
      </button>
      {/* Computador: mostrar ou esconder colunas do kanban */}
      {computador &&
        OPCIONAIS.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm">
            <input
              type="checkbox"
              checked={!ocultas.includes(c.id)}
              onChange={(e) => mostrarColuna(c.id, e.target.checked)}
              className="h-4 w-4 accent-stone-900"
            />
            {c.label}
          </label>
        ))}
    </div>
  )

  const subFiltros = (
    <div className="flex flex-wrap gap-2">
      {subs.map((s) => {
        const ativo = sub === s.id
        return (
          <button
            key={s.id}
            onClick={() => setSub(ativo ? '' : s.id)}
            aria-pressed={ativo}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${ativo ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-600'}`}
          >
            {s.label} <span className="tabular-nums opacity-70">{s.n}</span>
          </button>
        )
      })}
    </div>
  )

  // Computador: kanban com uma coluna por grupo e subgrupo (Todos recolhida à esquerda); sem arrastar
  const colunasDoQuadro = (
    [
      { id: 'preparo', label: 'Fichas em preparo', dica: 'A rotina monta 50 por dia, às 14h' },
      { id: 'suavez', label: 'Sua vez', dica: 'Esperando uma ação sua' },
      { id: 'sem_whatsapp', label: 'Sem WhatsApp' },
      { id: 'ver_depois', label: 'Ver depois' },
      { id: 'robo', label: 'Com o robô', dica: 'O robô está conversando' },
      { id: 'abriram', label: 'Abriram a demo' },
      { id: 'encerrados', label: 'Encerrados', dica: 'Cliente e perdido' },
      { id: 'cliente', label: 'Cliente' },
      { id: 'perdido', label: 'Perdido' },
      { id: 'excluidos', label: 'Excluídos' },
    ] as { id: Coluna; label: string; dica?: string }[]
  ).filter((c) => (c.id !== 'preparo' || porGrupo.preparo > 0) && !ocultas.includes(c.id))

  const cartoes = (ps: Prospect[]) =>
    ps.map((p) => (
      <Cartao
        key={p.id}
        p={p}
        hoje={hoje}
        salvar={salvar}
        mudarFase={mudarFase}
        recarregar={recarregar}
        onErro={setErro}
        visitas={visitasDe(p)}
      />
    ))

  const colunaDoQuadro = (c: { id: Coluna; label: string; dica?: string }, recolher?: () => void) => {
    const ps = porColuna[c.id]
    const titulo = (
      <>
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-stone-900">{c.label}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${destaque(c.id as Filtro, ps.length) ? 'bg-orange-100 text-orange-800' : 'text-stone-500'}`}
          >
            {ps.length}
          </span>
        </span>
        {c.dica && (
          <span className="mt-0.5 block text-xs text-stone-500">
            {c.dica}
            {c.id === 'robo' && (
              <span title="Com o robô e sem conversa iniciada: esperando a 1ª mensagem">
                {' · '}
                <span className="font-semibold tabular-nums text-stone-700">{ps.filter(naFilaDoRobo).length}</span> na fila
              </span>
            )}
          </span>
        )}
      </>
    )
    return (
      <section key={c.id} aria-label={c.label} className="flex h-full w-[500px] shrink-0 flex-col rounded-2xl bg-stone-200/40">
        {recolher ? (
          <button onClick={recolher} aria-expanded="true" className="block w-full px-4 pt-3 pb-2 text-left">
            {titulo}
          </button>
        ) : (
          <div className="px-4 pt-3 pb-2">{titulo}</div>
        )}
        {ps.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-stone-500">Nenhum negócio neste filtro.</p>
        ) : (
          <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pb-2">{cartoes(ps)}</ul>
        )}
      </section>
    )
  }

  return (
    <main
      className="tema-plataforma min-h-dvh pb-16 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden lg:pb-0"
      style={{ backgroundColor: 'var(--pl-fundo, #f6f4f0)', color: 'var(--color-stone-900, #1c1917)' }}
    >
      <RegistroDeVisitas slug={null} />
      <header className="sticky top-0 z-20 shrink-0 border-b border-stone-200 bg-[color-mix(in_srgb,var(--pl-fundo,#f6f4f0)_95%,transparent)] backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 pt-3 lg:max-w-none">
          <div className="flex items-end justify-between gap-3">
            <MenuAdmin atual="prospeccao" />
            <p className="pb-2.5 text-xs text-stone-500 text-right">
              {contagem.cliente} {contagem.cliente === 1 ? 'cliente' : 'clientes'}
              {fechado > 0 && <> · {brl(fechado)} fechados</>}
            </p>
          </div>
          {/* Celular: os grupos numa linha, a busca embaixo */}
          <div className="lg:hidden pb-3">
            <div className="-mx-4 px-4 mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {itens.map((i) => {
                const ativo = grupo === i.id
                return (
                  <button
                    key={i.id}
                    onClick={() => escolher(i.id)}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${ativo ? 'border-stone-900 bg-stone-900 text-white' : destaque(i.id, i.n) ? 'border-orange-300 bg-orange-50 text-orange-800' : 'border-stone-200 bg-white text-stone-700'}`}
                  >
                    {i.label} <span className="tabular-nums opacity-70">{i.n}</span>
                  </button>
                )
              })}
            </div>
            {temSubs && <div className="mt-2">{subFiltros}</div>}
            <div className="mt-3">{campos}</div>
          </div>
          {/* Computador: a busca e os filtros valem para todas as colunas */}
          <div className="hidden lg:block pt-3 pb-3">{campos}</div>
        </div>
      </header>

      {erro && (
        <div className="mx-auto max-w-7xl px-4 pt-4 lg:max-w-none lg:shrink-0">
          <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">{erro}</p>
        </div>
      )}

      {/* Celular: a lista do grupo escolhido */}
      {!computador && (
        <div className="mx-auto max-w-7xl px-4 pt-4 lg:hidden">
          {visiveis.length === 0 ? (
            <p className="py-16 text-center text-sm text-stone-500">Nenhum negócio neste filtro.</p>
          ) : (
            <ul className="grid gap-3 items-start">{cartoes(visiveis)}</ul>
          )}
          <p className="mt-6 text-center text-xs text-stone-400">
            {visiveis.length} de {grupo === 'encerrados' && sub === 'excluidos' ? excluidos : ativos.length} negócios
          </p>
        </div>
      )}

      {/* Computador: kanban; rola de lado quando as colunas não cabem, e cada coluna rola os próprios cartões */}
      {computador && (
        <div className="hidden min-h-0 flex-1 gap-3 overflow-x-auto px-4 py-4 lg:flex" aria-label="Grupos da prospecção">
          {todosAberto ? (
            colunaDoQuadro({ id: 'todos', label: 'Todos', dica: 'Todos os negócios, menos os excluídos' }, () => setTodosAberto(false))
          ) : (
            <button
              onClick={() => setTodosAberto(true)}
              aria-expanded="false"
              className="flex h-full w-11 shrink-0 flex-col items-center gap-2 rounded-2xl bg-stone-200/40 py-3"
            >
              <span className="text-xs font-semibold tabular-nums text-stone-500">{porColuna.todos.length}</span>
              <span className="text-sm font-semibold text-stone-900 [writing-mode:vertical-rl] rotate-180">Todos</span>
            </button>
          )}
          {colunasDoQuadro.map((c) => colunaDoQuadro(c))}
        </div>
      )}

      {visitasAberto && <ResumoPlataforma visitas={plataforma} fechar={() => setVisitasAberto(false)} />}
    </main>
  )
}

function Cartao({
  p,
  hoje,
  salvar,
  mudarFase,
  recarregar,
  onErro,
  visitas,
}: {
  p: Prospect
  hoje: string
  salvar: (id: string, m: Partial<Prospect>) => Promise<boolean>
  mudarFase: (p: Prospect, s: Fase) => Promise<boolean>
  recarregar: (id: string) => Promise<void>
  onErro: (m: string | null) => void
  visitas: VisitasNegocio | null
}) {
  const supabase = useMemo(() => createClient(), [])
  const [aberto, setAberto] = useState(false)
  const [gerando, setGerando] = useState<'fila' | 'demo' | TipoImagem | null>(null)
  // Modal "Ver imagens" e qual geração dele está na fila ou rodando (continua com o modal fechado)
  const [vendoImagens, setVendoImagens] = useState(false)
  const [emCurso, setEmCurso] = useState<TipoImagem | null>(null)
  const etapa = etapaDemo(p)
  const [eventos, setEventos] = useState<Evento[] | null>(null)
  const [ficha, setFicha] = useState<Ficha | null>(null)
  const [notas, setNotas] = useState(p.notes ?? '')
  const [salvouNotas, setSalvouNotas] = useState(false)
  const [perguntarEnvio, setPerguntarEnvio] = useState(false)
  // Cliente com demo: o modal dá o acesso da dona e tira o site da demonstração
  const [virando, setVirando] = useState(false)

  const fase = FASE[p.status]
  const tel = telefone(numeroDoCartao(p))
  const semWa = semWhatsApp(p)
  const faltamImagens = semImagens(p)
  const imagensAndando = imagensEmAndamento(p)
  const falhaImagens = faltamImagens ? falhaDasImagens(p) : null
  // Gerar demo pedido: na fila do servidor, ou a demo sendo criada agora; falha antes de a demo existir
  const naFilaDeDemos = demoNaFila(p)
  const criandoDemo = !p.business && imagensAndando
  const falhaDemo = !p.business ? falhaDasImagens(p) : null

  // Demo na fila ou imagens sendo geradas no servidor (por esta aba ou outra): o cartão se atualiza sozinho até terminar
  useEffect(() => {
    if (!(imagensAndando || naFilaDeDemos) || gerando) return
    const t = setInterval(() => recarregar(p.id), 5000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagensAndando, naFilaDeDemos, gerando, p.id])

  // Detalhes em modal: fecha com Esc
  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aberto])
  const plano = planoDoProspect(p)
  const retorno = p.next_action_at && !ENCERRADAS.includes(p.status) ? quandoRetorno(p.next_action_at, hoje) : null
  const contato = haQuanto(p.contacted_at)
  const demo = p.demo_slug ? `${SITE_URL}/${p.demo_slug}` : null

  async function carregarEventos() {
    const { data } = await supabase
      .from('prospect_events')
      .select('id, kind, from_status, to_status, created_at')
      .eq('prospect_id', p.id)
      .order('created_at', { ascending: false })
      .limit(20)
    setEventos((data ?? []) as Evento[])
  }

  async function carregarFicha() {
    const { data } = await supabase.from('prospects').select('demo_ficha').eq('id', p.id).single()
    setFicha(((data as { demo_ficha: Ficha | null } | null)?.demo_ficha ?? null))
  }

  function alternar() {
    const abrir = !aberto
    setAberto(abrir)
    if (abrir) {
      carregarEventos()
      carregarFicha()
    }
  }

  async function atualizar(m: Partial<Prospect>) {
    const ok = await salvar(p.id, m)
    if (ok && aberto) carregarEventos()
  }

  function mensagemDeErro(m: string) {
    if (m === 'sem_chave') return 'Falta a chave da OpenAI no Supabase.'
    if (m.includes('endereco_em_uso')) return 'Já existe um site com o endereço desta ficha.'
    if (m.includes('ficha_incompleta')) return 'A ficha deste negócio ainda não foi conferida.'
    if (m.includes('sem_whatsapp')) return 'O robô conferiu e este negócio não tem WhatsApp.'
    if (m === 'interrompida') return 'A geração parou no meio.'
    return m
  }

  /** Gerar demo: só põe o cartão na fila do servidor (uma demo por vez); a página pode fechar ou recarregar. */
  async function criarDemo() {
    if (gerando) return
    onErro(null)
    setGerando('fila')
    try {
      const { error } = await supabase.rpc('admin_pedir_demo', { p_prospect: p.id })
      if (error) throw new Error(error.message)
      // Começa já, se a fila estiver livre (sem isso, a rotina de cada minuto começa)
      supabase.functions.invoke('fila-demos').catch(() => {})
    } catch (e) {
      onErro(`Não foi possível gerar a demo. ${mensagemDeErro((e as Error).message)}`)
    } finally {
      await recarregar(p.id)
      setGerando(null)
    }
  }

  /** Refazer logo (logos e depois ícones) ou Refazer ícones, do modal Ver imagens; devolve o erro, se houver. */
  async function refazerImagens(tipo: TipoImagem, instrucoes: string): Promise<string | null> {
    if (gerando || !p.business) return null
    setGerando('fila')
    setEmCurso(tipo)
    const id = p.business.id
    try {
      await naFila(() => {
        setGerando(tipo)
        return tipo === 'logo' ? refazerLogo(supabase, id, instrucoes) : refazerIcones(supabase, id, instrucoes)
      })
      return null
    } catch (e) {
      const m = (e as Error).message
      return tipo === 'icone' || m.startsWith('icone:')
        ? `Não foi possível refazer os ícones. ${mensagemDeErro(m.replace(/^icone:/, ''))}`
        : `Não foi possível refazer a logo. ${mensagemDeErro(m)}`
    } finally {
      setGerando(null)
      setEmCurso(null)
    }
  }

  return (
    <li className="rounded-2xl bg-white border border-stone-200 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold leading-snug" title={p.name}>{nomeCurto(p)}</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {RAMOS[p.category] ?? p.category}
              {p.rating != null && <> · ★ {p.rating.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} ({p.reviews ?? 0})</>}
              {p.website_kind === 'so_rede_social' ? ' · só rede social' : p.website_kind === 'sem_site' ? ' · sem site' : ''}
            </p>
            {(etapa || semWa || faltamImagens || imagensAndando) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  etapa && ETAPAS[etapa],
                  semWa && seloSemWhatsApp(p),
                  faltamImagens && SELO_SEM_IMAGENS,
                  imagensAndando && p.business && SELO_GERANDO_IMAGENS,
                ]
                  .filter((x) => !!x)
                  .map((x) => (
                    <span
                      key={x.label}
                      className="selo inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ '--selo-cor': x.cor, '--selo-fundo': x.fundo } as CSSProperties}
                    >
                      {x.label}
                    </span>
                  ))}
              </div>
            )}
            {falhaDemo && (
              <p className="mt-1.5 text-xs font-semibold" style={{ color: '#be123c' }}>
                Não foi possível gerar a demo. {mensagemDeErro(falhaDemo.replace(/^demo:/, ''))}
              </p>
            )}
            {falhaImagens && (
              <p className="mt-1.5 text-xs font-semibold" style={{ color: '#be123c' }}>
                As imagens não foram geradas: {mensagemDeErro(falhaImagens.replace(/^icone:/, ''))} Use Ver imagens → Refazer logo.
              </p>
            )}
          </div>
          <select
            aria-label="Fase"
            value={p.status}
            onChange={(e) => {
              const s = e.target.value as Fase
              if (s === 'cliente' && p.business?.status === 'demo') {
                setVirando(true)
                return
              }
              mudarFase(p, s).then((ok) => {
                if (ok && aberto) carregarEventos()
              })
              if (s === 'perdido') setAberto(true)
            }}
            className="selo shrink-0 rounded-full border-0 py-1.5 pl-3 pr-7 text-xs font-semibold appearance-none bg-no-repeat"
            style={{
              '--selo-cor': fase.cor,
              '--selo-fundo': fase.fundo,
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='${encodeURIComponent(fase.cor)}' stroke-width='1.5'/%3E%3C/svg%3E")`,
              backgroundPosition: 'right 10px center',
            } as CSSProperties}
          >
            {FASES.map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </select>
        </div>

        {visitas && (
          <p className="mt-2 text-xs" suppressHydrationWarning>
            <span
              className={
                p.contacted_at && visitas.ultima > p.contacted_at
                  ? 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800'
                  : 'text-stone-600'
              }
            >
              Abriu a demo {visitas.visitas}× · última {haQuanto(visitas.ultima)}
              {visitas.visitantes > 1 && <> · {visitas.visitantes} pessoas</>}
              {visitas.viu_como_funciona && <> · viu preços</>}
              {p.contacted_at && visitas.ultima > p.contacted_at && <> · depois do contato</>}
            </span>
          </p>
        )}

        {(retorno || contato || plano || p.lost_reason) && (
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs" suppressHydrationWarning>
            {retorno && (
              <span className={retorno.urgente ? 'font-semibold text-orange-700' : 'text-stone-600'}>Retorno: {retorno.texto}</span>
            )}
            {contato && <span className="text-stone-500" suppressHydrationWarning>Último contato: {contato}</span>}
            {plano && <span className="text-emerald-700">{plano.equipe} · {brl(plano.preco)}</span>}
            {p.status === 'perdido' && p.lost_reason && <span className="text-rose-700">Motivo: {p.lost_reason}</span>}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {etapa === 'sem_ficha' && !p.excluido_em && (
            <button
              onClick={() => atualizar({ ficha_pedida_em: new Date().toISOString() })}
              className="rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Pedir ficha
            </button>
          )}
          {etapa === 'pronto' && !p.excluido_em && !semWa && (
            <button
              onClick={criarDemo}
              disabled={!!gerando || esperandoConferencia(p) || naFilaDeDemos || criandoDemo}
              title={esperandoConferencia(p) ? 'Só telefone fixo: o robô confere se ele tem WhatsApp antes de gerar a demo' : undefined}
              className="rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {esperandoConferencia(p)
                ? 'Conferindo WhatsApp'
                : gerando === 'fila' || naFilaDeDemos
                ? 'Na fila'
                : criandoDemo
                ? 'Gerando…'
                : 'Gerar demo'}
            </button>
          )}
          {etapa === 'revisao' && !p.excluido_em && !semWa && (
            <button
              onClick={() => {
                if (window.confirm('O robô vai mandar a primeira mensagem para este negócio. Liberar?')) {
                  atualizar({ robo_pausado: false })
                }
              }}
              disabled={!!gerando || faltamImagens}
              className="rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              Liberar para o robô
            </button>
          )}
          {comRobo(p) && !p.excluido_em && (
            <button
              onClick={() => {
                const conversa = !!p.whatsapp_jid && p.whatsapp_jid !== 'sem_whatsapp'
                const aviso = conversa
                  ? 'O robô para de responder e de mandar lembretes nesta conversa; ela passa para você. Tirar do robô?'
                  : 'O robô não manda a primeira mensagem; o negócio volta para Aguardando revisão. Tirar do robô?'
                if (window.confirm(aviso)) atualizar({ robo_pausado: true })
              }}
              disabled={!!gerando}
              className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              Tirar do robô
            </button>
          )}
          {p.business && (
            <button
              onClick={() => setVendoImagens(true)}
              className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold"
            >
              {emCurso ? (gerando === 'fila' ? 'Na fila' : 'Gerando…') : 'Ver imagens'}
            </button>
          )}
          {etapa === 'com_voce' && !p.excluido_em && (
            <button
              onClick={() => {
                if (window.confirm('O robô volta a responder e a mandar os lembretes nesta conversa. Devolver?')) {
                  atualizar({ robo_pausado: false })
                }
              }}
              disabled={!!gerando}
              className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              Devolver ao robô
            </button>
          )}
          {grupoDoProspect(p) === 'suavez' && !semWa && !gerando && !naFilaDeDemos && !criandoDemo && (
            <button
              onClick={() => atualizar({ ver_depois_em: p.ver_depois_em ? null : new Date().toISOString() })}
              className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold"
            >
              {p.ver_depois_em ? 'Voltar para Sua vez' : 'Ver depois'}
            </button>
          )}
          {tel && (
            <Telefone
              tel={semWa ? { ...tel, celular: false } : tel}
              mensagem={mensagemInicial(p)}
              aoAbrirWhatsApp={() => (p.status === 'novo' || p.status === 'demo_criada') && setPerguntarEnvio(true)}
            />
          )}
          {demo && (
            <>
              <CopiarLinks texto={mensagemDeLinks(p, SITE_URL)!} />
              <a href={`${demo}?interno=1`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold">
                Demo
              </a>
              <a href={`${demo}/como-funciona?interno=1`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold">
                Como funciona
              </a>
            </>
          )}
          <a href={linkMaps(p)} target="_blank" rel="noopener noreferrer" className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold">
            Google
          </a>
          {p.excluido_em && (
            <button onClick={() => atualizar({ excluido_em: null })} className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold">
              Restaurar
            </button>
          )}
          <button onClick={alternar} className="ml-auto rounded-full px-2 py-1.5 text-xs font-semibold text-stone-500">
            Detalhes
          </button>
        </div>

        {vendoImagens && p.business && (
          <ImagensDaDemo
            businessId={p.business.id}
            gerando={gerando}
            emCurso={emCurso}
            refazer={refazerImagens}
            aoFechar={() => {
              setVendoImagens(false)
              recarregar(p.id)
            }}
          />
        )}
        {virando && (
          <VirarCliente
            p={p}
            aoFechar={() => setVirando(false)}
            aoConcluir={() => {
              recarregar(p.id)
              if (aberto) carregarEventos()
            }}
          />
        )}
        {perguntarEnvio && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2.5 text-sm text-indigo-900">
            <span className="mr-auto">Enviou a mensagem?</span>
            <button
              onClick={() => {
                setPerguntarEnvio(false)
                mudarFase(p, 'mensagem_enviada')
              }}
              className="rounded-full bg-indigo-700 px-3 py-1 text-xs font-semibold text-white"
            >
              Sim, marcar como enviada
            </button>
            <button onClick={() => setPerguntarEnvio(false)} className="rounded-full px-2 py-1 text-xs font-semibold text-indigo-700">
              Não
            </button>
          </div>
        )}
      </div>

      {aberto && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`detalhes-${p.id}`}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <div className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 id={`detalhes-${p.id}`} className="text-lg font-semibold leading-snug" title={p.name}>{nomeCurto(p)}</h2>
              <button type="button" onClick={() => setAberto(false)} className="rounded-full px-3 py-1 text-sm font-semibold text-stone-500">
                Fechar
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-4 text-sm">
              {!ENCERRADAS.includes(p.status) && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Próximo retorno</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={p.next_action_at ?? ''}
                      onChange={(e) => atualizar({ next_action_at: e.target.value || null })}
                      className="rounded-lg border border-stone-200 px-2 py-1.5"
                    />
                    {[
                      ['+1 dia', 1],
                      ['+3 dias', 3],
                      ['+1 semana', 7],
                    ].map(([l, n]) => (
                      <button
                        key={l}
                        onClick={() => atualizar({ next_action_at: somarDias(hoje, n as number) })}
                        className="rounded-full border border-stone-200 px-3 py-1 text-xs font-medium"
                      >
                        {l}
                      </button>
                    ))}
                    {p.next_action_at && (
                      <button onClick={() => atualizar({ next_action_at: null })} className="px-2 py-1 text-xs text-stone-500">
                        Limpar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {p.status === 'perdido' && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Motivo da perda</p>
                  <div className="flex flex-wrap gap-2">
                    {MOTIVOS_PERDA.map((m) => (
                      <button
                        key={m}
                        onClick={() => atualizar({ lost_reason: m })}
                        className="rounded-full border px-3 py-1 text-xs font-medium"
                        style={p.lost_reason === m ? { backgroundColor: '#9f1239', borderColor: '#9f1239', color: '#fff' } : { borderColor: 'var(--color-stone-200, #e7e5e4)' }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Plano</p>
                <select
                  value={p.plan_staff ?? ''}
                  onChange={(e) => atualizar({ plan_staff: e.target.value ? Number(e.target.value) : null })}
                  className="w-full rounded-lg border border-stone-200 px-2 py-2"
                >
                  <option value="">Não definido</option>
                  {PLANOS.map((pl) => (
                    <option key={pl.limite} value={pl.limite}>{pl.equipe} · {brl(pl.preco)}/ano</option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Anotações {salvouNotas && <span className="normal-case tracking-normal font-normal text-emerald-700">· salvo</span>}
                </p>
                <textarea
                  value={notas}
                  onChange={(e) => {
                    setNotas(e.target.value)
                    setSalvouNotas(false)
                  }}
                  onBlur={async () => {
                    if (notas === (p.notes ?? '')) return
                    if (await salvar(p.id, { notes: notas || null })) setSalvouNotas(true)
                  }}
                  rows={3}
                  placeholder="Ex.: falei com a dona, pediu para chamar sexta à tarde"
                  className="w-full rounded-lg border border-stone-200 px-3 py-2"
                />
              </div>

              <button
                onClick={() => atualizar({ contacted_at: new Date().toISOString() })}
                className="self-start rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold"
              >
                Registrar contato agora
              </button>

              <div className="text-xs text-stone-500 flex flex-col gap-1">
                {p.phone && <span>Telefone: {p.phone}</span>}
                {p.address && <span>{p.address}</span>}
              </div>

              {ficha && <FichaDaDemo ficha={ficha} />}

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Histórico</p>
                {eventos === null ? (
                  <p className="text-xs text-stone-400">Carregando…</p>
                ) : eventos.length === 0 ? (
                  <p className="text-xs text-stone-400">Nenhuma movimentação ainda.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {eventos.map((e) => (
                      <li key={e.id} className="flex gap-2 text-xs">
                        <span className="w-24 shrink-0 tabular-nums text-stone-400">
                          {new Date(e.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}
                        </span>
                        <span className="text-stone-700">
                          {e.kind === 'contato'
                            ? 'Contato registrado'
                            : `${e.from_status ? FASE[e.from_status]?.label : '—'} → ${e.to_status ? FASE[e.to_status]?.label : '—'}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {!p.excluido_em && (
                <button
                  onClick={() => {
                    if (window.confirm('Tirar este negócio da prospecção? Você encontra ele depois em Excluídos.')) {
                      atualizar({ excluido_em: new Date().toISOString() })
                    }
                  }}
                  className="self-start rounded-full border border-rose-200 px-3.5 py-1.5 text-xs font-semibold text-rose-700"
                >
                  Excluir
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

/**
 * Número do negócio no cartão: tocar no número copia; o ícone ao lado abre o WhatsApp com a mensagem pronta
 * (celular) ou liga (fixo).
 */
/** Copia a saudação e os links da demo (painel, site, como funciona) para colar no WhatsApp */
function CopiarLinks({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {}
  }

  return (
    <button onClick={copiar} className="rounded-full border border-stone-300 px-3.5 py-1.5 text-xs font-semibold">
      {copiado ? 'Copiado' : 'Copiar links'}
    </button>
  )
}

function Telefone({
  tel,
  mensagem,
  aoAbrirWhatsApp,
}: {
  tel: NonNullable<ReturnType<typeof telefone>>
  mensagem: string
  aoAbrirWhatsApp: () => void
}) {
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(tel.formatado)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {}
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border text-xs font-semibold ${tel.celular ? 'border-[#1f8f4e]' : 'border-stone-300'}`}
    >
      <button onClick={copiar} className="min-w-[7.5rem] py-1.5 pl-3.5 pr-2 tabular-nums">
        {copiado ? 'Copiado' : tel.formatado}
      </button>
      {tel.celular ? (
        <a
          href={`https://wa.me/${tel.e164}?text=${encodeURIComponent(mensagem)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={aoAbrirWhatsApp}
          aria-label="Abrir no WhatsApp"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#1f8f4e] text-[#fff]"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        </a>
      ) : (
        <a
          href={`tel:+${tel.e164}`}
          aria-label="Ligar"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-stone-100 text-stone-700"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
        </a>
      )}
    </span>
  )
}

function contar(itens: (string | null)[], vazio: string) {
  const m = new Map<string, number>()
  itens.forEach((i) => m.set(i ?? vazio, (m.get(i ?? vazio) ?? 0) + 1))
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
}

const ROTULO_PAGINA: Record<string, string> = { '/': 'Página inicial', '/quem-faz': 'Quem faz' }

function rotuloOrigem(o: string) {
  return o.startsWith('ref:') ? `Selo no site de ${o.slice(4)}` : o
}

/** Visitas às páginas da plataforma nos últimos 30 dias (modal do botão na linha da busca). */
function ResumoPlataforma({ visitas, fechar }: { visitas: VisitaPlataforma[]; fechar: () => void }) {
  const [agora] = useState(() => Date.now())
  const semana = visitas.filter((v) => Date.parse(v.created_at) > agora - 7 * 86_400_000)
  const pessoas = (l: VisitaPlataforma[]) => new Set(l.map((v) => v.visitor)).size
  const origens = contar(visitas.map((v) => (v.origin ? rotuloOrigem(v.origin) : null)), 'Direto (link, favorito ou digitado)')
  const paginas = contar(visitas.map((v) => ROTULO_PAGINA[v.path] ?? v.path), '')

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [fechar])

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="visitas-plataforma">
      <div className="absolute inset-0 bg-black/50" onClick={fechar} />
      <div className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 text-sm shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="visitas-plataforma" className="text-lg font-semibold leading-snug">Visitas ao meunegocio.vip</h2>
          <button type="button" onClick={fechar} className="rounded-full px-3 py-1 text-sm font-semibold text-stone-500">
            Fechar
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-xs text-stone-500">Últimos 7 dias</p>
            <p className="text-lg font-semibold tabular-nums">{semana.length} <span className="text-xs font-normal text-stone-500">visitas · {pessoas(semana)} pessoas</span></p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3">
            <p className="text-xs text-stone-500">Últimos 30 dias</p>
            <p className="text-lg font-semibold tabular-nums">{visitas.length} <span className="text-xs font-normal text-stone-500">visitas · {pessoas(visitas)} pessoas</span></p>
          </div>
        </div>
        {visitas.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Lista titulo="De onde vieram" itens={origens} />
            <Lista titulo="Páginas" itens={paginas} />
          </div>
        )}
        <p className="mt-4 text-xs text-stone-500">
          Este aparelho não entra na contagem, nem os acessos feitos com você logado. Abra esta página uma vez em cada celular ou
          computador que você usa.
        </p>
      </div>
    </div>
  )
}

function Lista({ titulo, itens }: { titulo: string; itens: [string, number][] }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-stone-500">{titulo}</p>
      <ul className="space-y-1">
        {itens.map(([k, n]) => (
          <li key={k} className="flex justify-between gap-3">
            <span className="truncate">{k}</span>
            <span className="tabular-nums text-stone-500">{n}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
