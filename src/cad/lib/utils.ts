import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { MESES_CURTOS } from './constants';

export function cn(...classes: ClassValue[]): string {
  return twMerge(clsx(classes));
}

export function somenteDigitos(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\D/g, '');
}

export function formatarCpf(valor: string | null | undefined): string {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 11) return valor ?? '—';
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}

export function formatarTelefone(valor: string | null | undefined): string {
  const digitos = somenteDigitos(valor);
  if (digitos.length === 11) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
  if (digitos.length === 10) return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  return valor?.trim() || '—';
}

export interface EnderecoParaMapa {
  street_type?: string | null; street?: string | null; number?: string | null;
  neighborhood?: string | null; city?: string | null; state?: string | null;
}

export function urlGoogleMapsEndereco(endereco: EnderecoParaMapa | null | undefined): string | null {
  if (!endereco) return null;
  const consulta = [
    [endereco.street_type, endereco.street].filter(Boolean).join(' '),
    endereco.number ? `Nº ${endereco.number}` : '',
    endereco.neighborhood, endereco.city, endereco.state,
  ].filter(Boolean).join(', ');
  return consulta ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}` : null;
}

export function urlWhatsApp(numero: string | null | undefined, mensagem: string): string | null {
  const digitos = somenteDigitos(numero);
  const local = digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13) ? digitos.slice(2) : digitos;
  if (local.length !== 10 && local.length !== 11) return null;
  return `https://wa.me/55${local}?text=${encodeURIComponent(mensagem)}`;
}

export const MODELO_WHATSAPP_PADRAO = [
  'Olá, {cidadao}! Falamos da equipe do {orgao}.',
  'Sua visita domiciliar está agendada para {data}.',
  'Protocolo: {protocolo}.',
  'Por favor, separe os documentos de todos os moradores da casa (RG, CPF, Certidão de Nascimento e conta de energia).',
  'Em caso de dúvidas, nos responda por aqui!',
].join('\n');

export function gerarMensagemWhatsAppAgendamento(dados: {
  nome?: string | null | undefined;
  protocolo?: string | null | undefined;
  data?: string | null | undefined;
  horario?: string | null | undefined;
  orgao?: string | null | undefined;
  modelo?: string | null | undefined;
}): string {
  const substituicoes = {
    cidadao: dados.nome?.trim() || 'família',
    protocolo: dados.protocolo?.trim() || 'não informado',
    data: dados.data
      ? formatarData(dados.data) + (dados.horario ? ` às ${dados.horario}` : '')
      : 'data a confirmar',
    orgao: dados.orgao?.trim() || 'Cadastro Único / CRAS',
  };
  const modelo = dados.modelo?.trim() || MODELO_WHATSAPP_PADRAO;
  return modelo.replace(/\{(cidadao|protocolo|data|orgao)\}/gi, (marcador, chave: string) =>
    substituicoes[chave.toLowerCase() as keyof typeof substituicoes] ?? marcador
  ).trim();
}

export function urlWhatsAppAgendamento(
  nome: string | null | undefined,
  celular: string | null | undefined,
  data: string | null | undefined,
  horario: string | null | undefined,
  modelo?: string | null | undefined,
  protocolo?: string | null | undefined,
  orgao?: string | null | undefined,
): string | null {
  if (!data) return null;
  const mensagem = gerarMensagemWhatsAppAgendamento({ nome, protocolo, data, horario, orgao, modelo });
  return urlWhatsApp(celular, mensagem);
}

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const iso = valor.slice(0, 10);
  const [ano, mes, dia] = iso.split('-');
  if (!ano || !mes || !dia) return valor;
  return `${dia}/${mes}/${ano}`;
}

