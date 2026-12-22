import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { baixarArquivo, formatarCpf, formatarData, formatarTelefone } from './utils';
import { RESULT_LABEL, VISIT_STATUS_LABEL } from './constants';
import type { Organization, Visit } from './types';
import { isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';

type ContextoExportacaoVisitas = {
  organizacao?: Organization | null;
  entrevistador?: string;
  periodo?: string;
  bairro?: string;
  status?: string;
  busca?: string;
};

function tipoAtendimento(visita: Visit): string {
  return visita.case_item?.case_type === 'inclusao' ? 'Inclusão CadÚnico' : 'Atualização CadÚnico';
}

function enderecoCompleto(visita: Visit): string {
  const endereco = visita.case_item?.address;
  if (!endereco) return 'Endereço não informado';
  const logradouro = [endereco.street_type, endereco.street].filter(Boolean).join(' ');
  const partes = [
    logradouro,
    endereco.number ? 'nº ' + endereco.number : '',
    endereco.neighborhood ? 'Bairro ' + endereco.neighborhood : '',
    endereco.complement ? 'Complemento / referência: ' + endereco.complement : '',
  ].filter(Boolean);
  return partes.join(', ') || 'Endereço não informado';
}

function nomeArquivoSeguro(valor: string): string {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
}

function resumoFiltros(contexto: ContextoExportacaoVisitas, total: number): string {
  return [
    'Entrevistador: ' + (contexto.entrevistador || 'Todos os responsáveis'),
    'Período: ' + (contexto.periodo || 'Todas as datas'),
    'Bairro: ' + (contexto.bairro || 'Todos os bairros'),
    'Status: ' + (contexto.status || 'Todos os status'),
    contexto.busca ? 'Busca: ' + contexto.busca : '',
    'Total de visitas: ' + total,
  ].filter(Boolean).join('  |  ');
}

function visitasEmOrdemDeCampo(visitas: Visit[]): Visit[] {
  return [...visitas].sort((a, b) => {
    const data = (a.scheduled_date || '9999-12-31').localeCompare(b.scheduled_date || '9999-12-31');
    if (data !== 0) return data;
    return (a.scheduled_time || '99:99').localeCompare(b.scheduled_time || '99:99');
  });
}

export function exportarCsv(nome: string, linhas: Record<string, string | number | null | undefined>[]): void {
  if (linhas.length === 0) return;
  const colunas = Object.keys(linhas[0] ?? {});
  const escapar = (valor: unknown): string => {
    const texto = valor === null || valor === undefined ? '' : String(valor);
    return '"' + texto.replace(/"/g, '""') + '"';
  };
  const csv = [
    colunas.map(escapar).join(';'),
    ...linhas.map((linha) => colunas.map((coluna) => escapar(linha[coluna] ?? null)).join(';')),
  ].join('\r\n');
  baixarArquivo(nome, '\uFEFF' + csv, 'text/csv;charset=utf-8');
}

export function exportarExcel(nome: string, linhas: Record<string, string | number | null | undefined>[], aba = 'Dados'): void {
  if (linhas.length === 0) return;
  const planilha = XLSX.utils.json_to_sheet(linhas);
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, planilha, aba.slice(0, 31));
  XLSX.writeFile(livro, nome.endsWith('.xlsx') ? nome : nome + '.xlsx');
}

export async function carregarLogoParaPdf(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined' || !isSafeOrganizationLogoUrl(url)) return null;
  return new Promise((resolve) => {
    let concluido = false;
    const finalizar = (valor: string | null) => {
      if (concluido) return;
      concluido = true;
      window.clearTimeout(timeout);
      resolve(valor);
    };
    const timeout = window.setTimeout(() => finalizar(null), 8_000);
    try {
      const imagem = new Image();
      if (/^https:\/\//i.test(url)) imagem.crossOrigin = 'anonymous';
      imagem.onload = () => {
        try {
          const naturalWidth = imagem.naturalWidth || imagem.width;
          const naturalHeight = imagem.naturalHeight || imagem.height;
          if (!naturalWidth || !naturalHeight) { finalizar(null); return; }
          const escala = Math.min(1, 600 / naturalWidth, 600 / naturalHeight);
          const largura = Math.max(1, Math.round(naturalWidth * escala));
          const altura = Math.max(1, Math.round(naturalHeight * escala));
          const canvas = document.createElement('canvas');
          canvas.width = largura;
          canvas.height = altura;
          const contexto = canvas.getContext('2d');
          if (!contexto) { finalizar(null); return; }
          contexto.drawImage(imagem, 0, 0, largura, altura);
          const resultado = canvas.toDataURL('image/png');
          finalizar(resultado.startsWith('data:image/png;base64,') ? resultado : null);
        } catch {
          finalizar(null);
        }
      };
      imagem.onerror = () => finalizar(null);
      imagem.src = url;
    } catch {
      finalizar(null);
    }
  });
}

export async function exportarPdf(
  nome: string,
  titulo: string,
  subtitulo: string,
  colunas: string[],
  linhas: (string | number)[][],
  orientacao: 'portrait' | 'landscape' = 'landscape',
  logoUrl?: string,
): Promise<void> {
  const doc = new jsPDF({ orientation: orientacao, unit: 'mm', format: 'a4' });
  let inicioTexto = 14;
  let inicioTabela = 28;
  if (logoUrl && isSafeOrganizationLogoUrl(logoUrl)) {
    const logo = await carregarLogoParaPdf(logoUrl);
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', 14, 7, 18, 18);
        inicioTexto = 37;
        inicioTabela = 31;
      } catch {
        // Um formato de imagem incompatível não deve impedir a exportação do relatório.
      }
    }
  }
  doc.setFontSize(14);
  doc.text(titulo, inicioTexto, 16);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(subtitulo, inicioTexto, 22);
  autoTable(doc, {
    head: [colunas],
    body: linhas.map((l) => l.map((v) => (v === null || v === undefined ? '' : String(v)))),
    startY: inicioTabela,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [19, 81, 180] },
    alternateRowStyles: { fillColor: [245, 248, 252] },
  });
  doc.save(nome.endsWith('.pdf') ? nome : nome + '.pdf');
}

