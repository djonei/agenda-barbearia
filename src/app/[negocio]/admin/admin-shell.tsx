'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createClient, definirSomenteLeitura, EVENTO_DEMO_BLOQUEADO, MSG_DEMO_BLOQUEADO } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import BusinessLogo from '@/components/business-logo'
import { BotaoTema } from '@/components/tema-painel'
import { VisitanteContext } from '@/components/admin/visitante'

export interface AdminUser {
  name: string
  email: string
  avatarUrl: string | null
  /** Acesso de suporte do administrador da plataforma */
  suporte?: boolean
  /** Esconde Relatórios e Histórico (recepção) */
  semRelatorios?: boolean
  /** Visitante sem login no painel de uma demonstração: vê tudo, nada é salvo */
  visitante?: boolean
}

interface Props {
  me: AdminUser
  children: React.ReactNode
}

type Icone = (p: { active: boolean }) => React.JSX.Element
interface ItemNav { href: string; label: string; icon: Icone }
/** Um item solto ou um grupo (acordeão no computador; painel que sobe de baixo no celular) */
type EntradaNav = ItemNav | { grupo: string; icon: Icone; itens: ItemNav[] }

const NAV: EntradaNav[] = [
  { href: '/admin/agenda', label: 'Agenda', icon: CalendarIcon },
  {
    grupo: 'Gerencial', icon: RelatoriosIcon, itens: [
      { href: '/admin/clientes', label: 'Clientes', icon: ClientesIcon },
      { href: '/admin/relatorios', label: 'Relatórios', icon: RelatoriosIcon },
      { href: '/admin/ausencias', label: 'Ausências', icon: AusenciaIcon },
      { href: '/admin/historico', label: 'Histórico', icon: HistoricoIcon },
    ],
  },
  {
    grupo: 'Administrativo', icon: TeamIcon, itens: [
      { href: '/admin/servicos', label: 'Serviços', icon: ScissorsIcon },
      { href: '/admin/equipe', label: 'Equipe', icon: TeamIcon },
    ],
  },
  { href: '/admin/configuracoes', label: 'Meu site', icon: SettingsIcon },
]

/** Telas que a recepção não vê (faturamento e histórico das configurações) */
const SEM_RECEPCAO = ['/admin/relatorios', '/admin/historico']

const ehGrupo = (e: EntradaNav): e is Extract<EntradaNav, { grupo: string }> => 'grupo' in e

