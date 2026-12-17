import type { ArtigoAjuda } from './tipos'

/**
 * Impressão do texto que um vídeo da Ajuda mostra: título e texto das seções de `video.cobre`.
 * Mudou uma vírgula nessas seções, muda a impressão (FNV-1a de 32 bits, sem depender de crypto).
 */
export function impressaoDoVideo(artigo: ArtigoAjuda): string {
  const cobre = artigo.video?.cobre ?? []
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
    .filter((a) => a.video?.refazer)
    .map((a) => ({ artigo: a.titulo, slug: a.slug, video: a.video!.titulo, motivo: a.video!.refazer! }))
}
