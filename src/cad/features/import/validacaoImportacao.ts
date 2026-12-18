import * as XLSX from 'xlsx';

function digitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function cpfValido(valor: string): boolean {
  const cpf = digitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calcularDigito = (base: string, pesoInicial: number): number => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) soma += Number(base[i] ?? 0) * (pesoInicial - i);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const primeiro = calcularDigito(cpf.slice(0, 9), 10);
  const segundo = calcularDigito(cpf.slice(0, 10), 11);
  return primeiro === Number(cpf[9]) && segundo === Number(cpf[10]);
}

function dataCivilValida(ano: number, mes: number, dia: number): boolean {
  if (!Number.isInteger(ano) || !Number.isInteger(mes) || !Number.isInteger(dia)) return false;
  if (ano < 1900 || ano > 2200 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

function formatarData(ano: number, mes: number, dia: number): string {
  if (!dataCivilValida(ano, mes, dia)) return '';
  return String(ano) + '-' + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
}

export function normalizarDataPlanilha(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return formatarData(valor.getFullYear(), valor.getMonth() + 1, valor.getDate());
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    const serial = XLSX.SSF.parse_date_code(valor);
    return serial ? formatarData(serial.y, serial.m, serial.d) : '';
  }
  const texto = String(valor).trim();
  let partes = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(texto);
  if (partes) return formatarData(Number(partes[1]), Number(partes[2]), Number(partes[3]));
  partes = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(texto);
  if (partes) return formatarData(Number(partes[3]), Number(partes[2]), Number(partes[1]));
  return '';
}