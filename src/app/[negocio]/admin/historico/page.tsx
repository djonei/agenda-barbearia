'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, nowInSaoPaulo } from '@/lib/slots'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import {
  agruparHistorico, AREAS_HISTORICO, ehAreaHistorico, linhasDaMudanca, tituloDaMudanca,
  type AreaHistorico, type GrupoHistorico, type MudancaConfig,
} from '@/lib/historico'

type Periodo = '7' | '30' | '90' | 'outro'
const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: '7', rotulo: 'Últimos 7 dias' },
  { id: '30', rotulo: 'Últimos 30 dias' },
  { id: '90', rotulo: 'Últimos 90 dias' },
  { id: 'outro', rotulo: 'Escolher datas' },
]
const POR_PAGINA = 30

const card = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }
const campoStyle = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
const chipStyle = (ativo: boolean) => ({
  backgroundColor: ativo ? 'var(--color-primary)' : 'transparent',
  color: ativo ? 'var(--color-on-primary)' : 'var(--color-gray)',
  border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
})

function somarDias(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit',
})

/**
 * Histórico: quem mudou o quê nas configurações do painel (site, regras, serviços, equipe, horários, comissão, ausências).
 * O dono vê tudo; o profissional, só o que diz respeito a ele; a recepção não tem acesso (o banco confere).
 * Filtros: período, área, responsável e profissional (este vem do atalho na página do profissional em Equipe).
 */
export default function HistoricoPage() {
  const supabase = createClient()
  const business = useBusiness()
  const parametros = useSearchParams()
  const hoje = formatDate(nowInSaoPaulo())
  // ?area=site,regras (atalho do topo de Meu site abre as duas)
  const areasIniciais = (parametros.get('area') ?? '').split(',').filter(ehAreaHistorico)
  const [periodo, setPeriodo] = useState<Periodo>('30')
  const [de, setDe] = useState(() => somarDias(hoje, -29))
  const [ate, setAte] = useState(hoje)
  const [areas, setAreas] = useState<AreaHistorico[]>(areasIniciais) // vazio = todas
  const [quem, setQuem] = useState<string>('todos')
  const [profissional, setProfissional] = useState<string | null>(parametros.get('profissional'))
  const [nomeProfissional, setNomeProfissional] = useState<string | null>(null)
  const [lista, setLista] = useState<MudancaConfig[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [limite, setLimite] = useState(POR_PAGINA)

  const [inicio, fim] = periodo === 'outro'
    ? (de <= ate ? [de, ate] : [ate, de])
    : [somarDias(hoje, -(Number(periodo) - 1)), hoje]

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setCarregando(true)
      setErro(null)
      const { data, error } = await supabase.rpc('historico_config', { p_business: business.id, p_de: inicio, p_ate: fim })
      if (!vivo) return
      if (error) {
        setErro(error.message.includes('sem_permissao')
          ? 'O histórico fica disponível para o dono e para quem atende (cada profissional vê o que diz respeito a ele).'
          : error.message.includes('periodo_invalido') ? 'Escolha um período de até 1 ano.' : 'Não foi possível carregar o histórico.')
        setLista([])
      } else {
        setLista((data || []) as MudancaConfig[])
      }
      setCarregando(false)
    })()
    return () => { vivo = false }
  }, [business.id, inicio, fim]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nome do profissional do filtro (vem só com o id pelo endereço)
  useEffect(() => {
    if (!profissional) return
    supabase.from('barbers').select('name').eq('id', profissional).maybeSingle()
      .then(({ data }) => setNomeProfissional((data as { name: string } | null)?.name ?? 'Profissional'))
  }, [profissional]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setLimite(POR_PAGINA) }, [inicio, fim, areas, quem, profissional]) // eslint-disable-line react-hooks/set-state-in-effect

  const doProfissional = profissional ? lista.filter((m) => m.barber_id === profissional) : lista
  const pessoas = useMemo(() => [...new Set(doProfissional.map((m) => m.quem_nome))].sort(), [doProfissional])
  const porArea = useMemo(() => {
    const n = new Map<string, number>()
    for (const m of doProfissional) if (quem === 'todos' || m.quem_nome === quem) n.set(m.area, (n.get(m.area) ?? 0) + 1)
    return n
  }, [doProfissional, quem])
  const filtradas = doProfissional.filter((m) => (areas.length === 0 || areas.includes(m.area)) && (quem === 'todos' || m.quem_nome === quem))
  const grupos = agruparHistorico(filtradas)

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <div className="flex items-center gap-2 mb-2">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Histórico
        </h1>
        <AtalhoAjuda tela="/admin/historico" />
      </div>
      <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
        Quem mudou o quê nas configurações: site, regras, serviços, equipe, horários, comissão e ausências. Fica guardado por 2 anos.
      </p>

      {/* Filtros */}
      <div className="rounded-xl p-3 mb-4 flex flex-col gap-3" style={card}>
        <div className="flex flex-wrap gap-2">
          {PERIODOS.map((p) => (
            <button key={p.id} onClick={() => setPeriodo(p.id)} className="rounded-full px-3 py-1.5 text-xs font-medium" style={chipStyle(periodo === p.id)}>
              {p.rotulo}
            </button>
          ))}
        </div>
        {periodo === 'outro' && (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-gray)' }}>
            <input type="date" value={de} max={hoje} onChange={(e) => e.target.value && setDe(e.target.value)} className="rounded-lg px-2 py-1.5 outline-none" style={campoStyle} aria-label="De" />
            até
            <input type="date" value={ate} max={hoje} onChange={(e) => e.target.value && setAte(e.target.value)} className="rounded-lg px-2 py-1.5 outline-none" style={campoStyle} aria-label="Até" />
          </div>
        )}

        <div className="flex gap-2 overflow-x-auto -mx-3 px-3 pb-0.5">
          <button onClick={() => setAreas([])} className="rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap" style={chipStyle(areas.length === 0)}>
            Tudo
          </button>
          {AREAS_HISTORICO.filter((a) => porArea.has(a.id) || areas.includes(a.id)).map((a) => (
            <button key={a.id} onClick={() => setAreas([a.id])} className="rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap" style={chipStyle(areas.includes(a.id))}>
              {a.nome}<span style={{ opacity: 0.75 }}> · {porArea.get(a.id) ?? 0}</span>
            </button>
          ))}
        </div>

        {pessoas.length > 1 && (
          <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-gray)' }}>
            Quem fez
            <select value={quem} onChange={(e) => setQuem(e.target.value)} className="rounded-lg px-2 py-1.5 text-sm outline-none" style={campoStyle}>
              <option value="todos">Todos</option>
              {pessoas.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        )}

        {profissional && (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-gray)' }}>
            Só o que diz respeito a
            <button
              onClick={() => setProfissional(null)}
              className="rounded-full px-3 py-1 font-medium flex items-center gap-1.5"
              style={chipStyle(true)}
              aria-label="Tirar o filtro do profissional"
            >
              {nomeProfissional ?? '...'} <span aria-hidden>✕</span>
            </button>
          </div>
        )}
      </div>

      {carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : erro ? (
        <div className="rounded-xl p-6 text-center text-sm" style={{ ...card, color: 'var(--color-gray)' }}>{erro}</div>
      ) : grupos.length === 0 ? (
        <div className="rounded-xl p-6 text-center text-sm" style={{ ...card, color: 'var(--color-gray)' }}>
          {lista.length === 0 ? 'Nenhuma alteração neste período.' : 'Nenhuma alteração com esses filtros.'}
        </div>
      ) : (
        <>
          <p className="text-xs mb-2" style={{ color: 'var(--color-gray)' }}>
            {grupos.length} {grupos.length === 1 ? 'alteração' : 'alterações'}
          </p>
          <div className="flex flex-col gap-2">
            {grupos.slice(0, limite).map((g) => <CartaoGrupo key={g.chave} grupo={g} />)}
          </div>
          {grupos.length > limite && (
            <button
              onClick={() => setLimite((l) => l + POR_PAGINA)}
              className="w-full mt-3 rounded-xl py-2.5 text-sm font-medium"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Mostrar mais ({grupos.length - limite})
            </button>
          )}
        </>
      )}
    </div>
  )
}

