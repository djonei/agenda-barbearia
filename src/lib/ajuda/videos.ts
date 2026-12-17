import type { ArtigoAjuda, VideoAjuda } from './tipos'

/** Bucket público do Backblaze com os vídeos da Ajuda (mesmo endereço do publicar.py da skill video-de-ajuda) */
export const VIDEOS_URL = 'https://f005.backblazeb2.com/file/meunegocio-ajuda'

/** Endereço do vídeo e da capa */
export const urlDoVideo = (video: VideoAjuda) => `${VIDEOS_URL}/${video.arquivo}.mp4`
export const urlDaCapa = (video: VideoAjuda) => `${VIDEOS_URL}/${video.arquivo}.jpg`

/**
 * Impressão do texto que um vídeo da Ajuda mostra: título e texto das seções de `video.cobre`.
 * Mudou uma vírgula nessas seções, muda a impressão (FNV-1a de 32 bits, sem depender de crypto).
 */
export function impressaoDoVideo(artigo: ArtigoAjuda, video: VideoAjuda): string {
  const cobre = video.cobre
  const texto = cobre
    .map((id) => artigo.secoes.find((s) => s.id === id))
    .map((s) => (s ? `${s.titulo}\n${s.texto.trim()}` : ''))
    .join('\n---\n')
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** Vídeos marcados para regravar, para a lista da plataforma */
export function videosARefazer(artigos: ArtigoAjuda[]) {
  return artigos
    .flatMap((a) => (a.videos ?? []).filter((v) => v.refazer).map((v) => ({ artigo: a.titulo, slug: a.slug, video: v.titulo, motivo: v.refazer! })))
}

/** Vídeos que ainda não existem, com o nome do artigo, para a lista da plataforma */
export function videosAGravar(
  artigos: ArtigoAjuda[],
  lista: { artigo: string; secoes: string[]; titulo: string; motivo: string }[],
) {
  return lista.map((v) => ({
    artigo: artigos.find((a) => a.slug === v.artigo)?.titulo ?? v.artigo,
    slug: `${v.artigo}#${v.secoes[0]}`,
    video: v.titulo,
    motivo: v.motivo,
  }))
}
