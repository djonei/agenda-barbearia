'use client'

import { useBusiness, useTenantHref } from '@/components/business-context'

function onlyDigits(v: string) {
  return v.replace(/\D/g, '')
}

export default function SiteFooter() {
  const b = useBusiness()
  const href = useTenantHref()
  const instagram = b.instagram?.replace(/^@/, '')
  const address = [b.address, b.neighborhood].filter(Boolean).join(' — ')
  const mapsUrl = b.maps_url || (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${address}, ${b.city}`)}` : null)

  return (
    <footer
      className="px-4 py-6 mt-8 text-center flex flex-col items-center gap-3"
      style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
    >
      {b.whatsapp && (
        <a
          href={`https://wa.me/${onlyDigits(b.whatsapp)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs flex items-center justify-center gap-2 hover:opacity-80"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
          </svg>
          WhatsApp
        </a>
      )}

      {instagram && (
        <a
          href={`https://instagram.com/${instagram}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs flex items-center justify-center gap-2 hover:opacity-80"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
            <circle cx="12" cy="12" r="4"/>
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
          </svg>
          @{instagram}
        </a>
      )}

      {address && (
        <a
          href={mapsUrl ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs flex items-center justify-center gap-2 hover:opacity-80"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
          {address}{b.city ? `, ${b.city}` : ''}
        </a>
      )}

      {b.phone && (
        <a
          href={`tel:+55${onlyDigits(b.phone)}`}
          className="text-xs flex items-center justify-center gap-2 hover:opacity-80"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
          </svg>
          {b.phone}
        </a>
      )}

      {b.status !== 'demo' && (
        <a href={href('/privacidade')} className="text-xs hover:opacity-80">
          Política de Privacidade
        </a>
      )}

      <a
        href={`https://www.meunegocio.vip/?ref=${b.slug}`}
        target="_blank"
        rel="noopener"
        className="mt-3 inline-flex items-center gap-1.5 text-[11px] opacity-70 hover:opacity-100 transition-opacity"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/icone-32.png" alt="" width={16} height={16} className="rounded" />
        Site criado por <span className="font-semibold">meunegocio.vip</span>
      </a>
    </footer>
  )
}
