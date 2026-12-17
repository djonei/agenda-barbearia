'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatPrice } from '@/lib/slots'
import type { Barber, CatalogoServico, Service } from '@/lib/types'
import { useMeuPapel } from '@/components/admin/ausencia'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import { AtalhoHistorico } from '@/components/admin/atalho-historico'

const campo = 'w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]'
const estiloCampo = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

export default function ServicosPage() {
  const supabase = createClient()
  const business = useBusiness()
  const papel = useMeuPapel(business.id)

  const [barbers, setBarbers] = useState<Barber[]>([])
  const [catalogo, setCatalogo] = useState<CatalogoServico[]>([])
  const [vinculos, setVinculos] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [editando, setEditando] = useState<CatalogoServico | 'novo' | null>(null)

  const fetchData = useCallback(async () => {
    const barbersRes = await supabase
      .from('barbers').select('*').eq('business_id', business.id).eq('active', true).not('slug', 'is', null).order('name')
    const barbersData = (barbersRes.data || []) as Barber[]
    const [catRes, vincRes] = await Promise.all([
      supabase.from('catalogo_servicos').select('*').eq('business_id', business.id).order('position').order('name'),
      supabase.from('services').select('*').in('barber_id', barbersData.map((b) => b.id)),
    ])
    setBarbers(barbersData)
    setCatalogo((catRes.data || []) as CatalogoServico[])
    setVinculos((vincRes.data || []) as Service[])
    setLoading(false)
  }, [supabase, business.id])

  useEffect(() => { fetchData() }, [fetchData])

  const dono = papel.dono
  // Recepção (acesso sem profissional) só consulta
  const soConsulta = !dono && !papel.meuBarberId
  const quemFaz = (c: CatalogoServico) =>
    barbers.filter((b) => vinculos.some((v) => v.catalogo_id === c.id && v.barber_id === b.id && v.oferece))

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
            Serviços
          </h1>
          <AtalhoAjuda tela="/admin/servicos" />
          <AtalhoHistorico area="servicos" />
        </div>
        {dono && (
          <button
            onClick={() => setEditando('novo')}
            className="rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] flex items-center gap-1"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Novo
          </button>
        )}
      </div>
      <p className="text-xs mb-5" style={{ color: 'var(--color-gray)' }}>
        {soConsulta
          ? 'Os serviços e preços são cadastrados pelo dono e por cada profissional.'
          : dono
          ? `Cada serviço é cadastrado uma vez. Dentro dele, marque quem faz e, se precisar, um preço ou duração diferente para alguém.`
          : `Os serviços são cadastrados pelo dono. Toque num serviço para dizer se você faz e, se combinado, o seu preço ou duração.`}
      </p>

      {loading || papel.carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : catalogo.length === 0 ? (
        <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Nenhum serviço cadastrado.{dono && ' Clique em "Novo" para adicionar.'}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {catalogo.map((c) => {
            const fazem = quemFaz(c)
            const proprios = vinculos.filter((v) => v.catalogo_id === c.id && v.oferece && (v.preco_proprio || v.duracao_propria))
            return (
              <button
                key={c.id}
                onClick={() => { if (!soConsulta) setEditando(c) }}
                className="rounded-xl p-4 text-left w-full"
                style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', opacity: c.active ? 1 : 0.55 }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{c.name}</p>
                      {!c.active && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--color-surface-2)', color: 'var(--color-gray)' }}>
                          INATIVO
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>
                      {c.duration_minutes} min{c.intervalo_minutos > 0 && ` + ${c.intervalo_minutos} de intervalo`} · <span style={{ color: 'var(--color-accent)' }}>{formatPrice(c.price)}</span>
                    </p>
                  </div>
                  <svg className="shrink-0 mt-1" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--color-gray)' }}>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
                <p className="text-xs mt-2" style={{ color: fazem.length ? 'var(--color-gray)' : 'var(--color-error)' }}>
                  {fazem.length === 0
                    ? `Nenhum ${business.staff_label.toLowerCase()} faz este serviço: não aparece no site.`
                    : fazem.length === barbers.length && barbers.length > 1
                      ? 'Todos fazem'
                      : fazem.map((b) => b.name).join(', ')}
                </p>
                {proprios.length > 0 && (
                  <p className="text-[11px] mt-1" style={{ color: 'var(--color-gray)' }}>
                    {proprios.map((v) => `${barbers.find((b) => b.id === v.barber_id)?.name}: ${formatPrice(v.price)} · ${v.duration_minutes} min`).join(' | ')}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      )}

      {editando && (
        <ServicoModal
          businessId={business.id}
          rotulo={business.staff_label || 'Profissional'}
          servico={editando === 'novo' ? null : editando}
          barbers={dono ? barbers : barbers.filter((b) => b.id === papel.meuBarberId)}
          vinculos={vinculos}
          dono={dono}
          proximaPosicao={Math.max(0, ...catalogo.map((c) => c.position)) + 1}
          onClose={() => setEditando(null)}
          onSaved={() => { setEditando(null); fetchData() }}
        />
      )}
    </div>
  )
}

interface LinhaProf {
  barberId: string
  faz: boolean
  preco: string // vazio = usa o do serviço
  duracao: string
}

function ServicoModal({
  businessId,
  rotulo,
  servico,
  barbers,
  vinculos,
  dono,
  proximaPosicao,
  onClose,
  onSaved,
}: {
  businessId: string
  rotulo: string
  servico: CatalogoServico | null
  /** Profissionais que a pessoa pode marcar: todos para o dono, só ela mesma para os demais */
  barbers: Barber[]
  vinculos: Service[]
  dono: boolean
  proximaPosicao: number
  onClose: () => void
  onSaved: () => void
}) {
  const supabase = createClient()
  const novo = !servico
  const vinculoDe = (barberId: string) => (servico ? vinculos.find((v) => v.catalogo_id === servico.id && v.barber_id === barberId) : undefined)

  const [name, setName] = useState(servico?.name || '')
  const [description, setDescription] = useState(servico?.description || '')
  const [duration, setDuration] = useState(String(servico?.duration_minutes || 30))
  const [intervalo, setIntervalo] = useState(servico?.intervalo_minutos ?? 0)
  const [price, setPrice] = useState(servico ? String(servico.price) : '')
  const [active, setActive] = useState(servico?.active ?? true)
  const [linhas, setLinhas] = useState<LinhaProf[]>(() =>
    barbers.map((b) => {
      const v = vinculoDe(b.id)
      return {
        barberId: b.id,
        faz: v ? v.oferece : novo && barbers.length === 1,
        preco: v?.preco_proprio ? String(v.price) : '',
        duracao: v?.duracao_propria ? String(v.duration_minutes) : '',
      }
    })
  )
  const [saving, setSaving] = useState(false)
  const [excluir, setExcluir] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mudarLinha = (i: number, parte: Partial<LinhaProf>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...parte } : l)))

  async function handleSave() {
    setError(null)
    if (dono && (!name.trim() || !Number(duration) || price === '' || Number(price) < 0)) {
      setError('Preencha nome, duração e preço.')
      return
    }
    setSaving(true)
    let catalogoId = servico?.id
    if (dono) {
      const dados = { name: name.trim(), description: description.trim() || null, duration_minutes: parseInt(duration), price: parseFloat(price), active, intervalo_minutos: intervalo }
      const res = novo
        ? await supabase.from('catalogo_servicos').insert({ ...dados, business_id: businessId, position: proximaPosicao }).select('id').single()
        : await supabase.from('catalogo_servicos').update(dados).eq('id', servico!.id).select('id').single()
      if (res.error) {
        setError(res.error.code === '23505' ? 'Já existe um serviço com esse nome.' : 'Não foi possível salvar o serviço.')
        setSaving(false)
        return
      }
      catalogoId = res.data.id
    }

    for (const l of linhas) {
      const v = vinculoDe(l.barberId)
      const dados = {
        oferece: l.faz,
        preco_proprio: l.preco !== '',
        price: l.preco !== '' ? parseFloat(l.preco) : null,
        duracao_propria: l.duracao !== '',
        duration_minutes: l.duracao !== '' ? parseInt(l.duracao) : null,
      }
      const res = v
        ? await supabase.from('services').update(dados).eq('id', v.id)
        : l.faz
          ? await supabase.from('services').insert({ ...dados, barber_id: l.barberId, catalogo_id: catalogoId })
          : { error: null }
      if (res.error) {
        setError('O serviço foi salvo, mas não deu para atualizar quem faz. Tente de novo.')
        setSaving(false)
        return
      }
    }
    onSaved()
  }

  async function handleDelete() {
    setSaving(true)
    const { error: e } = await supabase.from('catalogo_servicos').delete().eq('id', servico!.id)
    if (e) {
      // Tem agendamentos ligados: mantém o histórico e só tira do site
      setError(e.code === '23503' ? 'Este serviço tem agendamentos. Em vez de excluir, desmarque "Ativo" e salve: ele sai do site e o histórico fica.' : 'Não foi possível excluir.')
      setExcluir(false)
      setSaving(false)
      return
    }
    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-3xl mb-5 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          {novo ? 'Novo serviço' : dono ? 'Editar serviço' : servico!.name}
        </h2>

        {dono ? (
          <div className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Nome</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Corte" className={campo} style={estiloCampo} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Duração (min)</label>
                <input type="number" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} className={campo} style={estiloCampo} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Preço (R$)</label>
                <input type="number" inputMode="decimal" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={campo} style={estiloCampo} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Intervalo depois do atendimento</label>
              <select value={intervalo} onChange={(e) => setIntervalo(Number(e.target.value))} className={campo} style={estiloCampo}>
                {[0, 5, 10, 15, 20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>{m === 0 ? 'Sem intervalo' : `${m} minutos`}</option>
                ))}
              </select>
              <p className="text-[11px] mt-1" style={{ color: 'var(--color-gray)' }}>
                Tempo livre depois do serviço, para limpar ou preparar. O próximo cliente só pode marcar depois dele.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Descrição (opcional)</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Aparece para o cliente ao escolher o serviço" className="w-full rounded-xl px-4 py-3 text-sm outline-none" style={estiloCampo} />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="w-4 h-4" />
              <span className="text-sm" style={{ color: 'var(--color-text)' }}>Ativo (aparece no site)</span>
            </label>
          </div>
        ) : (
          <p className="text-sm -mt-3 mb-2" style={{ color: 'var(--color-gray)' }}>
            {servico!.duration_minutes} min · {formatPrice(servico!.price)}
          </p>
        )}

        <div className="mt-5">
          <p className="text-xs font-semibold mb-1" style={{ color: 'var(--color-text)' }}>
            {barbers.length > 1 ? `Quem faz (${rotulo.toLowerCase()})` : 'Faço este serviço'}
          </p>
          <p className="text-[11px] mb-3" style={{ color: 'var(--color-gray)' }}>
            Preço e duração em branco usam os do serviço.
          </p>
          <div className="flex flex-col gap-2">
            {linhas.map((l, i) => {
              const b = barbers[i]
              return (
                <div key={l.barberId} className="rounded-xl p-3" style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={l.faz} onChange={(e) => mudarLinha(i, { faz: e.target.checked })} className="w-4 h-4" />
                    <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>{b.name}</span>
                  </label>
                  {l.faz && (
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <input
                        type="number" inputMode="decimal" step="0.01" value={l.preco}
                        onChange={(e) => mudarLinha(i, { preco: e.target.value })}
                        placeholder={`R$ ${dono ? price || '—' : servico!.price}`}
                        aria-label={`Preço de ${b.name}`}
                        className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={estiloCampo}
                      />
                      <input
                        type="number" inputMode="numeric" value={l.duracao}
                        onChange={(e) => mudarLinha(i, { duracao: e.target.value })}
                        placeholder={`${dono ? duration || '—' : servico!.duration_minutes} min`}
                        aria-label={`Duração de ${b.name}`}
                        className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={estiloCampo}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{error}</div>
        )}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>

        {dono && !novo && (
          <div className="mt-3 text-center">
            {!excluir ? (
              <button onClick={() => setExcluir(true)} className="text-xs py-1" style={{ color: 'var(--color-error)' }}>Excluir serviço</button>
            ) : (
              <span className="text-xs inline-flex items-center gap-3">
                <span style={{ color: 'var(--color-error)' }}>Excluir de vez?</span>
                <button onClick={handleDelete} disabled={saving} className="font-bold" style={{ color: 'var(--color-error)' }}>Sim, excluir</button>
                <button onClick={() => setExcluir(false)} style={{ color: 'var(--color-gray)' }}>Não</button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
