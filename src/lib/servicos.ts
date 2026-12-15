/** Nome do que foi marcado: "Corte + Barba" quando há mais de um serviço, senão o nome do serviço */
export function nomeDosServicos(a: { servicos_descricao?: string | null; service?: { name: string } | null }): string {
  return a.servicos_descricao || a.service?.name || ''
}
