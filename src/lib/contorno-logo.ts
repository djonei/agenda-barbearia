import { luminance, PALETTES } from '@/lib/business'

/**
 * Contorno da logo em imagem: a logo tem cores fixas e pode ter sido feita para o outro fundo (o dono troca o tema
 * em Meu site). Só depois da troca de tema, a tela mede os pixels da logo e, se boa parte some no fundo novo, desenha
 * um contorno fino na cor oposta ao fundo. No tema original nada muda: há logos com partes escuras de propósito
 * no fundo escuro (selo preenchido), e elas não podem ganhar contorno.
 */

type Tema = 'dark' | 'light'

/** Pixels quase opacos com contraste menor que este, contra o fundo, contam como "somem". */
const CONTRASTE_MINIMO = 1.6
/** A partir desta parte dos pixels sumindo, a logo ganha o contorno. */
const PARTE_QUE_SOME = 0.15

function contrasteEntre(l1: number, l2: number) {
  const [a, b] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (a + 0.05) / (b + 0.05)
}

function canal(v: number) {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/** RGBA da imagem (como o getImageData devolve): a logo precisa de contorno sobre este fundo? */
export function precisaContorno(rgba: ArrayLike<number>, fundo: string): boolean {
  const lf = luminance(fundo)
  let opacos = 0
  let somem = 0
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue
    opacos++
    const l = 0.2126 * canal(rgba[i]) + 0.7152 * canal(rgba[i + 1]) + 0.0722 * canal(rgba[i + 2])
    if (contrasteEntre(l, lf) < CONTRASTE_MINIMO) somem++
  }
  return opacos > 0 && somem / opacos >= PARTE_QUE_SOME
}

/** Filtro CSS do contorno: 1 px em volta das formas, na cor oposta ao fundo do site. */
export function filtroDoContorno(tema: Tema): string {
  const cor = tema === 'light' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)'
  return ['1px 0', '-1px 0', '0 1px', '0 -1px'].map((d) => `drop-shadow(${d} 0 ${cor})`).join(' ')
}

export const fundoDoTema = (tema: Tema) => PALETTES[tema].bg

const medidas = new Map<string, Promise<boolean>>()

/** Mede a logo (reduzida, no navegador) contra o fundo do tema. Falha ao ler a imagem = sem contorno. */
export function medirLogo(url: string, tema: Tema): Promise<boolean> {
  const chave = `${tema}|${url}`
  let m = medidas.get(chave)
  if (!m) {
    m = new Promise<boolean>((resolve) => {
      const img = new window.Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          const escala = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight))
          const l = Math.max(1, Math.round(img.naturalWidth * escala))
          const a = Math.max(1, Math.round(img.naturalHeight * escala))
          const tela = document.createElement('canvas')
          tela.width = l
          tela.height = a
          const ctx = tela.getContext('2d', { willReadFrequently: true })!
          ctx.drawImage(img, 0, 0, l, a)
          resolve(precisaContorno(ctx.getImageData(0, 0, l, a).data, fundoDoTema(tema)))
        } catch {
          resolve(false)
        }
      }
      img.onerror = () => resolve(false)
      img.src = url
    })
    medidas.set(chave, m)
  }
  return m
}
