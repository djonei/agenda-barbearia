'use client'

import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { capasDaCategoria, PALETTES, temaTrocado } from '@/lib/business'
import { getMembershipFor } from '@/lib/staff'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import { AtalhoHistorico } from '@/components/admin/atalho-historico'
import BrandLogo from '@/components/brand-logo'
import { LogoComContorno } from '@/components/logo-com-contorno'
import { ICONE_MINIMO, ICONE_TIPOS, prepararIcone } from '@/lib/icone-app'
import { converter, descrever, REGRAS, unidadeDoValor, type RegraNumerica } from '@/lib/regras-agendamento'
import { SITE_URL } from '@/lib/plans'

/**
 * Meu site: configurações do negócio (não de um profissional).
 * Foto e horários de cada pessoa ficam na página dela, em Equipe.
 */
export default function MeuSitePage() {
  const [supabase] = useState(() => createClient())
  const business = useBusiness()
  const [dono, setDono] = useState<boolean | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const m = await getMembershipFor(supabase, business.id)
      if (vivo) setDono(m?.role === 'owner')
    })()
    return () => { vivo = false }
  }, [supabase, business.id])

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <div className="flex items-center gap-2 mb-6">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Meu site
        </h1>
        <AtalhoAjuda tela="/admin/configuracoes" />
        <AtalhoHistorico area={['site', 'regras']} />
      </div>
      {dono === null ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : dono ? (
        <>
          <ModoAgendamento />
          <RegrasAgendamento />
          <TemaDoSite />
          <LogoDoSite />
          <IconeDoApp />
          <QrCodeDoSite />
          <CapaDoSite />
        </>
      ) : (
        <p className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-gray)' }}>
          Só o dono do negócio altera as configurações do site. A sua foto e os seus horários ficam em Equipe.
        </p>
      )}
    </div>
  )
}


/* ---------- Regras de agendamento pelo site ---------- */

function RegrasAgendamento() {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const business = useBusiness()
  const [regras, setRegras] = useState({
    antecedencia_minutos: business.antecedencia_minutos ?? 60,
    janela_dias: business.janela_dias ?? 30,
    cancelar_ate_horas: business.cancelar_ate_horas ?? 1,
  })
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function alterar(campo: keyof typeof regras, valor: number): Promise<boolean> {
    const anterior = regras
    const novo = { ...regras, [campo]: valor }
    setRegras(novo)
    setSalvando(true)
    setMsg(null)
    const { error } = await supabase.from('businesses').update({ [campo]: valor }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setRegras(anterior)
      setMsg('Não foi possível salvar. Tente de novo.')
      return false
    }
    setMsg('Salvo. Vale para os próximos agendamentos.')
    router.refresh()
    return true
  }

  const campos: { campo: keyof typeof regras; titulo: string; texto: string; efeito: (v: number) => string }[] = [
    {
      campo: 'antecedencia_minutos',
      titulo: 'Antecedência mínima',
      texto: 'Quanto tempo antes o cliente precisa marcar. Procedimentos longos costumam pedir 1 dia. Use 0 para sem antecedência.',
      efeito: (v) => (v === 0 ? 'O cliente pode marcar até o horário começar.' : `O cliente marca com pelo menos ${descrever(REGRAS.antecedencia_minutos, v)} de antecedência.`),
    },
    {
      campo: 'janela_dias',
      titulo: 'Agenda aberta até',
      texto: 'Até quantos dias à frente o site aceita agendamento (de 1 a 365).',
      efeito: (v) => `O site mostra horários até ${descrever(REGRAS.janela_dias, v)} à frente.`,
    },
    {
      campo: 'cancelar_ate_horas',
      titulo: 'Cliente cancela ou remarca até',
      texto: 'Depois desse prazo, só falando com vocês. A equipe sempre pode mudar pelo painel. Use 0 para até a hora do horário.',
      efeito: (v) => (v === 0 ? 'O cliente cancela ou remarca até a hora do horário.' : `O cliente cancela ou remarca até ${descrever(REGRAS.cancelar_ate_horas, v)} antes.`),
    },
  ]

  return (
    <section className="mb-8">
      <div className="flex items-center gap-2 mb-1">
        <h2 className="text-2xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Regras de agendamento
        </h2>
        <AtalhoHistorico area="regras" />
      </div>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Valem para o que o cliente faz pelo site. Pelo painel, a equipe marca e muda a qualquer hora.
      </p>
      <div className="flex flex-col gap-2">
        {campos.map((c) => (
          <CampoRegra
            key={c.campo}
            regra={REGRAS[c.campo]}
            titulo={c.titulo}
            texto={c.texto}
            efeito={c.efeito}
            valor={regras[c.campo]}
            salvando={salvando}
            aoSalvar={(v) => alterar(c.campo, v)}
          />
        ))}
      </div>
      {msg && <p className="text-xs mt-2" style={{ color: msg.startsWith('Não') ? 'var(--color-error)' : 'var(--color-gray)' }}>{msg}</p>}
    </section>
  )
}