function CartaoGrupo({ grupo }: { grupo: GrupoHistorico }) {
  const [aberto, setAberto] = useState(false)
  const varias = grupo.mudancas.length > 1
  const visiveis = aberto ? grupo.mudancas : grupo.mudancas.slice(0, 3)
  return (
    <div className="rounded-xl p-3" style={card}>
      <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>{grupo.titulo}</p>
      <p className="text-xs mt-0.5 flex flex-wrap items-center gap-x-1.5" style={{ color: 'var(--color-gray)' }}>
        <span style={{ color: 'var(--color-text)' }}>{grupo.quem_nome}</span>
        <span>· {dataHora(grupo.quando)}</span>
        {grupo.origem === 'assistente' && (
          <span
            className="text-[10px] px-2 py-0.5 rounded-full font-medium"
            style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 15%, transparent)', color: 'var(--color-accent)', border: '1px solid var(--color-primary)' }}
          >
            pelo assistente
          </span>
        )}
      </p>
      <div className="mt-2 flex flex-col gap-2">
        {visiveis.map((m) => (
          <div key={m.id} className="flex flex-col gap-0.5">
            {varias && <p className="text-xs font-medium" style={{ color: 'var(--color-text)' }}>{tituloDaMudanca(m)}</p>}
            {linhasDaMudanca(m).map((l, i) => (
              <p key={i} className="text-xs" style={{ color: 'var(--color-gray)' }}>
                {l.campo}:{' '}
                {l.antes !== undefined && l.depois !== undefined ? (
                  <>
                    <Valor texto={l.antes} cor={l.cor} riscado /> → <Valor texto={l.depois} cor={l.cor} />
                  </>
                ) : (
                  <Valor texto={(l.depois ?? l.antes) as string} cor={l.cor} riscado={l.depois === undefined} />
                )}
              </p>
            ))}
          </div>
        ))}
      </div>
      {grupo.mudancas.length > 3 && (
        <button onClick={() => setAberto((a) => !a)} className="mt-2 text-xs font-medium" style={{ color: 'var(--color-accent)' }}>
          {aberto ? 'Mostrar menos' : `Ver tudo (${grupo.mudancas.length})`}
        </button>
      )}
    </div>
  )
}

function Valor({ texto, cor, riscado }: { texto: string; cor?: boolean; riscado?: boolean }) {
  return (
    <span style={{ color: riscado ? 'var(--color-gray)' : 'var(--color-text)', textDecoration: riscado ? 'line-through' : undefined }}>
      {cor && /^#[0-9a-f]{3,8}$/i.test(texto) && (
        <span className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1" style={{ backgroundColor: texto, border: '1px solid var(--color-border)' }} />
      )}
      {texto}
    </span>
  )
}
