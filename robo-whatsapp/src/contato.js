/** Número brasileiro só com dígitos, sem o 55 (DDD + 8 ou 9 dígitos); outra coisa vira nulo. */
export function foneBrasil(texto) {
  let d = String(texto ?? '').replace(/\D/g, '')
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2)
  return d.length === 10 || d.length === 11 ? d : null
}

/**
 * Números a conferir no WhatsApp, na ordem: o WhatsApp da ficha (Instagram) e depois o telefone do Google.
 * Fixo entra também: há negócio com WhatsApp Business no fixo.
 */
export function numerosDeContato(p) {
  const lista = [foneBrasil(p.whatsapp_ficha), foneBrasil(p.phone)].filter(Boolean)
  return [...new Set(lista)]
}

/** Ordem da conferência: demo criada primeiro, depois ficha pronta, depois o resto (mais avaliações antes). */
export function prioridadeDaConferencia(p) {
  if (p.status === 'demo_criada') return 0
  if (p.ficha_pronta) return 1
  if (p.status === 'novo') return 2
  return 3
}
