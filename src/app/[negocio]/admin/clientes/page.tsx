'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { useMeuPapel } from '@/components/admin/ausencia'
import { formatPrice } from '@/lib/slots'
import type { ClienteResumo, HistoricoCliente, SituacaoCliente } from '@/lib/types'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'

type Filtro = 'todos' | SituacaoCliente | 'faltosos'
type Ordem = 'recentes' | 'visitas' | 'gasto' | 'nome'

const POR_PAGINA = 60

const SITUACOES: Record<SituacaoCliente, { rotulo: string; cor: string; texto: string }> = {
  frequente: { rotulo: 'Frequente', cor: '#16a34a', texto: 'Está vindo no ritmo de sempre.' },
  novo: { rotulo: 'Novo', cor: '#2563eb', texto: 'Ainda não veio ou veio uma vez só.' },
  atrasado: { rotulo: 'Atrasado', cor: '#d97706', texto: 'Já passou do tempo em que costuma voltar e não tem horário marcado.' },
  sumiu: { rotulo: 'Sumiu', cor: '#dc2626', texto: 'Faz bem mais tempo que o normal que não vem e não tem horário marcado.' },
}

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'sumiu', rotulo: 'Sumiram' },
  { id: 'atrasado', rotulo: 'Atrasados' },
  { id: 'novo', rotulo: 'Novos' },
  { id: 'frequente', rotulo: 'Frequentes' },
  { id: 'faltosos', rotulo: 'Faltosos' },
]

const campo = 'w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]'
const estiloCampo = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

/** Sem acento e em minúsculas, para a busca */
const simples = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function dataCurta(d: string | null): string {
  if (!d) return '—'
  const [y, m, dia] = d.slice(0, 10).split('-')
  return `${dia}/${m}/${y.slice(2)}`
}

function haQuanto(dias: number | null): string {
  if (dias === null) return ''
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 60) return `há ${dias} dias`
  const meses = Math.round(dias / 30)
  return `há ${meses} meses`
}

function proximoTexto(p: string | null): string {
  if (!p) return ''
  return `${dataCurta(p)} às ${p.slice(11, 16)}`
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] || nome

function linkWhatsApp(c: ClienteResumo, negocio: string, site: string): string {
  const fone = c.fone.length <= 11 ? `55${c.fone}` : c.fone
  const oi = `Oi ${primeiroNome(c.nome)}, tudo bem? Aqui é da ${negocio}.`
  const texto = c.situacao === 'sumiu' || c.situacao === 'atrasado'
    ? `${oi} Faz um tempinho que você não aparece por aqui! Quer que eu reserve um horário pra você? Se preferir, dá pra agendar direto pelo site: ${site}`
    : oi
  return `https://wa.me/${fone}?text=${encodeURIComponent(texto)}`
}

