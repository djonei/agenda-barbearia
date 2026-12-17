'use client'

import Link from 'next/link'
import { notFound, useParams } from 'next/navigation'
import { useTenantHref } from '@/components/business-context'
import { TextoAjuda } from '@/components/admin/texto-ajuda'
import { artigoPorSlug } from '@/conteudo/ajuda'
import { podeVer } from '@/lib/ajuda/tipos'
import { urlDaCapa, urlDoVideo } from '@/lib/ajuda/videos'
import { usePerfilAjuda } from '../perfil'

/** Um artigo da Ajuda: resumo, vídeos (quando houver), seções e perguntas frequentes */
export default function ArtigoAjudaPage() {
  const params = useParams<{ artigo: string }>()
  const tenantHref = useTenantHref()
  const perfil = usePerfilAjuda()
  const artigo = artigoPorSlug(params?.artigo ?? '')
  if (!artigo) notFound()

  const secoes = artigo.secoes.filter((s) => podeVer(s.perfis, perfil))
  const perguntas = artigo.perguntas.filter((p) => podeVer(p.perfis, perfil) && secoes.some((s) => s.id === p.secao))
  // Vídeo aparece para quem vê ao menos uma das seções que ele mostra; o 1º leva a âncora #video
  const videos = (artigo.videos ?? [])
    .filter((v) => v.cobre.some((id) => secoes.some((s) => s.id === id)))
    .map((v, i) => ({ ...v, ancora: i === 0 ? 'video' : `video-${i + 1}` }))

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <Link href={tenantHref('/admin/ajuda')} className="inline-flex items-center gap-1 text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
        Ajuda
      </Link>

      <h1 className="text-3xl tracking-wide mb-1" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        {artigo.titulo}
      </h1>
      <p className="text-sm mb-4" style={{ color: 'var(--color-gray)' }}>{artigo.resumo}</p>

      {(artigo.tela || videos.length > 0) && (
        <div className="flex flex-wrap gap-2 mb-5">
          {artigo.tela && (
            <Link
              href={tenantHref(artigo.tela)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
              style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
            >
              Abrir a tela {artigo.titulo}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><path d="M9 18l6-6-6-6" /></svg>
            </Link>
          )}
          {videos.length > 0 && (
            <a
              href="#video"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
              style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
              Ver o vídeo
            </a>
          )}
        </div>
      )}

      {secoes.length > 2 && (
        <nav aria-label="Assuntos deste artigo" className="rounded-xl px-4 py-3 mb-6" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
          <ul className="flex flex-col gap-1.5">
            {secoes.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-sm" style={{ color: 'var(--color-accent)' }}>{s.titulo}</a>
              </li>
            ))}
            {perguntas.length > 0 && (
              <li><a href="#perguntas" className="text-sm" style={{ color: 'var(--color-accent)' }}>Perguntas frequentes</a></li>
            )}
            {videos.map((v) => (
              <li key={v.ancora}><a href={`#${v.ancora}`} className="text-sm" style={{ color: 'var(--color-accent)' }}>Vídeo: {v.titulo}</a></li>
            ))}
          </ul>
        </nav>
      )}

      <div className="flex flex-col gap-8">
        {secoes.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-20 md:scroll-mt-6">
            <h2 className="text-lg font-semibold mb-2" style={{ color: 'var(--color-text)' }}>{s.titulo}</h2>
            <TextoAjuda texto={s.texto} />
          </section>
        ))}

        {perguntas.length > 0 && (
          <section id="perguntas" className="scroll-mt-20 md:scroll-mt-6">
            <h2 className="text-lg font-semibold mb-3" style={{ color: 'var(--color-text)' }}>Perguntas frequentes</h2>
            <div className="flex flex-col gap-2">
              {perguntas.map((p) => (
                <details key={p.pergunta} className="group rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                  <summary className="text-sm font-medium cursor-pointer list-none flex items-start justify-between gap-3" style={{ color: 'var(--color-text)' }}>
                    {p.pergunta}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-gray)" strokeWidth="2" aria-hidden className="shrink-0 mt-0.5 transition-transform group-open:rotate-180">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </summary>
                  <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--color-gray)' }}>
                    {p.resposta}{' '}
                    <a href={`#${p.secao}`} className="whitespace-nowrap" style={{ color: 'var(--color-accent)' }}>Ver explicação</a>
                  </p>
                </details>
              ))}
            </div>
          </section>
        )}

        {videos.map((v) => (
          <section key={v.ancora} id={v.ancora} className="scroll-mt-20 md:scroll-mt-6">
            <h2 className="text-lg font-semibold mb-3" style={{ color: 'var(--color-text)' }}>Vídeo: {v.titulo}</h2>
            <div className="mx-auto w-full max-w-[320px] aspect-[9/16] rounded-2xl overflow-hidden" style={{ border: '1px solid var(--color-border)' }}>
              <video
                src={urlDoVideo(v)}
                poster={urlDaCapa(v)}
                title={`Vídeo: ${v.titulo}`}
                className="w-full h-full bg-black"
                controls
                playsInline
                preload="none"
              />
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