/** Uma regra: número + unidade; o botão Salvar aparece quando o valor muda */
function CampoRegra({ regra, titulo, texto, efeito, valor, salvando, aoSalvar }: {
  regra: RegraNumerica
  titulo: string
  texto: string
  efeito: (valor: number) => string
  valor: number
  salvando: boolean
  aoSalvar: (valor: number) => Promise<boolean>
}) {
  const inicial = unidadeDoValor(regra, valor)
  const [numero, setNumero] = useState(String(valor / inicial.fator))
  const [unidadeId, setUnidadeId] = useState(inicial.id)
  const unidade = regra.unidades.find((u) => u.id === unidadeId) ?? regra.unidades[0]
  const resultado = numero.trim() === '' ? { erro: 'Digite um número.' } : converter(regra, Number(numero.replace(',', '.')), unidade)
  const novo = 'valor' in resultado ? resultado.valor : null
  const mudou = novo !== null && novo !== valor
  const campo = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

  return (
    <div className="rounded-xl p-4" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <label htmlFor={`regra-${regra.campo}`} className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{titulo}</label>
      <span className="block text-xs mt-0.5 mb-2" style={{ color: 'var(--color-gray)' }}>{texto}</span>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (mudou && novo !== null) await aoSalvar(novo)
        }}
      >
        <input
          id={`regra-${regra.campo}`}
          type="number"
          inputMode="numeric"
          min={0}
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          disabled={salvando}
          className="w-24 rounded-xl px-3 py-2.5 text-base md:text-sm outline-none min-h-[44px]"
          style={campo}
        />
        {regra.unidades.length > 1 ? (
          <select
            value={unidade.id}
            onChange={(e) => setUnidadeId(e.target.value)}
            disabled={salvando}
            aria-label={`Unidade de ${titulo}`}
            className="flex-1 min-w-0 rounded-xl px-3 py-2.5 text-sm outline-none min-h-[44px]"
            style={campo}
          >
            {regra.unidades.map((u) => <option key={u.id} value={u.id}>{u.plural}</option>)}
          </select>
        ) : (
          <span className="flex-1 self-center text-sm" style={{ color: 'var(--color-gray)' }}>{unidade.plural}</span>
        )}
        {mudou && (
          <button
            type="submit"
            disabled={salvando}
            className="rounded-xl px-4 text-sm font-semibold min-h-[44px] disabled:opacity-50"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            Salvar
          </button>
        )}
      </form>
      <p className="text-xs mt-2" style={{ color: 'erro' in resultado ? 'var(--color-error)' : 'var(--color-gray)' }}>
        {'erro' in resultado ? resultado.erro : efeito(novo ?? valor)}
      </p>
    </div>
  )
}

/* ---------- Como o cliente confirma o horário ---------- */

