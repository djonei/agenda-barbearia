'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useTenantHref } from '@/components/business-context'
import BusinessLogo from '@/components/business-logo'
import { BotaoTema } from '@/components/tema-painel'

export interface AdminUser {
  name: string
  email: string
  avatarUrl: string | null
  /** Acesso de suporte do administrador da plataforma */
  suporte?: boolean
}

interface Props {
  me: AdminUser
  children: React.ReactNode
}

const NAV_ITEMS = [
  { href: '/admin/agenda', label: 'Agenda', icon: CalendarIcon },
  { href: '/admin/clientes', label: 'Clientes', icon: ClientesIcon },
  { href: '/admin/relatorios', label: 'Relatórios', icon: RelatoriosIcon },
  { href: '/admin/servicos', label: 'Serviços', icon: ScissorsIcon },
  { href: '/admin/equipe', label: 'Equipe', icon: TeamIcon },
  { href: '/admin/configuracoes', label: 'Meu site', icon: SettingsIcon },
]

export default function AdminShell({ me, children }: Props) {
  const pathname = usePathname()
  const supabase = createClient()
  const tenantHref = useTenantHref()
  const navItems = NAV_ITEMS.map((i) => ({ ...i, href: tenantHref(i.href) }))

  async function handleLogout() {
    await supabase.auth.signOut()
    window.location.href = tenantHref('/login')
  }

  return (
    <div className="min-h-dvh flex">
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex flex-col w-60 fixed top-[var(--faixa-demo,0px)] bottom-0 left-0 z-20"
        style={{ backgroundColor: 'var(--color-surface)', borderRight: '1px solid var(--color-border)' }}
      >
        {/* Logo */}
        <div className="p-5 flex items-center justify-center" style={{ borderBottom: '1px solid var(--color-border)', backgroundColor: 'var(--logo-fundo, transparent)' }}>
          <BusinessLogo size="sm" />
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-3 flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
                style={{
                  backgroundColor: isActive ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)' : 'transparent',
                  color: isActive ? 'var(--color-accent)' : 'var(--color-gray)',
                }}
              >
                <item.icon active={isActive} />
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Barber info + logout */}
        <div className="p-4" style={{ borderTop: '1px solid var(--color-border)' }}>
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 overflow-hidden"
              style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
            >
              {me.avatarUrl ? (
                <Image src={me.avatarUrl} alt={me.name} width={36} height={36} className="rounded-full object-cover w-full h-full" />
              ) : (
                me.name.charAt(0)
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: 'var(--color-text)' }}>
                {me.name}
              </p>
              <p className="text-[10px] truncate" style={{ color: 'var(--color-gray)' }}>
                {me.email}
              </p>
              {me.suporte && <SeloSuporte />}
            </div>
          </div>
          <div className="flex gap-2">
            <BotaoTema
              className="px-2.5 py-2 rounded-lg flex items-center justify-center transition-colors"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            />
            <Link
              href={tenantHref('/?bypass=1')}
              target="_blank"
              rel="noopener"
              className="flex-1 text-xs py-2 rounded-lg text-center transition-colors"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            >
              Ver site
            </Link>
            <button
              onClick={handleLogout}
              className="flex-1 text-xs py-2 rounded-lg transition-colors"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            >
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0 md:ml-60 pb-20 md:pb-0">
        {/* Mobile top bar */}
        <header
          className="md:hidden sticky top-[var(--faixa-demo,0px)] z-10 px-4 py-3 flex items-center justify-between"
          style={{ backgroundColor: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 overflow-hidden"
              style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
            >
              {me.avatarUrl ? (
                <Image src={me.avatarUrl} alt={me.name} width={32} height={32} className="rounded-full object-cover w-full h-full" />
              ) : (
                me.name.charAt(0)
              )}
            </div>
            <span className="text-sm font-medium truncate" style={{ color: 'var(--color-text)' }}>
              {me.name}
            </span>
            {me.suporte && <SeloSuporte />}
          </div>
          <div className="flex items-center gap-2">
            <BotaoTema
              className="px-2 py-1.5 rounded-lg flex items-center justify-center"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            />
            <Link
              href={tenantHref('/?bypass=1')}
              target="_blank"
              rel="noopener"
              className="text-xs px-3 py-1.5 rounded-lg"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            >
              Ver site
            </Link>
            <button
              onClick={handleLogout}
              className="text-xs px-3 py-1.5 rounded-lg"
              style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
            >
              Sair
            </button>
          </div>
        </header>

        {children}
      </div>

      {/* Mobile Bottom Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-20 flex items-center justify-around py-2"
        style={{ backgroundColor: 'var(--color-surface)', borderTop: '1px solid var(--color-border)' }}
      >
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex-1 min-w-0 flex flex-col items-center gap-1 px-0.5 py-1"
            >
              <item.icon active={isActive} />
              <span
                className="text-[10px] font-medium truncate max-w-full"
                style={{ color: isActive ? 'var(--color-accent)' : 'var(--color-gray)' }}
              >
                {item.label}
              </span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

function SeloSuporte() {
  return (
    <span
      className="inline-block mt-1 shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded"
      style={{ backgroundColor: '#fff4d6', color: '#5c4400' }}
      title="Você está no painel deste negócio como administrador da plataforma"
    >
      Suporte
    </span>
  )
}

/* --- Icons --- */

function CalendarIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}

function RelatoriosIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="20" x2="20" y2="20" />
      <rect x="5" y="11" width="3" height="6" rx="1" />
      <rect x="10.5" y="6" width="3" height="11" rx="1" />
      <rect x="16" y="9" width="3" height="8" rx="1" />
    </svg>
  )
}

function ClientesIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2.5" />
      <path d="M5 17c.6-2 2.2-3 4-3s3.4 1 4 3" />
      <line x1="15" y1="9" x2="18" y2="9" />
      <line x1="15" y1="13" x2="18" y2="13" />
    </svg>
  )
}

function ScissorsIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <line x1="20" y1="4" x2="8.12" y2="15.88" />
      <line x1="14.47" y1="14.48" x2="20" y2="20" />
      <line x1="8.12" y1="8.12" x2="12" y2="12" />
    </svg>
  )
}

function TeamIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}

function SettingsIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}
