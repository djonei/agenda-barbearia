'use client'

/**
 * Ficha da demo nos Detalhes do cartão da Prospecção, só leitura: o que a rotina revisar-prospect coletou no Google
 * e no Instagram (prospects.demo_ficha). Lida quando o cartão abre, para não pesar a lista.
 */

export interface Ficha {
  instagram?: string | null
  logo?: { referencia?: string | null; simbolo?: string | null } | null
  observacao?: string | null
  tagline?: string | null
  servicos?: { nome: string }[] | null
  profissionais?: { nome: string; dono?: boolean }[] | null
  cor_primaria?: string | null
  cor_destaque?: string | null
  fontes?: Record<string, string> | null
}

const FONTES: Record<string, string> = {
  instagram: 'Instagram',
  logo: 'Logo real',
  observacao: 'Observação',
  tagline: 'Frase das avaliações',
  horarios: 'Horários',
  whatsapp: 'WhatsApp',
  servicos: 'Serviços',
  profissionais: 'Profissionais',
  cores: 'Cores',
}

const ehCor = (c?: string | null): c is string => !!c && /^#[0-9a-f]{3,8}$/i.test(c)

function Linha({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 text-xs">
      <span className="font-semibold text-stone-500">{titulo}</span>
      <span className="text-stone-700">{children}</span>
    </div>
  )
}

export function FichaDaDemo({ ficha }: { ficha: Ficha }) {
  const usuario = ficha.instagram?.replace(/^@/, '').trim()
  const servicos = (ficha.servicos ?? []).map((s) => s.nome).filter(Boolean)
  const profissionais = (ficha.profissionais ?? []).map((p) => p.nome).filter(Boolean)
  const cores = [ficha.cor_primaria, ficha.cor_destaque].filter(ehCor)
  const fontes = Object.entries(ficha.fontes ?? {}).filter(([, v]) => typeof v === 'string' && v)

  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">Ficha da demo</p>
      <div className="flex flex-col gap-2.5 rounded-xl border border-stone-200 p-3">
        {usuario && (
          <Linha titulo="Instagram">
            <a href={`https://www.instagram.com/${encodeURIComponent(usuario)}/`} target="_blank" rel="noopener noreferrer" className="underline">
              @{usuario}
            </a>
          </Linha>
        )}
        {ficha.logo?.referencia && <Linha titulo="Logo real">{ficha.logo.referencia}</Linha>}
        {ficha.observacao && <Linha titulo="Observação">{ficha.observacao}</Linha>}
        {ficha.tagline && <Linha titulo="Frase das avaliações">{ficha.tagline}</Linha>}
        {servicos.length > 0 && <Linha titulo="Serviços">{servicos.join(', ')}</Linha>}
        {profissionais.length > 0 && <Linha titulo="Profissionais">{profissionais.join(', ')}</Linha>}
        {cores.length > 0 && (
          <Linha titulo="Cores">
            <span className="flex flex-wrap items-center gap-3">
              {cores.map((c) => (
                <span key={c} className="flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded-full border border-stone-300" style={{ backgroundColor: c }} />
                  <span className="tabular-nums">{c}</span>
                </span>
              ))}
            </span>
          </Linha>
        )}
        {fontes.length > 0 && (
          <Linha titulo="Fontes">
            <span className="flex flex-col gap-0.5">
              {fontes.map(([k, v]) => (
                <span key={k}>
                  {FONTES[k] ?? k}: {v}
                </span>
              ))}
            </span>
          </Linha>
        )}
      </div>
    </div>
  )
}