function ModoAgendamento() {
  const supabase = createClient()
  const router = useRouter()
  const business = useBusiness()
  const [modo, setModo] = useState({ guest: business.booking_guest, account: business.booking_account })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)

  async function alterar(campo: 'guest' | 'account', valor: boolean) {
    const novo = { ...modo, [campo]: valor }
    if (!novo.guest && !novo.account) return
    const anterior = modo
    setModo(novo)
    setSalvando(true)
    setErro(null)
    setSalvo(false)
    const { error } = await supabase
      .from('businesses')
      .update({ booking_guest: novo.guest, booking_account: novo.account })
      .eq('id', business.id)
    setSalvando(false)
    if (error) {
      setModo(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    setSalvo(true)
    router.refresh()
  }

  const opcoes = [
    {
      campo: 'guest' as const,
      titulo: 'Só nome e telefone',
      texto: 'O cliente escolhe o horário e informa o nome e o telefone. É o jeito mais rápido e o que menos faz o cliente desistir.',
    },
    {
      campo: 'account' as const,
      titulo: 'Com conta (Google ou e-mail e senha)',
      texto: 'O cliente entra com a conta Google ou cria uma senha. Com conta, ele pode ver e cancelar os próprios horários pelo site.',
    },
  ]

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Como o cliente confirma o horário
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Marque uma ou as duas opções. Com as duas, o cliente escolhe na hora de confirmar.
      </p>
      <div className="flex flex-col gap-2">
        {opcoes.map((o) => {
          const marcado = modo[o.campo]
          const unico = marcado && !(o.campo === 'guest' ? modo.account : modo.guest)
          return (
            <label
              key={o.campo}
              className="flex items-start gap-3 rounded-xl p-4"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: `1px solid ${marcado ? 'var(--color-primary)' : 'var(--color-border)'}`,
                cursor: unico || salvando ? 'default' : 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={marcado}
                disabled={unico || salvando}
                onChange={(e) => alterar(o.campo, e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0"
                style={{ accentColor: 'var(--color-primary)' }}
              />
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{o.titulo}</span>
                <span className="block text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>{o.texto}</span>
                {unico && (
                  <span className="block text-[11px] mt-1" style={{ color: 'var(--color-gray)' }}>
                    Para desmarcar esta, marque a outra antes.
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
      {salvo && !erro && <p className="text-xs mt-2" style={{ color: 'var(--color-gray)' }}>Salvo.</p>}
    </section>
  )
}


/* ---------- Logo do negócio ---------- */

const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/webp']
const LIMITE_LOGO = 5 * 1024 * 1024

/** Reduz a logo para caber em 1000×500 (sem aumentar) e grava em PNG, mantendo o fundo transparente. */
async function prepararLogo(file: File, maxL = 1000, maxA = 500): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const escala = Math.min(1, maxL / img.width, maxA / img.height)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * escala))
      canvas.height = Math.max(1, Math.round(img.height * escala))
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('conversao'))), 'image/png')
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('leitura')) }
    img.src = url
  })
}

/* ---------- Tema do site (claro ou escuro) ---------- */

const TEMAS = [
  { valor: 'dark', nome: 'Escuro', fonte: 'var(--font-bebas)' },
  { valor: 'light', nome: 'Claro', fonte: 'var(--font-playfair), Georgia, serif' },
] as const

/**
 * O tema muda o fundo, os textos e a fonte dos títulos do site. Na primeira troca, guarda para qual tema as cores
 * foram escolhidas (tema_das_cores): o site ajusta a cor de destaque e a logo em imagem ganha contorno se sumir no fundo.
 */
