import type { ArtigoAjuda } from '@/lib/ajuda/tipos'
import { agenda } from './agenda'
import { ausencias } from './ausencias'
import { clientes } from './clientes'
import { equipe } from './equipe'
import { historico } from './historico'
import { meuSite } from './meu-site'
import { relatorios } from './relatorios'
import { servicos } from './servicos'

/** Artigos da Central de Ajuda, na ordem do menu do painel */
export const ARTIGOS: ArtigoAjuda[] = [agenda, clientes, relatorios, ausencias, historico, servicos, equipe, meuSite]

export const artigoPorSlug = (slug: string) => ARTIGOS.find((a) => a.slug === slug) ?? null

/** Artigo que explica a tela (o "?" ao lado do título) */
export const artigoDaTela = (tela: string) => ARTIGOS.find((a) => a.tela === tela) ?? null