export async function exportarRoteiroVisitasPdf(
  nome: string,
  visitas: Visit[],
  contexto: ContextoExportacaoVisitas = {},
): Promise<void> {
  if (visitas.length === 0) return;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const organizacao = contexto.organizacao;
  const nomePrefeitura = organizacao?.name || 'Prefeitura Municipal';
  const secretaria = 'Secretaria Municipal de Assistência Social · CADvisita';
  const emissao = new Date().toLocaleString('pt-BR');
  const resumo = resumoFiltros(contexto, visitas.length);
  let logo: string | null = null;
  if (organizacao?.logo_url && isSafeOrganizationLogoUrl(organizacao.logo_url)) logo = await carregarLogoParaPdf(organizacao.logo_url);

  const desenharCabecalho = () => {
    if (logo) {
      try { doc.addImage(logo, 'PNG', 9, 7, 19, 19); } catch { /* mantém o cabeçalho sem brasão */ }
    }
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(doc.splitTextToSize(nomePrefeitura, 250), logo ? 32 : 10, 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(secretaria, logo ? 32 : 10, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('GUIA DE VISITAS DOMICILIARES / ROTEIRO DE CAMPO', 10, 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(doc.splitTextToSize(resumo, 275), 10, 38);
    doc.setDrawColor(160, 174, 192);
    doc.line(9, 42, 288, 42);
  };

  const body = visitasEmOrdemDeCampo(visitas).map((visita, indice) => {
    const cidadao = visita.case_item?.citizen;
    const endereco = visita.case_item?.address;
    const pessoa = [
      cidadao?.full_name || 'Cidadão não identificado',
      'CPF: ' + formatarCpf(cidadao?.cpf),
      'Celular / WhatsApp principal: ' + formatarTelefone(cidadao?.mobile),
      'Telefone de recado: ' + formatarTelefone(cidadao?.phone),
    ].join('\n');
    const logradouro = endereco ? [endereco.street_type, endereco.street].filter(Boolean).join(' ') : '';
    const enderecoTexto = [
      logradouro || 'Endereço não informado',
      endereco?.number ? 'Nº ' + endereco.number : '',
      endereco?.neighborhood ? 'Bairro: ' + endereco.neighborhood : '',
      endereco?.complement ? 'PONTO DE REFERÊNCIA: ' + endereco.complement : '',
    ].filter(Boolean).join('\n');
    const notas = [
      '[ ] Realizada  [ ] Ausente',
      '[ ] Mudou-se   [ ] Recusou',
      'Anotações: __________________________',
    ].join('\n');
    return [
      String(indice + 1).padStart(2, '0') + '\n' + (visita.scheduled_time || '—'),
      visita.case_item?.protocol || '—',
      pessoa,
      enderecoTexto,
      tipoAtendimento(visita),
      notas,
      '________________________\nVisto / assinatura',
    ];
  });

  autoTable(doc, {
    head: [[
      'Nº / Horário',
      'Protocolo',
      'Cidadão / responsável familiar',
      'Endereço completo',
      'Tipo de atendimento',
      'Anotações de campo e resultado',
      'Visto / assinatura',
    ]],
    body,
    startY: 45,
    margin: { top: 45, right: 9, bottom: 13, left: 9 },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, overflow: 'linebreak', valign: 'top', minCellHeight: 27, lineColor: [203, 213, 225], lineWidth: 0.15 },
    headStyles: { fillColor: [19, 81, 180], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7, halign: 'center' },
    alternateRowStyles: { fillColor: [246, 249, 252] },
    columnStyles: {
      0: { cellWidth: 19, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 43, fontStyle: 'bold' },
      3: { cellWidth: 57 },
      4: { cellWidth: 29 },
      5: { cellWidth: 68 },
      6: { cellWidth: 41, halign: 'center' },
    },
    didDrawPage: desenharCabecalho,
    rowPageBreak: 'avoid',
  });

  const totalPaginas = Math.max(1, doc.internal.pages.length - 1);
  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    doc.setPage(pagina);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(90);
    doc.text('Emitido em ' + emissao, 9, doc.internal.pageSize.getHeight() - 5);
    doc.text('Página ' + pagina + ' de ' + totalPaginas, doc.internal.pageSize.getWidth() - 9, doc.internal.pageSize.getHeight() - 5, { align: 'right' });
  }
  doc.save(nome.endsWith('.pdf') ? nome : nome + '.pdf');
}

export function exportarRoteiroVisitasExcel(
  nome: string,
  visitas: Visit[],
  contexto: ContextoExportacaoVisitas = {},
): void {
  if (visitas.length === 0) return;
  const colunas = [
    'Ordem', 'Data agendada', 'Horário', 'Protocolo', 'Cidadão / responsável familiar',
    'CPF', 'Celular / WhatsApp principal', 'Telefone de recado', 'Logradouro', 'Número', 'Bairro', 'Complemento / Ponto de referência',
    'Tipo de atendimento', 'Entrevistador', 'Status atual', 'Resultado', 'Observações da visita',
    'Observações do resultado', 'Registro de campo', 'Assinatura / visto',
  ];
  const linhas = visitasEmOrdemDeCampo(visitas).map((visita, indice) => {
    const cidadao = visita.case_item?.citizen;
    const endereco = visita.case_item?.address;
    return [
      indice + 1,
      formatarData(visita.scheduled_date),
      visita.scheduled_time || '',
      visita.case_item?.protocol || '',
      cidadao?.full_name || '',
      formatarCpf(cidadao?.cpf),
      formatarTelefone(cidadao?.mobile),
      formatarTelefone(cidadao?.phone),
      endereco ? [endereco.street_type, endereco.street].filter(Boolean).join(' ') : '',
      endereco?.number || '',
      endereco?.neighborhood || '',
      endereco?.complement ? 'PONTO DE REFERÊNCIA: ' + endereco.complement : '',
      tipoAtendimento(visita),
      visita.member?.full_name || 'Sem entrevistador',
      VISIT_STATUS_LABEL[visita.status] || visita.status,
      visita.result_item?.result ? (RESULT_LABEL[visita.result_item.result] || visita.result_item.result) : '',
      visita.notes || '',
      visita.result_item?.notes || '',
      '',
      '',
    ];
  });
  const prefeitura = contexto.organizacao?.name || 'Prefeitura Municipal';
  const secretaria = 'Secretaria Municipal de Assistência Social · CADvisita';
  const resumo = resumoFiltros(contexto, visitas.length);
  const dados: (string | number)[][] = [
    ['GUIA DE VISITAS DOMICILIARES / ROTEIRO DE CAMPO'],
    [prefeitura],
    [secretaria],
    [resumo],
    [],
    colunas,
    ...linhas,
  ];
  const planilha = XLSX.utils.aoa_to_sheet(dados);
  planilha['!cols'] = [
    { wch: 8 }, { wch: 14 }, { wch: 11 }, { wch: 16 }, { wch: 32 },
    { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 24 }, { wch: 10 },
    { wch: 20 }, { wch: 30 }, { wch: 22 }, { wch: 24 }, { wch: 17 },
    { wch: 26 }, { wch: 32 }, { wch: 32 }, { wch: 28 }, { wch: 28 },
  ];
  planilha['!rows'] = [
    { hpt: 28 }, { hpt: 22 }, { hpt: 20 }, { hpt: 30 }, { hpt: 8 }, { hpt: 26 },
    ...linhas.map(() => ({ hpt: 42 })),
  ];
  const ultimaColuna = XLSX.utils.encode_col(colunas.length - 1);
  planilha['!autofilter'] = { ref: 'A6:' + ultimaColuna + (linhas.length + 6) };
  const livro = XLSX.utils.book_new();
  livro.Props = { Title: 'Roteiro de visitas domiciliares', Subject: resumo, Author: prefeitura };
  XLSX.utils.book_append_sheet(livro, planilha, 'Roteiro de Visitas');
  XLSX.writeFile(livro, nome.endsWith('.xlsx') ? nome : nome + '.xlsx');
}

export async function exportarOrdemVisitaPdf(
  visita: Visit,
  contexto: ContextoExportacaoVisitas = {},
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const organizacao = contexto.organizacao;
  const prefeitura = organizacao?.name || 'Prefeitura Municipal';
  let logo: string | null = null;
  if (organizacao?.logo_url && isSafeOrganizationLogoUrl(organizacao.logo_url)) logo = await carregarLogoParaPdf(organizacao.logo_url);
  if (logo) {
    try { doc.addImage(logo, 'PNG', 12, 8, 19, 19); } catch { /* sem brasão */ }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(doc.splitTextToSize(prefeitura, 165), logo ? 36 : 12, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Secretaria Municipal de Assistência Social · CADvisita', logo ? 36 : 12, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ORDEM DE VISITA DOMICILIAR', 12, 39);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Documento individual para acompanhamento em campo', 12, 45);

  const faixa = (titulo: string, y: number) => {
    doc.setFillColor(235, 241, 248);
    doc.rect(12, y, 186, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(titulo, 15, y + 5.5);
    doc.setFont('helvetica', 'normal');
  };
  const cidadao = visita.case_item?.citizen;
  const enderecoTexto = enderecoCompleto(visita);
  const tipo = tipoAtendimento(visita);
  const textoLongo = (texto: string, y: number, largura = 180, maxLinhas = 3) => {
    const linhas = doc.splitTextToSize(texto, largura).slice(0, maxLinhas);
    doc.text(linhas, 15, y);
  };

  faixa('DADOS DA VISITA', 54);
  doc.setFontSize(9);
  doc.text('Protocolo: ' + (visita.case_item?.protocol || '—'), 15, 70);
  doc.text('Data: ' + formatarData(visita.scheduled_date) + '   Horário: ' + (visita.scheduled_time || '—'), 110, 70);
  doc.text('Entrevistador(a): ' + (visita.member?.full_name || 'Não atribuído'), 15, 79);
  doc.text('Status: ' + (VISIT_STATUS_LABEL[visita.status] || visita.status), 110, 79);
  doc.text('Tipo: ' + tipo, 15, 88);

  faixa('CIDADÃO / RESPONSÁVEL FAMILIAR', 98);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  textoLongo(cidadao?.full_name || 'Cidadão não identificado', 112, 178, 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('CPF: ' + formatarCpf(cidadao?.cpf), 15, 122);
  doc.text('Celular / WhatsApp principal: ' + formatarTelefone(cidadao?.mobile), 15, 129);
  doc.text('Telefone de recado: ' + formatarTelefone(cidadao?.phone), 110, 129);

  faixa('ENDEREÇO COMPLETO PARA A VISITA', 138);
  textoLongo(enderecoTexto, 152, 178, 3);

  faixa('REGISTRO DO RESULTADO EM CAMPO', 170);
  doc.setFontSize(9);
  doc.text('[ ] Realizada      [ ] Ausente      [ ] Mudou-se      [ ] Recusou', 15, 185);
  doc.text('Resultado cadastrado: ' + (visita.result_item?.result ? (RESULT_LABEL[visita.result_item.result] || visita.result_item.result) : 'Ainda não registrado'), 15, 194);

  faixa('ANOTAÇÕES DO ENTREVISTADOR', 204);
  doc.setDrawColor(180, 190, 203);
  doc.rect(12, 212, 186, 30);
  const observacoes = visita.result_item?.notes || visita.notes || '';
  if (observacoes) textoLongo(observacoes, 220, 178, 3);
  doc.setFontSize(8);
  doc.text('Use o espaço acima para registrar informações complementares da visita.', 15, 248);

  doc.setDrawColor(70, 80, 90);
  doc.line(14, 265, 98, 265);
  doc.line(112, 265, 196, 265);
  doc.setFontSize(8);
  doc.text('Assinatura do cidadão / responsável', 14, 270);
  doc.text('Assinatura do entrevistador', 112, 270);
  doc.setFontSize(7);
  doc.setTextColor(100);
  doc.text('Emitido em ' + new Date().toLocaleString('pt-BR'), 12, 286);
  doc.save('ordem-visita-' + nomeArquivoSeguro(visita.case_item?.protocol || visita.id) + '.pdf');
}

export async function exportarComprovanteVisitaPdf(visita: Visit): Promise<void> {
  const resultado = visita.result_item;
  if (!resultado) throw new Error('Esta visita ainda não possui resultado registrado.');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nome = visita.case_item?.citizen?.full_name ?? 'Cidadão';
  const protocolo = visita.case_item?.protocol ?? 'Não informado';
  const dataHora = resultado.created_at ? new Date(resultado.created_at).toLocaleString('pt-BR') : 'Não informada';
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('COMPROVANTE DE VISITA DOMICILIAR', 14, 18);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text('Emitido pelo CADvisita.app', 14, 26);
  autoTable(doc, {
    startY: 34, theme: 'grid', head: [['Identificação', 'Registro']],
    body: [
      ['Cidadão / responsável familiar', nome], ['Protocolo', protocolo],
      ['Resultado', RESULT_LABEL[resultado.result] ?? resultado.result],
      ['Data e hora do registro', dataHora], ['Observações', resultado.notes ?? '—'],
      ['Entrevistador(a)', visita.member?.full_name ?? '—'],
    ],
    styles: { fontSize: 9, cellPadding: 3 }, headStyles: { fillColor: [19, 81, 180] },
    columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
  });
  const fimTabela = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 95;
  let y = fimTabela + 16;
  if (resultado.signature_base64) {
    doc.setFont('helvetica', 'bold'); doc.text('Assinatura do cidadão / responsável', 14, y); y += 5;
    try { doc.addImage(resultado.signature_base64, 'PNG', 14, y, 80, 24); y += 29; }
    catch { doc.setFont('helvetica', 'normal'); doc.text('Assinatura registrada; não foi possível renderizar a imagem.', 14, y + 4); y += 10; }
    doc.setFont('helvetica', 'normal');
    doc.text('Nome: ' + (resultado.signed_by_name ?? nome), 14, y + 2);
    doc.text('CPF: ' + (resultado.signed_by_cpf ?? 'Não informado'), 14, y + 8);
  } else {
    doc.setFont('helvetica', 'normal'); doc.text('Assinatura do cidadão: não coletada.', 14, y);
  }
  if (resultado.latitude != null && resultado.longitude != null) {
    doc.text('Coordenadas GPS: ' + resultado.latitude.toFixed(6) + ', ' + resultado.longitude.toFixed(6), 14, 278);
  }
  doc.setFontSize(8); doc.setTextColor(110);
  doc.text('Este comprovante reproduz os dados registrados no sistema municipal.', 14, 288);
  doc.save('comprovante-visita-' + nomeArquivoSeguro(protocolo) + '.pdf');
}
