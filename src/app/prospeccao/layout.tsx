import type { Viewport } from 'next'
import { cssTemaPlataforma, SCRIPT_TEMA } from '@/lib/tema-painel'

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f4f0' },
    { media: '(prefers-color-scheme: dark)', color: '#121110' },
  ],
}

/** Tela interna da plataforma: segue o tema claro/escuro do aparelho (ou a escolha do botão sol/lua). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      <style dangerouslySetInnerHTML={{ __html: cssTemaPlataforma() }} />
      {children}
    </>
  )
}