export default function ClientesPage() {
  const business = useBusiness()
  const papel = useMeuPapel(business.id)

  const [clientes, setClientes] = useState<ClienteResumo[] | null>(null)
  const [erro, setErro] = useState(false)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [ordem, setOrdem] = useState<Ordem>('recentes')
  const [limite, setLimite] = useState(POR_PAGINA)
  const [aberto, setAberto] = useState<ClienteResumo | null>(null)

  useEffect(() => {
    let vivo = true
    createClient()
      .rpc('clientes_do_negocio', { p_business: business.id })
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setErro(true)
        else setClientes((data || []) as ClienteResumo[])
      })
    return () => { vivo = false }
  }, [business.id])

  const contagem = useMemo(() => {
    const c: Record<Filtro, number> = { todos: 0, novo: 0, frequente: 0, atrasado: 0, sumiu: 0, faltosos: 0 }
    for (const x of clientes || []) {
      c.todos++
      c[x.situacao]++
      if (x.faltas >= 2) c.faltosos++
    }
    return c
  }, [clientes])

  const lista = useMemo(() => {
    const termo = simples(busca.trim())
    const digitos = busca.replace(/\D/g, '')
    const filtrados = (clientes || []).filter((c) => {
      if (filtro === 'faltosos' ? c.faltas < 2 : filtro !== 'todos' && c.situacao !== filtro) return false
      if (!termo) return true
      return simples(c.nome).includes(termo) || (digitos.length >= 3 && c.fone.includes(digitos))
    })
    const porData = (a: string | null) => a ?? '9999'
    return filtrados.sort((a, b) => {
      if (ordem === 'visitas') return b.atendimentos - a.atendimentos || porData(b.ultima_visita).localeCompare(porData(a.ultima_visita))
      if (ordem === 'gasto') return b.gasto - a.gasto
      if (ordem === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR')
      return porData(b.ultima_visita).localeCompare(porData(a.ultima_visita))
    })
  }, [clientes, busca, filtro, ordem])

  const veTodos = papel.acesso === 'gerenciar_equipe'

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Clientes
        </h1>
        <AtalhoAjuda tela="/admin/clientes" />
      </div>
      <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
        {papel.carregando ? ' ' : veTodos
          ? 'Montada a partir da agenda: cada telefone é um cliente.'
          : 'Clientes que você atendeu, montada a partir da sua agenda.'}
      </p>

      <input
        type="search"
        value={busca}
        onChange={(e) => { setBusca(e.target.value); setLimite(POR_PAGINA) }}
        placeholder="Buscar por nome ou telefone"
        className={campo}
        style={estiloCampo}
      />

      <div className="flex gap-2 overflow-x-auto py-3 -mx-4 px-4" style={{ scrollbarWidth: 'none' }}>
        {FILTROS.map((f) => {
          const ativo = filtro === f.id
          return (
            <button
              key={f.id}
              onClick={() => { setFiltro(f.id); setLimite(POR_PAGINA) }}
              className="shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold min-h-[36px]"
              style={{
                backgroundColor: ativo ? 'var(--color-primary)' : 'var(--color-surface)',
                color: ativo ? 'var(--color-on-primary)' : 'var(--color-text)',
                border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              {f.rotulo}
              {clientes && <span className="ml-1.5 opacity-70">{contagem[f.id]}</span>}
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-xs" style={{ color: 'var(--color-gray)' }}>
          {clientes ? `${lista.length} ${lista.length === 1 ? 'cliente' : 'clientes'}` : ''}
          {filtro !== 'todos' && filtro !== 'faltosos' && clientes ? ` · ${SITUACOES[filtro].texto}` : ''}
          {filtro === 'faltosos' && clientes ? ' · Faltaram 2 vezes ou mais.' : ''}
        </p>
        <select
          value={ordem}
          onChange={(e) => setOrdem(e.target.value as Ordem)}
          className="rounded-lg px-2 py-1.5 text-xs outline-none shrink-0"
          style={estiloCampo}
          aria-label="Ordenar"
        >
          <option value="recentes">Última visita</option>
          <option value="visitas">Mais visitas</option>
          <option value="gasto">Mais gastou</option>
          <option value="nome">Nome</option>
        </select>
      </div>

      {erro ? (
        <Aviso texto="Não foi possível carregar os clientes. Tente recarregar a página." />
      ) : !clientes ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : clientes.length === 0 ? (
        <Aviso texto="Ainda não há clientes. Eles aparecem aqui assim que houver agendamentos com telefone." />
      ) : lista.length === 0 ? (
        <Aviso texto="Nenhum cliente encontrado." />
      ) : (
        <div className="flex flex-col gap-2">
          {lista.slice(0, limite).map((c) => (
            <button
              key={c.fone}
              onClick={() => setAberto(c)}
              className="rounded-xl px-4 py-3 text-left w-full"
              style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold truncate" style={{ color: 'var(--color-text)' }}>{c.nome}</p>
                <Selo situacao={c.situacao} />
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--color-gray)' }}>
                {c.atendimentos === 0
                  ? 'Ainda não veio'
                  : `${c.atendimentos} ${c.atendimentos === 1 ? 'visita' : 'visitas'} · última ${haQuanto(c.dias_sem_vir)}`}
                {c.proximo && <> · <span style={{ color: 'var(--color-accent)' }}>volta {proximoTexto(c.proximo)}</span></>}
                {c.faltas > 0 && <> · <span style={{ color: 'var(--color-error)' }}>{c.faltas} {c.faltas === 1 ? 'falta' : 'faltas'}</span></>}
              </p>
            </button>
          ))}
          {lista.length > limite && (
            <button
              onClick={() => setLimite((l) => l + POR_PAGINA)}
              className="rounded-xl py-3 text-sm font-semibold mt-1"
              style={{ color: 'var(--color-accent)', border: '1px solid var(--color-border)' }}
            >
              Mostrar mais ({lista.length - limite})
            </button>
          )}
        </div>
      )}

      {aberto && (
        <ClienteModal
          cliente={aberto}
          businessId={business.id}
          negocio={business.name}
          rotuloProfissional={business.staff_label || 'Profissional'}
          onClose={() => setAberto(null)}
        />
      )}
    </div>
  )
}

function Aviso({ texto }: { texto: string }) {
  return (
    <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
      {texto}
    </div>
  )
}

function Selo({ situacao }: { situacao: SituacaoCliente }) {
  const s = SITUACOES[situacao]
  return (
    <span
      className="shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded"
      style={{ backgroundColor: `color-mix(in srgb, ${s.cor} 16%, transparent)`, color: s.cor }}
    >
      {s.rotulo}
    </span>
  )
}

function ClienteModal({
  cliente: c,
  businessId,
  negocio,
  rotuloProfissional,
  onClose,
}: {
  cliente: ClienteResumo
  businessId: string
  negocio: string
  rotuloProfissional: string
  onClose: () => void
}) {
  const tenantHref = useTenantHref()
  const [historico, setHistorico] = useState<HistoricoCliente | null>(null)
  const [obs, setObs] = useState('')
  const [obsSalva, setObsSalva] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [msgObs, setMsgObs] = useState('')

  useEffect(() => {
    let vivo = true
    createClient()
      .rpc('historico_cliente', { p_business: businessId, p_fone: c.fone })
      .then(({ data }) => {
        if (!vivo) return
        const h = (data || { observacao: null, agendamentos: [] }) as HistoricoCliente
        setHistorico(h)
        setObs(h.observacao || '')
        setObsSalva(h.observacao || '')
      })
    return () => { vivo = false }
  }, [businessId, c.fone])

  async function salvarObs() {
    setSalvando(true)
    setMsgObs('')
    const { error } = await createClient().rpc('salvar_observacao_cliente', { p_business: businessId, p_fone: c.fone, p_texto: obs })
    setSalvando(false)
    if (error) { setMsgObs('Não foi possível salvar.'); return }
    setObsSalva(obs.trim())
    setObs(obs.trim())
    setMsgObs('Salvo.')
  }

  const site = typeof window !== 'undefined' ? `${window.location.origin}${tenantHref('/')}` : ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={c.nome}
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-1" style={{ color: 'var(--color-gray)' }} aria-label="Fechar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>

        <div className="pr-8">
          <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text)' }}>{c.nome}</h2>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-sm" style={{ color: 'var(--color-gray)' }}>{c.telefone}</span>
            <Selo situacao={c.situacao} />
          </div>
        </div>

        <a
          href={linkWhatsApp(c, negocio, site)}
          target="_blank"
          rel="noopener"
          className="mt-4 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold min-h-[48px]"
          style={{ backgroundColor: '#25D366', color: '#fff' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2s.2-1.1.1-1.2-.2-.1-.4-.2z"/>
          </svg>
          {c.situacao === 'sumiu' || c.situacao === 'atrasado' ? 'Chamar de volta no WhatsApp' : 'Conversar no WhatsApp'}
        </a>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <Numero rotulo="Visitas" valor={String(c.atendimentos)} />
          <Numero rotulo="Gastou" valor={formatPrice(Number(c.gasto))} destaque />
          <Numero rotulo="Costuma voltar" valor={c.intervalo ? `a cada ${c.intervalo} dias` : '—'} />
          <Numero rotulo="Última visita" valor={c.ultima_visita ? `${dataCurta(c.ultima_visita)} · ${haQuanto(c.dias_sem_vir)}` : '—'} />
          <Numero rotulo="Próximo horário" valor={c.proximo ? proximoTexto(c.proximo) : 'nenhum'} />
          <Numero rotulo="Cliente desde" valor={dataCurta(c.primeira_visita)} />
          <Numero rotulo="Faltas" valor={String(c.faltas)} alerta={c.faltas >= 2} />
          <Numero rotulo="Cancelamentos" valor={String(c.cancelamentos)} />
        </div>
        {(c.profissional || c.servico) && (
          <p className="text-xs mt-3" style={{ color: 'var(--color-gray)' }}>
            {c.servico && <>Costuma fazer <strong style={{ color: 'var(--color-text)' }}>{c.servico}</strong></>}
            {c.servico && c.profissional && ' com '}
            {!c.servico && c.profissional && `${rotuloProfissional}: `}
            {c.profissional && <strong style={{ color: 'var(--color-text)' }}>{c.profissional}</strong>}.
          </p>
        )}

        <div className="mt-5">
          <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--color-gray)' }} htmlFor="obs-cliente">
            Observação
          </label>
          <textarea
            id="obs-cliente"
            value={obs}
            onChange={(e) => { setObs(e.target.value); setMsgObs('') }}
            maxLength={2000}
            rows={3}
            disabled={!historico}
            placeholder="Preferências, alergias, como gosta do corte…"
            className="w-full rounded-xl px-4 py-3 text-sm outline-none resize-y"
            style={estiloCampo}
          />
          <div className="flex items-center justify-end gap-3 mt-1.5 min-h-[36px]">
            {msgObs && <span className="text-xs" style={{ color: msgObs === 'Salvo.' ? 'var(--color-gray)' : 'var(--color-error)' }}>{msgObs}</span>}
            {obs.trim() !== obsSalva && (
              <button
                onClick={salvarObs}
                disabled={salvando}
                className="rounded-lg px-4 py-2 text-xs font-semibold"
                style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)', opacity: salvando ? 0.6 : 1 }}
              >
                {salvando ? 'Salvando…' : 'Salvar'}
              </button>
            )}
          </div>
        </div>

        <h3 className="text-sm font-semibold mt-4 mb-2" style={{ color: 'var(--color-text)' }}>Histórico</h3>
        {!historico ? (
          <div className="flex justify-center py-6">
            <span className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" style={{ color: 'var(--color-gray)' }} />
          </div>
        ) : (
          <ul className="flex flex-col">
            {historico.agendamentos.map((a) => (
              <li key={a.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                <Link
                  href={tenantHref(`/admin/agenda?data=${a.date}&ag=${a.id}`)}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm" style={{ color: 'var(--color-text)', textDecoration: a.status === 'cancelled' ? 'line-through' : undefined }}>
                      {dataCurta(a.date)} {a.start_time.slice(0, 5)} · {a.servico || 'Serviço'}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--color-gray)' }}>
                      {a.profissional}{a.preco !== null && ` · ${formatPrice(Number(a.preco))}`}
                    </p>
                  </div>
                  <SituacaoAgendamento a={a} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function Numero({ rotulo, valor, destaque, alerta }: { rotulo: string; valor: string; destaque?: boolean; alerta?: boolean }) {
  return (
    <div className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'var(--color-surface-2)' }}>
      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--color-gray)' }}>{rotulo}</p>
      <p
        className="text-sm font-semibold mt-0.5"
        style={{ color: alerta ? 'var(--color-error)' : destaque ? 'var(--color-accent)' : 'var(--color-text)' }}
      >
        {valor}
      </p>
    </div>
  )
}

function SituacaoAgendamento({ a }: { a: HistoricoCliente['agendamentos'][number] }) {
  const [texto, cor] =
    a.status === 'cancelled'
      ? [a.cancelled_by === 'client' ? 'Cliente cancelou' : 'Cancelado', 'var(--color-gray)']
      : a.presenca === 'faltou'
        ? ['Faltou', 'var(--color-error)']
        : a.passado
          ? ['Atendido', '#16a34a']
          : ['Marcado', 'var(--color-accent)']
  return <span className="text-[11px] font-semibold shrink-0" style={{ color: cor }}>{texto}</span>
}
