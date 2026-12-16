'use client'

import { useEffect, useRef, useState } from 'react'

const LIMITE_SEGUNDOS = 60

/** Formato de áudio que o navegador grava (Android/Chrome: webm; iPhone/Safari: mp4) */
function formatoDeAudio(): string {
  const opcoes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  if (typeof MediaRecorder === 'undefined') return ''
  return opcoes.find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Campo de mensagem do assistente, no jeito do WhatsApp: texto que cresce até 5 linhas e um botão redondo
 * que é microfone com o campo vazio e seta de enviar com texto. Gravando: tempo, lixeira e enviar (até 60 s).
 */
export function CaixaMensagem({ ocupado, aoEnviarTexto, aoEnviarAudio, aoErro }: {
  ocupado: boolean
  aoEnviarTexto: (texto: string) => void
  aoEnviarAudio: (audio: Blob) => void
  aoErro: (mensagem: string) => void
}) {
  const [texto, setTexto] = useState('')
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const campo = useRef<HTMLTextAreaElement>(null)
  const gravador = useRef<MediaRecorder | null>(null)
  const partes = useRef<Blob[]>([])
  const enviarAoParar = useRef(false)

  // O campo cresce com o texto, até 5 linhas
  useEffect(() => {
    const el = campo.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }, [texto])

  // Contador da gravação; no limite, envia sozinho
  useEffect(() => {
    if (!gravando) return
    const t = setInterval(() => setSegundos((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [gravando])
  useEffect(() => {
    if (gravando && segundos >= LIMITE_SEGUNDOS) parar(true)
  }, [segundos, gravando])

  // Fechou a tela gravando: solta o microfone
  useEffect(() => () => gravador.current?.stream.getTracks().forEach((t) => t.stop()), [])

  function enviarTexto() {
    const t = texto.trim()
    if (!t || ocupado) return
    aoEnviarTexto(t)
    setTexto('')
  }

  async function gravar() {
    const tipo = formatoDeAudio()
    if (!tipo || !navigator.mediaDevices?.getUserMedia) {
      aoErro('Este navegador não grava áudio. Escreva a mensagem.')
      return
    }
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      aoErro('Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.')
      return
    }
    const r = new MediaRecorder(stream, { mimeType: tipo })
    partes.current = []
    r.ondataavailable = (e) => { if (e.data.size) partes.current.push(e.data) }
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      if (enviarAoParar.current && partes.current.length) aoEnviarAudio(new Blob(partes.current, { type: tipo.split(';')[0] }))
    }
    gravador.current = r
    r.start()
    setSegundos(0)
    setGravando(true)
  }

  function parar(enviar: boolean) {
    enviarAoParar.current = enviar
    if (gravador.current?.state === 'recording') gravador.current.stop()
    gravador.current = null
    setGravando(false)
  }

  const botaoRedondo = 'w-12 h-12 shrink-0 rounded-full flex items-center justify-center disabled:opacity-50'
  const primario = { backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }

  if (gravando) {
    return (
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => parar(false)} aria-label="Cancelar o áudio" className={botaoRedondo} style={{ color: 'var(--color-gray)' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
          </svg>
        </button>
        <div className="flex-1 flex items-center gap-2 rounded-full px-4 min-h-[48px]" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: 'var(--color-error)' }} aria-hidden />
          <span className="text-sm tabular-nums" style={{ color: 'var(--color-text)' }}>{mmss(segundos)}</span>
          <span className="text-xs ml-auto" style={{ color: 'var(--color-gray)' }}>até {mmss(LIMITE_SEGUNDOS)}</span>
        </div>
        <button type="button" onClick={() => parar(true)} aria-label="Enviar o áudio" className={botaoRedondo} style={primario}>
          <IconeEnviar />
        </button>
      </div>
    )
  }

  const temTexto = texto.trim().length > 0
  return (
    <form onSubmit={(e) => { e.preventDefault(); enviarTexto() }} className="flex items-end gap-2">
      <textarea
        ref={campo}
        rows={1}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          // No computador, Enter envia e Shift+Enter quebra a linha
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
            e.preventDefault()
            enviarTexto()
          }
        }}
        maxLength={500}
        placeholder="Mensagem"
        aria-label="Mensagem para o assistente"
        className="flex-1 min-w-0 resize-none rounded-3xl px-4 py-3 text-base md:text-sm leading-6 outline-none"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
      />
      {temTexto ? (
        <button type="submit" disabled={ocupado} aria-label="Enviar" className={botaoRedondo} style={primario}>
          <IconeEnviar />
        </button>
      ) : (
        <button type="button" onClick={gravar} disabled={ocupado} aria-label="Gravar áudio" className={botaoRedondo} style={primario}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" />
          </svg>
        </button>
      )}
    </form>
  )
}

function IconeEnviar() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.99.99 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
    </svg>
  )
}
