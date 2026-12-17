import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { baixarArquivo } from './utils';

export function exportarCsv(nome: string, linhas: Record<string, string | number | null | undefined>[]): void {
  if (linhas.length === 0) return;
  const colunas = Object.keys(linhas[0] ?? {});
  const escapar = (valor: unknown): string => {
    const texto = valor === null || valor === undefined ? '' : String(valor);
    return `"${texto.replace(/"/g, '""')}"`;
  };
  const csv = [
    colunas.map(escapar).join(';'),
    ...linhas.map((linha) => colunas.map((coluna) => escapar(linha[coluna] ?? null)).join(';')),
  ].join('\r\n');
  baixarArquivo(nome, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

export function exportarExcel(nome: string, linhas: Record<string, string | number | null | undefined>[], aba = 'Dados'): void {
  if (linhas.length === 0) return;
  const planilha = XLSX.utils.json_to_sheet(linhas);
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, planilha, aba.slice(0, 31));
  XLSX.writeFile(livro, nome.endsWith('.xlsx') ? nome : `${nome}.xlsx`);
}

export function exportarPdf(
  nome: string,
  titulo: string,
  subtitulo: string,
  colunas: string[],
  linhas: (string | number)[][],
  orientacao: 'portrait' | 'landscape' = 'landscape',
): void {
  const doc = new jsPDF({ orientation: orientacao, unit: 'mm', format: 'a4' });
  doc.setFontSize(14);
  doc.text(titulo, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(subtitulo, 14, 22);
  autoTable(doc, {
    head: [colunas],
    body: linhas.map((l) => l.map((v) => (v === null || v === undefined ? '' : String(v)))),
    startY: 28,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [19, 81, 180] },
    alternateRowStyles: { fillColor: [245, 248, 252] },
  });
  doc.save(nome.endsWith('.pdf') ? nome : `${nome}.pdf`);
}
