/**
 * Central de Ajuda do painel: artigos (um por tela), divididos em seções, com perguntas frequentes
 * que apontam para a seção que responde. O texto das seções usa um Markdown reduzido (ver texto-ajuda.tsx):
 * parágrafos, listas com "- " ou "1. ", **negrito** e "> " para dica.
 */

/** Quem está no painel: dono, profissional (tem agenda própria) ou recepção (acesso sem profissional ligado) */
export type Perfil = 'dono' | 'profissional' | 'recepcao'

export interface SecaoAjuda {
  /** Âncora da seção na página do artigo */
  id: string
  titulo: string
  texto: string
  /** Só para esses perfis (sem o campo, todos veem) */
  perfis?: Perfil[]
}

export interface PerguntaAjuda {
  pergunta: string
  resposta: string
  /** Seção do artigo que explica em detalhe */
  secao: string
  perfis?: Perfil[]
}

export interface ArtigoAjuda {
  slug: string
  titulo: string
  /** Uma ou duas frases: aparece no card da lista */
  resumo: string
  /** Tela do painel explicada pelo artigo (ex.: '/admin/agenda'); liga o "?" da tela ao artigo */
  tela?: string
  perfis?: Perfil[]
  /** Palavras que o cliente pode usar para procurar e que não aparecem no texto */
  palavras: string[]
  secoes: SecaoAjuda[]
  perguntas: PerguntaAjuda[]
  /** Vídeos curtos (verticais), guardados no Backblaze, um por tarefa da tela, na ordem em que aparecem no fim do artigo */
  videos?: VideoAjuda[]
}

/**
 * Vídeo de um artigo. A trava em tests/ajuda-videos.test.ts compara `conferido` com a impressão do texto das
 * seções de `cobre`: mudou o texto, a publicação para até alguém decidir se o vídeo precisa ser refeito.
 */
export type VideoAjuda = {
  /** Nome do arquivo no bucket, sem extensão (<nome>-<impressão>): .mp4 é o vídeo e .jpg a capa. Ver urlDoVideo */
  arquivo: string
  titulo: string
  /** Seções do artigo que o vídeo mostra (ids de `secoes`) */
  cobre: string[]
  /** Impressão do texto dessas seções quando o vídeo foi conferido pela última vez (impressaoDoVideo) */
  conferido: string
  /** Preenchido quando o vídeo precisa ser regravado: o que mudou na tela. Tirar ao subir o vídeo novo */
  refazer?: string
}

export const podeVer = (perfis: Perfil[] | undefined, perfil: Perfil | null) =>
  !perfis || !perfil || perfis.includes(perfil)
