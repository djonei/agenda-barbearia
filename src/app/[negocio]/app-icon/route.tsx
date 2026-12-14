import { ImageResponse } from 'next/og'
import { getBusiness } from '@/lib/business-server'
import { brandParts, initials } from '@/lib/brand'

// Ícone do app gerado a partir do nome e da cor do negócio: /<negocio>/app-icon?s=192
export async function GET(req: Request, { params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  const size = Math.min(Math.max(Number(new URL(req.url).searchParams.get('s')) || 192, 16), 512)
  const letter = (b && !b.logo_url ? initials(brandParts(b).core) : b?.name.trim().charAt(0).toUpperCase()) || '•'
  const bg = b?.primary_color || '#2d7a3a'
  const dark = (b?.theme ?? 'dark') === 'dark'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: dark ? '#0a0a0a' : '#ffffff',
        }}
      >
        <div
          style={{
            width: '84%',
            height: '84%',
            borderRadius: '50%',
            background: bg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            fontSize: size * (letter.length > 1 ? 0.36 : 0.48),
            fontWeight: 700,
          }}
        >
          {letter}
        </div>
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=86400' } }
  )
}
