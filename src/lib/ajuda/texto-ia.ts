import { podeVer, type ArtigoAjuda, type Perfil } from './tipos'

/**
 * Texto da Central de Ajuda que o assistente (IA) recebe junto com a pergunta: só os artigos, seções e
 * perguntas que valem para o perfil de quem pergunta. Cada seção leva a referência "slug#secao", que o
 * assistente devolve como fonte e o painel transforma em link. Servido por /api/ajuda?perfil=...
 */
export function textoDaAjudaParaIA(artigos: ArtigoAjuda[], perfil: Perfil): string {
  return artigos
    .filter((a) => podeVer(a.perfis, perfil))
    .map((a) => {
      const secoes = a.secoes
        .filter((s) => podeVer(s.perfis, perfil))
        .map((s) => `### ${s.titulo} [${a.slug}#${s.id}]\n${s.texto.trim()}`)
      const perguntas = a.perguntas
        .filter((p) => podeVer(p.perfis, perfil))
        .map((p) => `- ${p.pergunta} → ${p.resposta} [${a.slug}#${p.secao}]`)
      return [
        `## ${a.titulo} [${a.slug}]`,
        a.resumo,
        ...secoes,
        perguntas.length ? `### Perguntas frequentes\n${perguntas.join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
    })
    .join('\n\n---\n\n')
}

/**
 * Ajusta a resposta do assistente ao Markdown reduzido do TextoAjuda: cada lista fica num bloco próprio
 * (linha em branco antes e depois) e "* " vira "- ".
 */
export function normalizarResposta(texto: string): string {
  const linhas = texto.replace(/\r/g, '').split('\n').map((l) => l.trimEnd().replace(/^\s*\*\s+/, '- '))
  const tipo = (l: string) => (/^\s*-\s/.test(l) ? 'lista' : /^\s*\d+[.)]\s/.test(l) ? 'passos' : l.trim() ? 'texto' : 'vazio')
  const saida: string[] = []
  for (const l of linhas) {
    const anterior = saida[saida.length - 1]
    if (anterior !== undefined && tipo(l) !== 'vazio' && tipo(anterior) !== 'vazio' && tipo(l) !== tipo(anterior)) saida.push('')
    saida.push(tipo(l) === 'passos' ? l.trim().replace(/^(\d+)\)\s/, '$1. ') : tipo(l) === 'lista' ? l.trim() : l)
  }
  return saida.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
