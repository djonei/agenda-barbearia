import type { Business } from '@/lib/business'
import { brandParts, categoryIcon, ICONS, initials } from '@/lib/brand'
import type { createClient } from '@/lib/supabase/client'

/**
 * Ícone do app (tela inicial do celular e aba do navegador).
 * Só roda no navegador: desenha a logo do negócio num PNG que vai como referência para a geração
 * (Edge Function gerar-icone) e prepara o ícone enviado pelo dono em Meu site.
 */

export type DadosDoIcone = Pick<
  Business,
  'id' | 'name' | 'category' | 'theme' | 'primary_color' | 'logo_url' | 'brand_core' | 'brand_descriptor'
>

const FUNDO = { dark: '#0e0e0e', light: '#faf7f3' } as const
const TEXTO = { dark: '#f5f1ea', light: '#1c1a18' } as const

/** Regras do ícone enviado pelo dono. */
export const ICONE_TIPOS = ['image/png', 'image/jpeg', 'image/webp']
export const ICONE_LIMITE = 5 * 1024 * 1024
export const ICONE_MINIMO = 512

export function iniciaisDoIcone(b: DadosDoIcone): string {
  return initials(brandParts(b).core) || b.name.trim().slice(0, 1).toUpperCase()
}

function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('imagem'))
    img.src = src
  })
}

/** Selo da logo gerada pelo site (variação 1), com as cores já resolvidas, para virar imagem. */
function seloSvg(b: DadosDoIcone): string {
  const dark = b.theme !== 'light'
  const cor = b.primary_color || '#b8862f'
  const mono = initials(brandParts(b).core) || b.name.slice(0, 1).toUpperCase()
  const aneis = dark
    ? `<circle cx="50" cy="50" r="47" fill="none" stroke="${cor}" stroke-width="2.6"/>` +
      `<circle cx="50" cy="50" r="40.5" fill="none" stroke="${cor}" stroke-width="0.9" stroke-opacity="0.7"/>`
    : `<circle cx="50" cy="50" r="47" fill="#ffffff" stroke="${cor}" stroke-width="1.4"/>` +
      `<circle cx="50" cy="50" r="42" fill="none" stroke="${cor}" stroke-width="0.6" stroke-dasharray="1.5 3"/>`
  const texto =
    `<text x="50" y="${mono.length > 1 ? 57 : 59}" text-anchor="middle" fill="${dark ? TEXTO.dark : cor}" ` +
    `font-family="Georgia, 'Times New Roman', serif" font-size="${mono.length > 1 ? 33 : 42}" ` +
    `font-weight="${dark ? 700 : 400}" font-style="${dark ? 'normal' : 'italic'}">${mono}</text>`
  const icone =
    `<g transform="translate(42.5 66) scale(0.62)" fill="none" stroke="${cor}" stroke-width="1.8" ` +
    `stroke-linecap="round" stroke-linejoin="round">${ICONS[categoryIcon(b.category)]}</g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100">${aneis}${texto}${icone}</svg>`
}

/** PNG (data URL) com a logo do negócio sobre a cor de fundo do site; sem logo enviada, o selo da logo gerada. */
export async function referenciaDoIcone(b: DadosDoIcone): Promise<string> {
  const fundo = FUNDO[b.theme === 'light' ? 'light' : 'dark']
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  if (b.logo_url) {
    const img = await carregar(b.logo_url)
    canvas.width = 1024
    canvas.height = 512
    ctx.fillStyle = fundo
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const escala = Math.min((canvas.width * 0.9) / img.width, (canvas.height * 0.9) / img.height)
    const l = img.width * escala
    const a = img.height * escala
    ctx.drawImage(img, (canvas.width - l) / 2, (canvas.height - a) / 2, l, a)
  } else {
    const url = URL.createObjectURL(new Blob([seloSvg(b)], { type: 'image/svg+xml' }))
    try {
      const img = await carregar(url)
      canvas.width = 512
      canvas.height = 512
      ctx.fillStyle = fundo
      ctx.fillRect(0, 0, 512, 512)
      ctx.drawImage(img, 0, 0, 512, 512)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  return canvas.toDataURL('image/png')
}

/**
 * Gera 3 ícones a partir da logo atual (Edge Function gerar-icone, só o administrador da plataforma) e já deixa um em uso.
 * Erro "sem_chave" = falta a chave da OpenAI no Supabase; outros trazem o detalhe da função.
 */
export async function gerarIconeDoNegocio(supabase: ReturnType<typeof createClient>, businessId: string, instrucoes?: string) {
  const { data: b, error: erroLeitura } = await supabase
    .from('businesses')
    .select('id, name, category, theme, primary_color, logo_url, brand_core, brand_descriptor')
    .eq('id', businessId)
    .single()
  if (erroLeitura || !b) throw new Error('leitura')
  const referencia = await referenciaDoIcone(b as DadosDoIcone)
  const { error } = await supabase.functions.invoke('gerar-icone', {
    body: {
      business_id: businessId,
      referencia,
      iniciais: iniciaisDoIcone(b as DadosDoIcone),
      instrucoes: instrucoes?.trim() || undefined,
    },
  })
  if (error) {
    const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(corpo?.erro === 'sem_chave' ? 'sem_chave' : corpo?.detalhe || corpo?.erro || error.message)
  }
}

/** Confere o ícone enviado pelo dono e devolve um PNG 512×512; o erro diz o que está fora do padrão. */
export async function prepararIcone(file: File): Promise<Blob> {
  if (!ICONE_TIPOS.includes(file.type)) throw new Error('tipo')
  if (file.size > ICONE_LIMITE) throw new Error('tamanho')
  const url = URL.createObjectURL(file)
  try {
    const img = await carregar(url)
    if (Math.abs(img.width - img.height) > Math.max(img.width, img.height) * 0.02) throw new Error('quadrada')
    if (Math.min(img.width, img.height) < ICONE_MINIMO) throw new Error('pequena')
    const canvas = document.createElement('canvas')
    canvas.width = ICONE_MINIMO
    canvas.height = ICONE_MINIMO
    canvas.getContext('2d')!.drawImage(img, 0, 0, ICONE_MINIMO, ICONE_MINIMO)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('conversao'))), 'image/png')
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
