'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, formatPrice, nowInSaoPaulo } from '@/lib/slots'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'

interface Relatorio {
  de: string
  ate: string
  dono: boolean
  profissionais_visiveis: number
  total: {
    faturamento: number
    atendimentos: number
    faltas: number
    cancelamentos: number
    comissao: number
    clientes: number
    clientes_novos: number
    marcado_a_receber: number
    marcados: number
  }
  anterior: { de: string; ate: string; faturamento: number; atendimentos: number }
  por_profissional: { barber_id: string; nome: string; percentual: number; atendimentos: number; faturamento: number; faltas: number; comissao: number }[]
  por_servico: { nome: string; atendimentos: number; faturamento: number }[]
  por_dia: { dia: string; faturamento: number; atendimentos: number }[]
}

type Periodo = 'mes' | 'mes_passado' | '7' | '30' | 'outro'

const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: 'mes', rotulo: 'Este mês' },
  { id: 'mes_passado', rotulo: 'Mês passado' },
  { id: '7', rotulo: 'Últimos 7 dias' },
  { id: '30', rotulo: 'Últimos 30 dias' },
  { id: 'outro', rotulo: 'Escolher datas' },
]

const estiloCampo = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
const card = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }

function somarDias(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function intervalo(p: Periodo, hoje: string): [string, string] {
  const [y, m] = hoje.split('-').map(Number)
  const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const iso = (ano: number, mes: number, dia: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
  if (p === 'mes') return [iso(y, m, 1), iso(y, m, ultimoDia(y, m))]
  if (p === 'mes_passado') {
    const [ya, ma] = m === 1 ? [y - 1, 12] : [y, m - 1]
    return [iso(ya, ma, 1), iso(ya, ma, ultimoDia(ya, ma))]
  }
  const n = p === '7' ? 7 : 30
  return [somarDias(hoje, -(n - 1)), hoje]
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const dmy = (iso: string) => `${dm(iso)}/${iso.slice(2, 4)}`
const num = (n: number) => n.toLocaleString('pt-BR')
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0)

export default function RelatoriosPage() {
  const business = useBusiness()
  const hoje = useMemo(() => formatDate(nowInSaoPaulo()), [])
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [deOutro, setDeOutro] = useState(() => somarDias(formatDate(nowInSaoPaulo()), -29))
  const [ateOutro, setAteOutro] = useState(() => formatDate(nowInSaoPaulo()))
  const [rel, setRel] = useState<Relatorio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  const [de, ate] = periodo === 'outro' ? [deOutro, ateOutro] : intervalo(periodo, hoje)
  const periodoValido = !!de && !!ate && de <= ate

  useEffect(() => {
    if (!periodoValido) return
    let vivo = true
    createClient()
      .rpc('relatorio_negocio', { p_business: business.id, p_de: de, p_ate: ate })
      .then(({ data, error }) => {
        if (!vivo) return
        setCarregando(false)
        if (error) {
          setErro(error.message.includes('periodo_invalido') ? 'Escolha um período de até 1 ano.' : 'Não foi possível carregar o relatório.')
          setRel(null)
        } else {
          setErro(null)
          setRel(data as Relatorio)
        }
      })
    return () => { vivo = false }
  }, [business.id, de, ate, periodoValido])

  const semAcesso = rel && !rel.dono && rel.profissionais_visiveis === 0
  const t = rel?.total
  const ticket = t && t.atendimentos > 0 ? t.faturamento / t.atendimentos : 0
  const temComissao = !!rel?.por_profissional.some((p) => Number(p.percentual) > 0)
  const periodoTerminou = ate < hoje

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          {rel && !rel.dono ? 'Seus números' : 'Relatórios'}
        </h1>
        <AtalhoAjuda tela="/admin/relatorios" />
      </div>
      <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
        Pelos atendimentos da agenda, com o preço do serviço na hora em que foi marcado. Descontos e produtos não entram.
      </p>

      <div className="flex gap-2 overflow-x-auto pb-3 -mx-4 px-4" style={{ scrollbarWidth: 'none' }}>
        {PERIODOS.map((p) => {
          const ativo = periodo === p.id
          return (
            <button
              key={p.id}
              onClick={() => { setPeriodo(p.id); setCarregando(true) }}
              className="shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold min-h-[36px]"
              style={{
                backgroundColor: ativo ? 'var(--color-primary)' : 'var(--color-surface)',
                color: ativo ? 'var(--color-on-primary)' : 'var(--color-text)',
                border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              {p.rotulo}
            </button>
          )
        })}
      </div>

      {periodo === 'outro' && (
        <div className="flex items-center gap-2 mb-3">
          <input type="date" value={deOutro} max={ateOutro} onChange={(e) => { setDeOutro(e.target.value); setCarregando(true) }} className="flex-1 rounded-xl px-3 py-2.5 text-sm outline-none" style={estiloCampo} aria-label="De" />
          <span className="text-xs" style={{ color: 'var(--color-gray)' }}>até</span>
          <input type="date" value={ateOutro} min={deOutro} onChange={(e) => { setAteOutro(e.target.value); setCarregando(true) }} className="flex-1 rounded-xl px-3 py-2.5 text-sm outline-none" style={estiloCampo} aria-label="Até" />
        </div>
      )}

      <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>{periodoValido ? `${dmy(de)} a ${dmy(ate)}` : 'Escolha datas válidas.'}</p>

      {erro ? (
        <Aviso texto={erro} />
      ) : !rel || !t || carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : semAcesso ? (
        <Aviso texto="Os relatórios mostram o faturamento de quem atende. O dono vê os do negócio todo." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Tile
              rotulo="Faturamento"
              valor={formatPrice(Number(t.faturamento))}
              detalhe={`${dm(rel.anterior.de)} a ${dm(rel.anterior.ate)}: ${formatPrice(Number(rel.anterior.faturamento))}${periodoTerminou ? '' : ' (período atual ainda em andamento)'}`}
              destaque
            />
            <Tile rotulo="Atendimentos" valor={num(t.atendimentos)} detalhe={`${dm(rel.anterior.de)} a ${dm(rel.anterior.ate)}: ${num(rel.anterior.atendimentos)}`} />
            <Tile rotulo="Ticket médio" valor={formatPrice(ticket)} />
            <Tile rotulo="Clientes atendidos" valor={num(t.clientes)} detalhe={`${num(t.clientes_novos)} ${t.clientes_novos === 1 ? 'veio' : 'vieram'} pela primeira vez`} />
            <Tile
              rotulo="Faltas"
              valor={num(t.faltas)}
              detalhe={`${String(pct(t.faltas, t.faltas + t.atendimentos)).replace('.', ',')}% dos horários · ${num(t.cancelamentos)} cancelados`}
            />
            {temComissao ? (
              <Tile rotulo={rel.dono ? 'Comissões' : 'Sua comissão'} valor={formatPrice(Number(t.comissao))} />
            ) : (
              rel.dono && <Tile rotulo="Comissões" valor="—" detalhe="Defina o percentual em Equipe → profissional" />
            )}
          </div>

          {t.marcados > 0 && (
            <p className="text-xs mt-3 rounded-xl px-4 py-3" style={{ ...card, color: 'var(--color-gray)' }}>
              Ainda marcado neste período: <strong style={{ color: 'var(--color-text)' }}>{num(t.marcados)} {t.marcados === 1 ? 'horário' : 'horários'}</strong>,
              {' '}<strong style={{ color: 'var(--color-text)' }}>{formatPrice(Number(t.marcado_a_receber))}</strong> previstos.
            </p>
          )}

          <Secao titulo="Faturamento por dia">
            <GraficoDias dias={rel.por_dia} />
          </Secao>

          {rel.dono && rel.por_profissional.length > 0 && (
            <Secao titulo={`Por ${(business.staff_label || 'profissional').toLowerCase()}`}>
              <TabelaProfissionais linhas={rel.por_profissional} total={t} temComissao={temComissao} />
            </Secao>
          )}

          {rel.por_servico.length > 0 && (
            <Secao titulo="Por serviço">
              <BarrasServicos linhas={rel.por_servico} />
            </Secao>
          )}
        </>
      )}
    </div>
  )
}

function Aviso({ texto }: { texto: string }) {
  return <div className="rounded-xl p-6 text-center text-sm" style={{ ...card, color: 'var(--color-gray)' }}>{texto}</div>
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--color-text)' }}>{titulo}</h2>
      {children}
    </section>
  )
}

function Tile({ rotulo, valor, detalhe, destaque }: { rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className="rounded-xl px-4 py-3" style={card}>
      <p className="text-[11px]" style={{ color: 'var(--color-gray)' }}>{rotulo}</p>
      <p className="text-xl font-semibold mt-0.5" style={{ color: destaque ? 'var(--color-accent)' : 'var(--color-text)' }}>{valor}</p>
      {detalhe && <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-gray)' }}>{detalhe}</p>}
    </div>
  )
}

/** Colunas do faturamento diário: uma série, um eixo, dica ao passar o dedo/mouse e tabela para quem preferir. */
function GraficoDias({ dias }: { dias: Relatorio['por_dia'] }) {
  const [foco, setFoco] = useState<number | null>(null)
  const [tabela, setTabela] = useState(false)
  const max = Math.max(...dias.map((d) => Number(d.faturamento)), 0)
  // Topo do eixo arredondado para um número "limpo"
  const passo = max <= 0 ? 100 : Math.pow(10, Math.floor(Math.log10(max)))
  const topo = max <= 0 ? 100 : Math.ceil(max / passo) * passo
  const altura = 160
  const d = foco !== null ? dias[foco] : null

  if (tabela) {
    return (
      <div>
        <div className="rounded-xl overflow-hidden" style={card}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--color-gray)' }}>
                <th className="text-left font-medium px-3 py-2">Dia</th>
                <th className="text-right font-medium px-3 py-2">Atendimentos</th>
                <th className="text-right font-medium px-3 py-2">Faturamento</th>
              </tr>
            </thead>
            <tbody>
              {dias.map((x) => (
                <tr key={x.dia} style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text)' }}>
                  <td className="px-3 py-1.5">{dmy(x.dia)}</td>
                  <td className="px-3 py-1.5 text-right">{num(x.atendimentos)}</td>
                  <td className="px-3 py-1.5 text-right">{formatPrice(Number(x.faturamento))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button onClick={() => setTabela(false)} className="text-xs mt-2" style={{ color: 'var(--color-accent)' }}>Ver gráfico</button>
      </div>
    )
  }

  return (
    <div>
      <div className="rounded-xl px-3 pt-3 pb-2" style={card}>
        <div className="flex items-baseline justify-between min-h-[32px] mb-1">
          {d ? (
            <p className="text-xs" style={{ color: 'var(--color-text)' }}>
              <strong>{dmy(d.dia)}</strong> · {formatPrice(Number(d.faturamento))} · {num(d.atendimentos)} {d.atendimentos === 1 ? 'atendimento' : 'atendimentos'}
            </p>
          ) : (
            <p className="text-[11px]" style={{ color: 'var(--color-gray)' }}>Toque numa coluna para ver o dia.</p>
          )}
        </div>
        <div className="flex">
          <div className="relative w-12 shrink-0 text-[10px]" style={{ height: altura, color: 'var(--color-gray)' }}>
            <span className="absolute right-1.5 -translate-y-1/2" style={{ top: 0 }}>{compacto(topo)}</span>
            <span className="absolute right-1.5 -translate-y-1/2" style={{ top: altura / 2 }}>{compacto(topo / 2)}</span>
            <span className="absolute right-1.5 -translate-y-1/2" style={{ top: altura }}>0</span>
          </div>
          <div className="relative flex-1 min-w-0" style={{ height: altura }} onMouseLeave={() => setFoco(null)}>
            {[0, 0.5, 1].map((f) => (
              <div key={f} className="absolute left-0 right-0" style={{ top: altura * f, height: 1, backgroundColor: 'var(--color-border)' }} />
            ))}
            <div className="absolute inset-0 flex items-end" style={{ gap: 2 }}>
              {dias.map((x, i) => {
                const h = topo > 0 ? (Number(x.faturamento) / topo) * altura : 0
                return (
                  <button
                    key={x.dia}
                    type="button"
                    onMouseEnter={() => setFoco(i)}
                    onFocus={() => setFoco(i)}
                    onClick={() => setFoco(i)}
                    aria-label={`${dmy(x.dia)}: ${formatPrice(Number(x.faturamento))}`}
                    className="flex-1 min-w-0 h-full flex items-end justify-center"
                  >
                    <span
                      className="block w-full"
                      style={{
                        maxWidth: 24,
                        height: Math.max(h, x.faturamento > 0 ? 2 : 0),
                        borderRadius: '4px 4px 0 0',
                        backgroundColor: 'var(--color-primary)',
                        opacity: foco === null || foco === i ? 1 : 0.45,
                      }}
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        <div className="flex justify-between text-[10px] mt-1 pl-12" style={{ color: 'var(--color-gray)' }}>
          <span>{dm(dias[0]?.dia ?? '')}</span>
          {dias.length > 2 && <span>{dm(dias[Math.floor(dias.length / 2)].dia)}</span>}
          <span>{dm(dias[dias.length - 1]?.dia ?? '')}</span>
        </div>
      </div>
      <button onClick={() => setTabela(true)} className="text-xs mt-2" style={{ color: 'var(--color-accent)' }}>Ver em tabela</button>
    </div>
  )
}

function compacto(n: number): string {
  if (n >= 1000) return `${String(Math.round(n / 100) / 10).replace('.', ',')} mil`
  return String(Math.round(n))
}

function TabelaProfissionais({
  linhas,
  total,
  temComissao,
}: {
  linhas: Relatorio['por_profissional']
  total: Relatorio['total']
  temComissao: boolean
}) {
  return (
    <div className="rounded-xl overflow-x-auto" style={card}>
      <table className="w-full text-xs">
        <thead>
          <tr style={{ color: 'var(--color-gray)' }}>
            <th className="text-left font-medium px-3 py-2">Nome</th>
            <th className="text-right font-medium px-3 py-2">Atend.</th>
            <th className="text-right font-medium px-3 py-2">Faturou</th>
            {temComissao && <th className="text-right font-medium px-3 py-2">Comissão</th>}
          </tr>
        </thead>
        <tbody>
          {linhas.map((p) => (
            <tr key={p.barber_id} style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text)' }}>
              <td className="px-3 py-2">
                {p.nome}
                {p.faltas > 0 && <span className="block text-[10px]" style={{ color: 'var(--color-gray)' }}>{p.faltas} {p.faltas === 1 ? 'falta' : 'faltas'}</span>}
              </td>
              <td className="px-3 py-2 text-right">{num(p.atendimentos)}</td>
              <td className="px-3 py-2 text-right">{formatPrice(Number(p.faturamento))}</td>
              {temComissao && (
                <td className="px-3 py-2 text-right">
                  {Number(p.percentual) > 0 ? (
                    <>
                      {formatPrice(Number(p.comissao))}
                      <span className="block text-[10px]" style={{ color: 'var(--color-gray)' }}>{String(Number(p.percentual)).replace('.', ',')}%</span>
                    </>
                  ) : '—'}
                </td>
              )}
            </tr>
          ))}
          <tr style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text)' }} className="font-semibold">
            <td className="px-3 py-2">Total</td>
            <td className="px-3 py-2 text-right">{num(total.atendimentos)}</td>
            <td className="px-3 py-2 text-right">{formatPrice(Number(total.faturamento))}</td>
            {temComissao && <td className="px-3 py-2 text-right">{formatPrice(Number(total.comissao))}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** Barras horizontais: quanto cada serviço faturou (uma série, valor na ponta). */
function BarrasServicos({ linhas }: { linhas: Relatorio['por_servico'] }) {
  const max = Math.max(...linhas.map((l) => Number(l.faturamento)), 1)
  return (
    <div className="rounded-xl p-3 flex flex-col gap-2.5" style={card}>
      {linhas.map((l) => (
        <div key={l.nome} title={`${l.nome}: ${num(l.atendimentos)} atendimentos · ${formatPrice(Number(l.faturamento))}`}>
          <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--color-text)' }}>
            <span className="truncate">{l.nome} <span style={{ color: 'var(--color-gray)' }}>· {num(l.atendimentos)}×</span></span>
            <span className="shrink-0 ml-2">{formatPrice(Number(l.faturamento))}</span>
          </div>
          <div className="h-2 rounded-full" style={{ backgroundColor: 'var(--color-surface-2)' }}>
            <div className="h-2 rounded-full" style={{ width: `${(Number(l.faturamento) / max) * 100}%`, backgroundColor: 'var(--color-primary)' }} />
          </div>
        </div>
      ))}
    </div>
  )
}
