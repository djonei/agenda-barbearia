/**
 * Pedido de nome de site vindo da página Como funciona da demo: o botão "Quero este nome" (e o resultado do
 * "Quer outro nome?") abre o WhatsApp com "… quero o endereço www.<nome>.com.br para o meu site."
 * Devolve o domínio pedido ("tatianenunes.com.br") ou null.
 */
export function pedidoDeEndereco(texto) {
  const m = /quero o endere[cç]o\s+(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+\.com\.br)\b/i.exec(texto ?? '')
  return m ? m[1].toLowerCase() : null
}
