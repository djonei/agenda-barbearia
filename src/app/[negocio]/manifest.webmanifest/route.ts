import { NextResponse } from 'next/server'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'

export async function GET(_req: Request, { params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  if (!b) return new NextResponse('Not found', { status: 404 })

  const bg = b.theme === 'light' ? '#faf6f3' : '#0a0a0a'
  return NextResponse.json(
    {
      name: b.name,
      short_name: b.name.length > 14 ? b.name.split(' ')[0] : b.name,
      description: `Agende seu horário na ${b.name}`,
      start_url: tenantPath(b.slug),
      scope: tenantPath(b.slug) + '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: bg,
      theme_color: bg,
      icons: [
        { src: tenantPath(b.slug, '/app-icon?s=192'), sizes: '192x192', type: 'image/png' },
        { src: tenantPath(b.slug, '/app-icon?s=512'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    { headers: { 'Content-Type': 'application/manifest+json' } }
  )
}