export default function AdminShell({ me, children }: Props) {
  const pathname = usePathname()
  const supabase = createClient()
  const tenantHref = useTenantHref()
  const business = useBusiness()
  const ajustar = (i: ItemNav): ItemNav => ({ ...i, href: tenantHref(i.href) })
  const nav = NAV.map((e) => (ehGrupo(e)
    ? { ...e, itens: e.itens.filter((i) => !(me.semRelatorios && SEM_RECEPCAO.includes(i.href))).map(ajustar) }
    : ajustar(e)
  )).filter((e) => !ehGrupo(e) || e.itens.length > 0)
  // Ajuda fica fora da barra de baixo do celular (lá ela é o "?" do topo)
  const ajuda: ItemNav = { href: tenantHref('/admin/ajuda'), label: 'Ajuda', icon: AjudaIcon }
  const ativo = (href: string) => pathname.startsWith(href)
  const grupoAtivo = (e: EntradaNav) => ehGrupo(e) && e.itens.some((i) => ativo(i.href))

  // Computador: grupos abertos (o da tela atual sempre abre). Celular: painel do grupo tocado
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(nav.filter(grupoAtivo).map((e) => (e as { grupo: string }).grupo)))
  const [painel, setPainel] = useState<string | null>(null)
  useEffect(() => {
    setPainel(null) // eslint-disable-line react-hooks/set-state-in-effect -- fecha o painel ao trocar de tela
    const atual = nav.find(grupoAtivo)
    if (atual && ehGrupo(atual)) setAbertos((a) => (a.has(atual.grupo) ? a : new Set(a).add(atual.grupo)))
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  function alternar(grupo: string) {
    setAbertos((a) => {
      const n = new Set(a)
      if (n.has(grupo)) n.delete(grupo)
      else n.add(grupo)
      return n
    })
  }
  const grupoDoPainel = nav.find((e) => ehGrupo(e) && e.grupo === painel) as Extract<EntradaNav, { grupo: string }> | undefined

  // Demonstração aberta: gravações recusadas no próprio app, com um aviso rápido quando alguém tenta salvar
  const [avisoDemo, setAvisoDemo] = useState(false)
  useEffect(() => {
    definirSomenteLeitura(!!me.visitante)
    if (!me.visitante) return
    let t: ReturnType<typeof setTimeout> | undefined
    const mostrar = () => {
      setAvisoDemo(true)
      clearTimeout(t)
      t = setTimeout(() => setAvisoDemo(false), 4000)
    }
    window.addEventListener(EVENTO_DEMO_BLOQUEADO, mostrar)
    return () => { window.removeEventListener(EVENTO_DEMO_BLOQUEADO, mostrar); clearTimeout(t) }
  }, [me.visitante])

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
        {/* Logo em imagem tem cores fixas: no tema oposto ao do site fica num cartão arredondado na cor original
            (no mesmo tema o cartão é transparente). A logo gerada pelo site segue o tema do painel. */}
        <div className="px-4 pt-5 pb-4 flex items-center justify-center" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div
            className={business.logo_url ? 'rounded-2xl px-4 py-3 flex items-center justify-center' : 'flex items-center justify-center'}
            style={business.logo_url ? { backgroundColor: 'var(--logo-fundo, transparent)' } : undefined}
          >
            <BusinessLogo size="sm" />
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-3 flex flex-col gap-1 overflow-y-auto">
          {nav.map((e) => {
            if (!ehGrupo(e)) return <ItemLateral key={e.href} item={e} ativo={ativo(e.href)} />
            const aberto = abertos.has(e.grupo)
            const temAtivo = grupoAtivo(e)
            return (
              <div key={e.grupo}>
                <button
                  onClick={() => alternar(e.grupo)}
                  aria-expanded={aberto}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
                  style={{ color: temAtivo ? 'var(--color-text)' : 'var(--color-gray)' }}
                >
                  <e.icon active={temAtivo} />
                  <span className="flex-1 text-left">{e.grupo}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                    style={{ transform: aberto ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                {aberto && (
                  <div className="flex flex-col gap-0.5 ml-4 pl-3 mb-1" style={{ borderLeft: '1px solid var(--color-border)' }}>
                    {e.itens.map((i) => <ItemLateral key={i.href} item={i} ativo={ativo(i.href)} compacto />)}
                  </div>
                )}
              </div>
            )
          })}
          <div className="mt-auto pt-2">
            <ItemLateral item={ajuda} ativo={ativo(ajuda.href)} />
          </div>
        </nav>

        {/* Barber info + logout */}
        <div className="p-4" style={{ borderTop: '1px solid var(--color-border)' }}>
          {!me.visitante && <div className="flex items-center gap-3 mb-3">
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
          </div>}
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
            {!me.visitante && (
              <button
                onClick={handleLogout}
                className="flex-1 text-xs py-2 rounded-lg transition-colors"
                style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
              >
                Sair
              </button>
            )}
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
          {me.visitante ? <span /> : <div className="flex items-center gap-2 min-w-0">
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
          </div>}
          <div className="flex items-center gap-2">
            <Link
              href={ajuda.href}
              aria-label="Ajuda"
              className="px-2 py-1.5 rounded-lg flex items-center justify-center"
              style={{ border: `1px solid ${ativo(ajuda.href) ? 'var(--color-primary)' : 'var(--color-border)'}` }}
            >
              <AjudaIcon active={ativo(ajuda.href)} tamanho={16} />
            </Link>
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
            {!me.visitante && (
              <button
                onClick={handleLogout}
                className="text-xs px-3 py-1.5 rounded-lg"
                style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
              >
                Sair
              </button>
            )}
          </div>
        </header>

        {me.visitante && (
          <div
            className="px-4 py-2.5 text-sm text-center"
            style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 14%, var(--color-surface))', color: 'var(--color-text)', borderBottom: '1px solid var(--color-border)' }}
          >
            <strong>Painel de demonstração:</strong> navegue à vontade. Nada do que você mudar é salvo.
          </div>
        )}
        <VisitanteContext.Provider value={!!me.visitante}>
          {children}
        </VisitanteContext.Provider>
      </div>

      {avisoDemo && (
        <div
          role="status"
          className="fixed z-50 left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 px-4 py-3 rounded-xl text-sm font-medium shadow-lg max-w-[90vw] text-center"
          style={{ backgroundColor: 'var(--color-text)', color: 'var(--color-bg)' }}
        >
          {MSG_DEMO_BLOQUEADO}
        </div>
      )}

      {/* Celular: painel do grupo, sobe de baixo */}
      {grupoDoPainel && (
        <div className="md:hidden fixed inset-0 z-30" onClick={() => setPainel(null)}>
          <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} />
          <div
            role="dialog"
            aria-label={grupoDoPainel.grupo}
            className="absolute left-0 right-0 bottom-0 rounded-t-2xl px-4 pt-3 pb-24"
            style={{ backgroundColor: 'var(--color-surface)', borderTop: '1px solid var(--color-border)' }}
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ backgroundColor: 'var(--color-border)' }} />
            <p className="text-xs font-semibold uppercase tracking-wide mb-2 px-1" style={{ color: 'var(--color-gray)' }}>{grupoDoPainel.grupo}</p>
            <div className="flex flex-col gap-1">
              {grupoDoPainel.itens.map((i) => {
                const a = ativo(i.href)
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    onClick={() => setPainel(null)}
                    className="flex items-center gap-3 px-3 py-3.5 rounded-xl text-sm font-medium"
                    style={{
                      backgroundColor: a ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)' : 'var(--color-surface-2)',
                      color: a ? 'var(--color-accent)' : 'var(--color-text)',
                    }}
                  >
                    <i.icon active={a} />
                    {i.label}
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around py-2"
        style={{ backgroundColor: 'var(--color-surface)', borderTop: '1px solid var(--color-border)' }}
      >
        {nav.map((e) => {
          const destaque = ehGrupo(e) ? grupoAtivo(e) || painel === e.grupo : ativo(e.href) && !painel
          const conteudo = (
            <>
              <e.icon active={destaque} />
              <span className="text-[10px] font-medium truncate max-w-full" style={{ color: destaque ? 'var(--color-accent)' : 'var(--color-gray)' }}>
                {ehGrupo(e) ? e.grupo : e.label}
              </span>
            </>
          )
          return ehGrupo(e) ? (
            <button
              key={e.grupo}
              onClick={() => setPainel(painel === e.grupo ? null : e.grupo)}
              aria-expanded={painel === e.grupo}
              className="flex-1 min-w-0 flex flex-col items-center gap-1 px-0.5 py-1"
            >
              {conteudo}
            </button>
          ) : (
            <Link key={e.href} href={e.href} className="flex-1 min-w-0 flex flex-col items-center gap-1 px-0.5 py-1">
              {conteudo}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

function ItemLateral({ item, ativo, compacto }: { item: ItemNav; ativo: boolean; compacto?: boolean }) {
  return (
    <Link
      href={item.href}
      className={`flex items-center gap-3 rounded-xl text-sm font-medium transition-colors ${compacto ? 'px-3 py-2.5' : 'px-4 py-3'}`}
      style={{
        backgroundColor: ativo ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)' : 'transparent',
        color: ativo ? 'var(--color-accent)' : 'var(--color-gray)',
      }}
    >
      <item.icon active={ativo} />
      {item.label}
    </Link>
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

function AjudaIcon({ active, tamanho = 20 }: { active: boolean; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}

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

function HistoricoIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <polyline points="3 3 3 8 8 8" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  )
}

function AusenciaIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke={active ? 'var(--color-accent)' : 'var(--color-gray)'}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="9" y1="14" x2="15" y2="19" />
      <line x1="15" y1="14" x2="9" y2="19" />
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
