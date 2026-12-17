'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

// Chave pública VAPID (a privada fica só no banco, para a função que envia os avisos)
const VAPID_PUBLICA = 'BNPmQ28ms9hOFFb2TUTP9JU41GgmdqSCEDTL6C25CDyktdxtRCs-Vp5xGGemM6t212TI4cv6WUcHSstJrZPS7hA'
const DISPENSADO = 'avisos-push-dispensado'
const DICA_SINO = 'Se a pergunta não apareceu: toque no sino riscado ao lado do endereço do site (lá em cima) e escolha "Permitir". Os avisos ligam sozinhos.'

type Estado = 'carregando' | 'sem-suporte' | 'iphone-instalar' | 'bloqueado' | 'ativo' | 'inativo'

function chaveBytes(base64: string) {
  const b64 = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function ehIphone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/**
 * Faixa na Agenda para ligar os avisos no celular: novo agendamento, cancelamento e remarcação feitos pelo cliente.
 * Com os avisos ligados, "Configurar" escolhe de quem (só os meus / toda a equipe) e quais avisos: vale para a
 * pessoa, em todos os aparelhos dela (business_staff.avisos_escopo / avisos_eventos).
 */
export function AvisosPush({ businessId }: { businessId: string }) {
  const supabase = createClient()
  const [estado, setEstado] = useState<Estado>('carregando')
  const [dispensado, setDispensado] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [configurando, setConfigurando] = useState(false)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      let st: Estado
      const suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
      if (!suporta) {
        // No iPhone os avisos só funcionam com o site instalado na Tela de Início (iOS 16.4 ou mais novo)
        st = ehIphone() && !window.matchMedia('(display-mode: standalone)').matches ? 'iphone-instalar' : 'sem-suporte'
      } else if (Notification.permission === 'denied') {
        st = 'bloqueado'
      } else {
        const reg = await navigator.serviceWorker.register('/sw.js')
        const sub = await reg.pushManager.getSubscription()
        st = sub && Notification.permission === 'granted' ? 'ativo' : 'inativo'
        // Mantém o registro no banco (o aparelho pode ter trocado a inscrição)
        if (st === 'ativo' && sub) await salvar(sub)
      }
      let disp = false
      try { disp = localStorage.getItem(DISPENSADO) === '1' } catch {}
      if (vivo) { setEstado(st); setDispensado(disp) }
    })().catch(() => vivo && setEstado('sem-suporte'))
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(sub: PushSubscription) {
    const { data } = await supabase.auth.getUser()
    const email = data.user?.email?.toLowerCase()
    const j = sub.toJSON()
    if (!email || !j.keys?.p256dh || !j.keys?.auth) throw new Error('inscricao')
    const { error } = await supabase.from('push_inscricoes').upsert(
      { business_id: businessId, email, endpoint: sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth },
      { onConflict: 'business_id,endpoint' }
    )
    if (error) throw error
  }

  async function inscrever() {
    const reg = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(VAPID_PUBLICA) }))
    await salvar(sub)
    setErro(null)
    setEstado('ativo')
  }

  async function ativar() {
    setOcupado(true)
    setErro(null)
    // O Chrome pode esconder a pergunta (mostra só um sino riscado na barra de endereço)
    const espera = setTimeout(() => setErro(DICA_SINO), 1500)
    try {
      const permissao = await Notification.requestPermission()
      clearTimeout(espera)
      if (permissao === 'denied') return setEstado('bloqueado')
      if (permissao !== 'granted') return setErro(DICA_SINO)
      await inscrever()
    } catch {
      setErro('Não foi possível ativar neste aparelho. Tente de novo.')
    } finally {
      clearTimeout(espera)
      setOcupado(false)
    }
  }

  // Se a pessoa liberar pelo sino da barra de endereço, ativa sozinho
  useEffect(() => {
    if (estado !== 'inativo' || !navigator.permissions) return
    let st: PermissionStatus | null = null
    const aoMudar = () => {
      if (st?.state === 'granted') inscrever().catch(() => setErro('Não foi possível ativar neste aparelho. Tente de novo.'))
      else if (st?.state === 'denied') setEstado('bloqueado')
    }
    navigator.permissions.query({ name: 'notifications' }).then((s) => { st = s; s.addEventListener('change', aoMudar) }).catch(() => {})
    return () => st?.removeEventListener('change', aoMudar)
  }, [estado]) // eslint-disable-line react-hooks/exhaustive-deps

  async function desativar() {
    setOcupado(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_inscricoes').delete().eq('business_id', businessId).eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setEstado('inativo')
    } finally {
      setOcupado(false)
    }
  }

  function dispensar() {
    try { localStorage.setItem(DISPENSADO, '1') } catch {}
    setDispensado(true)
  }

  if (estado === 'carregando' || estado === 'sem-suporte') return null

  const caixa = 'basis-full rounded-xl px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-2'
  const estilo = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
  const botao = 'rounded-lg px-3 py-1.5 text-xs font-semibold'

  if (estado === 'ativo') {
    return (
      <>
        <div className="ml-auto text-xs flex items-start gap-2 text-right" style={{ color: 'var(--color-gray)' }}>
          <span className="mt-0.5"><SinoIcone /></span>
          <div>
            <p>Avisos ligados neste aparelho.</p>
            <p className="flex justify-end gap-3 mt-0.5">
              <button onClick={() => setConfigurando((c) => !c)} className="underline">Configurar</button>
              <button onClick={desativar} disabled={ocupado} className="underline">Desligar</button>
            </p>
          </div>
        </div>
        {configurando && (
          <div className="basis-full">
            <ConfigurarAvisos businessId={businessId} onFechar={() => setConfigurando(false)} />
          </div>
        )}
      </>
    )
  }

  if (dispensado) {
    return (
      <button
        onClick={() => setDispensado(false)}
        className="ml-auto text-xs flex items-center gap-2"
        style={{ color: 'var(--color-gray)' }}
      >
        <SinoIcone /> Receber avisos no celular
      </button>
    )
  }

  return (
    <div className={caixa} style={estilo}>
      <span className="flex items-center gap-2 flex-1 min-w-[220px]" style={{ color: 'var(--color-accent)' }}>
        <SinoIcone />
        <span style={{ color: 'var(--color-text)' }}>
          {estado === 'iphone-instalar' ? (
            <>Para receber avisos no iPhone: toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra pelo ícone, entre e ative aqui.</>
          ) : estado === 'bloqueado' ? (
            <>Os avisos estão bloqueados neste navegador. Libere as notificações nas configurações do site e recarregue a página.</>
          ) : (
            <>Receba um aviso neste aparelho quando um cliente agendar, cancelar ou remarcar.</>
          )}
        </span>
      </span>
      <span className="flex items-center gap-2">
        {estado === 'inativo' && (
          <button
            onClick={ativar}
            disabled={ocupado}
            className={`${botao} disabled:opacity-50`}
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {ocupado ? 'Ativando...' : 'Ativar avisos'}
          </button>
        )}
        <button onClick={dispensar} className={botao} style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}>
          Agora não
        </button>
      </span>
      {erro && <span className="w-full text-xs" style={{ color: 'var(--color-error)' }}>{erro}</span>}
    </div>
  )
}