export function formatarDataHora(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface InfoTempoEspera {
  texto: string;
  nivel: 'recente' | 'atencao' | 'critico';
  diasDecorridos: number;
}

function converterDataTempoEspera(dataIso: string): Date | null {
  const valor = dataIso.trim();
  if (!valor) return null;
  const data = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? new Date(valor + 'T00:00:00')
    : new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function calcularTempoEspera(
  dataIso: string,
  tipo: 'espera' | 'atraso' = 'espera',
  diasAtencao = 7,
  diasCritico = 15,
): InfoTempoEspera {
  const dataInicial = converterDataTempoEspera(dataIso);
  if (!dataInicial) return { texto: 'Tempo indisponível', nivel: 'recente', diasDecorridos: 0 };
  const diferencaMs = Date.now() - dataInicial.getTime();
  if (diferencaMs < 0) return { texto: 'Data ainda não alcançada', nivel: 'recente', diasDecorridos: 0 };
  const diasDecorridos = Math.floor(diferencaMs / 86400000);
  const horasDecorridas = Math.floor(diferencaMs / 3600000);
  const inicio = tipo === 'atraso' ? 'Atrasado há' : 'Aguardando há';
  if (diasDecorridos === 0) {
    const duracao = horasDecorridas < 1 ? 'menos de 1 hora' : horasDecorridas + (horasDecorridas === 1 ? ' hora' : ' horas');
    return { texto: inicio + ' ' + duracao, nivel: 'recente', diasDecorridos };
  }
  if (diasDecorridos < diasAtencao) {
    return { texto: inicio + ' ' + diasDecorridos + (diasDecorridos === 1 ? ' dia' : ' dias'), nivel: 'recente', diasDecorridos };
  }
  if (diasDecorridos < diasCritico) {
    return { texto: inicio + ' ' + diasDecorridos + (diasDecorridos === 1 ? ' dia' : ' dias'), nivel: 'atencao', diasDecorridos };
  }
  if (diasDecorridos < 30) return { texto: inicio + ' ' + diasDecorridos + ' dias', nivel: 'critico', diasDecorridos };
  const meses = Math.floor(diasDecorridos / 30);
  const diasRestantes = diasDecorridos % 30;
  const parteMes = meses + (meses === 1 ? ' mês' : ' meses');
  const parteDias = diasRestantes > 0 ? ' e ' + diasRestantes + (diasRestantes === 1 ? ' dia' : ' dias') : '';
  return { texto: inicio + ' ' + parteMes + parteDias, nivel: 'critico', diasDecorridos };
}

export function formatarMesAno(chave: string): string {
  const [ano = '', mes] = chave.split('-');
  const indice = Number(mes) - 1;
  if (Number.isNaN(indice) || !MESES_CURTOS[indice]) return chave;
  return `${MESES_CURTOS[indice]}/${ano.slice(2)}`;
}

export function hojeISO(): string {
  const agora = new Date();
  const fuso = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return fuso.toISOString().slice(0, 10);
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return (partes[0] ?? '').slice(0, 2).toUpperCase();
  return `${partes[0]?.[0] ?? ''}${partes[partes.length - 1]?.[0] ?? ''}`.toUpperCase();
}

export function idade(nascimento: string | null | undefined): number | null {
  if (!nascimento) return null;
  const data = new Date(`${nascimento.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(data.getTime())) return null;
  const hoje = new Date();
  let anos = hoje.getFullYear() - data.getFullYear();
  const aindaNaoFez = hoje.getMonth() < data.getMonth()
    || (hoje.getMonth() === data.getMonth() && hoje.getDate() < data.getDate());
  if (aindaNaoFez) anos -= 1;
  return anos > 0 && anos < 130 ? anos : null;
}

export function baixarArquivo(nome: string, conteudo: string, tipo: string): void {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function exportarCsv(nome: string, linhas: Record<string, string | number | null>[]): void {
  if (linhas.length === 0) return;
  const colunas = Object.keys(linhas[0] ?? {});
  const escapar = (valor: string | number | null): string => {
    const texto = valor === null || valor === undefined ? '' : String(valor);
    return `"${texto.replace(/"/g, '""')}"`;
  };
  const csv = [
    colunas.map(escapar).join(';'),
    ...linhas.map((linha) => colunas.map((coluna) => escapar(linha[coluna] ?? null)).join(';')),
  ].join('\r\n');
  baixarArquivo(nome, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

export function mascaraCpf(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, 11);
  return digitos
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
}

export function mascaraTelefone(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, 11);
  if (digitos.length <= 10) {
    return digitos.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digitos.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

export function valorOuTraco(valor: string | null | undefined): string {
  const texto = (valor ?? '').trim();
  return texto.length > 0 ? texto : '—';
}
