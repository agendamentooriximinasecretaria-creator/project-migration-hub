/** A tela de validação cobre apenas o primeiro boot, nunca revalidações em segundo plano. */
export function deveMostrarValidacaoInicial(carregando: boolean, carregamentoInicialResolvido: boolean): boolean {
  return carregando && !carregamentoInicialResolvido;
}
