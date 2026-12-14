import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getBusiness } from '@/lib/business-server'

// Imagem da prévia do link (WhatsApp, Instagram, Facebook): logo do negócio sobre o fundo do tema.
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Agende seu horário online'

async function logoDataUri(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    if (/^https:\/\//.test(url)) {
      const res = await fetch(url)
      if (!res.ok) return null
      const type = res.headers.get('content-type') || 'image/png'
      return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
    }
    // Só arquivos da pasta pública de logos
    if (!/^\/logos\/[a-z0-9-]+\.png$/.test(url)) return null
    const buf = await readFile(join(process.cwd(), 'public', url))
    return `data:image/png;base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

export default async function OgImage({ params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  const dark = (b?.theme ?? 'dark') === 'dark'
  const primary = b?.primary_color || '#c8a24a'
  const bg = dark ? '#0e0e0e' : '#faf7f3'
  const text = dark ? '#f5f1ea' : '#1c1a18'
  const logo = await logoDataUri(b?.logo_url ?? null)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: `radial-gradient(circle at 50% 42%, ${primary}${dark ? '33' : '16'} 0%, ${bg} 62%)`,
          backgroundColor: bg,
          padding: 60,
        }}
      >
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
          {logo ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <img src={logo} style={{ maxWidth: 860, maxHeight: 380, objectFit: 'contain' }} />
          ) : (
            <div style={{ fontSize: 84, fontWeight: 700, color: text, textAlign: 'center' }}>{b?.name ?? 'Agende online'}</div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ width: 60, height: 3, background: primary }} />
          <div style={{ fontSize: 38, fontWeight: 600, color: primary, letterSpacing: 1 }}>Agende seu horário online</div>
          <div style={{ width: 60, height: 3, background: primary }} />
        </div>
      </div>
    ),
    { ...size }
  )
}
