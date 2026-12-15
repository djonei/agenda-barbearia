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

/** Faixa na Agenda para ligar os avisos no celular: novo agendamento, cancelamento e remarcação feitos pelo cliente. */
export function AvisosPush({ businessId }: { businessId: string }) {
  const supabase = createClient()
  const [estado, setEstado] = useState<Estado>('carregando')
  const [dispensado, setDispensado] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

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

  const caixa = 'mb-4 rounded-xl px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-2'
  const estilo = { backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
  const botao = 'rounded-lg px-3 py-1.5 text-xs font-semibold'

  if (estado === 'ativo') {
    return (
      <div className="mb-3 text-xs flex items-center gap-2" style={{ color: 'var(--color-gray)' }}>
        <SinoIcone /> Avisos ligados neste aparelho.
        <button onClick={desativar} disabled={ocupado} className="underline">Desligar</button>
      </div>
    )
  }

  if (dispensado) {
    return (
      <button
        onClick={() => setDispensado(false)}
        className="mb-3 text-xs flex items-center gap-2"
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

function SinoIcone() {
  return (
    <svg className="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}