type EventoAviso = 'novo' | 'cancelado' | 'remarcado'
const EVENTOS: { id: EventoAviso; nome: string }[] = [
  { id: 'novo', nome: 'Novo agendamento' },
  { id: 'cancelado', nome: 'Cancelamento' },
  { id: 'remarcado', nome: 'Remarcação' },
]
interface Preferencias { equipe: boolean; pode_equipe: boolean; tem_profissional: boolean; eventos: EventoAviso[] }

/** De quem e quais avisos a pessoa recebe (no banco: meus_avisos / salvar_avisos) */
function ConfigurarAvisos({ businessId, onFechar }: { businessId: string; onFechar: () => void }) {
  const supabase = createClient()
  const [pref, setPref] = useState<Preferencias | null>(null)
  const [carregou, setCarregou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    supabase.rpc('meus_avisos', { p_business: businessId }).then(({ data }) => {
      setPref((data as Preferencias | null) ?? null)
      setCarregou(true)
    })
  }, [businessId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (!pref) return
    setSalvando(true)
    setMsg(null)
    const { data, error } = await supabase.rpc('salvar_avisos', {
      p_business: businessId,
      p_escopo: pref.pode_equipe ? (pref.equipe ? 'equipe' : 'meus') : null,
      p_eventos: pref.eventos,
    })
    setSalvando(false)
    if (error) return setMsg({ ok: false, texto: 'Não foi possível salvar. Tente de novo.' })
    setPref(data as Preferencias)
    setMsg({ ok: true, texto: 'Salvo. Vale para todos os seus aparelhos.' })
  }

  const caixa = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
  if (!carregou) return null
  if (!pref) {
    return (
      <div className="mt-2 rounded-xl px-4 py-3 text-xs" style={caixa}>
        Só quem faz parte da equipe deste negócio configura os avisos.
      </div>
    )
  }
  const alternar = (e: EventoAviso) =>
    setPref({ ...pref, eventos: pref.eventos.includes(e) ? pref.eventos.filter((x) => x !== e) : [...pref.eventos, e] })
  const opcao = (ativo: boolean) => ({
    border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
    backgroundColor: ativo ? 'color-mix(in srgb, var(--color-primary) 12%, transparent)' : 'transparent',
  })

  return (
    <div className="mt-2 rounded-xl px-4 py-3 text-sm flex flex-col gap-3" style={caixa}>
      {pref.pode_equipe && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold" style={{ color: 'var(--color-gray)' }}>De quem</p>
          {(pref.tem_profissional
            ? [[false, 'Só os meus agendamentos'], [true, 'Toda a equipe']]
            : [[true, 'Toda a equipe'], [false, 'Nenhum (não receber da equipe)']] as const
          ).map(([v, nome]) => (
            <label key={String(v)} className="flex items-center gap-2 rounded-lg px-3 py-2 cursor-pointer" style={opcao(pref.equipe === v)}>
              <input type="radio" name="de-quem" checked={pref.equipe === v} onChange={() => setPref({ ...pref, equipe: v as boolean })} />
              {nome}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-semibold" style={{ color: 'var(--color-gray)' }}>Quais avisos</p>
        {EVENTOS.map((e) => (
          <label key={e.id} className="flex items-center gap-2 rounded-lg px-3 py-2 cursor-pointer" style={opcao(pref.eventos.includes(e.id))}>
            <input type="checkbox" checked={pref.eventos.includes(e.id)} onChange={() => alternar(e.id)} />
            {e.nome}
          </label>
        ))}
        {pref.eventos.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--color-gray)' }}>Sem nenhum marcado, você não recebe avisos (os aparelhos continuam ligados).</p>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={salvar}
          disabled={salvando}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {salvando ? 'Salvando...' : 'Salvar'}
        </button>
        <button onClick={onFechar} className="rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}>
          Fechar
        </button>
        {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--color-gray)' : 'var(--color-error)' }}>{msg.texto}</span>}
      </div>
    </div>
  )
}

function SinoIcone() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}
