'use client'

import BusinessLogo from '@/components/business-logo'

/** Moldura das telas de acesso (login, recuperar senha, nova senha). */
export function AuthCard({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-12">
      <div className="mb-8">
        <BusinessLogo align="center" />
      </div>
      <div
        className="w-full max-w-sm rounded-2xl p-8"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
      >
        <h1 className="text-4xl mb-2 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          {titulo}
        </h1>
        {subtitulo && (
          <p className="text-sm mb-8" style={{ color: 'var(--color-gray)' }}>
            {subtitulo}
          </p>
        )}
        {children}
      </div>
    </main>
  )
}

export function Campo({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>
        {label}
      </span>
      <input
        {...props}
        className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px] focus:border-[var(--color-primary)]"
        style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
      />
    </label>
  )
}

export function Aviso({ tipo, children }: { tipo: 'erro' | 'ok'; children: React.ReactNode }) {
  return (
    <div
      role={tipo === 'erro' ? 'alert' : 'status'}
      className="mb-6 rounded-lg px-4 py-3 text-sm"
      style={
        tipo === 'erro'
          ? { backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }
          : { backgroundColor: 'var(--color-surface-2)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }
      }
    >
      {children}
    </div>
  )
}

export function BotaoPrincipal({ carregando, children, ...props }: { carregando?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      disabled={carregando || props.disabled}
      className="w-full rounded-xl py-3 text-sm font-semibold mt-2 min-h-[48px] disabled:opacity-60 disabled:cursor-not-allowed"
      style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
    >
      {carregando ? (
        <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin align-middle" />
      ) : (
        children
      )}
    </button>
  )
}
