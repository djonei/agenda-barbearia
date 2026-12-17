'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { filtroDoContorno, medirLogo } from '@/lib/contorno-logo'

type Tema = 'dark' | 'light'

/**
 * Filtro CSS do contorno da logo em imagem sobre o fundo do tema, ou nada se ela não some no fundo.
 * `trocado`: o dono trocou o tema (temaTrocado); sem troca, a logo fica como é.
 */
export function useContornoDaLogo(url: string | null | undefined, tema: Tema, trocado: boolean): string | undefined {
  const [medida, setMedida] = useState<{ chave: string; contorno: boolean } | null>(null)
  const chave = `${tema}|${url ?? ''}`

  useEffect(() => {
    if (!url || !trocado) return
    let vivo = true
    medirLogo(url, tema).then((contorno) => {
      if (vivo) setMedida({ chave: `${tema}|${url}`, contorno })
    })
    return () => { vivo = false }
  }, [url, tema, trocado])

  return url && trocado && medida?.chave === chave && medida.contorno ? filtroDoContorno(tema) : undefined
}

/** <img> da logo com o contorno automático (para páginas montadas no servidor, como a Como funciona). */
export function LogoComContorno({
  src,
  tema,
  trocado,
  alt,
  className,
  style,
}: {
  src: string
  tema: Tema
  trocado: boolean
  alt: string
  className?: string
  style?: CSSProperties
}) {
  const filtro = useContornoDaLogo(src, tema, trocado)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} style={{ ...style, filter: filtro }} />
}
