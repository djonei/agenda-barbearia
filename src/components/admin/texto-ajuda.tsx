import { Fragment } from 'react'

/**
 * Mostra o texto de uma seção da Ajuda. Markdown reduzido, escrito por nós (sem HTML vindo de fora):
 * blocos separados por linha em branco; "- " lista; "1. " passo a passo; "> " dica; **negrito**.
 */
export function TextoAjuda({ texto }: { texto: string }) {
  const blocos = texto.trim().split(/\n\s*\n/)
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed" style={{ color: 'var(--color-text)' }}>
      {blocos.map((bloco, i) => {
        const linhas = bloco.split('\n').map((l) => l.trim()).filter(Boolean)
        if (linhas.every((l) => l.startsWith('- '))) {
          return (
            <ul key={i} className="flex flex-col gap-1.5 pl-5 list-disc marker:text-[var(--color-accent)]">
              {linhas.map((l, j) => <li key={j}>{negritos(l.slice(2))}</li>)}
            </ul>
          )
        }
        if (linhas.every((l) => /^\d+\.\s/.test(l))) {
          return (
            <ol key={i} className="flex flex-col gap-1.5 pl-5 list-decimal marker:font-semibold marker:text-[var(--color-accent)]">
              {linhas.map((l, j) => <li key={j}>{negritos(l.replace(/^\d+\.\s/, ''))}</li>)}
            </ol>
          )
        }
        if (linhas.every((l) => l.startsWith('>'))) {
          return (
            <div
              key={i}
              className="rounded-xl px-4 py-3 flex gap-2.5"
              style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--color-primary) 35%, transparent)' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden>
                <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z" />
              </svg>
              <p>{negritos(linhas.map((l) => l.replace(/^>\s?/, '')).join(' '))}</p>
            </div>
          )
        }
        return <p key={i}>{negritos(linhas.join(' '))}</p>
      })}
    </div>
  )
}

function negritos(texto: string) {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith('**') && parte.endsWith('**')
      ? <strong key={i} className="font-semibold">{parte.slice(2, -2)}</strong>
      : <Fragment key={i}>{parte}</Fragment>,
  )
}
