import { ImageResponse } from 'next/og'
import { getBusiness } from '@/lib/business-server'
import { brandParts, initials } from '@/lib/brand'

/** Ícone criado para o negócio (businesses.icone_url) como data URI; só da pasta pública /icones ou do armazenamento do Supabase. */
async function iconeDoNegocio(url: string | null, base: string): Promise<string | null> {
  const armazenamento = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`
  if (!url || !(url.startsWith(armazenamento) || /^\/icones\/[a-z0-9-]+\.png$/.test(url))) return null
  try {
    const res = await fetch(new URL(url, base))
    if (!res.ok) return null
    const type = res.headers.get('content-type') || 'image/png'
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
  } catch {
    return null
  }
}

// Ícone do app: o criado para o negócio ou, sem ele, a inicial na cor do negócio: /<negocio>/app-icon?s=192
export async function GET(req: Request, { params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  const busca = new URL(req.url).searchParams
  const size = Math.min(Math.max(Number(busca.get('s')) || 192, 16), 512)
  // Com versão no endereço o arquivo não muda: o navegador pode guardar por 1 ano
  const cache = busca.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'

  const icone = await iconeDoNegocio(b?.icone_url ?? null, req.url)
  if (icone) {
    return new ImageResponse(
      // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element
      <img src={icone} width={size} height={size} />,
      { width: size, height: size, headers: { 'Cache-Control': cache } }
    )
  }

  const letter = (b && initials(brandParts(b).core)) || '•'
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