function TemaDoSite() {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const business = useBusiness()
  const [tema, setTema] = useState<'dark' | 'light'>(business.theme === 'light' ? 'light' : 'dark')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function escolher(novo: 'dark' | 'light') {
    if (novo === tema || salvando) return
    const anterior = tema
    setTema(novo)
    setSalvando(true)
    setErro(null)
    const { error } = await supabase
      .from('businesses')
      .update({ theme: novo, tema_das_cores: business.tema_das_cores ?? business.theme })
      .eq('id', business.id)
    setSalvando(false)
    if (error) {
      setTema(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    router.refresh()
  }

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-3 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Tema
      </h2>
      <div className="grid grid-cols-2 gap-2 sm:max-w-md">
        {TEMAS.map((t) => {
          const ativo = tema === t.valor
          const p = PALETTES[t.valor]
          return (
            <button
              key={t.valor}
              type="button"
              onClick={() => escolher(t.valor)}
              disabled={salvando}
              aria-pressed={ativo}
              aria-label={`Tema ${t.nome.toLowerCase()}`}
              className="relative rounded-xl p-3 text-left"
              style={{
                backgroundColor: p.bg,
                border: `2px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                cursor: salvando ? 'default' : 'pointer',
              }}
            >
              <span className="flex items-center gap-2" aria-hidden>
                <span className="text-2xl leading-none" style={{ fontFamily: t.fonte, color: p.text }}>Aa</span>
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: business.primary_color }} />
              </span>
              <span className="mt-2 block text-xs font-semibold" style={{ color: p.text }}>{t.nome}</span>
              {ativo && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  ✓
                </span>
              )}
            </button>
          )
        })}
      </div>
      {erro && <p className="mt-2 text-xs" style={{ color: 'var(--color-error)' }}>{erro}</p>}
    </section>
  )
}

type OpcaoLogo = { chave: string; url: string | null; variante?: 1 | 2; propria?: boolean }

function LogoDoSite() {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const business = useBusiness()
  const inputRef = useRef<HTMLInputElement>(null)
  const [logo, setLogo] = useState({ url: business.logo_url, variante: business.logo_variant ?? 1 })
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const prontas = business.logo_options ?? []
  const propria = logo.url && !prontas.includes(logo.url) ? logo.url : null
  // Logos criadas para o negócio; sem elas, as duas variações da logo gerada pelo nome
  const opcoes: OpcaoLogo[] = [
    ...(propria ? [{ chave: propria, url: propria, propria: true }] : []),
    ...(prontas.length > 0
      ? prontas.map((u) => ({ chave: u, url: u }))
      : ([1, 2] as const).map((v) => ({ chave: `gerada-${v}`, url: null, variante: v }))),
  ]
  const marcada = (o: OpcaoLogo) => (o.url ? logo.url === o.url : !logo.url && logo.variante === o.variante)

  async function salvar(url: string | null, variante: 1 | 2) {
    const anterior = logo
    setLogo({ url, variante })
    setSalvando(true)
    setErro(null)
    const { error } = await supabase.from('businesses').update({ logo_url: url, logo_variant: variante }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setLogo(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return false
    }
    router.refresh()
    return true
  }

  async function enviar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    setErro(null)
    if (!TIPOS_LOGO.includes(file.type)) { setErro('Envie uma imagem PNG, JPG ou WebP.'); return }
    if (file.size > LIMITE_LOGO) { setErro('A imagem passa de 5 MB. Escolha um arquivo menor.'); return }
    setEnviando(true)
    try {
      let png = await prepararLogo(file)
      if (png.size > 2 * 1024 * 1024) png = await prepararLogo(file, 600, 300)
      const caminho = `${business.id}/${Date.now()}.png`
      const { error: upErr } = await supabase.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(caminho)
      await salvar(publicUrl, logo.variante)
    } catch {
      setErro('Não foi possível enviar a logo. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const ocupado = salvando || enviando

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Logo
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        A logo que aparece no topo do seu site. Toque em uma para trocar ou envie a sua.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {opcoes.map((o) => {
          const ativa = marcada(o)
          return (
            <button
              key={o.chave}
              type="button"
              onClick={() => { if (!ativa && !ocupado) salvar(o.url, o.variante ?? logo.variante) }}
              disabled={ocupado}
              aria-pressed={ativa}
              aria-label={o.propria ? 'Sua logo' : o.url ? 'Logo criada para o negócio' : o.variante === 1 ? 'Logo gerada: selo' : 'Logo gerada: assinatura'}
              className="relative aspect-video overflow-hidden rounded-xl flex items-center justify-center p-3"
              style={{
                // Imagem enviada: sobre a cor de fundo do site, para conferir o contraste; logo gerada usa as cores do painel
                backgroundColor: o.url ? (business.theme === 'light' ? '#faf7f3' : '#0e0e0e') : 'var(--color-bg)',
                border: `2px solid ${ativa ? 'var(--color-primary)' : 'var(--color-border)'}`,
                cursor: ocupado ? 'default' : 'pointer',
              }}
            >
              {o.url ? (
                <LogoComContorno src={o.url} tema={business.theme === 'light' ? 'light' : 'dark'} trocado={temaTrocado(business)} alt="" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="pointer-events-none flex max-h-full max-w-full items-center justify-center overflow-hidden">
                  <BrandLogo business={business} variant={o.variante!} size="sm" align="center" />
                </span>
              )}
              {o.propria && (
                <span className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}>
                  Sua logo
                </span>
              )}
              {ativa && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  ✓
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={ocupado}
          className="rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] disabled:opacity-60"
          style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
        >
          {enviando ? 'Enviando…' : 'Enviar logo'}
        </button>
        <span className="text-[11px]" style={{ color: 'var(--color-gray)' }}>Prefira PNG com fundo transparente. Até 5 MB.</span>
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={enviar} />
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
    </section>
  )
}

/* ---------- Ícone do app (tela inicial do celular e aba do navegador) ---------- */

const ERROS_ICONE: Record<string, string> = {
  tipo: 'Envie uma imagem PNG, JPG ou WebP.',
  tamanho: 'A imagem passa de 5 MB. Escolha um arquivo menor.',
  quadrada: 'A imagem precisa ser quadrada (mesma largura e altura).',
  pequena: `A imagem precisa ter pelo menos ${ICONE_MINIMO} × ${ICONE_MINIMO} pixels.`,
}

function IconeDoApp() {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const business = useBusiness()
  const inputRef = useRef<HTMLInputElement>(null)
  const [atual, setAtual] = useState<string | null>(business.icone_url)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const prontos = business.icone_opcoes ?? []
  const proprio = atual && !prontos.includes(atual) ? atual : null
  // Sem ícone criado nem enviado, mostra o ícone padrão (a inicial na cor do negócio), que é o que está em uso
  const opcoes: { url: string | null; proprio?: boolean }[] = [
    ...(proprio ? [{ url: proprio, proprio: true }] : []),
    ...prontos.map((url) => ({ url })),
    ...(!atual && prontos.length === 0 ? [{ url: null }] : []),
  ]

  async function salvar(url: string) {
    const anterior = atual
    setAtual(url)
    setSalvando(true)
    setErro(null)
    const { error } = await supabase.from('businesses').update({ icone_url: url }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setAtual(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    router.refresh()
  }

  async function enviar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    if (!file) return
    setErro(null)
    let png: Blob
    try {
      png = await prepararIcone(file)
    } catch (falha) {
      setErro(ERROS_ICONE[(falha as Error).message] ?? 'Não foi possível enviar o ícone. Tente de novo.')
      return
    }
    setEnviando(true)
    try {
      const caminho = `${business.id}/icone-${Date.now()}.png`
      const { error: upErr } = await supabase.storage.from('logos').upload(caminho, png, { contentType: 'image/png' })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('logos').getPublicUrl(caminho)
      await salvar(publicUrl)
    } catch {
      setErro('Não foi possível enviar o ícone. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const ocupado = salvando || enviando

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Ícone do app
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        É o ícone que aparece na tela do celular quando o cliente salva o seu site, e na aba do navegador. Toque em um para usar ou envie o seu.
      </p>
      <div className="flex flex-wrap gap-3">
        {opcoes.map((o) => {
          const ativo = o.url === atual
          return (
            <button
              key={o.url ?? 'padrao'}
              type="button"
              onClick={() => { if (o.url && !ativo && !ocupado) salvar(o.url) }}
              disabled={ocupado || !o.url}
              aria-pressed={ativo}
              aria-label={o.proprio ? 'Seu ícone' : o.url ? 'Ícone criado para o negócio' : 'Ícone atual'}
              className="relative h-20 w-20 overflow-hidden rounded-[22%]"
              style={{
                outline: `2px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                outlineOffset: 2,
                cursor: ocupado || !o.url ? 'default' : 'pointer',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={o.url ?? `/${business.slug}/app-icon?s=160`} alt="" className="h-full w-full object-cover" loading="lazy" />
              {o.proprio && (
                <span className="absolute inset-x-0 bottom-0 py-0.5 text-center text-[10px]" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}>
                  Seu ícone
                </span>
              )}
              {ativo && (
                <span
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  ✓
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={ocupado}
          className="rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] disabled:opacity-60"
          style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
        >
          {enviando ? 'Enviando…' : 'Enviar ícone'}
        </button>
        <span className="text-[11px]" style={{ color: 'var(--color-gray)' }}>
          Imagem quadrada, a partir de {ICONE_MINIMO} × {ICONE_MINIMO} pixels. PNG, JPG ou WebP, até 5 MB.
        </span>
        <input ref={inputRef} type="file" accept={ICONE_TIPOS.join(',')} className="hidden" onChange={enviar} />
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
    </section>
  )
}

/* ---------- QR code do site (para imprimir) ---------- */

function QrCodeDoSite() {
  const business = useBusiness()
  // Com domínio próprio, o QR abre o domínio; o endereço meunegocio.vip/<slug> continua funcionando
  const endereco = business.custom_domain ? `https://${business.custom_domain}` : `${SITE_URL}/${business.slug}`
  const [imagem, setImagem] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    QRCode.toDataURL(endereco, { width: 1024, margin: 2, color: { dark: '#111111', light: '#ffffff' } })
      .then((url) => { if (vivo) setImagem(url) })
      .catch(() => {})
    return () => { vivo = false }
  }, [endereco])

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        QR code do site
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Imprima e cole no balcão, no espelho ou no cartão de visita: o cliente aponta a câmera e abre o seu site.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="h-40 w-40 shrink-0 overflow-hidden rounded-xl bg-white p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {imagem && <img src={imagem} alt={`QR code de ${endereco.replace(/^https?:\/\//, '')}`} className="h-full w-full" />}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm font-semibold [overflow-wrap:anywhere]" style={{ color: 'var(--color-text)' }}>
            {endereco.replace(/^https?:\/\//, '')}
          </p>
          {imagem && (
            <a
              href={imagem}
              download={`qr-code-${business.slug}.png`}
              className="self-start rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] inline-flex items-center"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              Baixar QR code
            </a>
          )}
        </div>
      </div>
    </section>
  )
}

/* ---------- Capa do site (foto no topo da página) ---------- */

function CapaDoSite() {
  const supabase = createClient()
  const router = useRouter()
  const business = useBusiness()
  const prontas = capasDaCategoria(business.category)
  const [atual, setAtual] = useState<string | null>(business.background_url)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const propria = atual && !prontas.includes(atual) ? atual : null
  const opcoes: (string | null)[] = [...(propria ? [propria] : []), ...prontas, null]

  async function escolher(url: string | null) {
    if (url === atual || salvando) return
    const anterior = atual
    setAtual(url)
    setSalvando(true)
    setErro(null)
    const { error } = await supabase.from('businesses').update({ background_url: url }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setAtual(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    router.refresh()
  }

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Capa do site
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        A foto que aparece no topo da sua página, atrás da logo. Toque em uma para trocar.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {opcoes.map((url) => {
          const marcada = url === atual
          return (
            <button
              key={url ?? 'sem-foto'}
              type="button"
              onClick={() => escolher(url)}
              disabled={salvando}
              aria-pressed={marcada}
              className="relative aspect-video overflow-hidden rounded-xl text-xs"
              style={{
                backgroundColor: 'var(--color-surface-2)',
                border: `2px solid ${marcada ? 'var(--color-primary)' : 'var(--color-border)'}`,
                color: 'var(--color-gray)',
                cursor: salvando ? 'default' : 'pointer',
              }}
            >
              {url ? (
                <Image src={url} alt="" fill sizes="(min-width: 640px) 180px, 45vw" className="object-cover" unoptimized={!url.startsWith('/')} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center">Sem foto</span>
              )}
              {propria && url === propria && (
                <span className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}>
                  Sua foto
                </span>
              )}
              {marcada && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  ✓
                </span>
              )}
            </button>
          )
        })}
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
    </section>
  )
}
