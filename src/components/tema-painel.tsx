'use client'

import { useEffect, useSyncExternalStore, type CSSProperties } from 'react'
import { CHAVE_TEMA, type Tema } from '@/lib/tema-painel'

const EVENTO = 'tema-painel'
const MQ = '(prefers-color-scheme: dark)'

function doSistema(): Tema {
  return window.matchMedia(MQ).matches ? 'escuro' : 'claro'
}

function temaAtual(): Tema {
  const t = document.documentElement.dataset.tema
  return t === 'claro' || t === 'escuro' ? t : doSistema()
}

function assinar(avisar: () => void) {
  const mq = window.matchMedia(MQ)
  mq.addEventListener('change', avisar)
  window.addEventListener(EVENTO, avisar)
  return () => {
    mq.removeEventListener('change', avisar)
    window.removeEventListener(EVENTO, avisar)
  }
}

/** Botão sol/lua: alterna claro/escuro e lembra a escolha; escolher o mesmo do aparelho volta a seguir o aparelho. */
export function BotaoTema({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const tema = useSyncExternalStore(assinar, temaAtual, () => null)

  // Em navegação sem recarregar, o script do <head> não roda: aplica a escolha gravada aqui.
  useEffect(() => {
    try {
      const t = localStorage.getItem(CHAVE_TEMA)
      if (t === 'claro' || t === 'escuro') {
        document.documentElement.dataset.tema = t
        window.dispatchEvent(new Event(EVENTO))
      }
    } catch {}
  }, [])

  function alternar() {
    const novo: Tema = temaAtual() === 'escuro' ? 'claro' : 'escuro'
    try {
      if (novo === doSistema()) {
        delete document.documentElement.dataset.tema
        localStorage.removeItem(CHAVE_TEMA)
      } else {
        document.documentElement.dataset.tema = novo
        localStorage.setItem(CHAVE_TEMA, novo)
      }
    } catch {
      document.documentElement.dataset.tema = novo
    }
    window.dispatchEvent(new Event(EVENTO))
  }

  const rotulo = tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'
  return (
    <button type="button" onClick={alternar} aria-label={rotulo} title={rotulo} className={className} style={style}>
      {tema === 'escuro' ? <Sol /> : tema === 'claro' ? <Lua /> : <span className="block w-4 h-4" />}
    </button>
  )
}

function Sol() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  )
}

function Lua() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}
